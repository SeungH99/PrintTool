import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PDFDocument } from 'pdf-lib';
import { SpineCalculator } from '@/components/calculators/SpineCalculator';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import { DEFAULT_INPUTS } from '@/lib/cover/inputs';
import { decodeInputs, encodeInputs } from '@/lib/cover/link';
import { ko } from '@/i18n/dictionaries/ko';

const t = ko.calc.spine;
const props = { dict: ko, locale: 'ko', eyebrow: '제본', title: '책등 계산기', desc: '설명' };
const setup = () => render(<SpineCalculator {...props} />);
const set = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** A result shown outside the paper table, which repeats many of the numbers. */
const result = (text: string) => screen.getByText(text, { ignore: 'td' });
const button = (name: string) => screen.getByRole('button', { name });

async function pdf(wMm: number, hMm: number, name = 'cover.pdf', pages = 1) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([wMm * MM_TO_PT, hMm * MM_TO_PT]);
  const bytes = await doc.save();
  const file = new File([bytes as BlobPart], name, { type: 'application/pdf' });
  file.arrayBuffer = async () => bytes.slice().buffer as ArrayBuffer;
  return file;
}
const card = (name = t.check.title) => screen.getByRole('region', { name });
const fileInput = (name?: string) =>
  card(name).querySelector<HTMLInputElement>('input[type="file"]')!;
const upload = (file: File, name?: string) =>
  fireEvent.change(fileInput(name), { target: { files: [file] } });

const writeText = vi.fn();
beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('cover actions', () => {
  it('copies the printer questions and says so', async () => {
    setup();
    fireEvent.click(button(t.actions.inquiry));
    expect(await screen.findByText(t.actions.inquiryCopied)).toBeInTheDocument();
    expect(writeText.mock.calls[0][0]).toContain('11.9 mm');
  });

  it('copies a link that holds the current values', async () => {
    setup();
    set(t.flap, '90');
    fireEvent.click(button(t.actions.link));
    await screen.findByText(t.actions.linkCopied);
    const url = new URL(writeText.mock.calls[0][0]);
    expect(decodeInputs(url.hash)).toEqual({ ...DEFAULT_INPUTS, flap: '90' });
  });

  it('shows the text to select when the browser blocks copying', async () => {
    writeText.mockRejectedValue(new Error('blocked'));
    setup();
    fireEvent.click(button(t.actions.link));
    expect(await screen.findByText(t.actions.copyFailed)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/#book=1/)).toBeInTheDocument();
  });

  it('disables what needs a result while an input is wrong, but not the link', () => {
    setup();
    set(t.bleed, '');
    expect(button(t.actions.template)).toBeDisabled();
    expect(button(t.actions.inquiry)).toBeDisabled();
    expect(button(t.actions.link)).toBeEnabled();
  });

  it('offers case binding only the questions and the link', () => {
    setup();
    set(t.binding, 'case');
    expect(screen.queryByRole('button', { name: t.actions.template })).not.toBeInTheDocument();
    expect(screen.queryByText(t.check.title)).not.toBeInTheDocument();
    expect(screen.queryByText(t.actions.inquiryBlankSize)).not.toBeInTheDocument();
    set(t.size, 'custom');
    set(t.width, '');
    expect(screen.getByText(t.actions.inquiryBlankSize)).toBeInTheDocument();
    expect(button(t.actions.link)).toBeEnabled();
  });

  it('explains a template that is too large', async () => {
    setup();
    set(t.size, 'custom');
    set(t.height, '6000');
    fireEvent.click(button(t.actions.template));
    expect(await screen.findByText(t.actions.templateTooLarge)).toBeInTheDocument();
  });
});

describe('shared link', () => {
  it('fills the values, says where they came from and cleans the address', async () => {
    window.history.replaceState(
      null,
      '',
      `/ko/spine#${encodeInputs({ ...DEFAULT_INPUTS, flap: '90' })}`,
    );
    setup();
    expect(await screen.findByText(t.fromLink)).toBeInTheDocument();
    expect(screen.getByText('493.9 × 216.0 mm')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('applies a link opened while the page is already open', async () => {
    setup();
    act(() => {
      window.history.replaceState(null, '', '#book=1&bleed=5');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByText('317.9 × 220.0 mm')).toBeInTheDocument();
  });

  it('leaves another anchor alone', () => {
    window.history.replaceState(null, '', '/ko/spine#main');
    setup();
    expect(screen.queryByText(t.fromLink)).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#main');
  });
});

describe('cover check', () => {
  it('compares the file and compares again when an input changes', async () => {
    setup();
    upload(await pdf(313.9, 216));
    expect(await screen.findByText(t.check.match)).toBeInTheDocument();
    expect(screen.getByText(t.check.matchNote)).toBeInTheDocument();

    set(t.printerSpine, '13.4');
    expect(screen.getByText(t.check.width)).toBeInTheDocument();
    expect(
      screen.getByText(`${t.check.widthNarrow.replace('{mm}', '1.5')} ${t.check.widthHint}`),
    ).toBeInTheDocument();
  });

  it('gives a saddle-stitched cover advice that fits it', async () => {
    setup();
    set(t.binding, 'saddle');
    upload(await pdf(310, 216));
    await screen.findByText(t.check.width);
    expect(screen.getByText(new RegExp(t.check.widthHintSaddle))).toBeInTheDocument();
  });

  it('keeps the keyboard focus on the check when its controls change', async () => {
    setup();
    expect(document.body).toHaveFocus();
    fileInput().focus();
    upload(await pdf(313.9, 216));
    await screen.findByText(t.check.match);
    expect(button(t.check.change)).toHaveFocus();
    fireEvent.click(button(t.check.change));
    expect(fileInput()).toHaveFocus();
  });

  it('takes a new file dropped on the result', async () => {
    setup();
    upload(await pdf(307.9, 210));
    const verdict = await screen.findByText(t.check.bleed);
    fireEvent.drop(verdict, { dataTransfer: { files: [await pdf(313.9, 216, 'fixed.pdf')] } });
    expect(await screen.findByText(t.check.match)).toBeInTheDocument();
    expect(screen.getByText('fixed.pdf')).toBeInTheDocument();
  });

  it('keeps the file while an input is empty', async () => {
    setup();
    upload(await pdf(313.9, 216));
    await screen.findByText(t.check.match);
    set(t.bleed, '');
    expect(screen.getByText(t.check.needInputs)).toBeInTheDocument();
    set(t.bleed, '3');
    expect(screen.getByText(t.check.match)).toBeInTheDocument();
  });

  it('says how much bleed is missing and that only the first page was read', async () => {
    setup();
    upload(await pdf(307.9, 210, 'cover.pdf', 3));
    expect(await screen.findByText(t.check.bleed)).toBeInTheDocument();
    expect(
      screen.getByText(t.check.bleedNote.replace('{need}', '3.0').replace('{have}', '0.0')),
    ).toBeInTheDocument();
    expect(screen.getByText(t.check.firstPage.replace('{pages}', '3'))).toBeInTheDocument();
  });

  it('reports a file it cannot open, then accepts a good one', async () => {
    setup();
    const bad = new File(['no'], 'bad.pdf');
    bad.arrayBuffer = async () => new Uint8Array([1, 2]).buffer;
    upload(bad);
    expect(await screen.findByText(t.check.errTitle)).toBeInTheDocument();
    upload(await pdf(313.9, 216));
    expect(await screen.findByText(t.check.match)).toBeInTheDocument();
  });

  it('refuses a file over 100MB without reading it', async () => {
    setup();
    const big = new File(['x'], 'big.pdf');
    Object.defineProperty(big, 'size', { value: 101 * 1024 * 1024 });
    big.arrayBuffer = vi.fn();
    upload(big);
    expect(await screen.findByText(t.check.errTitle)).toBeInTheDocument();
    expect(big.arrayBuffer).not.toHaveBeenCalled();
  });

  it('shows the latest file when an earlier one finishes later', async () => {
    setup();
    const slow = await pdf(100, 100, 'slow.pdf');
    const read = slow.arrayBuffer;
    let release = () => {};
    slow.arrayBuffer = () => new Promise((resolve) => (release = () => resolve(read())));
    upload(slow);
    fireEvent.click(await screen.findByRole('button', { name: t.check.change }));
    upload(await pdf(313.9, 216, 'fast.pdf'));
    await screen.findByText(t.check.match);
    await act(async () => release());
    await waitFor(() => expect(screen.getByText('fast.pdf')).toBeInTheDocument());
    expect(screen.getByText(t.check.match)).toBeInTheDocument();
  });
});

describe('interior check', () => {
  const i = t.interior;
  const check = async (file: File) => upload(file, i.title);

  it('counts the pages and puts the count in the spine and the cover', async () => {
    setup();
    await check(await pdf(154, 216, 'body.pdf', 204));
    expect(await screen.findByText(i.allOk)).toBeInTheDocument();
    expect(screen.getByText('204쪽')).toBeInTheDocument();
    expect(screen.getByText(i.countDiffers.replace('{pages}', '200'))).toBeInTheDocument();

    fireEvent.click(button(i.apply));
    expect(screen.getByLabelText(t.pages)).toHaveValue('204');
    expect(result('12.1 mm')).toBeInTheDocument();
    expect(screen.getByText('314.1 × 216.0 mm')).toBeInTheDocument();
    expect(screen.getByText(i.countSame)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: i.apply })).not.toBeInTheDocument();
    expect(card(i.title)).toContainElement(document.activeElement as HTMLElement);
  });

  it('compares again when the book size changes', async () => {
    setup();
    await check(await pdf(148, 210, 'body.pdf', 200));
    expect(await screen.findByText(i.noBleedOnly)).toBeInTheDocument();
    expect(screen.getByText(i.pages.replace('{pages}', '1–200'))).toBeInTheDocument();
    set(t.size, 'B5');
    expect(screen.getByText(i.problems.replace('{n}', '200'))).toBeInTheDocument();
    set(t.bleed, '');
    expect(card(i.title)).toHaveTextContent(t.check.needInputs);
    expect(card(i.title)).toHaveTextContent('200쪽');
  });

  it('does not offer the page count of a file made of spreads', async () => {
    setup();
    await check(await pdf(296, 210, 'body.pdf', 100));
    expect(await screen.findByText(i.countSpreads)).toBeInTheDocument();
    expect(screen.getByText(i.verdicts.spread)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: i.apply })).not.toBeInTheDocument();
  });

  it('does not halve the book for A5 pages paired on A4 sheets', async () => {
    setup();
    await check(await pdf(297, 210, 'body.pdf', 100));
    expect(await screen.findByText(i.countSpreads)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: i.apply })).not.toBeInTheDocument();
  });

  it('offers no page count until the pages can be judged', async () => {
    setup();
    set(t.bleed, '');
    await check(await pdf(296, 210, 'body.pdf', 100));
    expect(await screen.findByText('100쪽')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: i.apply })).not.toBeInTheDocument();
  });

  it('says that only some pages lack bleed', async () => {
    setup();
    const doc = await PDFDocument.create();
    for (const [w, h] of [
      [154, 216],
      [154, 216],
      [148, 210],
      [154, 216],
    ])
      doc.addPage([w * MM_TO_PT, h * MM_TO_PT]);
    const bytes = await doc.save();
    const file = new File([bytes as BlobPart], 'mixed.pdf');
    file.arrayBuffer = async () => bytes.slice().buffer as ArrayBuffer;
    await check(file);
    expect(await screen.findByText(i.someNoBleed)).toBeInTheDocument();
  });

  it('ends in one line when every page is right', async () => {
    setup();
    await check(await pdf(154, 216, 'body.pdf', 200));
    await screen.findByText(i.allOk);
    expect(card(i.title).querySelectorAll('li')).toHaveLength(0);
  });

  it('checks a case-bound interior against the size fields', async () => {
    setup();
    set(t.binding, 'case');
    await check(await pdf(154, 216, 'body.pdf', 200));
    expect(await screen.findByText(i.allOk)).toBeInTheDocument();
    set(t.size, 'A4');
    expect(screen.getByText(i.problems.replace('{n}', '200'))).toBeInTheDocument();
    expect(result('16.9 mm')).toBeInTheDocument();
  });

  it('limits how many groups it lists', async () => {
    setup();
    const doc = await PDFDocument.create();
    for (let n = 0; n < 13; n++) doc.addPage([(300 + n * 5) * MM_TO_PT, 100 * MM_TO_PT]);
    const bytes = await doc.save();
    const file = new File([bytes as BlobPart], 'mixed.pdf');
    file.arrayBuffer = async () => bytes.slice().buffer as ArrayBuffer;
    await check(file);
    expect(await screen.findByText(i.moreGroups.replace('{n}', '3'))).toBeInTheDocument();
    expect(card(i.title).querySelectorAll('li')).toHaveLength(10);
  });

  it('asks to confirm the printer’s spine when the page count differs', async () => {
    setup();
    set(t.printerSpine, '13');
    await check(await pdf(154, 216, 'body.pdf', 204));
    expect(await screen.findByText(new RegExp(t.fit.askAgain))).toBeInTheDocument();
  });
});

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
const button = (name: string) => screen.getByRole('button', { name });

async function pdf(wMm: number, hMm: number, name = 'cover.pdf', pages = 1) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([wMm * MM_TO_PT, hMm * MM_TO_PT]);
  const bytes = await doc.save();
  const file = new File([bytes as BlobPart], name, { type: 'application/pdf' });
  file.arrayBuffer = async () => bytes.slice().buffer as ArrayBuffer;
  return file;
}
const upload = (file: File) =>
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });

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
    expect(screen.getByText(t.actions.inquiryCaseNote)).toBeInTheDocument();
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
    const input = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(document.body).toHaveFocus();
    input().focus();
    upload(await pdf(313.9, 216));
    await screen.findByText(t.check.match);
    expect(button(t.check.change)).toHaveFocus();
    fireEvent.click(button(t.check.change));
    expect(input()).toHaveFocus();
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

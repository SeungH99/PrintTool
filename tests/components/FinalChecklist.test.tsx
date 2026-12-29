import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { PDFDocument } from 'pdf-lib';
import { SpineCalculator } from '@/components/calculators/SpineCalculator';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import { ko } from '@/i18n/dictionaries/ko';

const t = ko.calc.spine;
const f = t.final;
const setup = () =>
  render(<SpineCalculator dict={ko} locale="ko" eyebrow="제본" title="책등 계산기" desc="설명" />);
const set = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const card = (name = f.title) => screen.getByRole('region', { name });
const list = () => within(card());
const box = (id: keyof typeof f.manual) => list().getByRole('checkbox', { name: f.manual[id] });
const left = (n: number) => list().getByText(f.remaining.replace('{n}', String(n)));
const sheet = () => document.querySelector<HTMLElement>('.print-sheet');

async function pdf(wMm: number, hMm: number, name: string, pages = 1) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([wMm * MM_TO_PT, hMm * MM_TO_PT]);
  const bytes = await doc.save();
  const file = new File([bytes as BlobPart], name, { type: 'application/pdf' });
  file.arrayBuffer = async () => bytes.slice().buffer as ArrayBuffer;
  return file;
}
const upload = (file: File, name: string) =>
  fireEvent.change(card(name).querySelector('input[type="file"]')!, { target: { files: [file] } });

const writeText = vi.fn();
const print = vi.fn();
beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  print.mockReset();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  vi.stubGlobal('print', print);
});
afterEach(() => vi.unstubAllGlobals());

describe('final checklist', () => {
  it('counts down to nothing left without calling the files ready', async () => {
    setup();
    left(10);
    set(t.printerSpine, '13.4');
    left(9);
    upload(await pdf(154, 216, 'body.pdf', 200), t.interior.title);
    await screen.findByText(t.interior.allOk);
    left(7);
    upload(await pdf(315.4, 216, 'cover.pdf'), t.check.title);
    await screen.findByText(t.check.match);
    left(6);
    for (const checkbox of list().getAllByRole('checkbox')) fireEvent.click(checkbox);
    expect(list().getByText(f.none)).toBeInTheDocument();
    expect(list().getByText(f.scope)).toBeInTheDocument();
  });

  it('asks for the spine again after the pages change, until it is confirmed', () => {
    setup();
    set(t.printerSpine, '13.4');
    set(t.pages, '204');
    expect(list().getByText(f.spineStale)).toBeInTheDocument();
    const confirm = list().getByRole('button', { name: f.spineAgain });
    confirm.focus();
    fireEvent.click(confirm);
    expect(list().queryByText(f.spineStale)).not.toBeInTheDocument();
    expect(confirm).toHaveFocus();
    fireEvent.click(list().getByRole('button', { name: f.undo }));
    expect(list().getByText(f.spineStale)).toBeInTheDocument();
  });

  it('settles a book without bleed when nothing reaches its edge', async () => {
    setup();
    upload(await pdf(148, 210, 'body.pdf', 200), t.interior.title);
    fireEvent.click(await list().findByRole('button', { name: f.noBleed }));
    expect(list().getByText(new RegExp(f.noBleedAccepted))).toBeInTheDocument();
  });

  it('removes the checks about a file that changes, and says why', async () => {
    setup();
    fireEvent.click(box('order'));
    fireEvent.click(box('guides'));
    upload(await pdf(313.9, 216, 'cover.pdf'), t.check.title);
    await screen.findByText(t.check.match);
    expect(box('order')).toBeChecked();
    expect(box('guides')).not.toBeChecked();
    expect(list().getByText(f.cleared.file)).toBeInTheDocument();
  });

  it('forgets a cover once it is taken away', async () => {
    setup();
    upload(await pdf(313.9, 216, 'cover.pdf'), t.check.title);
    await screen.findByText(t.check.match);
    fireEvent.click(within(card(t.check.title)).getByRole('button', { name: t.check.change }));
    expect(list().getAllByText(f.noFile)).toHaveLength(3);
  });

  it('keeps the cover while another binding hides its card', async () => {
    setup();
    upload(await pdf(313.9, 216, 'cover.pdf'), t.check.title);
    await screen.findByText(t.check.match);
    set(t.binding, 'case');
    expect(list().queryByText(f.auto.cover)).not.toBeInTheDocument();
    set(t.binding, 'perfect');
    expect(screen.getByText('cover.pdf')).toBeInTheDocument();
    expect(screen.getByText(t.check.match)).toBeInTheDocument();
  });

  it('drops a file still being read when its card goes away', async () => {
    setup();
    const slow = await pdf(313.9, 216, 'slow.pdf');
    const read = slow.arrayBuffer;
    let release = () => {};
    slow.arrayBuffer = () => new Promise((resolve) => (release = () => resolve(read())));
    upload(slow, t.check.title);
    await screen.findByText(t.check.reading);
    set(t.binding, 'case');
    await act(async () => release());
    set(t.binding, 'perfect');
    expect(screen.queryByText('slow.pdf')).not.toBeInTheDocument();
  });

  it('links to the PDF check without leaving the page', () => {
    setup();
    const link = list().getByRole('link', { name: f.preflightLink });
    expect(link).toHaveAttribute('href', '/ko/pdf');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('copies the list, and shows the text when copying is blocked', async () => {
    setup();
    fireEvent.click(box('safe'));
    fireEvent.click(list().getByRole('button', { name: f.copy }));
    expect(await list().findByText(f.copied)).toBeInTheDocument();
    expect(writeText.mock.calls[0][0]).toContain(`[x] ${f.manual.safe}`);
    fireEvent.click(box('safe'));
    expect(list().queryByText(f.copied)).not.toBeInTheDocument();

    writeText.mockRejectedValue(new Error('blocked'));
    fireEvent.click(list().getByRole('button', { name: f.copy }));
    expect(await list().findByText(t.actions.copyFailed)).toBeInTheDocument();
    expect(list().getByRole('textbox')).toHaveDisplayValue(new RegExp(f.title));
  });

  it('puts the sheet in place before printing and takes it away on the next use', async () => {
    let printed = '';
    print.mockImplementation(() => {
      printed = sheet()?.textContent ?? '';
      expect(document.documentElement.dataset.print).toBe('sheet');
    });
    setup();
    upload(await pdf(313.9, 216, 'cover.pdf'), t.check.title);
    await screen.findByText(t.check.match);
    fireEvent.click(list().getByRole('button', { name: f.print }));
    expect(print).toHaveBeenCalledOnce();
    expect(printed).toContain('cover.pdf');
    expect(printed).toContain(f.memo);
    expect(printed).toContain(f.scope);
    expect(printed).not.toContain(f.preflightLink);
    fireEvent.keyDown(document.body, { key: 'p', ctrlKey: true });
    expect(sheet()).toBeNull();
    expect(document.documentElement.dataset.print).toBeUndefined();
  });

  it('says what to do, and reports nothing, when the browser cannot print', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    vi.stubGlobal('print', undefined);
    setup();
    fireEvent.click(list().getByRole('button', { name: f.print }));
    expect(list().getByText(f.printMissing)).toBeInTheDocument();
    expect(sheet()).toBeNull();
    expect(gtag).not.toHaveBeenCalled();
  });

  it('keeps the browser from restoring old values over the ones in use', () => {
    setup();
    const controls = document.querySelectorAll('select, input:not([type="file"])');
    expect(controls.length).toBeGreaterThan(20);
    for (const control of controls) expect(control).toHaveAttribute('autocomplete', 'off');
  });

  it('never reports file names', async () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    setup();
    upload(await pdf(313.9, 216, 'secret-client.pdf'), t.check.title);
    await screen.findByText(t.check.match);
    fireEvent.click(list().getByRole('button', { name: f.print }));
    fireEvent.click(list().getByRole('button', { name: f.copy }));
    await list().findByText(f.copied);
    expect(gtag.mock.calls.map((call) => call[2].tool)).toEqual([
      'cover-check',
      'checklist-print',
      'checklist-copy',
    ]);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain('secret');
  });
});

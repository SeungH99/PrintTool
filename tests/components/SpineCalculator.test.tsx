import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SpineCalculator } from '@/components/calculators/SpineCalculator';
import { PAPER_SOURCE } from '@/lib/calculations';
import { ko } from '@/i18n/dictionaries/ko';

const t = ko.calc.spine;
const props = { dict: ko, locale: 'ko', eyebrow: '제본', title: '책등 계산기', desc: '설명' };
const setup = () => render(<SpineCalculator {...props} />);
const set = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** A result shown outside the paper table, which repeats many of the numbers. */
const result = (text: string) => screen.getByText(text, { ignore: 'td' });

const missing = (label: string) => t.missing.replace('{field}', label);

describe('SpineCalculator', () => {
  it('shows the spine and the cover file size for the default book', () => {
    setup();
    expect(result('11.9 mm')).toBeInTheDocument();
    expect(screen.getByText('313.9 × 216.0 mm')).toBeInTheDocument();
  });

  it('changes with the paper, not only with its weight', () => {
    setup();
    set(t.paper, 'art-100');
    expect(result('8.6 mm')).toBeInTheDocument();
  });

  it('switches to a custom paper when the thickness is edited, and back when a paper is chosen', () => {
    setup();
    set(t.sheetMm, '0.2');
    expect(screen.getByLabelText(t.paper)).toHaveValue('custom');
    expect(result('20.5 mm')).toBeInTheDocument();
    set(t.paper, 'cream-100');
    expect(screen.getByLabelText(t.sheetMm)).toHaveValue('0.114');
    expect(result('11.9 mm')).toBeInTheDocument();
  });

  it('reports an empty thickness instead of a zero result', () => {
    setup();
    set(t.sheetMm, '');
    expect(screen.getByRole('alert')).toHaveTextContent(missing(t.sheetMm));
    expect(screen.queryByText(t.coverLabel)).not.toBeInTheDocument();
  });

  it('uses the spine given by the printer for the result and the cover', () => {
    setup();
    set(t.printerSpine, '13');
    expect(result('13.0 mm')).toBeInTheDocument();
    expect(screen.getByText('315.0 × 216.0 mm')).toBeInTheDocument();
    expect(result('11.9 mm')).toBeInTheDocument(); // still shown for comparison
    set(t.printerSpine, '0');
    expect(screen.getByRole('alert')).toHaveTextContent(ko.calc.errors.positive);
  });

  it('keeps the printer spine and flaps out of a saddle-stitched cover', () => {
    setup();
    set(t.printerSpine, '13');
    set(t.flap, '90');
    set(t.binding, 'saddle');
    expect(screen.getByText(t.noSpine)).toBeInTheDocument();
    expect(screen.getByText('302.0 × 216.0 mm')).toBeInTheDocument();
    expect(screen.queryByLabelText(t.paper)).not.toBeInTheDocument();
  });

  it('gives case binding a spine but no cover size', () => {
    setup();
    set(t.printerSpine, '13');
    set(t.binding, 'case');
    expect(result('16.9 mm')).toBeInTheDocument();
    expect(screen.queryByText(t.coverLabel)).not.toBeInTheDocument();
    expect(screen.getByText(t.caseNote)).toBeInTheDocument();
  });

  it('sizes a custom book with flaps', () => {
    setup();
    set(t.size, 'custom');
    set(t.width, '150');
    set(t.height, '220');
    set(t.flap, '90');
    expect(screen.getByText('497.9 × 226.0 mm')).toBeInTheDocument();
  });

  it.each([
    ['bleed', ''],
    ['bleed', '.'],
    ['allowance', ''],
    ['pages', ''],
  ] as const)(
    'names the %s field when it holds "%s" instead of counting it as 0',
    (field, value) => {
      setup();
      set(t[field], value);
      expect(screen.getByRole('alert')).toHaveTextContent(missing(t[field]));
      expect(screen.queryByText(t.coverLabel)).not.toBeInTheDocument();
    },
  );

  it('accepts a typed 0 for bleed and an empty flap', () => {
    setup();
    set(t.bleed, '0');
    set(t.flap, '');
    expect(screen.getByText('307.9 × 210.0 mm')).toBeInTheDocument();
  });

  it('ignores an empty thickness once saddle stitch hides that field', () => {
    setup();
    set(t.sheetMm, '');
    set(t.binding, 'saddle');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('302.0 × 216.0 mm')).toBeInTheDocument();
  });

  it('sizes the cover from the printer spine when the thickness is unknown', () => {
    setup();
    set(t.sheetMm, '');
    set(t.printerSpine, '13');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('315.0 × 216.0 mm')).toBeInTheDocument();
    expect(screen.queryByText(t.calculatedSpine)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `${t.printerSpineLabel} ${ko.calc.copy}` }),
    ).toBeInTheDocument();
  });

  it('rounds an exact half the same way for the spine and the cover', () => {
    setup();
    set(t.paper, 'cream-80');
    set(t.pages, '190'); // 95 x 0.09 + 0.5 = 9.05
    expect(result('9.1 mm')).toBeInTheDocument();
    expect(screen.getByText('311.1 × 216.0 mm')).toBeInTheDocument();
  });

  it('links to the published paper values', () => {
    setup();
    expect(screen.getByRole('link', { name: new RegExp(t.sourceName) })).toHaveAttribute(
      'href',
      PAPER_SOURCE.url,
    );
  });

  it('shows the blank pages needed and calculates with them on request', () => {
    setup();
    expect(screen.getByText(t.fit.ok.replace('{n}', '4'))).toBeInTheDocument();
    set(t.pages, '202');
    expect(screen.getByText('빈 쪽 2쪽을 더하면 204쪽입니다')).toBeInTheDocument();
    expect(screen.getByText(/204쪽이면 책등은 12\.1 mm입니다/)).toBeInTheDocument();
    const apply = screen.getByRole('button', { name: '204쪽으로 계산' });
    apply.focus();
    fireEvent.click(apply);
    expect(screen.getByLabelText(t.pages)).toHaveValue('204');
    expect(result('12.1 mm')).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(t.fit.ok.replace('{n}', '4'));
  });

  it('follows the chosen multiple, and always 4 for saddle stitch', () => {
    setup();
    set(t.pages, '202');
    set(t.multiple, '2');
    expect(screen.getByText(t.fit.ok.replace('{n}', '2'))).toBeInTheDocument();
    set(t.binding, 'saddle');
    expect(screen.queryByLabelText(t.multiple)).not.toBeInTheDocument();
    expect(screen.getByText('빈 쪽 2쪽을 더하면 204쪽입니다')).toBeInTheDocument();
  });

  it('does not suggest cutting a book down to nothing', () => {
    setup();
    set(t.pages, '3');
    expect(screen.getByText('빈 쪽 1쪽을 더하면 4쪽입니다')).toBeInTheDocument();
    expect(screen.queryByText(/0쪽으로 맞추세요/)).not.toBeInTheDocument();
  });

  it('compares papers and changes the paper from the table', () => {
    setup();
    fireEvent.click(screen.getByText(t.compare.title));
    const paper = (name: RegExp) => screen.getByRole('radio', { name });
    expect(paper(/미색모조지 100g/)).toBeChecked();
    expect(paper(/아트지 100g/).closest('tr')).toHaveTextContent('8.6 mm−3.3 mm');
    fireEvent.click(paper(/아트지 100g/));
    expect(screen.getByLabelText(t.paper)).toHaveValue('art-100');
    expect(paper(/아트지 100g/).closest('tr')).toHaveTextContent(t.compare.current);
    set(t.binding, 'saddle');
    expect(screen.queryByText(t.compare.title)).not.toBeInTheDocument();
  });
});

import { PAPER_STOCKS } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { round, toNum } from '@/lib/utils/number';
import { bookRules } from './calculate';
import { stockName, type BookInputs } from './inputs';

export const hasBookSize = ({ width, height }: BookInputs) =>
  parseFloat(width) > 0 && parseFloat(height) > 0;

/** A number as the calculator reads it, not rounded: "13.4.9" is used as 13.4. */
export const asTyped = (value: string) => String(toNum(value));

/** A label and its value. */
export type Fact = [label: string, value: string];

const hasPages = ({ pages }: BookInputs) => parseFloat(pages) > 0;

/** What the book is, as far as the fields say. */
export function bookFacts(inputs: BookInputs, t: Dictionary['calc']['spine']): Fact[] {
  const { hasSpine, hasFlap } = bookRules(inputs);
  const bindingName = {
    perfect: t.bindingPerfect,
    saddle: t.bindingSaddle,
    case: t.bindingCase,
  }[inputs.binding];

  // Case binding gives a result without a book size, so it may be missing.
  const size = hasBookSize(inputs)
    ? `${asTyped(inputs.width)} × ${asTyped(inputs.height)}`
    : '____ × ____';
  const facts: Fact[] = [[t.size, `${size} mm`]];
  if (hasPages(inputs)) facts.push([t.pages, `${asTyped(inputs.pages)}${t.pagesUnit}`]);
  facts.push([t.binding, bindingName]);
  if (hasSpine) {
    const stock = PAPER_STOCKS.find(({ id }) => id === inputs.paper);
    if (stock) facts.push([t.paper, stockName(stock, t.papers)]);
    else if (parseFloat(inputs.sheetMm) > 0)
      facts.push([t.sheetMm, `${asTyped(inputs.sheetMm)} mm`]);
  }
  if (hasFlap && parseFloat(inputs.flap) > 0) {
    facts.push([t.flap, `${asTyped(inputs.flap)} mm`]);
  }
  return facts;
}

/** A message asking the printer for what the calculator can only estimate. */
export function buildInquiry(
  inputs: BookInputs,
  spineMm: number | null,
  t: Dictionary['calc']['spine'],
): string {
  const { hasSpine, hasCover, hasFlap, usesPrinterSpine } = bookRules(inputs);
  const q = t.inquiry;

  const questions: string[] = [];
  if (spineMm !== null) {
    questions.push(
      usesPrinterSpine
        ? q.confirmSpine.replace('{mm}', asTyped(inputs.printerSpine))
        : q.askSpine.replace('{mm}', round(spineMm)),
    );
  }
  questions.push(hasCover ? q.askBleed.replace('{mm}', asTyped(inputs.bleed)) : q.askCaseSize);
  if (hasFlap) questions.push(q.askFlap);
  if (hasSpine) {
    const pagesNow = hasPages(inputs)
      ? ` ${q.pagesNow.replace('{pages}', asTyped(inputs.pages))}`
      : '';
    questions.push(q.askMultiple + pagesNow);
  }
  questions.push(q.askFormat);

  return [
    q.greeting,
    '',
    ...bookFacts(inputs, t).map(([label, value]) => `- ${label}: ${value}`),
    '',
    q.intro,
    ...questions.map((question, i) => `${i + 1}. ${question}`),
  ].join('\n');
}

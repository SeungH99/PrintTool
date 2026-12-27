import { PAPER_STOCKS } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { round } from '@/lib/utils/number';
import { bookRules } from './calculate';
import { stockName, type BookInputs } from './inputs';

export const hasBookSize = ({ width, height }: BookInputs) =>
  parseFloat(width) > 0 && parseFloat(height) > 0;

/** A message asking the printer for what the calculator can only estimate. */
export function buildInquiry(
  inputs: BookInputs,
  spineMm: number | null,
  t: Dictionary['calc']['spine'],
): string {
  const { binding } = inputs;
  const { hasSpine, hasCover, hasFlap, usesPrinterSpine } = bookRules(inputs);
  const q = t.inquiry;
  const bindingName = {
    perfect: t.bindingPerfect,
    saddle: t.bindingSaddle,
    case: t.bindingCase,
  }[binding];

  // Case binding gives a result without a book size, so it may be missing.
  const size = hasBookSize(inputs) ? `${inputs.width} × ${inputs.height}` : '____ × ____';
  const facts = [`${t.size}: ${size} mm`];
  const hasPages = parseFloat(inputs.pages) > 0;
  if (hasPages) facts.push(`${t.pages}: ${inputs.pages}${t.pagesUnit}`);
  facts.push(`${t.binding}: ${bindingName}`);
  if (hasSpine) {
    const stock = PAPER_STOCKS.find(({ id }) => id === inputs.paper);
    if (stock) facts.push(`${t.paper}: ${stockName(stock, t.papers)}`);
    else if (parseFloat(inputs.sheetMm) > 0) facts.push(`${t.sheetMm}: ${inputs.sheetMm} mm`);
  }
  if (hasFlap && parseFloat(inputs.flap) > 0) {
    facts.push(`${t.flap}: ${inputs.flap} mm`);
  }

  const questions: string[] = [];
  if (spineMm !== null) {
    questions.push(
      usesPrinterSpine
        ? q.confirmSpine.replace('{mm}', inputs.printerSpine) // as given, not rounded
        : q.askSpine.replace('{mm}', round(spineMm)),
    );
  }
  questions.push(hasCover ? q.askBleed.replace('{mm}', inputs.bleed) : q.askCaseSize);
  if (hasFlap) questions.push(q.askFlap);
  if (hasSpine) {
    const pagesNow = hasPages ? ` ${q.pagesNow.replace('{pages}', inputs.pages)}` : '';
    questions.push(q.askMultiple + pagesNow);
  }
  questions.push(q.askFormat);

  return [
    q.greeting,
    '',
    ...facts.map((fact) => `- ${fact}`),
    '',
    q.intro,
    ...questions.map((question, i) => `${i + 1}. ${question}`),
  ].join('\n');
}

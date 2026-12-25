import { PAPER_STOCKS } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { round } from '@/lib/utils/number';
import { bookRules } from './calculate';
import type { BookInputs } from './inputs';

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

  // Case binding has no book size field, so the stored value is not something the user entered.
  const size = hasCover ? `${inputs.width} × ${inputs.height}` : '____ × ____';
  const facts = [`${t.size}: ${size} mm`];
  if (parseFloat(inputs.pages) > 0) facts.push(`${t.pages}: ${inputs.pages}${t.pagesUnit}`);
  facts.push(`${t.binding}: ${bindingName}`);
  if (hasSpine) {
    const stock = PAPER_STOCKS.find(({ id }) => id === inputs.paper);
    if (stock) facts.push(`${t.paper}: ${t.papers[stock.kind]} ${stock.gsm}g`);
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

import {
  calculateCover,
  calculateSpine,
  PAPER_STOCKS,
  validateCover,
  validateSpine,
  type CoverInput,
  type CoverResult,
  type PaperStock,
  type SpineResult,
  type ValidationError,
} from '@/lib/calculations';
import type { InteriorTarget } from '@/lib/interior/judge';
import { toNum } from '@/lib/utils/number';
import type { BookInputs } from './inputs';

export type BookResult =
  | {
      ok: true;
      /** Null when only the printer's spine is known. */
      spine: SpineResult | null;
      /** The spine in use; null for saddle stitch. */
      spineMm: number | null;
      cover: { input: CoverInput; size: CoverResult } | null;
    }
  | { ok: false; missing: keyof BookInputs }
  | { ok: false; error: ValidationError };

/** Which parts of a book each binding has, and so which fields count. */
export function bookRules({ binding, printerSpine }: BookInputs) {
  const isPerfect = binding === 'perfect';
  return {
    hasSpine: binding !== 'saddle',
    /** A case cover needs turn-in and hinge sizes the calculator does not ask for. */
    hasCover: binding !== 'case',
    hasFlap: isPerfect,
    usesPrinterSpine: isPerfect && printerSpine !== '',
  };
}

const isBlank = (value: string) => Number.isNaN(parseFloat(value));

const spineInputOf = (inputs: BookInputs) => ({
  binding: inputs.binding,
  pages: toNum(inputs.pages),
  sheetMm: toNum(inputs.sheetMm),
  allowanceMm: toNum(inputs.allowance),
});

/** Spine and cover size for the fields as typed. */
export function calculateBook(inputs: BookInputs): BookResult {
  const { hasSpine, hasCover, hasFlap, usesPrinterSpine } = bookRules(inputs);

  // Only the fields this result depends on; an empty one must not count as 0.
  const needed: (keyof BookInputs)[] = [usesPrinterSpine ? 'printerSpine' : 'pages'];
  if (hasSpine && !usesPrinterSpine) needed.push('sheetMm', 'allowance');
  if (hasCover) needed.push('width', 'height', 'bleed');
  const missing = needed.find((key) => isBlank(inputs[key]));
  if (missing) return { ok: false, missing };

  const spineInput = spineInputOf(inputs);
  const spineCheck = validateSpine(spineInput);
  if (!spineCheck.ok && !usesPrinterSpine) return spineCheck;
  const spine = spineCheck.ok ? calculateSpine(spineInput) : null;

  const givenMm = usesPrinterSpine ? toNum(inputs.printerSpine) : null;
  if (givenMm === 0) return { ok: false, error: 'positive' };
  const spineMm = givenMm ?? spine?.spineMm ?? null;
  if (!hasCover) return { ok: true, spine, spineMm, cover: null };

  const input = {
    trimWmm: toNum(inputs.width),
    trimHmm: toNum(inputs.height),
    spineMm: spineMm ?? 0,
    flapMm: hasFlap ? toNum(inputs.flap) : 0,
    bleedMm: toNum(inputs.bleed),
  };
  const coverCheck = validateCover(input);
  if (!coverCheck.ok) return coverCheck;
  return { ok: true, spine, spineMm, cover: { input, size: calculateCover(input) } };
}

/** The spine calculated from the paper, or null when a field it needs is not usable. */
function paperSpineMm(inputs: BookInputs): number | null {
  if (isBlank(inputs.pages) || isBlank(inputs.sheetMm) || isBlank(inputs.allowance)) return null;
  const input = spineInputOf(inputs);
  return validateSpine(input).ok ? calculateSpine(input).spineMm : null;
}

export interface PageFit {
  multiple: number;
  /** Blank pages needed to reach the total; 0 when the pages already fit. */
  add: number;
  total: number;
  /** Pages to remove instead, and what is left then. */
  cut: number;
  reduced: number;
  /** Spine with the total. Null without a spine, or when it does not come from the paper. */
  spineMm: number | null;
}

/** How the page count fits the multiple the printer asks for; null without a usable count. */
export function fitPages(inputs: BookInputs): PageFit | null {
  const { hasSpine, usesPrinterSpine } = bookRules(inputs);
  const pages = Math.ceil(toNum(inputs.pages));
  if (!validateSpine({ ...spineInputOf(inputs), binding: 'saddle' }).ok) return null;

  // A saddle-stitched sheet is folded once, so it always holds 4 pages.
  const multiple = hasSpine ? toNum(inputs.multiple) : 4;
  const cut = pages % multiple;
  const reduced = pages - cut;
  const total = cut === 0 ? pages : reduced + multiple;
  const spineMm = usesPrinterSpine ? null : paperSpineMm({ ...inputs, pages: String(total) });
  return { multiple, add: total - pages, total, cut, reduced, spineMm };
}

export interface PaperRow extends PaperStock {
  spineMm: number;
  /** Difference from the spine calculated with the paper in use; null when that is unknown. */
  diffMm: number | null;
}

/** The spine this book would have on every listed paper. Empty when there is none to compare. */
export function comparePapers(inputs: BookInputs): PaperRow[] {
  const current = paperSpineMm(inputs);
  return PAPER_STOCKS.flatMap((stock) => {
    const spineMm = paperSpineMm({ ...inputs, sheetMm: String(stock.sheetMm) });
    if (spineMm === null) return [];
    return [{ ...stock, spineMm, diffMm: current === null ? null : spineMm - current }];
  });
}

/** What the interior pages should measure, or null when the size fields are not usable. */
export function interiorTarget({ width, height, bleed }: BookInputs): InteriorTarget | null {
  if (isBlank(bleed)) return null;
  const size = { trimWmm: toNum(width), trimHmm: toNum(height), bleedMm: toNum(bleed) };
  return validateCover({ ...size, spineMm: 0, flapMm: 0 }).ok ? size : null;
}

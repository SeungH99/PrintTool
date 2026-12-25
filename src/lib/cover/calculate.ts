import {
  calculateCover,
  calculateSpine,
  validateCover,
  validateSpine,
  type CoverInput,
  type CoverResult,
  type SpineResult,
  type ValidationError,
} from '@/lib/calculations';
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

/** Spine and cover size for the fields as typed. */
export function calculateBook(inputs: BookInputs): BookResult {
  const { hasSpine, hasCover, hasFlap, usesPrinterSpine } = bookRules(inputs);

  // Only the fields this result depends on; an empty one must not count as 0.
  const needed: (keyof BookInputs)[] = [usesPrinterSpine ? 'printerSpine' : 'pages'];
  if (hasSpine && !usesPrinterSpine) needed.push('sheetMm', 'allowance');
  if (hasCover) needed.push('width', 'height', 'bleed');
  const missing = needed.find((key) => Number.isNaN(parseFloat(inputs[key])));
  if (missing) return { ok: false, missing };

  const spineInput = {
    binding: inputs.binding,
    pages: toNum(inputs.pages),
    sheetMm: toNum(inputs.sheetMm),
    allowanceMm: toNum(inputs.allowance),
  };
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

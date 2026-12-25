import type { CoverInput, CoverResult } from './types';
import { validateCover } from './validate';

/** Flat cover file: flap, back, spine, front, flap in a row, with bleed on every edge. */
export function calculateCover(input: CoverInput): CoverResult {
  const v = validateCover(input);
  if (!v.ok) throw new RangeError(v.error);
  const { trimWmm, trimHmm, spineMm, flapMm, bleedMm } = input;

  return {
    widthMm: 2 * (trimWmm + flapMm + bleedMm) + spineMm,
    heightMm: trimHmm + 2 * bleedMm,
  };
}

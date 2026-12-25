import type { SpineInput, SpineResult } from './types';
import { validateSpine } from './validate';

// Shop rule published with the paper table in paperStocks.ts, not a measured value.
const CASE_BOARD_MM = 5;

/** Spine width from the number of leaves and the thickness of one interior sheet. */
export function calculateSpine(input: SpineInput): SpineResult {
  const v = validateSpine(input);
  if (!v.ok) throw new RangeError(v.error);
  const { binding, pages, sheetMm, allowanceMm } = input;

  const leaves = Math.ceil(pages / 2);
  const boundMm = leaves * sheetMm + allowanceMm;

  let spineMm: number | null;
  switch (binding) {
    case 'perfect':
      spineMm = boundMm;
      break;
    case 'case':
      spineMm = boundMm + CASE_BOARD_MM;
      break;
    case 'saddle':
      spineMm = null; // folded and stapled: there is no flat spine panel
      break;
    default: {
      const exhaustive: never = binding;
      throw new Error(`unknown binding: ${String(exhaustive)}`);
    }
  }

  return { spineMm, leaves, warnPageMultiple: pages % 4 !== 0 };
}

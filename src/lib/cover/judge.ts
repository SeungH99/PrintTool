import { calculateCover, type CoverInput, type CoverResult } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { near, nearSize, SIDE_TOLERANCE_MM, TOLERANCE_MM } from '@/lib/pdf/geometry';
import { round } from '@/lib/utils/number';

/** Sizes read from the first page of a cover PDF, as it is displayed. */
export interface CoverFile {
  pageCount: number;
  page: CoverResult;
  /** Set only when the file marks a trim smaller than its sheet. */
  trim: (CoverResult & { marginMm: number; bleedMarked: boolean }) | null;
}

export type CoverVerdict = 'match' | 'bleed' | 'width' | 'swapped' | 'size';

export interface CoverJudgement {
  verdict: CoverVerdict;
  /** Which size was compared: the trim, or the whole page including bleed. */
  basis: 'trim' | 'page';
  file: CoverResult;
  need: CoverResult;
  /** File width minus needed width. */
  widthDiffMm: number;
  /** Bleed the file has on its shortest side. Meaningful only for the 'bleed' verdict. */
  bleedMm: number;
  /** The space around the trim is wider than the bleed and may hold only crop marks. */
  bleedAssumed: boolean;
}

function judgeAs(
  { basis, file, need }: Pick<CoverJudgement, 'basis' | 'file' | 'need'>,
  enoughBleed: boolean,
  onlyBleedShort: boolean,
): CoverVerdict {
  if (nearSize(file, need)) return enoughBleed ? 'match' : 'bleed';
  if (near(file.heightMm, need.heightMm)) return 'width';
  if (nearSize({ widthMm: file.heightMm, heightMm: file.widthMm }, need)) return 'swapped';
  return basis === 'page' && onlyBleedShort ? 'bleed' : 'size';
}

/** Compares size and bleed only. It cannot tell whether the artwork reaches the bleed. */
export function judgeCover({ page, trim }: CoverFile, input: CoverInput): CoverJudgement {
  const pageNeed = calculateCover(input);
  const trimNeed = calculateCover({ ...input, bleedMm: 0 });

  // A trim box can repeat a view cropped to the bleed. Then the page is what counts.
  if (trim && !nearSize(trim, trimNeed) && nearSize(trim, page) && nearSize(page, pageNeed)) {
    trim = null;
  }

  const compared = trim
    ? { basis: 'trim' as const, file: trim, need: trimNeed }
    : { basis: 'page' as const, file: page, need: pageNeed };
  const extraW = page.widthMm - trimNeed.widthMm;
  const extraH = page.heightMm - trimNeed.heightMm;
  const bleedMm = Math.max(0, trim ? trim.marginMm : Math.min(extraW, extraH) / 2);

  // Without a trim box, an even border narrower than the bleed means the bleed is short.
  const evenBorder =
    near(extraW, extraH) &&
    Math.min(extraW, extraH) >= -TOLERANCE_MM &&
    Math.max(extraW, extraH) / 2 < input.bleedMm;
  const enoughBleed = !trim || bleedMm >= input.bleedMm - SIDE_TOLERANCE_MM;

  return {
    ...compared,
    verdict: judgeAs(compared, enoughBleed, evenBorder),
    widthDiffMm: compared.file.widthMm - compared.need.widthMm,
    bleedMm,
    bleedAssumed: trim !== null && !trim.bleedMarked && bleedMm > input.bleedMm + TOLERANCE_MM,
  };
}

/** How far off the width is, in words. */
export const widthText = (
  { widthDiffMm }: CoverJudgement,
  t: Dictionary['calc']['spine']['check'],
) => (widthDiffMm < 0 ? t.widthNarrow : t.widthWide).replace('{mm}', round(Math.abs(widthDiffMm)));

import { calculateCover, type CoverInput, type CoverResult } from '@/lib/calculations';

/** Sizes read from the first page of a cover PDF, as it is displayed. */
export interface CoverFile {
  pageCount: number;
  page: CoverResult;
  /** Set only when the file marks a trim smaller than its page. */
  trim: (CoverResult & { marginMm: number }) | null;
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
}

export const TOLERANCE_MM = 0.5;
const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE_MM + 1e-6;

/** Compares size and bleed only. It cannot tell whether the artwork reaches the bleed. */
export function judgeCover(cover: CoverFile, input: CoverInput): CoverJudgement {
  const trimNeed = calculateCover({ ...input, bleedMm: 0 });
  const basis = cover.trim ? 'trim' : 'page';
  const file = cover.trim
    ? { widthMm: cover.trim.widthMm, heightMm: cover.trim.heightMm }
    : cover.page;
  const need = cover.trim ? trimNeed : calculateCover(input);

  const extraW = (file.widthMm - trimNeed.widthMm) / 2;
  const extraH = (file.heightMm - trimNeed.heightMm) / 2;
  const bleedMm = Math.max(0, cover.trim ? cover.trim.marginMm : Math.min(extraW, extraH));

  const sameWidth = near(file.widthMm, need.widthMm);
  const sameHeight = near(file.heightMm, need.heightMm);
  // Without a trim box, an even border narrower than the bleed means the bleed is short.
  const evenBorder =
    near(extraW, extraH) && Math.min(extraW, extraH) >= -TOLERANCE_MM && extraW < input.bleedMm;

  let verdict: CoverVerdict;
  if (sameWidth && sameHeight) {
    const enough = !cover.trim || bleedMm >= input.bleedMm || near(bleedMm, input.bleedMm);
    verdict = enough ? 'match' : 'bleed';
  } else if (sameHeight) {
    verdict = 'width';
  } else if (near(file.widthMm, need.heightMm) && near(file.heightMm, need.widthMm)) {
    verdict = 'swapped';
  } else if (!cover.trim && evenBorder) {
    verdict = 'bleed';
  } else {
    verdict = 'size';
  }

  return { verdict, basis, file, need, widthDiffMm: file.widthMm - need.widthMm, bleedMm };
}

import {
  near,
  nearSize,
  quarterTurn,
  SIDE_TOLERANCE_MM,
  TOLERANCE_MM,
  type PageSize,
  type SizeMm,
} from '@/lib/pdf/geometry';

/** What one interior page should measure. */
export interface InteriorTarget {
  trimWmm: number;
  trimHmm: number;
  bleedMm: number;
}

/** Listed first to last in the result. */
const ORDER = ['size', 'swapped', 'spread', 'bleed', 'excess', 'noBleed', 'ok'] as const;
export type PageVerdict = (typeof ORDER)[number];

interface PageJudgement {
  verdict: PageVerdict;
  /** The trim when the file marks one, otherwise the whole page. */
  size: SizeMm;
  /** Bleed the page has. Meaningful only for the 'bleed' and 'excess' verdicts. */
  bleedMm: number;
  /** The space around the trim is wider than the bleed and may hold only crop marks. */
  bleedAssumed: boolean;
}

type Fit = Omit<PageJudgement, 'verdict'> & { verdict: 'ok' | 'noBleed' | 'bleed' | 'excess' };

/** An even border wider than this is taken for another page size, not for bleed. */
const MAX_BLEED_MM = 10;

/** Checks a marked trim. The bound side of a book needs no bleed, so one of left/right may lack it. */
function fitTrim(
  trim: NonNullable<PageSize['trim']>,
  target: InteriorTarget,
  widthTolerance: number,
): Fit | null {
  if (!near(trim.widthMm, target.trimWmm, widthTolerance)) return null;
  if (!near(trim.heightMm, target.trimHmm)) return null;
  const { left, right, top, bottom } = trim.margins;
  const bleedMm = Math.max(0, Math.min(top, bottom, Math.max(left, right)));
  const none = Math.max(left, right, top, bottom) <= SIDE_TOLERANCE_MM;
  const enough = bleedMm >= target.bleedMm - SIDE_TOLERANCE_MM;
  return {
    verdict: enough ? 'ok' : none ? 'noBleed' : 'bleed',
    size: trim,
    bleedMm,
    bleedAssumed: !trim.bleedMarked && bleedMm > target.bleedMm + TOLERANCE_MM,
  };
}

/** Checks a whole page against the book size plus bleed on four sides, or on all but the bound one. */
function fitPage(
  page: SizeMm,
  { trimWmm, trimHmm, bleedMm }: InteriorTarget,
  widthTolerance: number,
): Fit | null {
  const extraW = page.widthMm - trimWmm;
  const extraH = page.heightMm - trimHmm;
  const has = (side: number) =>
    near(extraH, side * 2) &&
    (near(extraW, side * 2, widthTolerance) || near(extraW, side, widthTolerance));
  const fit = (verdict: Fit['verdict'], have: number): Fit => ({
    verdict,
    size: page,
    bleedMm: have,
    bleedAssumed: false,
  });
  if (has(bleedMm)) return fit('ok', bleedMm);
  if (has(0)) return fit('noBleed', 0);
  const have = extraH / 2;
  if (have <= 0 || have > MAX_BLEED_MM || !has(have)) return null;
  return fit(have < bleedMm ? 'bleed' : 'excess', have);
}

function fits(
  { page, trim }: PageSize,
  target: InteriorTarget,
  widthTolerance = TOLERANCE_MM,
): Fit | null {
  if (!trim) return fitPage(page, target, widthTolerance);
  // A trim box can repeat a view cropped to the bleed. Then the page is what counts.
  return (
    fitTrim(trim, target, widthTolerance) ??
    (nearSize(trim, page) ? fitPage(page, target, widthTolerance) : null)
  );
}

const flip = ({ widthMm, heightMm }: SizeMm): SizeMm => ({ widthMm: heightMm, heightMm: widthMm });
const turn = ({ page, trim }: PageSize): PageSize => ({
  page: flip(page),
  trim: trim && { ...trim, ...flip(trim), margins: quarterTurn(trim.margins) },
});

/** Compares size and bleed only. It cannot tell what is printed on the page. */
export function judgePage(size: PageSize, target: InteriorTarget): PageJudgement {
  const single = fits(size, target);
  if (single) return single;
  // Two widths may be off by two tolerances: a pair of A5 pages is 296 mm, an A4 sheet 297 mm.
  const spread = fits(size, { ...target, trimWmm: target.trimWmm * 2 }, TOLERANCE_MM * 2);
  if (spread) return { ...spread, verdict: 'spread' };
  const swapped = fits(turn(size), target);
  if (swapped) return { ...swapped, size: flip(swapped.size), verdict: 'swapped' };
  return { verdict: 'size', size: size.trim ?? size.page, bleedMm: 0, bleedAssumed: false };
}

export interface PageGroup extends PageJudgement {
  /** Page numbers in the file, from 1. */
  pages: number[];
}

export interface InteriorJudgement {
  /** Pages with the same verdict and size, the ones to fix first. */
  groups: PageGroup[];
  /** Pages to fix. A page without bleed is fine when nothing reaches its edge, so it is not one. */
  problems: number;
  /** Two book pages on one PDF page, so the file's page count is not the book's. */
  hasSpreads: boolean;
  /** Only the first or last page has another size, as when the cover is in the same file. */
  coverLikely: boolean;
}

export function judgeInterior(sizes: PageSize[], target: InteriorTarget): InteriorJudgement {
  const groups: PageGroup[] = [];
  sizes.forEach((size, i) => {
    const judged = judgePage(size, target);
    const group = groups.find(
      (g) =>
        g.verdict === judged.verdict &&
        g.bleedAssumed === judged.bleedAssumed &&
        nearSize(g.size, judged.size) &&
        (!['bleed', 'excess'].includes(judged.verdict) || near(g.bleedMm, judged.bleedMm)),
    );
    if (group) group.pages.push(i + 1);
    else groups.push({ ...judged, pages: [i + 1] });
  });
  groups.sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)); // stable by page

  const pagesOf = (...verdicts: PageVerdict[]) =>
    groups.filter((g) => verdicts.includes(g.verdict)).flatMap((g) => g.pages);
  const otherSize = pagesOf('size', 'spread');
  return {
    groups,
    problems: sizes.length - pagesOf('ok', 'noBleed').length,
    hasSpreads: groups.some((g) => g.verdict === 'spread'),
    coverLikely:
      sizes.length > 2 &&
      otherSize.length > 0 &&
      otherSize.every((page) => page === 1 || page === sizes.length),
  };
}

const MAX_RANGES = 12;

/** Ascending page numbers as text, such as "1, 3–5", and how many pages did not fit in it. */
export function pageRanges(pages: number[]): { text: string; rest: number } {
  const ranges: [number, number][] = [];
  for (const page of pages) {
    const last = ranges.at(-1);
    if (last && last[1] === page - 1) last[1] = page;
    else ranges.push([page, page]);
  }
  const shown = ranges.slice(0, MAX_RANGES);
  const count = shown.reduce((sum, [from, to]) => sum + to - from + 1, 0);
  const text = shown
    .map(([from, to]) =>
      from === to ? `${from}` : to === from + 1 ? `${from}, ${to}` : `${from}–${to}`,
    )
    .join(', ');
  return { text, rest: pages.length - count };
}

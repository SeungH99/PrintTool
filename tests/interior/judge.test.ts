import { describe, expect, it } from 'vitest';
import { judgeInterior, judgePage, pageRanges } from '@/lib/interior/judge';
import type { PageSize } from '@/lib/pdf/geometry';

const target = { trimWmm: 148, trimHmm: 210, bleedMm: 3 };
const page = (widthMm: number, heightMm: number): PageSize => ({
  page: { widthMm, heightMm },
  trim: null,
});
const trimmed = (
  widthMm: number,
  heightMm: number,
  [left, right, top, bottom]: number[],
  bleedMarked = true,
): PageSize => ({
  page: { widthMm: widthMm + 20, heightMm: heightMm + 20 },
  trim: { widthMm, heightMm, margins: { left, right, top, bottom }, bleedMarked },
});

describe('judgePage', () => {
  it.each([
    ['bleed on four sides', page(154, 216), 'ok'],
    ['bleed on three sides', page(151, 216), 'ok'],
    ['page at the tolerance', page(154.5, 215.5), 'ok'],
    ['page equal to the book', page(148, 210), 'noBleed'],
    ['1.5 mm of bleed on four sides', page(151, 213), 'bleed'],
    ['1.5 mm of bleed on three sides', page(149.5, 213), 'bleed'],
    ['two pages side by side', page(296, 210), 'spread'],
    ['two pages side by side with bleed', page(302, 216), 'spread'],
    // An A4 sheet is 1 mm wider than two A5 pages.
    ['two A5 pages on an A4 sheet', page(297, 210), 'spread'],
    ['two A5 pages on an A4 sheet with bleed', page(303, 216), 'spread'],
    ['trim box of an A4 sheet', trimmed(297, 210, [3, 3, 3, 3]), 'spread'],
    ['5 mm of bleed on four sides', page(158, 220), 'excess'],
    ['5 mm of bleed on three sides', page(153, 220), 'excess'],
    ['a border too wide for bleed', page(178, 240), 'size'],
    ['page turned sideways', page(210, 148), 'swapped'],
    ['page turned sideways with bleed', page(216, 154), 'swapped'],
    ['page turned sideways with bleed on three sides', page(216, 151), 'swapped'],
    ['another size', page(210, 297), 'size'],
    ['bleed at top and bottom only', page(148, 216), 'size'],
    ['trim box with full bleed', trimmed(148, 210, [3, 3, 3, 3]), 'ok'],
    ['trim box without bleed on the left', trimmed(148, 210, [0, 3, 3, 3]), 'ok'],
    ['trim box without bleed on the right', trimmed(148, 210, [3, 0, 3, 3]), 'ok'],
    ['trim box without bleed at the top', trimmed(148, 210, [3, 3, 0, 3]), 'bleed'],
    ['trim box without bleed left and right', trimmed(148, 210, [0, 0, 3, 3]), 'bleed'],
    ['trim box inside marks without bleed', trimmed(148, 210, [0, 0, 0, 0]), 'noBleed'],
    ['trim box of a spread', trimmed(296, 210, [3, 3, 3, 3]), 'spread'],
    ['trim box of another size', trimmed(150, 210, [3, 3, 3, 3]), 'size'],
  ])('%s', (_name, size, verdict) => {
    expect(judgePage(size, target).verdict).toBe(verdict);
  });

  it('calls bleed nobody asked for excess and says how much there is', () => {
    expect(judgePage(page(154, 216), { ...target, bleedMm: 0 })).toMatchObject({
      verdict: 'excess',
      bleedMm: 3,
    });
  });

  it('accepts a page without bleed when none is needed', () => {
    expect(judgePage(page(148, 210), { ...target, bleedMm: 0 }).verdict).toBe('ok');
  });

  it('reads a trim box that repeats a view cropped to the bleed as the page', () => {
    const cropped = { ...trimmed(154, 216, [5, 5, 5, 5]), page: { widthMm: 154, heightMm: 216 } };
    expect(judgePage(cropped, target).verdict).toBe('ok');
  });

  it('reports the bleed the page has', () => {
    expect(judgePage(page(151, 213), target).bleedMm).toBeCloseTo(1.5);
    expect(judgePage(trimmed(148, 210, [0, 2, 3, 3]), target).bleedMm).toBe(2);
  });

  it('says when the bleed is only assumed from the space around the trim', () => {
    expect(judgePage(trimmed(148, 210, [9, 9, 9, 9], false), target).bleedAssumed).toBe(true);
    expect(judgePage(trimmed(148, 210, [9, 9, 9, 9]), target).bleedAssumed).toBe(false);
  });
});

describe('judgeInterior', () => {
  const repeat = (n: number, size: PageSize) => Array.from({ length: n }, () => size);

  it('puts equal pages into one group', () => {
    const result = judgeInterior(repeat(200, page(154, 216)), target);
    expect(result).toMatchObject({ problems: 0, hasSpreads: false, coverLikely: false });
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]).toMatchObject({ verdict: 'ok', pages: { length: 200 } });
  });

  it('lists the pages that differ first, and suspects a cover at the ends', () => {
    const pages = [page(210, 297), ...repeat(8, page(154, 216)), page(210, 297)];
    const result = judgeInterior(pages, target);
    expect(result.groups.map((g) => [g.verdict, g.pages])).toEqual([
      ['size', [1, 10]],
      ['ok', [2, 3, 4, 5, 6, 7, 8, 9]],
    ]);
    expect(result).toMatchObject({ problems: 2, coverLikely: true });
  });

  it('does not suspect a cover when a page in the middle differs', () => {
    const pages = [page(210, 297), page(154, 216), page(210, 297), page(154, 216)];
    expect(judgeInterior(pages, target).coverLikely).toBe(false);
  });

  it('recognises spreads whose first and last pages are single', () => {
    const pages = [page(148, 210), ...repeat(4, page(296, 210)), page(148, 210)];
    expect(judgeInterior(pages, target)).toMatchObject({
      hasSpreads: true,
      problems: 4,
      coverLikely: false,
    });
  });

  it('does not count a missing bleed as a problem', () => {
    const result = judgeInterior(repeat(4, page(148, 210)), target);
    expect(result.problems).toBe(0);
    expect(result.groups[0].verdict).toBe('noBleed');
  });

  it('keeps sizes within the tolerance together and others apart', () => {
    const pages = [page(100, 100), page(100.3, 100), page(120, 100)];
    expect(judgeInterior(pages, target).groups.map((g) => g.pages)).toEqual([[1, 2], [3]]);
  });
});

describe('pageRanges', () => {
  it.each([
    [[1], '1', 0],
    [[1, 2], '1, 2', 0],
    [[1, 3, 4, 5, 9], '1, 3–5, 9', 0],
  ])('%j', (pages, text, rest) => expect(pageRanges(pages)).toEqual({ text, rest }));

  it('stops after twelve ranges and counts the pages left', () => {
    const odd = Array.from({ length: 20 }, (_, i) => i * 2 + 1);
    expect(pageRanges(odd)).toEqual({ text: odd.slice(0, 12).join(', '), rest: 8 });
  });
});

import { describe, expect, it } from 'vitest';
import { PAPER_STOCKS } from '@/lib/calculations';
import {
  bookRules,
  calculateBook,
  comparePapers,
  fitPages,
  interiorTarget,
} from '@/lib/cover/calculate';
import { DEFAULT_INPUTS } from '@/lib/cover/inputs';

const run = (over = {}) => calculateBook({ ...DEFAULT_INPUTS, ...over });

describe('calculateBook', () => {
  it('returns the spine and the cover of the default book', () => {
    const book = run();
    expect(book).toMatchObject({ ok: true, cover: { size: { heightMm: 216 } } });
    if (book.ok) {
      expect(book.spineMm).toBeCloseTo(11.9);
      expect(book.cover?.size.widthMm).toBeCloseTo(313.9);
    }
  });

  it.each([
    [{ pages: '' }, { ok: false, missing: 'pages' }],
    [{ bleed: '.' }, { ok: false, missing: 'bleed' }],
    [{ pages: '0' }, { ok: false, error: 'positive' }],
    [{ printerSpine: '0' }, { ok: false, error: 'positive' }],
    [{ width: '100001' }, { ok: false, error: 'tooLarge' }],
  ])('explains %j', (over, expected) => expect(run(over)).toEqual(expected));

  it('needs only the fields its binding uses', () => {
    expect(run({ binding: 'saddle', sheetMm: '' })).toMatchObject({ ok: true, spineMm: null });
    expect(run({ binding: 'case', width: '', bleed: '' })).toMatchObject({ ok: true, cover: null });
    expect(run({ printerSpine: '13', pages: '' })).toMatchObject({ ok: true, spineMm: 13 });
  });

  it('uses the printer spine only for perfect binding', () => {
    const rules = (binding: 'perfect' | 'saddle' | 'case') =>
      bookRules({ ...DEFAULT_INPUTS, binding, printerSpine: '13' });
    expect(rules('perfect')).toEqual({
      hasSpine: true,
      hasCover: true,
      hasFlap: true,
      usesPrinterSpine: true,
    });
    expect(rules('case')).toMatchObject({ hasCover: false, usesPrinterSpine: false });
    expect(rules('saddle')).toMatchObject({ hasSpine: false, usesPrinterSpine: false });
  });
});

describe('fitPages', () => {
  const fit = (over = {}) => fitPages({ ...DEFAULT_INPUTS, ...over });

  it('has nothing to add when the pages fit', () => {
    expect(fit()).toMatchObject({ multiple: 4, add: 0, total: 200 });
  });

  it('gives the blank pages, the pages to cut and the spine after adding them', () => {
    const result = fit({ pages: '202' });
    expect(result).toMatchObject({ multiple: 4, add: 2, total: 204, cut: 2, reduced: 200 });
    expect(result?.spineMm).toBeCloseTo(12.128);
    expect(fit({ pages: '202', multiple: '16' })).toMatchObject({ add: 6, total: 208, cut: 10 });
    expect(fit({ pages: '202', multiple: '2' })).toMatchObject({ add: 0 });
  });

  it('always uses 4 for saddle stitch, which has no spine', () => {
    expect(fit({ binding: 'saddle', pages: '18', multiple: '16' })).toMatchObject({
      multiple: 4,
      total: 20,
      spineMm: null,
    });
  });

  it('gives no spine while the printer’s value is in use or the paper is unknown', () => {
    expect(fit({ pages: '202', printerSpine: '13' })).toMatchObject({ add: 2, spineMm: null });
    expect(fit({ pages: '202', sheetMm: '' })).toMatchObject({ add: 2, spineMm: null });
  });

  it.each(['', '0', '100001'])('is empty for "%s" pages', (pages) => {
    expect(fit({ pages })).toBeNull();
  });
});

describe('comparePapers', () => {
  const rows = (over = {}) => comparePapers({ ...DEFAULT_INPUTS, ...over });
  const row = (id: string, over = {}) => rows(over).find((r) => r.id === id);

  it('gives every paper the same result as choosing it', () => {
    expect(rows()).toHaveLength(PAPER_STOCKS.length);
    for (const { id, sheetMm, spineMm } of rows({ binding: 'case' })) {
      const chosen = calculateBook({
        ...DEFAULT_INPUTS,
        binding: 'case',
        paper: id,
        sheetMm: String(sheetMm),
      });
      expect(chosen).toMatchObject({ ok: true, spineMm });
    }
  });

  it('compares with the spine calculated from the paper in use', () => {
    expect(row('art-100')?.diffMm).toBeCloseTo(-3.3);
    expect(row('cream-100')).toMatchObject({ diffMm: 0 });
    expect(row('art-100', { printerSpine: '20' })?.diffMm).toBeCloseTo(-3.3);
    expect(row('cream-100', { paper: 'custom', sheetMm: '0.2' })?.diffMm).toBeCloseTo(-8.6);
  });

  it('works without a usable thickness or cover size, but not without pages or a spine', () => {
    expect(row('art-100', { sheetMm: '' })).toMatchObject({ diffMm: null });
    expect(rows({ width: '' })).toHaveLength(PAPER_STOCKS.length);
    expect(rows({ pages: '' })).toEqual([]);
    expect(rows({ allowance: '' })).toEqual([]);
    expect(rows({ binding: 'saddle' })).toEqual([]);
  });
});

describe('interiorTarget', () => {
  it('needs a usable book size and bleed for every binding', () => {
    const target = (over = {}) => interiorTarget({ ...DEFAULT_INPUTS, ...over });
    expect(target({ binding: 'case' })).toEqual({ trimWmm: 148, trimHmm: 210, bleedMm: 3 });
    expect(target({ pages: '', sheetMm: '' })).not.toBeNull();
    expect(target({ bleed: '' })).toBeNull();
    expect(target({ width: '0' })).toBeNull();
  });
});

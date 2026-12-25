import { describe, expect, it } from 'vitest';
import { bookRules, calculateBook } from '@/lib/cover/calculate';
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

import { describe, it, expect } from 'vitest';
import { calculateSpine } from '@/lib/calculations';

describe('calculateSpine', () => {
  const book = { pages: 200, sheetMm: 0.114, allowanceMm: 0.5 } as const;

  it('counts leaves as half the page count, rounding an odd page up to a full leaf', () => {
    expect(calculateSpine({ ...book, binding: 'perfect' }).leaves).toBe(100);
    expect(calculateSpine({ ...book, pages: 201, binding: 'perfect' }).leaves).toBe(101);
  });

  it('perfect binding = leaves x sheet thickness + cover and glue allowance', () => {
    expect(calculateSpine({ ...book, binding: 'perfect' }).spineMm).toBeCloseTo(11.9, 5);
    expect(calculateSpine({ ...book, sheetMm: 0.081, binding: 'perfect' }).spineMm).toBeCloseTo(8.6, 5);
  });

  it('case binding adds 5 mm for the boards', () => {
    expect(calculateSpine({ ...book, binding: 'case' }).spineMm).toBeCloseTo(16.9, 5);
  });

  it('saddle stitch has no spine panel', () => {
    expect(calculateSpine({ ...book, binding: 'saddle' }).spineMm).toBeNull();
    // No spine panel, so the paper values are not needed.
    expect(calculateSpine({ ...book, sheetMm: 0, binding: 'saddle' }).leaves).toBe(100);
  });

  it('accepts a zero allowance', () => {
    expect(calculateSpine({ ...book, allowanceMm: 0, binding: 'perfect' }).spineMm).toBeCloseTo(11.4, 5);
  });

  it('flags a page count that is not a multiple of 4', () => {
    expect(calculateSpine({ ...book, binding: 'perfect' }).warnPageMultiple).toBe(false);
    expect(calculateSpine({ ...book, pages: 201, binding: 'perfect' }).warnPageMultiple).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import { calculateCover, validateCover, PAPER_STOCKS } from '@/lib/calculations';

const a5 = { trimWmm: 148, trimHmm: 210, spineMm: 11.9, flapMm: 0, bleedMm: 3 } as const;

describe('calculateCover', () => {
  it('lays back, spine and front side by side and adds bleed on every edge', () => {
    const cover = calculateCover(a5);
    expect(cover.widthMm).toBeCloseTo(313.9, 5);
    expect(cover.heightMm).toBeCloseTo(216, 5);
  });

  it('adds a flap on both sides', () => {
    expect(calculateCover({ ...a5, flapMm: 90 }).widthMm).toBeCloseTo(493.9, 5);
  });

  it('accepts a zero-width spine for saddle stitch', () => {
    expect(calculateCover({ ...a5, spineMm: 0 }).widthMm).toBeCloseTo(302, 5);
  });

  it('rejects impossible sizes', () => {
    expect(validateCover({ ...a5, trimWmm: 0 })).toEqual({ ok: false, error: 'positive' });
    expect(validateCover({ ...a5, bleedMm: -1 })).toEqual({ ok: false, error: 'positive' });
    expect(validateCover({ ...a5, flapMm: -1 })).toEqual({ ok: false, error: 'positive' });
    expect(validateCover({ ...a5, trimWmm: 1e6 })).toEqual({ ok: false, error: 'tooLarge' });
    expect(() => calculateCover({ ...a5, trimWmm: 0 })).toThrow();
  });
});

describe('PAPER_STOCKS', () => {
  it('holds the 23 published values under unique ids', () => {
    expect(PAPER_STOCKS).toHaveLength(23);
    expect(new Set(PAPER_STOCKS.map((stock) => stock.id)).size).toBe(23);
  });

  it.each([
    ['cream-100', 0.114],
    ['art-100', 0.081],
    ['snow-250', 0.253],
    ['rendezvous-105', 0.143],
  ])('keeps %s at %f mm per sheet', (id, sheetMm) => {
    expect(PAPER_STOCKS.find((stock) => stock.id === id)?.sheetMm).toBe(sheetMm);
  });
});

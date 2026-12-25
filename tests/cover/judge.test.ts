import { describe, expect, it } from 'vitest';
import { judgeCover, type CoverFile } from '@/lib/cover/judge';

// Needs 313.9 x 216 with bleed, 307.9 x 210 trimmed.
const input = { trimWmm: 148, trimHmm: 210, spineMm: 11.9, flapMm: 0, bleedMm: 3 };
const page = (widthMm: number, heightMm: number): CoverFile => ({
  pageCount: 1,
  page: { widthMm, heightMm },
  trim: null,
});
const trimmed = (
  widthMm: number,
  heightMm: number,
  marginMm: number,
  bleedMarked = true,
): CoverFile => ({
  ...page(widthMm + 20, heightMm + 20),
  trim: { widthMm, heightMm, marginMm, bleedMarked },
});

describe('judgeCover', () => {
  it.each([
    ['exact page', page(313.9, 216), 'match'],
    ['page at the tolerance', page(314.4, 215.5), 'match'],
    ['page past the tolerance', page(314.5, 216), 'width'],
    ['page without bleed', page(307.9, 210), 'bleed'],
    ['page turned sideways', page(216, 313.9), 'swapped'],
    ['page without bleed and a spine 1 mm too wide', page(308.9, 210), 'size'],
    ['page without bleed and a spine 1 mm too narrow', page(306.9, 210), 'size'],
    ['page with 2.5 mm of bleed', page(312.9, 215), 'bleed'],
    ['trim box with 2.5 mm of bleed', trimmed(307.9, 210, 2.5), 'bleed'],
    ['wrong height', page(313.9, 220), 'size'],
    ['trim box with enough bleed', trimmed(307.9, 210, 3), 'match'],
    ['trim box with more bleed', trimmed(307.9, 210, 10), 'match'],
    ['trim box with short bleed', trimmed(307.9, 210, 1), 'bleed'],
    ['trim box for another spine', trimmed(309.9, 210, 3), 'width'],
    ['trim box turned sideways', trimmed(210, 307.9, 3), 'swapped'],
  ])('%s', (_name, file, verdict) => {
    expect(judgeCover(file, input).verdict).toBe(verdict);
  });

  it('compares a trim box with the trim size and a page with the bleed size', () => {
    expect(judgeCover(trimmed(309.9, 210, 3), input)).toMatchObject({
      basis: 'trim',
      need: { widthMm: 307.9, heightMm: 210 },
    });
    expect(judgeCover(page(313.9, 216), input)).toMatchObject({
      basis: 'page',
      need: { widthMm: 313.9, heightMm: 216 },
    });
  });

  it('reports how far the width is off, with its direction', () => {
    expect(judgeCover(page(311.9, 216), input).widthDiffMm).toBeCloseTo(-2);
    expect(judgeCover(trimmed(309.9, 210, 3), input).widthDiffMm).toBeCloseTo(2);
  });

  it('reports the bleed the file has', () => {
    expect(judgeCover(page(307.9, 210), input).bleedMm).toBeCloseTo(0);
    expect(judgeCover(page(310.9, 213), input).bleedMm).toBeCloseTo(1.5);
    expect(judgeCover(trimmed(307.9, 210, 1), input).bleedMm).toBe(1);
  });

  it('says when the bleed is only assumed from the space around the trim', () => {
    expect(judgeCover(trimmed(307.9, 210, 10, false), input).bleedAssumed).toBe(true);
    expect(judgeCover(trimmed(307.9, 210, 10), input).bleedAssumed).toBe(false);
    expect(judgeCover(trimmed(307.9, 210, 3, false), input).bleedAssumed).toBe(false);
  });

  it('matches a page with no bleed when none is needed', () => {
    expect(judgeCover(page(307.9, 210), { ...input, bleedMm: 0 }).verdict).toBe('match');
  });
});

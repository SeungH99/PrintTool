import { describe, expect, it } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import { judgePage } from '@/lib/interior/judge';
import { readInteriorFile } from '@/lib/interior/read-file';

const mm = (n: number) => n * MM_TO_PT;
const target = { trimWmm: 148, trimHmm: 210, bleedMm: 3 };

describe('readInteriorFile', () => {
  it('reads the size of every page', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([mm(148), mm(210)]);
    doc.addPage([mm(210), mm(148)]).setRotation(degrees(90));
    doc.addPage([mm(210), mm(297)]);
    const pages = await readInteriorFile(await doc.save());
    expect(pages.map(({ page }) => [page.widthMm, page.heightMm].map(Math.round))).toEqual([
      [148, 210],
      [148, 210],
      [210, 297],
    ]);
  });

  // The page is drawn so that, once turned, the trim is upright and only one side lacks bleed.
  it.each([
    [0, 'left'],
    [90, 'bottom'],
    [180, 'right'],
    [270, 'top'],
    [-90, 'top'],
  ] as const)('turned by %i, names the sides as they are seen', async (angle, bare) => {
    const sideways = angle % 180 !== 0;
    const [w, h] = sideways ? [210, 148] : [148, 210];
    const bleed = { left: 3, right: 3, top: 3, bottom: 3, [bare]: 0 };
    const doc = await PDFDocument.create();
    const page = doc.addPage([mm(w + bleed.left + bleed.right), mm(h + bleed.top + bleed.bottom)]);
    page.setTrimBox(mm(bleed.left), mm(bleed.bottom), mm(w), mm(h));
    page.setRotation(degrees(angle));
    const [read] = await readInteriorFile(await doc.save());
    expect(read.trim?.margins.left).toBeCloseTo(0);
    expect(read.trim?.margins.right).toBeCloseTo(3);
    expect(read.trim?.margins.top).toBeCloseTo(3);
    expect(judgePage(read, target).verdict).toBe('ok');
  });

  it.each([
    ['repeats the sheet', 0, false],
    ['marks a part of the sheet', 7, true],
  ])('trusts a bleed box only when it says something: it %s', async (_name, inset, marked) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([mm(168), mm(230)]);
    page.setTrimBox(mm(10), mm(10), mm(148), mm(210));
    page.setBleedBox(mm(inset), mm(inset), mm(168 - inset * 2), mm(230 - inset * 2));
    const [read] = await readInteriorFile(await doc.save());
    expect(read.trim?.bleedMarked).toBe(marked);
    expect(read.trim?.margins.left).toBeCloseTo(10 - inset);
  });

  it('rejects a file that is not a PDF', async () => {
    await expect(readInteriorFile(new Uint8Array([1, 2, 3]))).rejects.toThrow();
  });
});

// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFNumber, degrees } from 'pdf-lib';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import { judgeCover } from '@/lib/cover/judge';
import { readCoverFile } from '@/lib/cover/read-file';
import { buildCoverTemplate, templateFileName } from '@/lib/cover/template';

const input = { trimWmm: 148, trimHmm: 210, spineMm: 11.9, flapMm: 0, bleedMm: 3 };
const check = async (bytes: Uint8Array, need = input) =>
  judgeCover(await readCoverFile(bytes), need);

async function makePdf(wMm: number, hMm: number, edit?: (doc: PDFDocument) => void) {
  const doc = await PDFDocument.create();
  doc.addPage([wMm * MM_TO_PT, hMm * MM_TO_PT]);
  edit?.(doc);
  return doc.save();
}

describe('buildCoverTemplate', () => {
  it.each([
    ['a plain cover', input],
    ['flaps', { ...input, flapMm: 90 }],
    ['no spine', { ...input, spineMm: 0 }],
    ['a thin spine', { ...input, spineMm: 1.2 }],
    ['no bleed', { ...input, bleedMm: 0 }],
    ['a tiny cover', { ...input, trimWmm: 5, trimHmm: 5 }],
  ])('makes one full-size page that passes the check: %s', async (_name, cover) => {
    const bytes = await buildCoverTemplate(cover);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect((await check(bytes, cover)).verdict).toBe('match');
  });

  it('sets the page, bleed and trim boxes', async () => {
    const page = (await PDFDocument.load(await buildCoverTemplate(input))).getPage(0);
    expect(page.getMediaBox().width / MM_TO_PT).toBeCloseTo(313.9, 3);
    expect(page.getBleedBox()).toEqual(page.getMediaBox());
    expect(page.getTrimBox().x / MM_TO_PT).toBeCloseTo(3, 3);
    expect(page.getTrimBox().width / MM_TO_PT).toBeCloseTo(307.9, 3);
  });

  it('fails the check by the exact difference once the spine changes', async () => {
    const result = await check(await buildCoverTemplate(input), { ...input, spineMm: 13.4 });
    expect(result.verdict).toBe('width');
    expect(result.widthDiffMm).toBeCloseTo(-1.5, 3);
  });

  it('refuses a side longer than a PDF page can be', async () => {
    await expect(buildCoverTemplate({ ...input, trimHmm: 5080 })).rejects.toThrow(RangeError);
  });

  it('allows exactly the longest page', async () => {
    await expect(
      buildCoverTemplate({ ...input, trimHmm: 5080, bleedMm: 0 }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it('names the file after the size shown on screen', () => {
    expect(templateFileName(input)).toBe('cover-template-313.9x216.0mm.pdf');
  });
});

describe('readCoverFile', () => {
  it('applies the page rotation', async () => {
    const bytes = await makePdf(216, 313.9, (doc) => doc.getPage(0).setRotation(degrees(90)));
    expect((await check(bytes)).verdict).toBe('match');
  });

  it('applies UserUnit', async () => {
    const bytes = await makePdf(313.9 / 2, 108, (doc) =>
      doc.getPage(0).node.set(PDFName.of('UserUnit'), PDFNumber.of(2)),
    );
    expect((await check(bytes)).verdict).toBe('match');
  });

  it('reads the trim size and the bleed of a file with crop marks', async () => {
    const marks = (bleedMm: number) =>
      makePdf(327.9, 230, (doc) => {
        const at = (v: number) => v * MM_TO_PT;
        const page = doc.getPage(0);
        page.setTrimBox(at(10), at(10), at(307.9), at(210));
        page.setBleedBox(
          at(10 - bleedMm),
          at(10 - bleedMm),
          at(307.9 + 2 * bleedMm),
          at(210 + 2 * bleedMm),
        );
      });
    expect((await check(await marks(3))).verdict).toBe('match');
    // The white space around the marks is not bleed.
    expect(await check(await marks(0))).toMatchObject({ verdict: 'bleed', basis: 'trim' });
  });

  it('ignores a trim box that only repeats the page', async () => {
    const bytes = await makePdf(313.9, 216, (doc) => {
      const page = doc.getPage(0);
      page.setTrimBox(0, 0, page.getWidth(), page.getHeight());
    });
    expect(await check(bytes)).toMatchObject({ verdict: 'match', basis: 'page' });
  });

  it('keeps the trim when the view is cropped to it', async () => {
    const bytes = await makePdf(313.9, 216, (doc) => {
      const at = (v: number) => v * MM_TO_PT;
      const page = doc.getPage(0);
      page.setTrimBox(at(3), at(3), at(307.9), at(210));
      page.setCropBox(at(3), at(3), at(307.9), at(210));
    });
    expect(await check(bytes)).toMatchObject({ verdict: 'match', basis: 'trim' });
  });

  it('accepts a page cropped to its bleed whose trim box repeats the crop', async () => {
    const bytes = await makePdf(333.9, 236, (doc) => {
      const at = (v: number) => v * MM_TO_PT;
      const page = doc.getPage(0);
      page.setTrimBox(at(10), at(10), at(313.9), at(216));
      page.setCropBox(at(10), at(10), at(313.9), at(216));
    });
    expect(await check(bytes)).toMatchObject({ verdict: 'match', basis: 'page' });
  });

  it('ignores a trim box that differs from the page only by rounding', async () => {
    const bytes = await makePdf(314.2, 216.3, (doc) =>
      doc.getPage(0).setTrimBox(0, 0, 313.9 * MM_TO_PT, 216 * MM_TO_PT),
    );
    expect(await check(bytes)).toMatchObject({ verdict: 'match', basis: 'page' });
  });

  it('reads the first page and reports how many there are', async () => {
    const bytes = await makePdf(313.9, 216, (doc) => doc.addPage([100, 100]));
    const file = await readCoverFile(bytes);
    expect(file.pageCount).toBe(2);
    expect(judgeCover(file, input).verdict).toBe('match');
  });

  it('rejects bytes that are not a PDF', async () => {
    await expect(readCoverFile(new Uint8Array([1, 2, 3]))).rejects.toThrow();
  });
});

import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import type { CoverFile } from './judge';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Edges {
  left: number;
  bottom: number;
  right: number;
  top: number;
}

// A box may list its corners in any order.
const edges = ({ x, y, width, height }: Box): Edges => ({
  left: Math.min(x, x + width),
  bottom: Math.min(y, y + height),
  right: Math.max(x, x + width),
  top: Math.max(y, y + height),
});

/** Smallest distance from the inner box out to the outer box. */
const margin = (inner: Edges, outer: Edges) =>
  Math.min(
    inner.left - outer.left,
    inner.bottom - outer.bottom,
    outer.right - inner.right,
    outer.top - inner.top,
  );

/** Reads the page and trim size of the first page. Throws when the PDF cannot be opened. */
export async function readCoverFile(bytes: Uint8Array): Promise<CoverFile> {
  const doc = await PDFDocument.load(bytes);
  const pageCount = doc.getPageCount();
  if (pageCount === 0) throw new Error('PDF has no pages');
  const page = doc.getPage(0);

  const unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
  const toMm = (pt: number) => (pt * unit) / MM_TO_PT;
  const turned = page.getRotation().angle % 180 !== 0;
  const size = ({ left, bottom, right, top }: Edges) => {
    const [w, h] = [toMm(right - left), toMm(top - bottom)];
    return turned ? { widthMm: h, heightMm: w } : { widthMm: w, heightMm: h };
  };

  const media = edges(page.getMediaBox());
  const visible = edges(page.getCropBox());
  const trimBox = edges(page.getTrimBox());
  const trim = size(trimBox);
  const pageSize = size(visible);

  // Many programs write a trim box equal to the page even when the page includes bleed,
  // so it says nothing about where the cut is.
  const repeatsPage = [visible, media].some((box) => {
    const outer = size(box);
    return (
      Math.abs(outer.widthMm - trim.widthMm) < 0.1 && Math.abs(outer.heightMm - trim.heightMm) < 0.1
    );
  });
  const marked = page.node.TrimBox() !== undefined && !repeatsPage;

  // Paper around crop marks is not bleed, so an explicit bleed box sets the limit.
  const limit = page.node.BleedBox() ? edges(page.getBleedBox()) : media;
  const marginMm = toMm(Math.min(margin(trimBox, limit), margin(trimBox, media)));

  return { pageCount, page: pageSize, trim: marked ? { ...trim, marginMm } : null };
}

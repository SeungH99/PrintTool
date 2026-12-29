import { PDFName, PDFNumber, type PDFPage } from 'pdf-lib';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import { nearSize, quarterTurn, type Edges, type PageSize, type SizeMm } from './geometry';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// A box may list its corners in any order.
const edges = ({ x, y, width, height }: Box): Edges => ({
  left: Math.min(x, x + width),
  bottom: Math.min(y, y + height),
  right: Math.max(x, x + width),
  top: Math.max(y, y + height),
});

/** Distance from each side of the inner box out to the outer box. */
const between = (inner: Edges, outer: Edges): Edges => ({
  left: inner.left - outer.left,
  bottom: inner.bottom - outer.bottom,
  right: outer.right - inner.right,
  top: outer.top - inner.top,
});

const eachSide = (value: (side: keyof Edges) => number): Edges => ({
  left: value('left'),
  bottom: value('bottom'),
  right: value('right'),
  top: value('top'),
});

export function readPageSize(page: PDFPage): PageSize {
  const unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
  const toMm = (pt: number) => (pt * unit) / MM_TO_PT;
  const turns = (((page.getRotation().angle / 90) % 4) + 4) % 4;
  const size = ({ left, bottom, right, top }: Edges): SizeMm => {
    const [w, h] = [toMm(right - left), toMm(top - bottom)];
    return turns % 2 ? { widthMm: h, heightMm: w } : { widthMm: w, heightMm: h };
  };

  const media = edges(page.getMediaBox());
  const trimBox = edges(page.getTrimBox());
  const trim = size(trimBox);
  const pageSize = size(edges(page.getCropBox()));

  // Many programs write a trim box equal to the sheet even when the sheet includes bleed,
  // so it says nothing about where the cut is. A sheet rounded to whole points counts too.
  if (page.node.TrimBox() === undefined || nearSize(trim, size(media)))
    return { page: pageSize, trim: null };

  // Paper around crop marks is not bleed, so an explicit bleed box sets the limit.
  // One that repeats the sheet says nothing, just as such a trim box does.
  const bleedBox = edges(page.getBleedBox());
  const bleedMarked = page.node.BleedBox() !== undefined && !nearSize(size(bleedBox), size(media));
  const toSheet = between(trimBox, media);
  const toBleed = bleedMarked ? between(trimBox, bleedBox) : toSheet;
  let margins = eachSide((side) => toMm(Math.min(toSheet[side], toBleed[side])));
  for (let i = 0; i < turns; i++) margins = quarterTurn(margins);
  return { page: pageSize, trim: { ...trim, margins, bleedMarked } };
}

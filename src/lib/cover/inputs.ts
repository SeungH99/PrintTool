import { PAPER_STOCKS, type PaperStock, type SpineInput } from '@/lib/calculations';

/** The spine calculator's fields as typed, so a half-written number survives a render. */
export interface BookInputs {
  binding: SpineInput['binding'];
  pages: string;
  /** A PAPER_STOCKS id, or 'custom'. */
  paper: string;
  sheetMm: string;
  allowance: string;
  /** A BOOK_SIZES key, or 'custom'. */
  size: string;
  width: string;
  height: string;
  printerSpine: string;
  flap: string;
  bleed: string;
  /** The page count must be a multiple of this: one of PAGE_MULTIPLES. */
  multiple: string;
}

/** Pages per folded or cut sheet that printers ask for. */
export const PAGE_MULTIPLES: readonly string[] = ['2', '4', '8', '16'];

/** Any string to a binding; an unknown one becomes the default. */
export function asBinding(value: string): BookInputs['binding'] {
  return value === 'saddle' || value === 'case' ? value : 'perfect';
}

export const BOOK_SIZES: Record<string, readonly [number, number]> = {
  A5: [148, 210],
  B5: [182, 257],
  A4: [210, 297],
};

/** How a paper is named on the page and to the printer, e.g. "Matte coated 150g". */
export const stockName = ({ kind, gsm }: PaperStock, names: Record<PaperStock['kind'], string>) =>
  `${names[kind]} ${gsm}g`;

/** The fields that choosing a paper fills in; none for a custom paper. */
export function paperFields(id: string): Partial<BookInputs> {
  const stock = PAPER_STOCKS.find((s) => s.id === id);
  return stock ? { sheetMm: String(stock.sheetMm) } : {};
}

/** The fields that choosing a book size fills in; none for a custom size. */
export function sizeFields(id: string): Partial<BookInputs> {
  if (!Object.hasOwn(BOOK_SIZES, id)) return {};
  const [width, height] = BOOK_SIZES[id];
  return { width: String(width), height: String(height) };
}

export const DEFAULT_INPUTS: BookInputs = {
  binding: 'perfect',
  pages: '200',
  paper: 'cream-100',
  sheetMm: '0.114',
  allowance: '0.5',
  size: 'A5',
  width: '148',
  height: '210',
  printerSpine: '',
  flap: '0',
  bleed: '3',
  multiple: '4',
};

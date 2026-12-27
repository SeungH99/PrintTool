import { PDFDocument } from 'pdf-lib';
import { readPageSize } from '@/lib/pdf/page-size';
import type { CoverFile } from './judge';

/** Reads the page and trim size of the first page. Throws when the PDF cannot be opened. */
export async function readCoverFile(bytes: Uint8Array): Promise<CoverFile> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pageCount = doc.getPageCount();
  if (pageCount === 0) throw new Error('PDF has no pages');
  const { page, trim } = readPageSize(doc.getPage(0));
  if (!trim) return { pageCount, page, trim };
  const { margins, ...rest } = trim;
  return { pageCount, page, trim: { ...rest, marginMm: Math.min(...Object.values(margins)) } };
}

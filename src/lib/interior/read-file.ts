import { PDFDocument } from 'pdf-lib';
import type { PageSize } from '@/lib/pdf/geometry';
import { readPageSize } from '@/lib/pdf/page-size';

/** Reads the size of every page. Throws when the PDF cannot be opened. */
export async function readInteriorFile(bytes: Uint8Array): Promise<PageSize[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (doc.getPageCount() === 0) throw new Error('PDF has no pages');
  return doc.getPages().map(readPageSize);
}

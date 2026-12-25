import { PDFDocument, StandardFonts, cmyk, degrees, type PDFFont } from 'pdf-lib';
import { calculateCover, type CoverInput } from '@/lib/calculations';
import { MM_TO_PT } from '@/lib/convert/page-geometry';
import { round } from '@/lib/utils/number';

/** Longest page side a PDF viewer has to accept: 14,400 pt. */
const MAX_SIDE_PT = 14_400;
const MIN_FONT_PT = 5;
const TRIM_COLOR = cmyk(0, 1, 0, 0);
const FOLD_COLOR = cmyk(1, 0, 0, 0);
const TEXT_COLOR = cmyk(0, 0, 0, 0.7);

export function templateFileName(input: CoverInput): string {
  const { widthMm, heightMm } = calculateCover(input);
  return `cover-template-${round(widthMm)}x${round(heightMm)}mm.pdf`;
}

/** Largest size up to `max` at which the text fits the box, or null when it would be unreadable. */
function fitFont(font: PDFFont, text: string, width: number, height: number, max: number) {
  const size = Math.min(max, width / font.widthOfTextAtSize(text, 1), height);
  return size >= MIN_FONT_PT ? size : null;
}

/**
 * One full-size page with the trim, the folds and the name of each panel. Labels are English
 * because the built-in PDF fonts have no Hangul and embedding one would add megabytes.
 * Throws a RangeError when a side is longer than a PDF page can be.
 */
export async function buildCoverTemplate(input: CoverInput): Promise<Uint8Array> {
  const size = calculateCover(input);
  const pageW = size.widthMm * MM_TO_PT;
  const pageH = size.heightMm * MM_TO_PT;
  if (Math.max(pageW, pageH) > MAX_SIDE_PT + 1e-6) throw new RangeError('page too large');

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([pageW, pageH]);
  const bleed = input.bleedMm * MM_TO_PT;
  const trimW = pageW - 2 * bleed;
  const trimH = pageH - 2 * bleed;
  page.setBleedBox(0, 0, pageW, pageH);
  page.setTrimBox(bleed, bleed, trimW, trimH);

  page.drawRectangle({
    x: bleed,
    y: bleed,
    width: trimW,
    height: trimH,
    borderColor: TRIM_COLOR,
    borderWidth: 0.5,
  });

  const centerText = (text: string, x: number, width: number, y: number, max: number) => {
    const fontSize = fitFont(font, text, width * 0.85, trimH * 0.08, max);
    if (!fontSize) return;
    const textW = font.widthOfTextAtSize(text, fontSize);
    page.drawText(text, {
      x: x + (width - textW) / 2,
      y: bleed + trimH * y,
      size: fontSize,
      font,
      color: TEXT_COLOR,
    });
  };

  const panels = [
    { name: 'FLAP', mm: input.flapMm },
    { name: 'BACK', mm: input.trimWmm },
    { name: 'SPINE', mm: input.spineMm },
    { name: 'FRONT', mm: input.trimWmm },
    { name: 'FLAP', mm: input.flapMm },
  ].filter(({ mm }) => mm > 0);

  let x = bleed;
  panels.forEach(({ name, mm }, i) => {
    const width = mm * MM_TO_PT;
    if (i > 0) {
      page.drawLine({
        start: { x, y: bleed },
        end: { x, y: bleed + trimH },
        thickness: 0.5,
        color: FOLD_COLOR,
        dashArray: [6, 4],
      });
    }

    const label = `${name} ${round(mm)} mm`;
    if (name === 'SPINE') {
      // Runs down the spine, so its height is limited by the spine width.
      const fontSize = fitFont(font, label, trimH * 0.8, width * 0.6, 12);
      if (fontSize) {
        page.drawText(label, {
          x: x + width / 2 - fontSize * 0.35,
          y: bleed + (trimH + font.widthOfTextAtSize(label, fontSize)) / 2,
          size: fontSize,
          font,
          color: TEXT_COLOR,
          rotate: degrees(-90),
        });
      }
    } else {
      centerText(label, x, width, 0.5, 18);
    }
    if (name === 'BACK' || name === 'FRONT') {
      centerText('TEMPLATE - REMOVE BEFORE PRINTING', x, width, 0.75, 36);
      centerText(
        `TRIM ${round(trimW / MM_TO_PT)} x ${round(trimH / MM_TO_PT)} mm, BLEED ${round(input.bleedMm)} mm`,
        x,
        width,
        0.25,
        10,
      );
    }
    x += width;
  });

  return doc.save();
}

import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/dictionaries/en';
import { ko } from '@/i18n/dictionaries/ko';
import { DEFAULT_INPUTS } from '@/lib/cover/inputs';
import { buildInquiry } from '@/lib/cover/inquiry';

const t = ko.calc.spine;
const write = (over = {}, spineMm: number | null = 11.9, dict = t) =>
  buildInquiry({ ...DEFAULT_INPUTS, ...over }, spineMm, dict);

describe('buildInquiry', () => {
  it('describes a perfect-bound book and asks the five questions', () => {
    const text = write();
    expect(text).toContain('148 × 210 mm');
    expect(text).toContain('200쪽');
    expect(text).toContain('무선제본');
    expect(text).toContain('미색모조지 100g');
    expect(text).toContain('제가 계산한 예상값은 11.9 mm');
    expect(text).toMatch(
      /1\. .*책등[\s\S]*2\. .*도련[\s\S]*3\. .*날개[\s\S]*4\. .*배수.*200쪽[\s\S]*5\. .*형식/,
    );
  });

  it('asks the printer to confirm a spine they gave', () => {
    const text = write({ printerSpine: '12.25', pages: '' });
    expect(text).toContain('12.25 mm');
    expect(text).not.toContain('예상값');
    expect(text).not.toContain(`- ${t.pages}`);
  });

  it('leaves paper, spine and flaps out of a saddle-stitched book', () => {
    const text = write({ binding: 'saddle', printerSpine: '13', flap: '90' }, null);
    expect(text).not.toMatch(/책등|날개|미색모조지/);
    expect(text).toMatch(/1\. .*도련[\s\S]*2\. .*형식/);
    expect(text).not.toContain('배수');
  });

  it('asks for the full cover size of a case-bound book', () => {
    const text = write({ binding: 'case', printerSpine: '13' }, 16.9);
    expect(text).toContain('148 × 210 mm');
    expect(text).toContain('16.9 mm');
    expect(text).toContain('홈');
  });

  it('leaves out what case binding does not need and nobody entered', () => {
    const text = write({ binding: 'case', height: '' }, 16.9);
    expect(text).toContain('____ × ____ mm');
    expect(text).not.toContain('148');
  });

  it('asks about the page multiple without a page count when none is known', () => {
    const text = write({ printerSpine: '13', pages: '' });
    expect(text).toContain(t.inquiry.askMultiple);
    expect(text).not.toMatch(/지금은 [^\n]*쪽/);
  });

  it('gives the thickness of a custom paper and the flap width', () => {
    const text = write({ paper: 'custom', sheetMm: '0.2', flap: '90' });
    expect(text).toContain('0.2 mm');
    expect(text).toContain('90 mm');
  });

  it.each([ko.calc.spine, en.calc.spine])('fills every placeholder', (dict) => {
    for (const binding of ['perfect', 'saddle', 'case']) {
      for (const printerSpine of ['', '13']) {
        const text = write(
          { binding, printerSpine, flap: '80' },
          binding === 'saddle' ? null : 12,
          dict,
        );
        expect(text).not.toMatch(/[{}]|undefined|NaN/);
      }
    }
  });
});

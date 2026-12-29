import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUTS } from '@/lib/cover/inputs';
import { decodeInputs, encodeInputs } from '@/lib/cover/link';

describe('cover link', () => {
  it('round-trips every input', () => {
    const inputs = {
      binding: 'case',
      pages: '320',
      paper: 'custom',
      sheetMm: '0.1255',
      allowance: '0.7',
      size: 'custom',
      width: '152.5',
      height: '225',
      printerSpine: '21.3',
      flap: '95',
      bleed: '5',
      multiple: '16',
    } as const;
    expect(decodeInputs(`#${encodeInputs(inputs)}`)).toEqual(inputs);
  });

  it('round-trips the defaults, which leave the printer spine empty', () => {
    expect(decodeInputs(`#${encodeInputs(DEFAULT_INPUTS)}`)).toEqual(DEFAULT_INPUTS);
  });

  it.each(['', '#', '#main', '#pages=300', '#book=2&pages=300'])(
    'leaves "%s" alone because it is not a link of ours',
    (hash) => expect(decodeInputs(hash)).toBeNull(),
  );

  it('falls back to the default for each value it cannot use', () => {
    const hash =
      '#book=1&binding=spiral&paper=gold-999&size=B99&pages=-5&bleed=abc&flap=1e9&width=<script>&multiple=3';
    expect(decodeInputs(hash)).toEqual(DEFAULT_INPUTS);
  });

  it('keeps an empty field empty instead of sending a value nobody entered', () => {
    const sent = encodeInputs({ ...DEFAULT_INPUTS, pages: '', bleed: '.', flap: '90.5.' });
    expect(decodeInputs(sent)).toEqual({ ...DEFAULT_INPUTS, pages: '', bleed: '', flap: '90.5' });
  });

  it('ignores inherited object keys used as a choice', () => {
    expect(decodeInputs('#book=1&size=constructor&binding=toString')).toEqual(DEFAULT_INPUTS);
  });

  it('keeps the numbers sent when they differ from the preset they name', () => {
    expect(decodeInputs('#book=1&paper=cream-100&sheetMm=0.12&size=A5&width=150')).toMatchObject({
      paper: 'custom',
      sheetMm: '0.12',
      size: 'custom',
      width: '150',
      height: '210',
    });
  });

  it('fills in the preset numbers when only the choice was sent', () => {
    expect(decodeInputs('#book=1&paper=art-100&size=A4')).toMatchObject({
      paper: 'art-100',
      sheetMm: '0.081',
      size: 'A4',
      width: '210',
      height: '297',
    });
  });
});

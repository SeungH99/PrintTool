import {
  asBinding,
  DEFAULT_INPUTS,
  PAGE_MULTIPLES,
  paperFields,
  sizeFields,
  type BookInputs,
} from './inputs';

// Marks a hash as ours, so in-page anchors are left alone. Raise it if a field changes meaning.
const VERSION_KEY = 'book';
const VERSION = '1';

const NUMBERS = [
  'pages',
  'sheetMm',
  'allowance',
  'width',
  'height',
  'printerSpine',
  'flap',
  'bleed',
] as const;
const isNumber = (value: string) => value.length <= 20 && /^(\d+\.?\d*|\.\d+)$/.test(value);

/** The inputs as a URL hash without the leading "#". A field without a number is sent empty. */
export function encodeInputs(inputs: BookInputs): string {
  const params = new URLSearchParams({ [VERSION_KEY]: VERSION, ...inputs });
  for (const key of NUMBERS) {
    const value = parseFloat(inputs[key]); // reads "90.5." as the calculator does
    params.set(key, Number.isNaN(value) ? '' : String(value));
  }
  return params.toString();
}

/** Inputs from a shared link, or null when the hash is not one. Unusable values become defaults. */
export function decodeInputs(hash: string): BookInputs | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get(VERSION_KEY) !== VERSION) return null;

  const inputs = { ...DEFAULT_INPUTS };
  inputs.binding = asBinding(params.get('binding') ?? '');

  const multiple = params.get('multiple') ?? '';
  if (PAGE_MULTIPLES.includes(multiple)) inputs.multiple = multiple;

  const paper = params.get('paper') ?? '';
  const paperPreset = paperFields(paper);
  if (paper === 'custom' || paperPreset.sheetMm) Object.assign(inputs, { paper }, paperPreset);

  const size = params.get('size') ?? '';
  const sizePreset = sizeFields(size);
  if (size === 'custom' || sizePreset.width) Object.assign(inputs, { size }, sizePreset);

  for (const key of NUMBERS) {
    const value = params.get(key);
    if (value !== null && (value === '' || isNumber(value))) inputs[key] = value;
  }

  // The numbers decide the result. If they no longer fit the named preset, keep them as custom.
  const fits = (preset: Partial<BookInputs>) =>
    Object.entries(preset).every(
      ([key, value]) => Number(inputs[key as keyof BookInputs]) === Number(value),
    );
  if (!fits(paperFields(inputs.paper))) inputs.paper = 'custom';
  if (!fits(sizeFields(inputs.size))) inputs.size = 'custom';

  return inputs;
}

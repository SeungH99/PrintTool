import { DEFAULT_INPUTS, paperFields, sizeFields, type BookInputs } from './inputs';

// Marks a hash as ours, so in-page anchors are left alone. Raise it if a field changes meaning.
const VERSION_KEY = 'book';
const VERSION = '1';

const BINDINGS: readonly string[] = ['perfect', 'saddle', 'case'];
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

/** The inputs as a URL hash without the leading "#". */
export function encodeInputs(inputs: BookInputs): string {
  return new URLSearchParams({ [VERSION_KEY]: VERSION, ...inputs }).toString();
}

/** Inputs from a shared link, or null when the hash is not one. Unusable values become defaults. */
export function decodeInputs(hash: string): BookInputs | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get(VERSION_KEY) !== VERSION) return null;

  const inputs = { ...DEFAULT_INPUTS };
  const binding = params.get('binding') ?? '';
  if (BINDINGS.includes(binding)) inputs.binding = binding as BookInputs['binding'];

  const paper = params.get('paper') ?? '';
  const paperPreset = paperFields(paper);
  if (paper === 'custom' || paperPreset.sheetMm) Object.assign(inputs, { paper }, paperPreset);

  const size = params.get('size') ?? '';
  const sizePreset = sizeFields(size);
  if (size === 'custom' || sizePreset.width) Object.assign(inputs, { size }, sizePreset);

  for (const key of NUMBERS) {
    const value = params.get(key);
    if (value !== null && isNumber(value)) inputs[key] = value;
  }

  // The numbers decide the result. If they no longer fit the named preset, keep them as custom.
  const differs = (key: 'sheetMm' | 'width' | 'height', preset: Partial<BookInputs>) =>
    preset[key] !== undefined && Number(inputs[key]) !== Number(preset[key]);
  if (differs('sheetMm', paperFields(inputs.paper))) inputs.paper = 'custom';
  const chosenSize = sizeFields(inputs.size);
  if (differs('width', chosenSize) || differs('height', chosenSize)) inputs.size = 'custom';

  return inputs;
}

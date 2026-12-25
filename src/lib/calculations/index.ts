import type { PreflightSettings } from './types';

export * from './types';
export { calculateResolution } from './resolution';
export { calculatePaperWeight } from './paperWeight';
export { calculateSpine } from './spine';
export { calculateCover } from './cover';
export * from './paperStocks';
export { calculateFold } from './fold';
export { calculateLabel } from './label';
export { calculateBleed } from './bleed';
export { calculatePrintSize } from './printSize';
export { calculateBasisWeight } from './basisWeight';
export { calculateBooklet } from './booklet';
export { calculateNup } from './nup';
export { calculateGrommet } from './grommet';
export * from './validate';

export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented yet. See ADR-0002.`);
    this.name = 'NotImplementedError';
  }
}

/**
 * PDF preflight is handled in its own module/task (pdf.js, detection-only).
 * Kept as a typed seam here for callers that import from the calculations barrel.
 */
export function runPreflight(settings: PreflightSettings): never {
  void settings;
  throw new NotImplementedError('runPreflight');
}

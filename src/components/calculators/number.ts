/** Shared input parsing + display rounding for calculator components. */
export function toNum(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

export function round(n: number, digits = 1): string {
  const factor = 10 ** digits;
  // Drop float noise first, so an exact half such as 9.05 does not round down.
  return (Math.round(Number((n * factor).toFixed(6))) / factor).toFixed(digits);
}

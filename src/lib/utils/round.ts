/** Fixed-digit text for display. An exact half rounds up everywhere it is shown. */
export function round(n: number, digits = 1): string {
  const factor = 10 ** digits;
  // Drop float noise first, so an exact half such as 9.05 does not round down.
  return (Math.round(Number((n * factor).toFixed(6))) / factor).toFixed(digits);
}

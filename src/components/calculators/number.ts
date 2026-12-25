/** Shared input parsing + display rounding for calculator components. */
export { round } from '@/lib/utils/round';

export function toNum(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

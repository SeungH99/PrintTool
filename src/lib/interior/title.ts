import type { Dictionary } from '@/i18n/dictionaries/ko';
import type { InteriorJudgement } from './judge';

/** The one-line result for all interior pages. */
export function interiorTitle(
  { groups, problems }: InteriorJudgement,
  t: Dictionary['calc']['spine']['interior'],
): string {
  if (problems > 0) return t.problems.replace('{n}', String(problems));
  if (groups.every((g) => g.verdict === 'ok')) return t.allOk;
  return groups.length === 1 ? t.noBleedOnly : t.someNoBleed;
}

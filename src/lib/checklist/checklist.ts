import type { Dictionary } from '@/i18n/dictionaries/ko';
import {
  bookRules,
  calculateBook,
  fitPages,
  interiorTarget,
  type BookResult,
} from '@/lib/cover/calculate';
import { asTyped, bookFacts, type Fact } from '@/lib/cover/inquiry';
import { judgeCover, widthText } from '@/lib/cover/judge';
import { judgeInterior, type InteriorJudgement } from '@/lib/interior/judge';
import { interiorTitle } from '@/lib/interior/title';
import { round, toNum } from '@/lib/utils/number';
import { isSpineCurrent, MANUAL_IDS, type AnswerId, type BookState, type ManualId } from './state';

type Labels = Dictionary['calc']['spine'];

export type CheckStatus = 'done' | 'todo' | 'unchecked';
export type AutoId = keyof Labels['final']['auto'];

interface Finding {
  status: CheckStatus;
  detail: string;
  /** What the user can answer to settle the item without changing the book or the file. */
  action?: AnswerId;
  /** Whether that answer was given, so it can be taken back. */
  isAnswered?: boolean;
}

export interface AutoItem extends Finding {
  id: AutoId;
  label: string;
}

export interface ManualItem {
  id: ManualId;
  label: string;
  checked: boolean;
}

export interface Checklist {
  facts: Fact[];
  auto: AutoItem[];
  manual: ManualItem[];
  /** Items of both kinds that are not settled yet. */
  remaining: number;
}

const unchecked = (detail: string): Finding => ({ status: 'unchecked', detail });

function checkSpine(state: BookState, book: BookResult, t: Labels): Finding {
  const { inputs } = state;
  if (!book.ok) return unchecked(t.final.needInputs);
  if (!bookRules(inputs).usesPrinterSpine) return unchecked(t.final.spineEstimate);
  const given = t.final.spineGiven.replace('{mm}', asTyped(inputs.printerSpine));
  if (isSpineCurrent(state)) return { status: 'done', detail: given };
  const isAnswered = state.checked.includes('spineAgain');
  return {
    status: isAnswered ? 'done' : 'todo',
    detail: isAnswered ? given : t.final.spineStale,
    action: 'spineAgain',
    isAnswered,
  };
}

function checkFit({ inputs }: BookState, t: Labels): Finding {
  const fit = fitPages(inputs);
  if (!fit) return unchecked(t.final.needInputs);
  const isFit = fit.add === 0;
  return {
    status: isFit ? 'done' : 'todo',
    detail: (isFit ? t.final.fitOk : t.final.fitShort)
      .replace('{n}', String(fit.multiple))
      .replace('{add}', String(fit.add)),
  };
}

function checkPages(state: BookState, judgement: InteriorJudgement | null, t: Labels): Finding {
  const { inputs, interior } = state;
  if (!interior) return unchecked(t.final.noFile);
  const typed = toNum(inputs.pages);
  if (!judgement || typed <= 0) return unchecked(t.final.needInputs);
  if (judgement.hasSpreads) return { status: 'todo', detail: t.final.pagesSpreads };
  const count = interior.file.length;
  return {
    status: typed === count ? 'done' : 'todo',
    detail: (typed === count ? t.final.pagesSame : t.final.pagesDiffer)
      .replace('{count}', String(count))
      .replace('{pages}', asTyped(inputs.pages)),
  };
}

function checkInterior(state: BookState, judgement: InteriorJudgement | null, t: Labels): Finding {
  if (!state.interior) return unchecked(t.final.noFile);
  if (!judgement) return unchecked(t.final.needInputs);
  const { groups, problems } = judgement;
  let detail = `${interiorTitle(judgement, t.interior)}.`;
  if (groups.some((g) => g.bleedAssumed)) detail += ` ${t.check.bleedAssumed}`;
  if (problems > 0) return { status: 'todo', detail };
  if (groups.every((g) => g.verdict === 'ok')) return { status: 'done', detail };
  const isAnswered = state.checked.includes('noBleed');
  if (isAnswered) detail += ` ${t.final.noBleedAccepted}`;
  return { status: isAnswered ? 'done' : 'todo', detail, action: 'noBleed', isAnswered };
}

function checkCover({ cover }: BookState, book: BookResult, t: Labels): Finding {
  if (!cover) return unchecked(t.final.noFile);
  if (!book.ok || !book.cover) return unchecked(t.final.needInputs);
  const judgement = judgeCover(cover.file, book.cover.input);
  const { verdict } = judgement;
  const parts = [`${t.check[verdict]}.`];
  if (verdict === 'width') parts.push(widthText(judgement, t.check));
  if (verdict === 'match' && judgement.bleedAssumed) parts.push(t.check.bleedAssumed);
  const { pageCount } = cover.file;
  if (pageCount > 1) parts.push(t.check.firstPage.replace('{pages}', String(pageCount)));
  return { status: verdict === 'match' ? 'done' : 'todo', detail: parts.join(' ') };
}

/** Everything to settle before the files go to the printer. */
export function buildChecklist(state: BookState, t: Labels): Checklist {
  const { inputs, interior, cover, checked } = state;
  const { hasSpine, hasCover, hasFlap, usesPrinterSpine } = bookRules(inputs);
  const book = calculateBook(inputs);
  const target = interiorTarget(inputs);
  const judgement = interior && target && judgeInterior(interior.file, target);

  const auto: AutoItem[] = [];
  const add = (id: AutoId, finding: Finding) =>
    auto.push({ id, label: t.final.auto[id], ...finding });
  // A case-bound spine cannot be entered, so the bindery has to be asked instead.
  if (hasFlap) add('spine', checkSpine(state, book, t));
  add('fit', checkFit(state, t));
  add('pages', checkPages(state, judgement, t));
  add('interior', checkInterior(state, judgement, t));
  if (hasCover) add('cover', checkCover(state, book, t));

  const applies: Partial<Record<ManualId, boolean>> = {
    guides: hasCover,
    spineText: hasSpine,
    bindery: !hasCover,
  };
  const manual = MANUAL_IDS.filter((id) => applies[id] ?? true).map((id) => ({
    id,
    label: t.final.manual[id],
    checked: checked.includes(id),
  }));

  const facts = bookFacts(inputs, t);
  if (book.ok && book.spineMm !== null) {
    facts.push(
      usesPrinterSpine
        ? [t.printerSpineLabel, `${asTyped(inputs.printerSpine)} mm`]
        : [t.spineLabel, `${round(book.spineMm)} mm`],
    );
  }
  if (book.ok && book.cover) {
    const { widthMm, heightMm } = book.cover.size;
    facts.push([t.coverLabel, `${round(widthMm)} × ${round(heightMm)} mm`]);
  }
  if (interior) facts.push([t.final.interiorFile, interior.name]);
  if (cover && hasCover) facts.push([t.final.coverFile, cover.name]);

  return {
    facts,
    auto,
    manual,
    remaining:
      auto.filter((item) => item.status !== 'done').length +
      manual.filter((item) => !item.checked).length,
  };
}

export const remainingText = (remaining: number, t: Labels['final']) =>
  remaining === 0 ? t.none : t.remaining.replace('{n}', String(remaining));

/** The checklist as plain text, for browsers that cannot print. */
export function checklistText(list: Checklist, t: Labels, date: string): string {
  const f = t.final;
  return [
    `${f.title} (${date})`,
    remainingText(list.remaining, f),
    '',
    ...list.facts.map(([label, value]) => `- ${label}: ${value}`),
    '',
    f.autoTitle,
    ...list.auto.map(({ status, label, detail }) => `[${f.status[status]}] ${label}: ${detail}`),
    '',
    f.manualTitle,
    ...list.manual.map(({ checked, label }) => `[${checked ? 'x' : ' '}] ${label}`),
    '',
    f.scope,
  ].join('\n');
}

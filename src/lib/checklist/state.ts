import type { CoverFile } from '@/lib/cover/judge';
import { DEFAULT_INPUTS, type BookInputs } from '@/lib/cover/inputs';
import type { PageSize } from '@/lib/pdf/geometry';
import type { ReadFile } from '@/lib/pdf/read-file';

/** What only a person can confirm, in the order it is listed. */
export const MANUAL_IDS = [
  'bleed',
  'safe',
  'preflight',
  'order',
  'guides',
  'spineText',
  'bindery',
] as const;
export type ManualId = (typeof MANUAL_IDS)[number];
/**
 * Answers to an automatic item: nothing reaches the edge, so no bleed is needed; and the
 * printer confirmed the spine again after the book changed.
 */
export type AnswerId = 'noBleed' | 'spineAgain';
export type CheckId = ManualId | AnswerId;

/** The fields a spine from the printer depends on. */
type SpineBasis = Pick<BookInputs, 'pages' | 'paper' | 'sheetMm'>;

export interface BookState {
  inputs: BookInputs;
  cover: ReadFile<CoverFile> | null;
  interior: ReadFile<PageSize[]> | null;
  checked: CheckId[];
  /** Why checks were just removed and how many times in a row, until the next one is made. */
  cleared: { reason: 'file' | 'book'; times: number } | null;
  /** The book the printer's spine was given for; null when that is unknown. */
  spineBasis: SpineBasis | null;
}

export type BookAction =
  | { type: 'edit'; change: Partial<BookInputs> }
  | { type: 'link'; inputs: BookInputs }
  | { type: 'cover'; read: BookState['cover'] }
  | { type: 'interior'; read: BookState['interior'] }
  | { type: 'toggle'; id: CheckId };

export const INITIAL_BOOK: BookState = {
  inputs: DEFAULT_INPUTS,
  cover: null,
  interior: null,
  checked: [],
  cleared: null,
  spineBasis: null,
};

const ALL: readonly CheckId[] = [...MANUAL_IDS, 'noBleed', 'spineAgain'];
const ABOUT_COVER: readonly CheckId[] = ['bleed', 'safe', 'preflight', 'guides', 'spineText'];
const ABOUT_INTERIOR: readonly CheckId[] = ['bleed', 'safe', 'preflight', 'order', 'noBleed'];

/** The checks that no longer hold once these fields change. */
const ABOUT_FIELD: Partial<Record<keyof BookInputs, readonly CheckId[]>> = {
  binding: ALL,
  width: ALL,
  height: ALL,
  bleed: ['bleed', 'noBleed'],
  pages: ['bindery', 'spineAgain'],
  paper: ['bindery', 'spineAgain'],
  sheetMm: ['bindery', 'spineAgain'],
  allowance: ['bindery'],
};

const basisOf = ({ pages, paper, sheetMm }: BookInputs): SpineBasis => ({ pages, paper, sheetMm });

/** Whether the printer's spine was given for the pages and paper as they are now. */
export function isSpineCurrent({ inputs, spineBasis }: BookState): boolean {
  return (
    spineBasis !== null &&
    spineBasis.pages === inputs.pages &&
    spineBasis.paper === inputs.paper &&
    spineBasis.sheetMm === inputs.sheetMm
  );
}

function clear(state: BookState, ids: readonly CheckId[], reason: 'file' | 'book'): BookState {
  const checked = state.checked.filter((id) => !ids.includes(id));
  if (checked.length === state.checked.length) return state;
  return { ...state, checked, cleared: { reason, times: (state.cleared?.times ?? 0) + 1 } };
}

export function bookReducer(state: BookState, action: BookAction): BookState {
  switch (action.type) {
    case 'edit': {
      const inputs = { ...state.inputs, ...action.change };
      const changed = (Object.keys(inputs) as (keyof BookInputs)[]).filter(
        (key) => inputs[key] !== state.inputs[key],
      );
      const spineBasis = changed.includes('printerSpine') ? basisOf(inputs) : state.spineBasis;
      const affected = changed.flatMap((key) => ABOUT_FIELD[key] ?? []);
      return clear({ ...state, inputs, spineBasis }, affected, 'book');
    }
    case 'link':
      return clear({ ...state, inputs: action.inputs, spineBasis: null }, ALL, 'book');
    case 'cover':
      return clear({ ...state, cover: action.read }, ABOUT_COVER, 'file');
    case 'interior':
      return clear({ ...state, interior: action.read }, ABOUT_INTERIOR, 'file');
    case 'toggle': {
      const { id } = action;
      const checked = state.checked.includes(id)
        ? state.checked.filter((other) => other !== id)
        : [...state.checked, id];
      return { ...state, checked, cleared: null };
    }
  }
}

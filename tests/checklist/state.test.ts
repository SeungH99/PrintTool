import { describe, expect, it } from 'vitest';
import {
  bookReducer,
  INITIAL_BOOK,
  isSpineCurrent,
  type BookAction,
  type BookState,
} from '@/lib/checklist/state';
import { DEFAULT_INPUTS, type BookInputs } from '@/lib/cover/inputs';

const run = (...actions: BookAction[]) => actions.reduce(bookReducer, INITIAL_BOOK);
const edit = (change: Partial<BookInputs>): BookAction => ({ type: 'edit', change });
const toggle = (id: BookState['checked'][number]): BookAction => ({ type: 'toggle', id });
const allChecks = (['bleed', 'safe', 'preflight', 'order', 'guides', 'spineText'] as const).map(
  toggle,
);
const coverFile = {
  name: 'cover.pdf',
  file: { pageCount: 1, page: { widthMm: 313.9, heightMm: 216 }, trim: null },
};

describe('the printer’s spine', () => {
  const given = [edit({ printerSpine: '13.4' })];

  it('is current while the book it was given for stays the same', () => {
    expect(isSpineCurrent(run(...given))).toBe(true);
    expect(isSpineCurrent(run(...given, edit({ flap: '90', bleed: '5' })))).toBe(true);
  });

  it.each([{ pages: '204' }, { paper: 'art-100', sheetMm: '0.081' }, { sheetMm: '0.12' }])(
    'goes stale after %o and recovers when it is undone',
    (change) => {
      const changed = [...given, edit(change)];
      expect(isSpineCurrent(run(...changed))).toBe(false);
      const { pages, paper, sheetMm } = DEFAULT_INPUTS;
      expect(isSpineCurrent(run(...changed, edit({ pages, paper, sheetMm })))).toBe(true);
    },
  );

  it('is current again once replaced', () => {
    const stale = [...given, edit({ pages: '204' })];
    expect(isSpineCurrent(run(...stale, edit({ printerSpine: '13.6' })))).toBe(true);
  });

  it('from a link is not taken as current, since the sender may have changed the book', () => {
    const inputs = { ...DEFAULT_INPUTS, printerSpine: '13.4' };
    expect(isSpineCurrent(run({ type: 'link', inputs }))).toBe(false);
  });
});

describe('manual checks', () => {
  it('toggle on and off', () => {
    expect(run(toggle('order')).checked).toEqual(['order']);
    expect(run(toggle('order'), toggle('order')).checked).toEqual([]);
  });

  it('about the cover go when the cover file changes or is removed', () => {
    for (const read of [coverFile, null]) {
      const before = run({ type: 'cover', read: coverFile }, ...allChecks);
      const after = bookReducer(before, { type: 'cover', read });
      expect(after.checked).toEqual(['order']);
      expect(after.cleared?.reason).toBe('file');
    }
  });

  it('about the interior go when the interior file changes', () => {
    const after = run(...allChecks, toggle('noBleed'), { type: 'interior', read: null });
    expect(after.checked).toEqual(['guides', 'spineText']);
    expect(after.cleared?.reason).toBe('file');
  });

  it.each([{ binding: 'case' as const }, { width: '182' }, { height: '257' }])(
    'all go when the book changes with %o',
    (change) => {
      const after = run(...allChecks, edit(change));
      expect(after.checked).toEqual([]);
      expect(after.cleared?.reason).toBe('book');
    },
  );

  it('stay when an edit does not concern them', () => {
    const after = run(...allChecks, edit({ pages: '204', width: DEFAULT_INPUTS.width }));
    expect(after.checked).toHaveLength(6);
    expect(after.cleared).toBeNull();
  });

  it('about the bleed go when the bleed changes', () => {
    const after = run(...allChecks, toggle('noBleed'), edit({ bleed: '5' }));
    expect(after.checked).toEqual(['safe', 'preflight', 'order', 'guides', 'spineText']);
  });

  it('forget the bindery’s answer when the pages or paper change', () => {
    const asked = [edit({ binding: 'case' }), toggle('bindery'), toggle('order')];
    expect(run(...asked, edit({ pages: '204' })).checked).toEqual(['order']);
    expect(run(...asked, edit({ sheetMm: '0.12' })).checked).toEqual(['order']);
    expect(run(...asked, edit({ allowance: '3' })).checked).toEqual(['order']);
  });

  it('say nothing was cleared when nothing was checked, and drop the notice on the next check', () => {
    expect(run({ type: 'cover', read: coverFile }).cleared).toBeNull();
    expect(run(toggle('safe'), edit({ width: '100' }), toggle('safe')).cleared).toBeNull();
  });

  it('tell a second removal apart from the first', () => {
    const first = run(toggle('order'), toggle('guides'), { type: 'cover', read: coverFile });
    const second = bookReducer(first, { type: 'interior', read: null });
    expect(second.cleared).not.toEqual(first.cleared);
  });

  it('forget that a stale spine was confirmed when the book changes again', () => {
    const confirmed = [
      edit({ printerSpine: '13.4' }),
      edit({ pages: '204' }),
      toggle('spineAgain'),
    ];
    expect(run(...confirmed).checked).toEqual(['spineAgain']);
    expect(run(...confirmed, edit({ pages: '208' })).checked).toEqual([]);
  });

  it('go when a link replaces the book', () => {
    expect(run(...allChecks, { type: 'link', inputs: DEFAULT_INPUTS }).checked).toEqual([]);
  });
});

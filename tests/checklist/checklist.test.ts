import { describe, expect, it } from 'vitest';
import { buildChecklist, checklistText } from '@/lib/checklist/checklist';
import { bookReducer, INITIAL_BOOK, type BookAction } from '@/lib/checklist/state';
import type { BookInputs } from '@/lib/cover/inputs';
import { en } from '@/i18n/dictionaries/en';
import { ko } from '@/i18n/dictionaries/ko';

const t = ko.calc.spine;
const f = t.final;
const edit = (change: Partial<BookInputs>): BookAction => ({ type: 'edit', change });
const pageOf = (widthMm: number, heightMm: number) => ({
  page: { widthMm, heightMm },
  trim: null,
});
const cover = (widthMm: number, heightMm = 216, pageCount = 1): BookAction => ({
  type: 'cover',
  read: { name: 'cover.pdf', file: { pageCount, ...pageOf(widthMm, heightMm) } },
});
const interior = (count: number, w = 154, h = 216): BookAction => ({
  type: 'interior',
  read: { name: 'body.pdf', file: Array.from({ length: count }, () => pageOf(w, h)) },
});
const list = (...actions: BookAction[]) =>
  buildChecklist(actions.reduce(bookReducer, INITIAL_BOOK), t);
const item = (id: string, ...actions: BookAction[]) =>
  list(...actions).auto.find((a) => a.id === id);

describe('automatic items', () => {
  it('start unchecked, except the page multiple', () => {
    const { auto, remaining } = list();
    expect(auto.map((a) => [a.id, a.status])).toEqual([
      ['spine', 'unchecked'],
      ['fit', 'done'],
      ['pages', 'unchecked'],
      ['interior', 'unchecked'],
      ['cover', 'unchecked'],
    ]);
    expect(remaining).toBe(4 + 6);
  });

  it('are all done for a book that fits', () => {
    const { auto } = list(edit({ printerSpine: '13.4' }), interior(200), cover(315.4));
    expect(auto.map((a) => a.status)).toEqual(Array(5).fill('done'));
  });

  it('ask again for a printer’s spine given for another page count', () => {
    const stale = item('spine', edit({ printerSpine: '13.4' }), edit({ pages: '204' }));
    expect(stale).toMatchObject({ status: 'todo', detail: f.spineStale, action: 'spineAgain' });
  });

  it('let a confirmation be taken back', () => {
    const stale = [edit({ printerSpine: '13.4' }), edit({ pages: '204' })];
    const again: BookAction = { type: 'toggle', id: 'spineAgain' };
    expect(item('spine', ...stale, again)).toMatchObject({
      status: 'done',
      action: 'spineAgain',
      isAnswered: true,
    });
    expect(item('spine', ...stale, again, again)?.status).toBe('todo');
    const none: BookAction = { type: 'toggle', id: 'noBleed' };
    expect(item('interior', interior(200, 148, 210), none)).toMatchObject({
      action: 'noBleed',
      isAnswered: true,
    });
  });

  it('name the spine the cover was sized with, not a slip of the keyboard', () => {
    const { auto, facts } = list(edit({ printerSpine: '13.4.9' }));
    expect(auto[0].detail).toContain('13.4 mm');
    expect(facts).toContainEqual([t.printerSpineLabel, '13.4 mm']);
  });

  it('do not speak of an estimate that could not be made', () => {
    expect(item('spine', edit({ pages: '' }))?.detail).toBe(f.needInputs);
  });

  it('say when space around the trim was only taken for bleed', () => {
    const page = { widthMm: 168, heightMm: 230 };
    const margins = { left: 10, right: 10, top: 10, bottom: 10 };
    const trim = { widthMm: 148, heightMm: 210, margins, bleedMarked: false };
    const body: BookAction = {
      type: 'interior',
      read: { name: 'body.pdf', file: [{ page, trim }] },
    };
    expect(item('interior', body)?.detail).toContain(t.check.bleedAssumed);
    const front: BookAction = {
      type: 'cover',
      read: {
        name: 'cover.pdf',
        file: {
          pageCount: 1,
          page: { widthMm: 327.9, heightMm: 230 },
          trim: { widthMm: 307.9, heightMm: 210, marginMm: 10, bleedMarked: false },
        },
      },
    };
    expect(item('cover', front)?.detail).toContain(t.check.bleedAssumed);
  });

  it('do not take an unusable printer’s spine for an answer', () => {
    expect(item('spine', edit({ printerSpine: '0' }))?.status).toBe('unchecked');
    expect(item('spine', edit({ printerSpine: 'x' }))?.status).toBe('unchecked');
  });

  it('count the blank pages that are missing', () => {
    expect(item('fit', edit({ pages: '202' }))).toMatchObject({ status: 'todo' });
    expect(item('fit', edit({ pages: '202' }))?.detail).toContain('2쪽');
    expect(item('fit', edit({ pages: '' }))?.status).toBe('unchecked');
  });

  it('compare the page count of the interior file', () => {
    expect(item('pages', interior(204))).toMatchObject({ status: 'todo' });
    expect(item('pages', interior(100, 302))).toMatchObject({
      status: 'todo',
      detail: expect.stringContaining(f.pagesSpreads),
    });
    expect(item('pages', interior(200), edit({ width: '' }))?.status).toBe('unchecked');
    expect(item('pages', interior(200), edit({ pages: '' }))?.status).toBe('unchecked');
  });

  it('report wrong interior sizes', () => {
    expect(item('interior', interior(200, 210, 297))).toMatchObject({ status: 'todo' });
    expect(item('interior', interior(200, 210, 297))?.action).toBeUndefined();
  });

  it('let a book without artwork at the edge go without bleed', () => {
    const plain = interior(200, 148, 210);
    expect(item('interior', plain)).toMatchObject({ status: 'todo', action: 'noBleed' });
    expect(item('interior', plain, { type: 'toggle', id: 'noBleed' })).toMatchObject({
      status: 'done',
    });
    expect(
      item('interior', { type: 'toggle', id: 'noBleed' }, interior(200, 210, 297))?.status,
    ).toBe('todo');
  });

  it('report a cover that no longer fits and by how much', () => {
    const wrong = item('cover', cover(313.9), edit({ printerSpine: '13.4' }));
    expect(wrong?.status).toBe('todo');
    expect(wrong?.detail).toContain('1.5 mm');
    expect(item('cover', cover(313.9), edit({ bleed: '' }))?.status).toBe('unchecked');
  });

  it('say when only the first page of the cover file was read', () => {
    expect(item('cover', cover(313.9, 216, 3))?.detail).toContain('3쪽 중 첫 쪽');
  });
});

describe('items per binding', () => {
  const ids = (binding: BookInputs['binding']) => {
    const { auto, manual } = list(edit({ binding }));
    return [auto.map((a) => a.id), manual.map((m) => m.id)];
  };

  it('match what the binding has', () => {
    expect(ids('perfect')).toEqual([
      ['spine', 'fit', 'pages', 'interior', 'cover'],
      ['bleed', 'safe', 'preflight', 'order', 'guides', 'spineText'],
    ]);
    expect(ids('saddle')).toEqual([
      ['fit', 'pages', 'interior', 'cover'],
      ['bleed', 'safe', 'preflight', 'order', 'guides'],
    ]);
    expect(ids('case')).toEqual([
      ['fit', 'pages', 'interior'],
      ['bleed', 'safe', 'preflight', 'order', 'spineText', 'bindery'],
    ]);
  });
});

describe('copied text', () => {
  const actions = [interior(204), cover(313.9), { type: 'toggle', id: 'safe' } as const];

  it('holds the book, the files, every item and what was not looked at', () => {
    const text = checklistText(list(...actions), t, '2026년 12월 27일');
    expect(text).toContain('2026년 12월 27일');
    expect(text).toContain('책 크기: 148 × 210 mm');
    expect(text).toContain('313.9 × 216.0 mm');
    expect(text).toContain('cover.pdf');
    expect(text).toContain('body.pdf');
    expect(text).toContain(`[${f.status.todo}] ${f.auto.pages}`);
    expect(text).toContain(`[x] ${f.manual.safe}`);
    expect(text).toContain(`[ ] ${f.manual.order}`);
    expect(text).toContain(f.scope);
  });

  it('leaves no placeholder or empty value in either language', () => {
    for (const dict of [ko, en]) {
      for (const binding of ['perfect', 'saddle', 'case'] as const) {
        for (const change of [{}, { pages: '' }, { width: '', bleed: '' }, { pages: '202' }]) {
          const state = [edit({ binding }), ...actions, edit(change)].reduce(
            bookReducer,
            INITIAL_BOOK,
          );
          const text = checklistText(buildChecklist(state, dict.calc.spine), dict.calc.spine, 'D');
          expect(text).not.toMatch(/\{\w+\}|undefined|null|NaN/);
        }
      }
    }
  });

  it('does not name a cover file that case binding cannot check', () => {
    const text = checklistText(list(edit({ binding: 'case' }), cover(313.9)), t, 'D');
    expect(text).not.toContain('cover.pdf');
  });
});

'use client';

import { useCallback, useId, useRef, useState, type Dispatch } from 'react';
import { flushSync } from 'react-dom';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { Button } from '@/components/ui/Button';
import { trackEvent } from '@/lib/analytics';
import {
  buildChecklist,
  checklistText,
  remainingText,
  type AutoItem,
  type CheckStatus,
} from '@/lib/checklist/checklist';
import type { BookAction, BookState } from '@/lib/checklist/state';
import { ActionMessage, type Message } from './ActionMessage';
import { ChecklistSheet } from './ChecklistSheet';

type Labels = Dictionary['calc']['spine'];

const STATUS_CLASS: Record<CheckStatus, string> = {
  done: 'text-link',
  todo: 'text-[#ab570a]',
  unchecked: 'text-mute',
};

function AutoRow({
  t,
  item,
  dispatch,
}: {
  t: Labels['final'];
  item: AutoItem;
  dispatch: Dispatch<BookAction>;
}) {
  const row = useRef<HTMLLIElement>(null);
  const { status, label, detail, action } = item;
  return (
    <li
      ref={row}
      tabIndex={-1}
      className="border-b border-hairline py-3 text-[13px] leading-relaxed text-body outline-none focus-visible:ring-2 focus-visible:ring-link"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-sm font-medium text-ink">{label}</span>
        <span className={`font-medium ${STATUS_CLASS[status]}`}>{t.status[status]}</span>
      </div>
      <div>{detail}</div>
      {action && (
        <Button
          type="button"
          variant="secondary"
          className="mt-2"
          onClick={() => {
            dispatch(
              action === 'noBleed' ? { type: 'toggle', id: action } : { type: 'confirmSpine' },
            );
            row.current?.focus({ preventScroll: true }); // the button is about to go away
          }}
        >
          {t[action]}
        </Button>
      )}
    </li>
  );
}

/** What is settled and what is left before the files go to the printer. */
export function FinalChecklist({
  t,
  locale,
  book,
  dispatch,
}: {
  t: Labels;
  locale: string;
  book: BookState;
  dispatch: Dispatch<BookAction>;
}) {
  const f = t.final;
  const titleId = useId();
  /** Dropped once the list it was about changes. */
  const [message, setMessage] = useState<(Message & { book: BookState }) | null>(null);
  const [printDate, setPrintDate] = useState<string | null>(null);
  const endPrint = useCallback(() => setPrintDate(null), []);
  const list = buildChecklist(book, t);

  const today = () => new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date());

  function print() {
    flushSync(() => setPrintDate(today())); // the sheet has to be there when printing starts
    window.print?.(); // missing in some in-app browsers; the note below names the way out
    trackEvent('tool_complete', { tool: 'checklist-print' });
  }

  async function copy() {
    const text = checklistText(list, t, today());
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: f.copied, book });
      trackEvent('tool_complete', { tool: 'checklist-copy' });
    } catch {
      setMessage({ text: t.actions.copyFailed, fallback: text, book });
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="break-keep rounded-lg border border-hairline bg-elevated p-6"
    >
      <h2 id={titleId} className="m-0 text-lg font-semibold tracking-tight">
        {f.title}
      </h2>
      <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-body">{f.desc}</p>
      <p role="status" className="m-0 mt-4 text-base font-semibold text-ink">
        {remainingText(list.remaining, f)}
      </p>

      <h3 className="m-0 mt-5 text-sm font-semibold text-ink">{f.autoTitle}</h3>
      <ul className="m-0 list-none p-0">
        {list.auto.map((item) => (
          <AutoRow key={item.id} t={f} item={item} dispatch={dispatch} />
        ))}
      </ul>

      <fieldset className="m-0 mt-5 min-w-0 border-0 p-0">
        <legend className="p-0 text-sm font-semibold text-ink">{f.manualTitle}</legend>
        <div
          role="status"
          className={book.cleared ? 'mt-2 text-[13px] leading-relaxed text-[#ab570a]' : 'sr-only'}
        >
          {book.cleared && f.cleared[book.cleared]}
        </div>
        {list.manual.map(({ id, label, checked }) => (
          <div key={id} className="border-b border-hairline text-sm leading-relaxed">
            <label className="flex cursor-pointer items-start gap-3 py-3 text-ink">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => dispatch({ type: 'toggle', id })}
                className="mt-1 h-4 w-4 flex-none accent-link"
              />
              {label}
            </label>
            {id === 'preflight' && (
              <a
                href={`/${locale}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="mb-3 ml-7 inline-block text-[13px] text-link underline underline-offset-2"
              >
                {f.preflightLink}
              </a>
            )}
          </div>
        ))}
      </fieldset>

      <div className="mt-5 flex flex-col gap-3 text-xs leading-relaxed text-mute">
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={print}>
            {f.print}
          </Button>
          <Button type="button" variant="secondary" onClick={() => void copy()}>
            {f.copy}
          </Button>
        </div>
        <ActionMessage message={message?.book === book ? message : null} />
        <p className="m-0">{f.printNote}</p>
        <p className="m-0">{f.scope}</p>
      </div>
      {printDate && <ChecklistSheet t={f} list={list} date={printDate} onDone={endPrint} />}
    </section>
  );
}

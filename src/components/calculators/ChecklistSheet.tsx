'use client';

import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { remainingText, type Checklist } from '@/lib/checklist/checklist';

/**
 * The checklist on paper. While it is mounted it is what the page prints, and only that
 * (see "Printed sheet" in globals.css). It is never shown on screen.
 */
export function ChecklistSheet({
  t,
  list,
  date,
  onDone,
}: {
  t: Dictionary['calc']['spine']['final'];
  list: Checklist;
  date: string;
  /** Called when the page is used again. Some browsers report the print as over too early. */
  onDone: () => void;
}) {
  useLayoutEffect(() => {
    document.documentElement.dataset.print = 'sheet';
    window.addEventListener('pointerdown', onDone, true);
    window.addEventListener('keydown', onDone, true);
    return () => {
      delete document.documentElement.dataset.print;
      window.removeEventListener('pointerdown', onDone, true);
      window.removeEventListener('keydown', onDone, true);
    };
  }, [onDone]);

  const heading = 'm-0 mb-1.5 mt-5 text-[11pt] font-semibold';
  return createPortal(
    <div className="print-sheet text-[9.5pt] leading-snug text-black">
      <div className="flex items-baseline justify-between gap-4 border-b border-black pb-2">
        <h1 className="m-0 text-[17pt] font-semibold">{t.title}</h1>
        <span className="shrink-0">
          {t.date}: {date}
        </span>
      </div>
      <p className="m-0 mt-2 text-[11pt] font-semibold">{remainingText(list.remaining, t)}</p>

      <dl className="m-0 mt-3 grid grid-cols-2 gap-x-8">
        {list.facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-[#bbb] py-1">
            <dt className="shrink-0">{label}</dt>
            <dd className="m-0 line-clamp-2 min-w-0 text-right font-medium [overflow-wrap:anywhere]">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <h2 className={heading}>{t.autoTitle}</h2>
      <ul className="m-0 list-none p-0">
        {list.auto.map(({ id, status, label, detail }) => (
          <li key={id} className="flex gap-3 border-b border-[#bbb] py-1">
            <span className="w-[27mm] shrink-0 font-semibold">{t.status[status]}</span>
            <span className="w-[36mm] shrink-0">{label}</span>
            <span className="min-w-0">{detail}</span>
          </li>
        ))}
      </ul>

      <h2 className={heading}>{t.manualTitle}</h2>
      <ul className="m-0 list-none p-0">
        {list.manual.map(({ id, checked, label }) => (
          <li key={id} className="flex items-center gap-3 border-b border-[#bbb] py-1">
            <span className="flex h-[4mm] w-[4mm] shrink-0 items-center justify-center border border-black">
              {checked && <Check size="3.4mm" strokeWidth={3} aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">{label}</span>
            <span className="shrink-0">{checked ? t.checkedMark : t.uncheckedMark}</span>
          </li>
        ))}
      </ul>

      <h2 className={heading}>{t.memo}</h2>
      <div className="h-[32mm] border border-black" />
      <p className="m-0 mt-3">{t.scope}</p>
    </div>,
    document.body,
  );
}

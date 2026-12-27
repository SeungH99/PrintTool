'use client';

import { useRef } from 'react';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { Button } from '@/components/ui/Button';
import { bookRules, fitPages } from '@/lib/cover/calculate';
import type { BookInputs } from '@/lib/cover/inputs';
import { round } from './number';

/** Says whether the pages fit the printer's multiple and what blank pages do to the spine. */
export function PageFitNote({
  t,
  inputs,
  onApply,
}: {
  t: Dictionary['calc']['spine'];
  inputs: BookInputs;
  onApply: (total: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const fit = fitPages(inputs);
  const labels = t.fit;
  const fill = (text: string) =>
    text
      .replace('{n}', String(fit?.multiple))
      .replace('{add}', String(fit?.add))
      .replace('{cut}', String(fit?.cut))
      .replace('{reduced}', String(fit?.reduced))
      .replace('{total}', String(fit?.total));

  const lines: string[] = [];
  if (fit && fit.add > 0) {
    lines.push(fill(labels.reason));
    if (fit.reduced > 0) lines.push(fill(labels.cut));
    if (fit.spineMm !== null) {
      lines.push(fill(labels.spine).replace('{mm}', round(fit.spineMm)));
    } else if (bookRules(inputs).usesPrinterSpine) {
      lines.push(labels.askAgain);
    }
  }

  return (
    <div
      ref={box}
      role="status"
      tabIndex={-1}
      className={fit ? 'mb-4 border-t border-hairline pt-4 outline-none' : 'sr-only'}
    >
      {fit?.add === 0 && (
        <p className="m-0 text-[13px] leading-relaxed text-body">{fill(labels.ok)}</p>
      )}
      {fit && fit.add > 0 && (
        <div className="rounded-md border border-[#f6dca8] bg-warning-soft px-4 py-3.5">
          <div className="text-sm font-semibold text-ink">{fill(labels.title)}</div>
          <p className="m-0 mb-3 mt-1 text-[13px] leading-relaxed text-body">{lines.join(' ')}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onApply(fit.total);
              box.current?.focus({ preventScroll: true }); // the button is about to go away
            }}
          >
            {fill(labels.apply)}
          </Button>
        </div>
      )}
    </div>
  );
}

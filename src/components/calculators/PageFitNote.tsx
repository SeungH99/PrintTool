'use client';

import { useRef } from 'react';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { Button } from '@/components/ui/Button';
import { bookRules, fitPages, type PageFit } from '@/lib/cover/calculate';
import type { BookInputs } from '@/lib/cover/inputs';
import { round } from './number';

type Labels = Dictionary['calc']['spine'];

const fill = (text: string, { multiple, add, cut, reduced, total }: PageFit) =>
  text
    .replace('{n}', String(multiple))
    .replace('{add}', String(add))
    .replace('{cut}', String(cut))
    .replace('{reduced}', String(reduced))
    .replace('{total}', String(total));

function Shortfall({ t, inputs, fit }: { t: Labels; inputs: BookInputs; fit: PageFit }) {
  const labels = t.fit;
  return (
    <p className="m-0 mb-3 mt-1 text-[13px] leading-relaxed text-body">
      {[
        fill(labels.reason, fit),
        fit.reduced > 0 && fill(labels.cut, fit),
        fit.spineMm !== null && fill(labels.spine, fit).replace('{mm}', round(fit.spineMm)),
        bookRules(inputs).usesPrinterSpine && labels.askAgain,
      ]
        .filter(Boolean)
        .join(' ')}
    </p>
  );
}

/** Says whether the pages fit the printer's multiple and what blank pages do to the spine. */
export function PageFitNote({
  t,
  inputs,
  onApply,
}: {
  t: Labels;
  inputs: BookInputs;
  onApply: (total: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const fit = fitPages(inputs);
  return (
    <div
      ref={box}
      role="status"
      tabIndex={-1}
      className={
        fit
          ? 'mb-4 border-t border-hairline pt-4 outline-none focus-visible:ring-2 focus-visible:ring-link'
          : 'sr-only'
      }
    >
      {fit?.add === 0 && (
        <p className="m-0 text-[13px] leading-relaxed text-body">{fill(t.fit.ok, fit)}</p>
      )}
      {fit !== null && fit.add > 0 && (
        <div className="rounded-md border border-[#f6dca8] bg-warning-soft px-4 py-3.5">
          <div className="text-sm font-semibold text-ink">{fill(t.fit.title, fit)}</div>
          <Shortfall t={t} inputs={inputs} fit={fit} />
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onApply(fit.total);
              box.current?.focus({ preventScroll: true }); // the button is about to go away
            }}
          >
            {fill(t.fit.apply, fit)}
          </Button>
        </div>
      )}
    </div>
  );
}

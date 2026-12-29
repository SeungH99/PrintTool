'use client';

import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { PAPER_SOURCE, PAPER_STOCKS } from '@/lib/calculations';
import { bookReducer, INITIAL_BOOK } from '@/lib/checklist/state';
import { bookRules, calculateBook } from '@/lib/cover/calculate';
import {
  asBinding,
  BOOK_SIZES,
  PAGE_MULTIPLES,
  paperFields,
  sizeFields,
  stockName,
  type BookInputs,
} from '@/lib/cover/inputs';
import { decodeInputs } from '@/lib/cover/link';
import type { CalculatorProps } from './types';
import { CopyButton } from '@/components/ui/CopyButton';
import { NumberField } from '@/components/ui/NumberField';
import { SelectField } from '@/components/ui/SelectField';
import { CalculatorShell } from './CalculatorShell';
import { CoverActions } from './CoverActions';
import { CoverCheck } from './CoverCheck';
import { CoverSpread } from './CoverSpread';
import { FinalChecklist } from './FinalChecklist';
import { InteriorCheck } from './InteriorCheck';
import { PageFitNote } from './PageFitNote';
import { PaperCompare } from './PaperCompare';
import { ResultPanel } from './ResultPanel';
import { round } from './number';

function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-4 p-0 text-sm font-semibold text-ink">{title}</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function SpineCalculator({ dict, locale, eyebrow, title, desc }: CalculatorProps) {
  const t = dict.calc.spine;
  const [state, dispatch] = useReducer(bookReducer, INITIAL_BOOK);
  const { inputs } = state;
  const [fromLink, setFromLink] = useState(false);
  const { binding, pages, paper, sheetMm, allowance, size, width, height } = inputs;
  const { printerSpine, flap, bleed, multiple } = inputs;
  const patch = (change: Partial<BookInputs>) => dispatch({ type: 'edit', change });
  const choosePaper = (id: string) => patch({ paper: id, ...paperFields(id) });

  useEffect(() => {
    function readLink() {
      const shared = decodeInputs(window.location.hash);
      if (!shared) return;
      dispatch({ type: 'link', inputs: shared });
      setFromLink(true);
      // Drop the values from the address: they go stale on the first edit, and analytics
      // would otherwise report them as part of the page URL.
      const { pathname, search } = window.location;
      window.history.replaceState(window.history.state, '', pathname + search);
    }
    readLink();
    // Opening a link in the same tab fires both. Analytics listens to popstate, so go first.
    window.addEventListener('popstate', readLink, true);
    window.addEventListener('hashchange', readLink);
    return () => {
      window.removeEventListener('popstate', readLink, true);
      window.removeEventListener('hashchange', readLink);
    };
  }, []);

  const { hasSpine, hasCover, hasFlap, usesPrinterSpine } = bookRules(inputs);
  const book = calculateBook(inputs);
  const result = book.ok ? book : null;
  let errorMsg: string | undefined;
  if (!book.ok) {
    errorMsg =
      'missing' in book
        ? t.missing.replace('{field}', String(t[book.missing]))
        : dict.calc.errors[book.error];
  }

  const fields = (
    <div className="flex flex-col gap-8">
      <div role="status" className={fromLink ? 'text-[13px] leading-relaxed text-body' : 'sr-only'}>
        {fromLink && t.fromLink}
      </div>
      <FieldGroup title={t.bookGroup}>
        <SelectField
          label={t.binding}
          value={binding}
          options={[
            { value: 'perfect', label: t.bindingPerfect },
            { value: 'saddle', label: t.bindingSaddle },
            { value: 'case', label: t.bindingCase },
          ]}
          onChange={(v) => patch({ binding: asBinding(v) })}
        />
        <NumberField
          label={t.pages}
          value={pages}
          onChange={(v) => patch({ pages: v })}
          suffix={t.pagesUnit}
          helper={t.pagesHelper}
        />
        {hasSpine && (
          <>
            <SelectField
              label={t.multiple}
              value={multiple}
              options={PAGE_MULTIPLES.map((n) => ({
                value: n,
                label: t.multipleOption.replace('{n}', n),
              }))}
              onChange={(v) => patch({ multiple: v })}
              helper={t.multipleHelper}
            />
            <SelectField
              label={t.paper}
              value={paper}
              options={[
                ...PAPER_STOCKS.map((stock) => ({
                  value: stock.id,
                  label: stockName(stock, t.papers),
                })),
                { value: 'custom', label: t.custom },
              ]}
              onChange={choosePaper}
            />
            <NumberField
              label={t.sheetMm}
              value={sheetMm}
              onChange={(v) => patch({ sheetMm: v, paper: 'custom' })}
              suffix="mm"
              helper={t.sheetMmHelper}
            />
            <NumberField
              label={t.allowance}
              value={allowance}
              onChange={(v) => patch({ allowance: v })}
              suffix="mm"
              helper={t.allowanceHelper}
            />
          </>
        )}
      </FieldGroup>

      <FieldGroup title={hasCover ? t.coverGroup : t.interiorGroup}>
        <SelectField
          label={t.size}
          value={size}
          options={[
            ...Object.entries(BOOK_SIZES).map(([id, [w, h]]) => ({
              value: id,
              label: `${id} (${w} × ${h} mm)`,
            })),
            { value: 'custom', label: t.custom },
          ]}
          onChange={(v) => patch({ size: v, ...sizeFields(v) })}
        />
        <NumberField
          label={t.bleed}
          value={bleed}
          onChange={(v) => patch({ bleed: v })}
          suffix="mm"
          helper={t.bleedHelper}
        />
        {size === 'custom' && (
          <>
            <NumberField
              label={t.width}
              value={width}
              onChange={(v) => patch({ width: v })}
              suffix="mm"
            />
            <NumberField
              label={t.height}
              value={height}
              onChange={(v) => patch({ height: v })}
              suffix="mm"
            />
          </>
        )}
        {hasFlap && (
          <>
            <NumberField
              label={t.flap}
              value={flap}
              onChange={(v) => patch({ flap: v })}
              suffix="mm"
              helper={t.flapHelper}
            />
            <NumberField
              label={t.printerSpine}
              value={printerSpine}
              onChange={(v) => patch({ printerSpine: v })}
              suffix="mm"
              helper={t.printerSpineHelper}
            />
          </>
        )}
      </FieldGroup>
      {!hasCover && <p className="m-0 text-[13px] leading-relaxed text-body">{t.caseNote}</p>}
    </div>
  );

  const spineValue =
    result?.spineMm != null ? `${round(result.spineMm)} mm` : result ? t.noSpine : '—';
  const spineLabel = usesPrinterSpine ? t.printerSpineLabel : t.spineLabel;
  const estimate = result?.spine;
  const cover = result?.cover;
  const coverValue = cover ? `${round(cover.size.widthMm)} × ${round(cover.size.heightMm)} mm` : '';

  const rows = [];
  if (usesPrinterSpine && estimate?.spineMm != null) {
    rows.push({ label: t.calculatedSpine, value: `${round(estimate.spineMm)} mm` });
  }
  if (estimate && hasSpine) {
    rows.push({ label: t.leavesLabel, value: `${estimate.leaves}${t.leavesUnit}` });
  }

  const results = (
    <ResultPanel
      resultLabel={dict.calc.result}
      alert={errorMsg}
      primaryLabel={spineLabel}
      primaryValue={spineValue}
      primaryAction={
        result?.spineMm != null ? (
          <CopyButton value={spineValue} label={`${spineLabel} ${dict.calc.copy}`} />
        ) : undefined
      }
      diagram={
        cover ? (
          <div className="mt-5 border-t border-hairline pt-5">
            <div className="mb-1.5 text-[13px] text-mute">{t.coverLabel}</div>
            <div className="mb-5 flex items-center gap-2.5">
              <div className="text-2xl font-semibold tabular-nums text-ink">{coverValue}</div>
              <CopyButton value={coverValue} label={`${t.coverLabel} ${dict.calc.copy}`} />
            </div>
            <CoverSpread
              input={cover.input}
              cover={cover.size}
              labels={t.panels}
              caption={t.previewCaption}
            />
          </div>
        ) : undefined
      }
      rows={rows}
      actions={
        <>
          <PageFitNote t={t} inputs={inputs} onApply={(total) => patch({ pages: String(total) })} />
          <PaperCompare t={t} inputs={inputs} onChoose={choosePaper} />
          <CoverActions
            t={t}
            inputs={inputs}
            ready={result !== null}
            spineMm={result?.spineMm ?? null}
            cover={cover?.input ?? null}
          />
        </>
      }
      note={
        hasSpine ? (
          <>
            {t.note}{' '}
            <a
              href={PAPER_SOURCE.url}
              target="_blank"
              rel="noreferrer"
              className="whitespace-nowrap text-link underline underline-offset-2"
            >
              {t.sourceName}
            </a>{' '}
            ({t.sourceDates})
          </>
        ) : (
          t.saddleNote
        )
      }
    />
  );

  return (
    <CalculatorShell
      eyebrow={eyebrow}
      title={title}
      desc={desc}
      backHref={`/${locale}`}
      backLabel={dict.calc.back}
      inputsLabel={dict.calc.inputs}
      inputs={fields}
      results={
        <div className="flex flex-col gap-4">
          {results}
          <InteriorCheck
            t={t}
            inputs={inputs}
            value={state.interior}
            onChange={(read) => dispatch({ type: 'interior', read })}
            onApplyPages={(count) => patch({ pages: String(count) })}
          />
          {hasCover && (
            <CoverCheck
              t={t.check}
              input={cover?.input ?? null}
              value={state.cover}
              onChange={(read) => dispatch({ type: 'cover', read })}
            />
          )}
          <FinalChecklist t={t} locale={locale} book={state} dispatch={dispatch} />
        </div>
      }
      guideTitle={dict.calc.guideTitle}
      guide={t.guide}
    />
  );
}

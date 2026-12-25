'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  calculateCover,
  calculateSpine,
  PAPER_SOURCE,
  PAPER_STOCKS,
  validateCover,
  validateSpine,
} from '@/lib/calculations';
import {
  BOOK_SIZES,
  DEFAULT_INPUTS,
  paperFields,
  sizeFields,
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
import { ResultPanel } from './ResultPanel';
import { round, toNum } from './number';

function asBinding(value: string): BookInputs['binding'] {
  return value === 'saddle' ? 'saddle' : value === 'case' ? 'case' : 'perfect';
}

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
  const [inputs, setInputs] = useState(DEFAULT_INPUTS);
  const [fromLink, setFromLink] = useState(false);
  const { binding, pages, paper, sheetMm, allowance, size, width, height } = inputs;
  const { printerSpine, flap, bleed } = inputs;
  const patch = (change: Partial<BookInputs>) => setInputs((prev) => ({ ...prev, ...change }));

  useEffect(() => {
    function readLink() {
      const shared = decodeInputs(window.location.hash);
      if (!shared) return;
      setInputs(shared);
      setFromLink(true);
      // Drop the values from the address: they go stale on the first edit, and analytics
      // would otherwise report them as part of the page URL.
      const { pathname, search } = window.location;
      window.history.replaceState(window.history.state, '', pathname + search);
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  const isPerfect = binding === 'perfect';
  const hasSpine = binding !== 'saddle';
  const hasCover = binding !== 'case';
  const usesPrinterSpine = isPerfect && printerSpine !== '';

  function calculate() {
    const fail = (error: keyof typeof dict.calc.errors) => ({
      result: null,
      errorMsg: dict.calc.errors[error],
    });

    // Only the fields this result depends on; an empty one must not count as 0.
    const needed = [
      ...(usesPrinterSpine ? [[t.printerSpine, printerSpine]] : [[t.pages, pages]]),
      ...(hasSpine && !usesPrinterSpine
        ? [
            [t.sheetMm, sheetMm],
            [t.allowance, allowance],
          ]
        : []),
      ...(hasCover
        ? [
            [t.width, width],
            [t.height, height],
            [t.bleed, bleed],
          ]
        : []),
    ];
    const empty = needed.find(([, value]) => Number.isNaN(parseFloat(value)));
    if (empty) return { result: null, errorMsg: t.missing.replace('{field}', empty[0]) };

    const spineInput = {
      binding,
      pages: toNum(pages),
      sheetMm: toNum(sheetMm),
      allowanceMm: toNum(allowance),
    };
    const spineCheck = validateSpine(spineInput);
    if (!spineCheck.ok && !usesPrinterSpine) return fail(spineCheck.error);
    const spine = spineCheck.ok ? calculateSpine(spineInput) : null;

    const givenMm = usesPrinterSpine ? toNum(printerSpine) : null;
    if (givenMm === 0) return fail('positive');
    const spineMm = givenMm ?? spine?.spineMm ?? null;
    if (!hasCover) return { result: { spine, spineMm, cover: null }, errorMsg: null };

    const coverInput = {
      trimWmm: toNum(width),
      trimHmm: toNum(height),
      spineMm: spineMm ?? 0,
      flapMm: isPerfect ? toNum(flap) : 0,
      bleedMm: toNum(bleed),
    };
    const coverCheck = validateCover(coverInput);
    if (!coverCheck.ok) return fail(coverCheck.error);
    const cover = { input: coverInput, size: calculateCover(coverInput) };
    return { result: { spine, spineMm, cover }, errorMsg: null };
  }
  const { result, errorMsg } = calculate();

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
              label={t.paper}
              value={paper}
              options={[
                ...PAPER_STOCKS.map(({ id, kind, gsm }) => ({
                  value: id,
                  label: `${t.papers[kind]} ${gsm}g`,
                })),
                { value: 'custom', label: t.custom },
              ]}
              onChange={(v) => patch({ paper: v, ...paperFields(v) })}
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

      {hasCover ? (
        <FieldGroup title={t.coverGroup}>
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
          {isPerfect && (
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
      ) : (
        <p className="m-0 text-[13px] leading-relaxed text-body">{t.caseNote}</p>
      )}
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
      alert={errorMsg ?? (estimate?.warnPageMultiple ? t.warn : undefined)}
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
        <CoverActions
          t={t}
          inputs={inputs}
          ready={result !== null}
          spineMm={result?.spineMm ?? null}
          cover={cover?.input ?? null}
        />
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
          {hasCover && <CoverCheck t={t.check} input={cover?.input ?? null} />}
        </div>
      }
      guideTitle={dict.calc.guideTitle}
      guide={t.guide}
    />
  );
}

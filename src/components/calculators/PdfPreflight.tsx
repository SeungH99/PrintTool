'use client';

import { useState } from 'react';
import type { PdfAnalysis } from '@/lib/preflight/analyze';
import { buildPreflightReport, type PreflightStatus } from '@/lib/preflight/report';
import { renderFirstPage } from '@/lib/preflight/thumbnail';
import { trackEvent } from '@/lib/analytics';
import { MAX_PDF_BYTES } from '@/lib/utils/limits';
import type { CalculatorProps } from './types';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { CalculatorHeader } from './CalculatorHeader';
import { Dropzone } from './Dropzone';
import { round } from './number';

type Phase = 'empty' | 'analyzing' | 'complete' | 'error';

export function PdfPreflight({ dict, locale, eyebrow, title, desc }: CalculatorProps) {
  const t = dict.calc.pdf;
  const [phase, setPhase] = useState<Phase>('empty');
  const [filename, setFilename] = useState('');
  const [analysis, setAnalysis] = useState<PdfAnalysis | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);

  async function handleFile(file: File) {
    setFilename(file.name);
    setThumb(null);
    setPhase('analyzing');
    try {
      // Guard against multi-hundred-MB files that would exhaust browser memory.
      if (file.size > MAX_PDF_BYTES) throw new Error('File too large');
      const buffer = await file.arrayBuffer();
      const { analyzePdf } = await import('@/lib/preflight/analyze');
      setAnalysis(await analyzePdf(buffer));
      // Thumbnail is best-effort — a render failure must not fail the report.
      try {
        setThumb(await renderFirstPage(buffer, 420));
      } catch {
        setThumb(null);
      }
      setPhase('complete');
      trackEvent('tool_complete', { tool: 'pdf' });
    } catch {
      setAnalysis(null);
      setPhase('error');
    }
  }

  function reset() {
    setPhase('empty');
    setFilename('');
    setAnalysis(null);
    setThumb(null);
  }

  const status: Record<PreflightStatus, { tone: BadgeTone; text: string }> = {
    pass: { tone: 'success', text: t.statusPass },
    warn: { tone: 'warning', text: t.statusWarn },
    error: { tone: 'error', text: t.statusWarn },
    unknown: { tone: 'neutral', text: t.statusUnknown },
  };

  const report = analysis ? buildPreflightReport(analysis) : null;
  const warningReasons = {
    pageSize: t.statusWarn,
    trim: t.boxMissing,
    bleed: t.boxMissing,
    resolution: t.resolutionLow,
    color: t.colorDetected,
    fonts: t.fontsIncomplete,
  };

  return (
    <>
      <CalculatorHeader
        eyebrow={eyebrow}
        title={title}
        desc={desc}
        backHref={`/${locale}`}
        backLabel={dict.calc.back}
      />

      <section className="mx-auto max-w-page px-6 pb-16 pt-8">
        {(phase === 'empty' || phase === 'error') && (
          <Dropzone
            accept="application/pdf,.pdf"
            isError={phase === 'error'}
            onFile={(f) => void handleFile(f)}
            labels={t}
          />
        )}

        {phase === 'analyzing' && (
          <div className="flex items-center gap-3 rounded-lg border border-hairline bg-elevated p-6">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-hairline border-t-ink" />
            <span className="text-sm font-medium text-ink">{t.analyzing}</span>
            <span className="text-xs text-mute">{filename}</span>
          </div>
        )}

        {phase === 'complete' && report && analysis && (
          <div className="flex flex-col gap-4">
            {thumb && (
              <div
                className="h-[380px] w-full rounded-lg border border-hairline bg-hairline-soft bg-contain bg-center bg-no-repeat"
                style={{ backgroundImage: `url(${thumb})` }}
                role="img"
                aria-label={t.previewAlt}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-elevated p-5">
              <div className="flex items-center gap-3">
                <span className="text-base font-semibold text-ink">
                  {report.overall === 'ok' ? t.overallOk : t.overallWarn}
                </span>
                <span className="truncate text-xs text-mute">{filename}</span>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-[13px] text-mute transition-colors hover:text-ink"
              >
                {t.reset}
              </button>
            </div>

            <div className="overflow-hidden rounded-lg border border-hairline bg-elevated">
              <div className="border-b border-hairline px-5 py-3.5 font-mono text-[11px] uppercase tracking-wider text-faint">
                {t.summaryTitle}
              </div>
              {report.items.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 border-b border-hairline px-5 py-3.5 last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink">{t.items[item.key]}</div>
                    {item.key === 'pageSize' && (
                      <div className="mt-0.5 text-xs tabular-nums text-mute">
                        {round(analysis.pageWidthMm, 1)} × {round(analysis.pageHeightMm, 1)} mm ·{' '}
                        {analysis.pageCount} {t.pages}
                      </div>
                    )}
                    {item.key === 'resolution' && analysis.minImageDpi !== null && (
                      <div className="mt-0.5 text-xs tabular-nums text-mute">
                        {round(analysis.minImageDpi, 1)} DPI
                      </div>
                    )}
                    {item.key === 'color' && analysis.colorMode === 'cmyk' && (
                      <div className="mt-0.5 text-xs uppercase text-mute">{analysis.colorMode}</div>
                    )}
                    {(item.status === 'warn' || item.status === 'error') && (
                      <div className="mt-0.5 text-xs text-mute">{warningReasons[item.key]}</div>
                    )}
                  </div>
                  <Badge tone={status[item.status].tone}>{status[item.status].text}</Badge>
                </div>
              ))}
            </div>

            <p className="rounded-md border border-hairline bg-hairline-soft px-4 py-3 text-xs leading-relaxed text-mute">
              {t.disclaimer}
            </p>
          </div>
        )}
      </section>
    </>
  );
}

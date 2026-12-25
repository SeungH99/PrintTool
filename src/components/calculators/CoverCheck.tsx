'use client';

import { useEffect, useRef, useState } from 'react';
import type { CoverInput, CoverResult } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { trackEvent } from '@/lib/analytics';
import { judgeCover, type CoverFile, type CoverJudgement } from '@/lib/cover/judge';
import { MAX_PDF_BYTES } from '@/lib/utils/limits';
import { Dropzone } from './Dropzone';
import { round } from './number';

type Labels = Dictionary['calc']['spine']['check'];
type State =
  | { phase: 'empty' }
  | { phase: 'error' }
  | { phase: 'reading'; name: string }
  | { phase: 'read'; name: string; file: CoverFile };

const sizeText = ({ widthMm, heightMm }: CoverResult) =>
  `${round(widthMm)} × ${round(heightMm)} mm`;

function verdictNote(t: Labels, judgement: CoverJudgement, input: CoverInput): string {
  const { verdict, widthDiffMm } = judgement;
  switch (verdict) {
    case 'match':
      return judgement.bleedAssumed ? `${t.bleedAssumed} ${t.matchNote}` : t.matchNote;
    case 'bleed':
      return t.bleedNote
        .replace('{need}', round(input.bleedMm))
        .replace('{have}', round(judgement.bleedMm));
    case 'width':
      return [
        (widthDiffMm < 0 ? t.widthNarrow : t.widthWide).replace(
          '{mm}',
          round(Math.abs(widthDiffMm)),
        ),
        input.spineMm > 0 ? t.widthHint : t.widthHintSaddle,
      ].join(' ');
    case 'swapped':
      return t.swappedNote;
    case 'size':
      return t.sizeNote;
  }
}

function Verdict({ t, file, input }: { t: Labels; file: CoverFile; input: CoverInput }) {
  const judgement = judgeCover(file, input);
  const { verdict, basis, need } = judgement;
  const rows = [
    [t.fileSize, sizeText(judgement.file)],
    [t.needSize, sizeText(need)],
  ];
  return (
    <>
      <div
        className={`rounded-md border px-4 py-3.5 ${
          verdict === 'match'
            ? 'border-hairline bg-hairline-soft'
            : 'border-[#f6dca8] bg-warning-soft'
        }`}
      >
        <div className="text-base font-semibold text-ink">{t[verdict]}</div>
        <p className="m-0 mt-1 text-[13px] leading-relaxed text-body">
          {verdictNote(t, judgement, input)}
        </p>
      </div>
      <dl className="m-0 mt-3">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-4 border-b border-hairline py-3 text-sm"
          >
            <dt className="text-body">{label}</dt>
            <dd className="m-0 text-right font-medium tabular-nums text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-3 text-xs leading-relaxed text-mute">
        {basis === 'trim' ? t.basisTrim : t.basisPage}
      </p>
      {file.pageCount > 1 && (
        <p className="m-0 mt-1 text-xs leading-relaxed text-mute">
          {t.firstPage.replace('{pages}', String(file.pageCount))}
        </p>
      )}
    </>
  );
}

/** Compares a finished cover PDF with the calculated size. The file never leaves the browser. */
export function CoverCheck({ t, input }: { t: Labels; input: CoverInput | null }) {
  const [state, setState] = useState<State>({ phase: 'empty' });
  const latest = useRef(0);

  async function select(file: File) {
    const id = ++latest.current;
    setState({ phase: 'reading', name: file.name });
    let next: State;
    try {
      if (file.size > MAX_PDF_BYTES) throw new Error('File too large');
      const [{ readCoverFile }, buffer] = await Promise.all([
        import('@/lib/cover/read-file'),
        file.arrayBuffer(),
      ]);
      if (id !== latest.current) return; // dropped before the costly parse
      const cover = await readCoverFile(new Uint8Array(buffer));
      next = { phase: 'read', name: file.name, file: cover };
    } catch {
      next = { phase: 'error' };
    }
    if (id !== latest.current) return; // another file was chosen meanwhile
    setState(next);
    if (next.phase === 'read') trackEvent('tool_complete', { tool: 'cover-check' });
  }

  function reset() {
    latest.current++;
    setState({ phase: 'empty' });
  }

  const hasFile = state.phase === 'reading' || state.phase === 'read';

  // The control that was just used leaves the page, which drops keyboard focus on the body.
  const card = useRef<HTMLElement>(null);
  const hadFile = useRef(hasFile);
  useEffect(() => {
    if (hadFile.current === hasFile) return;
    hadFile.current = hasFile;
    if (document.activeElement !== document.body) return;
    const control = card.current?.querySelector<HTMLElement>(hasFile ? 'button' : 'input');
    control?.focus({ preventScroll: true });
  }, [hasFile]);

  return (
    <section
      ref={card}
      // While a file is shown there is no Dropzone, and the browser would open a dropped PDF.
      onDragOver={hasFile ? (e) => e.preventDefault() : undefined}
      onDrop={
        hasFile
          ? (e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) void select(file);
            }
          : undefined
      }
      className="rounded-lg border border-hairline bg-elevated p-6"
    >
      <h2 className="m-0 text-lg font-semibold tracking-tight">{t.title}</h2>
      <p className="m-0 mb-4 mt-1.5 text-[13px] leading-relaxed text-body">{t.desc}</p>

      {!hasFile && (
        <Dropzone
          accept="application/pdf,.pdf"
          isError={state.phase === 'error'}
          onFile={(file) => void select(file)}
          labels={t}
        />
      )}
      {hasFile && (
        <div className="mb-3 flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate font-medium text-ink">{state.name}</span>
          <button
            type="button"
            onClick={reset}
            className="shrink-0 text-[13px] text-link underline underline-offset-2"
          >
            {t.change}
          </button>
        </div>
      )}
      <div role="status">
        {state.phase === 'error' && (
          <span className="sr-only">
            {t.errTitle}. {t.errDesc}
          </span>
        )}
        {state.phase === 'reading' && <p className="m-0 text-sm text-body">{t.reading}</p>}
        {state.phase === 'read' &&
          (input ? (
            <Verdict t={t} file={state.file} input={input} />
          ) : (
            <p className="m-0 text-sm text-body">{t.needInputs}</p>
          ))}
      </div>
    </section>
  );
}

'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { trackEvent } from '@/lib/analytics';
import type { ReadFile } from '@/lib/checklist/state';
import { MAX_PDF_BYTES } from '@/lib/utils/limits';
import { Dropzone, type DropzoneLabels } from './Dropzone';

type State = { phase: 'idle' } | { phase: 'error' } | { phase: 'reading'; name: string };

/** Takes a PDF, reads it in the browser and shows what the host makes of it. */
export function PdfCheckCard<T>({
  labels,
  tool,
  loadReader,
  value,
  onChange,
  children,
}: {
  labels: DropzoneLabels & { title: string; desc: string; change: string; reading: string };
  /** Name reported to analytics once a file has been read. */
  tool: string;
  /** Loads the PDF code on demand, so the page does not carry it. */
  loadReader: () => Promise<(bytes: Uint8Array) => Promise<T>>;
  /** The file that was read. The host keeps it, as other parts of the page use it too. */
  value: ReadFile<T> | null;
  onChange: (value: ReadFile<T> | null) => void;
  children: (file: T) => ReactNode;
}) {
  const [state, setState] = useState<State>({ phase: 'idle' });
  const latest = useRef(0);
  const titleId = useId();

  async function select(file: File) {
    const id = ++latest.current;
    setState({ phase: 'reading', name: file.name });
    onChange(null);
    let read: ReadFile<T>;
    try {
      if (file.size > MAX_PDF_BYTES) throw new Error('File too large');
      const [parse, buffer] = await Promise.all([loadReader(), file.arrayBuffer()]);
      if (id !== latest.current) return; // dropped before the costly parse
      read = { name: file.name, file: await parse(new Uint8Array(buffer)) };
    } catch {
      if (id === latest.current) setState({ phase: 'error' });
      return;
    }
    if (id !== latest.current) return; // another file was chosen meanwhile
    setState({ phase: 'idle' });
    onChange(read);
    trackEvent('tool_complete', { tool });
  }

  // A file still being read must not reach the host once this card is gone.
  useEffect(
    () => () => {
      latest.current++;
    },
    [],
  );

  function reset() {
    latest.current++;
    setState({ phase: 'idle' });
    onChange(null);
  }

  const name = state.phase === 'reading' ? state.name : value?.name;
  const hasFile = name !== undefined;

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
      aria-labelledby={titleId}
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
      <h2 id={titleId} className="m-0 text-lg font-semibold tracking-tight">
        {labels.title}
      </h2>
      <p className="m-0 mb-4 mt-1.5 text-[13px] leading-relaxed text-body">{labels.desc}</p>

      {!hasFile && (
        <Dropzone
          accept="application/pdf,.pdf"
          isError={state.phase === 'error'}
          onFile={(file) => void select(file)}
          labels={labels}
        />
      )}
      {hasFile && (
        <div className="mb-3 flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate font-medium text-ink">{name}</span>
          <button
            type="button"
            onClick={reset}
            className="shrink-0 text-[13px] text-link underline underline-offset-2"
          >
            {labels.change}
          </button>
        </div>
      )}
      {/* Not atomic: an edited input should announce what changed, not the whole result. */}
      <div role="status" aria-atomic={false}>
        {state.phase === 'error' && (
          <span className="sr-only">
            {labels.errTitle}. {labels.errDesc}
          </span>
        )}
        {state.phase === 'reading' && <p className="m-0 text-sm text-body">{labels.reading}</p>}
        {state.phase === 'idle' && value && children(value.file)}
      </div>
    </section>
  );
}

/** The one-line verdict on a file, with what it means below it. */
export function VerdictBox({
  isGood,
  title,
  children,
}: {
  isGood: boolean;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`rounded-md border px-4 py-3.5 ${
        isGood ? 'border-hairline bg-hairline-soft' : 'border-[#f6dca8] bg-warning-soft'
      }`}
    >
      <div className="text-base font-semibold text-ink">{title}</div>
      {children && <p className="m-0 mt-1 text-[13px] leading-relaxed text-body">{children}</p>}
    </div>
  );
}

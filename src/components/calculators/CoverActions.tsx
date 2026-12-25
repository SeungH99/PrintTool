'use client';

import { useState } from 'react';
import type { CoverInput } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { buttonClass } from '@/components/ui/buttonClass';
import { trackEvent } from '@/lib/analytics';
import type { BookInputs } from '@/lib/cover/inputs';
import { buildInquiry } from '@/lib/cover/inquiry';
import { encodeInputs } from '@/lib/cover/link';

interface Message {
  text: string;
  /** Shown for manual copying when the clipboard is blocked. */
  fallback?: string;
  /** The inputs it was about; the message is dropped once they change. */
  inputs: BookInputs;
}

function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start the download after this call returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** What to do with the calculated cover: template, questions for the printer, shareable link. */
export function CoverActions({
  t,
  inputs,
  ready,
  spineMm,
  cover,
}: {
  t: Dictionary['calc']['spine'];
  inputs: BookInputs;
  /** False while an input error leaves no result to act on. */
  ready: boolean;
  spineMm: number | null;
  cover: CoverInput | null;
}) {
  const a = t.actions;
  const [message, setMessage] = useState<Message | null>(null);
  const [making, setMaking] = useState(false);
  const isCase = inputs.binding === 'case';
  const inquiry = ready ? buildInquiry(inputs, spineMm, t) : null;
  const shown = message?.inputs === inputs ? message : null;
  const secondary = `${buttonClass({ variant: 'secondary' })} disabled:cursor-not-allowed disabled:opacity-50`;

  async function makeTemplate() {
    if (!cover) return;
    setMaking(true);
    try {
      const { buildCoverTemplate, templateFileName } = await import('@/lib/cover/template');
      download(await buildCoverTemplate(cover), templateFileName(cover));
      setMessage({ text: a.templateReady, inputs });
      trackEvent('tool_complete', { tool: 'cover-template' });
    } catch (error) {
      const text = error instanceof RangeError ? a.templateTooLarge : a.templateFailed;
      setMessage({ text, inputs });
    } finally {
      setMaking(false);
    }
  }

  async function copy(value: string, done: string, tool: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage({ text: done, inputs });
      trackEvent('tool_complete', { tool });
    } catch {
      setMessage({ text: a.copyFailed, fallback: value, inputs });
    }
  }

  function copyLink() {
    const { origin, pathname } = window.location;
    void copy(`${origin}${pathname}#${encodeInputs(inputs)}`, a.linkCopied, 'cover-link');
  }

  return (
    <div className="flex flex-col gap-3 border-t border-hairline pt-5 text-xs leading-relaxed text-mute">
      <div className="flex flex-wrap gap-2">
        {!isCase && (
          <button
            type="button"
            disabled={!cover || making}
            onClick={() => void makeTemplate()}
            className={`${buttonClass()} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {a.template}
          </button>
        )}
        <button
          type="button"
          disabled={!inquiry}
          onClick={() => inquiry && void copy(inquiry, a.inquiryCopied, 'cover-inquiry')}
          className={secondary}
        >
          {a.inquiry}
        </button>
        <button type="button" onClick={copyLink} className={secondary}>
          {a.link}
        </button>
      </div>

      <div role="status" className={shown ? 'text-[13px] text-ink' : 'sr-only'}>
        {shown?.text}
      </div>
      {shown?.fallback && (
        <p className="m-0 select-all whitespace-pre-wrap break-all rounded-sm bg-hairline-soft p-3 text-body">
          {shown.fallback}
        </p>
      )}

      <p className="m-0">{isCase ? a.inquiryCaseNote : a.templateNote}</p>
      {inquiry && (
        <details>
          <summary className="cursor-pointer text-[13px] text-body">{a.inquiryPreview}</summary>
          <p className="m-0 mt-2 whitespace-pre-wrap rounded-sm bg-hairline-soft p-3 text-[13px] text-body [overflow-wrap:anywhere]">
            {inquiry}
          </p>
        </details>
      )}
    </div>
  );
}

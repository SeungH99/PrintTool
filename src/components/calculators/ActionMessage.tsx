import { trackEvent } from '@/lib/analytics';

export interface Message {
  text: string;
  /** Shown for manual copying when the clipboard is blocked. */
  fallback?: string;
}

/** Copies text and says how it went. A blocked clipboard gives the text to copy by hand. */
export async function copyWithMessage(
  value: string,
  { done, failed, tool }: { done: string; failed: string; tool: string },
): Promise<Message> {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    return { text: failed, fallback: value };
  }
  trackEvent('tool_complete', { tool });
  return { text: done };
}

/** Says what a button just did. Stays on the page while empty, so changes are announced. */
export function ActionMessage({ message }: { message: Message | null }) {
  return (
    <>
      <div role="status" className={message ? 'text-[13px] text-ink' : 'sr-only'}>
        {message?.text}
      </div>
      {message?.fallback && (
        <textarea
          readOnly
          rows={4}
          value={message.fallback}
          aria-label={message.text}
          onFocus={(e) => e.target.select()}
          className="w-full rounded-sm border border-hairline bg-hairline-soft p-3 text-body"
        />
      )}
    </>
  );
}

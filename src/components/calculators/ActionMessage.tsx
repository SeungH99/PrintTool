export interface Message {
  text: string;
  /** Shown for manual copying when the clipboard is blocked. */
  fallback?: string;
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

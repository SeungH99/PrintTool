import type { CoverInput, CoverResult } from '@/lib/calculations';
import { round } from './number';

export interface CoverSpreadLabels {
  back: string;
  front: string;
  spine: string;
  flap: string;
}

/** The flat cover drawn to scale, outside face up: flap, back, spine, front, flap. */
export function CoverSpread({
  input,
  cover,
  labels,
  caption,
}: {
  input: CoverInput;
  cover: CoverResult;
  labels: CoverSpreadLabels;
  caption: string;
}) {
  const { trimWmm, spineMm, flapMm, bleedMm } = input;
  const { widthMm, heightMm } = cover;
  const flap = { label: labels.flap, mm: flapMm };
  const panels = [
    flap,
    { label: labels.back, mm: trimWmm },
    { label: null, mm: spineMm }, // spine: labelled above, too narrow for text
    { label: labels.front, mm: trimWmm },
    flap,
  ];

  return (
    <div className="flex flex-col items-center gap-2 text-xs text-mute">
      {spineMm > 0 && (
        <span className="tabular-nums text-link">
          {labels.spine} {round(spineMm)}
        </span>
      )}
      <div
        className="relative border border-dashed border-warning bg-warning-soft"
        style={{
          width: `min(100%, ${Math.round((190 * widthMm) / heightMm)}px)`,
          aspectRatio: `${widthMm} / ${heightMm}`,
        }}
        aria-hidden="true"
      >
        <div
          className="absolute flex border border-mute bg-elevated"
          style={{
            inset: `${(bleedMm / heightMm) * 100}% ${(bleedMm / widthMm) * 100}%`,
          }}
        >
          {panels.map(({ label, mm }, i) =>
            mm > 0 ? (
              <div
                key={i}
                className={
                  label
                    ? 'flex min-w-0 flex-col items-center justify-center overflow-hidden border-l border-hairline first:border-l-0'
                    : 'min-w-px bg-link'
                }
                style={{ flex: `${mm} 1 0` }}
              >
                {label && mm / widthMm > 0.12 && (
                  <>
                    <span className="whitespace-nowrap text-body">{label}</span>
                    <span className="tabular-nums">{round(mm, 0)}</span>
                  </>
                )}
              </div>
            ) : null,
          )}
        </div>
      </div>
      <span className="text-center leading-relaxed [word-break:keep-all]">{caption}</span>
    </div>
  );
}

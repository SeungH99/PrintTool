import type { Dictionary } from '@/i18n/dictionaries/ko';
import { bookRules, comparePapers } from '@/lib/cover/calculate';
import { stockName, type BookInputs } from '@/lib/cover/inputs';
import { round } from './number';

function diffText(diffMm: number): string {
  const size = round(Math.abs(diffMm));
  const sign = size === '0.0' ? '' : diffMm < 0 ? '−' : '+';
  return `${sign}${size} mm`;
}

/** The spine on every listed paper, each of which can be chosen from here. */
export function PaperCompare({
  t,
  inputs,
  onChoose,
}: {
  t: Dictionary['calc']['spine'];
  inputs: BookInputs;
  onChoose: (paper: string) => void;
}) {
  const rows = comparePapers(inputs);
  if (rows.length === 0) return null;
  const c = t.compare;
  const cell = 'py-2 text-right tabular-nums whitespace-nowrap';
  return (
    <details className="mb-5 border-t border-hairline pt-4">
      <summary className="cursor-pointer text-sm font-medium text-ink">{c.title}</summary>
      <p className="m-0 mt-2 text-xs leading-relaxed text-mute">
        {bookRules(inputs).usesPrinterSpine ? c.printerNote : c.note}
      </p>
      <table className="mt-2 w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-hairline text-left text-mute">
            <th scope="col" className="py-2 font-medium">
              {c.paper}
            </th>
            <th scope="col" className={`${cell} font-medium`}>
              {c.spine}
            </th>
            <th scope="col" className={`${cell} pl-3 font-medium`}>
              {c.diff}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isCurrent = row.id === inputs.paper;
            return (
              <tr key={row.id} className="border-b border-hairline last:border-0">
                <td className="py-0">
                  <label className="flex cursor-pointer items-center gap-2.5 py-2">
                    <input
                      type="radio"
                      autoComplete="off" // see NumberField
                      name="compare-paper"
                      checked={isCurrent}
                      onChange={() => onChoose(row.id)}
                      className="shrink-0 accent-ink"
                    />
                    <span className="min-w-0">
                      <span className="text-ink">{stockName(row, t.papers)}</span>{' '}
                      <span className="whitespace-nowrap text-xs text-mute">{row.sheetMm} mm</span>
                    </span>
                  </label>
                </td>
                <td className={`${cell} font-medium text-ink`}>{round(row.spineMm)} mm</td>
                <td className={`${cell} pl-3 text-body`}>
                  {isCurrent ? c.current : row.diffMm === null ? '—' : diffText(row.diffMm)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}

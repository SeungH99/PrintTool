'use client';

import type { CoverInput, CoverResult } from '@/lib/calculations';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import type { ReadFile } from '@/lib/checklist/state';
import { judgeCover, type CoverFile, type CoverJudgement } from '@/lib/cover/judge';
import { PdfCheckCard, VerdictBox } from './PdfCheckCard';
import { round } from './number';

type Labels = Dictionary['calc']['spine']['check'];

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
      <VerdictBox isGood={verdict === 'match'} title={t[verdict]}>
        {verdictNote(t, judgement, input)}
      </VerdictBox>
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
export function CoverCheck({
  t,
  input,
  value,
  onChange,
}: {
  t: Labels;
  input: CoverInput | null;
  value: ReadFile<CoverFile> | null;
  onChange: (value: ReadFile<CoverFile> | null) => void;
}) {
  return (
    <PdfCheckCard
      labels={t}
      tool="cover-check"
      loadReader={async () => (await import('@/lib/cover/read-file')).readCoverFile}
      value={value}
      onChange={onChange}
    >
      {(file) =>
        input ? (
          <Verdict t={t} file={file} input={input} />
        ) : (
          <p className="m-0 text-sm text-body">{t.needInputs}</p>
        )
      }
    </PdfCheckCard>
  );
}

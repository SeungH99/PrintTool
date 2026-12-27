'use client';

import { useRef } from 'react';
import type { Dictionary } from '@/i18n/dictionaries/ko';
import { Button } from '@/components/ui/Button';
import type { ReadFile } from '@/lib/checklist/state';
import { bookRules, interiorTarget } from '@/lib/cover/calculate';
import type { BookInputs } from '@/lib/cover/inputs';
import {
  judgeInterior,
  pageRanges,
  type InteriorJudgement,
  type InteriorTarget,
  type PageGroup,
} from '@/lib/interior/judge';
import { interiorTitle } from '@/lib/interior/title';
import type { PageSize } from '@/lib/pdf/geometry';
import { PdfCheckCard, VerdictBox } from './PdfCheckCard';
import { round, toNum } from './number';

type Labels = Dictionary['calc']['spine'];

const MAX_GROUPS = 10;

const sizeText = (widthMm: number, heightMm: number) => `${round(widthMm)} × ${round(heightMm)}`;

function Group({ t, group, target }: { t: Labels; group: PageGroup; target: InteriorTarget }) {
  const i = t.interior;
  const { verdict, size, bleedMm, pages } = group;
  const { text, rest } = pageRanges(pages);
  return (
    <li className="border-b border-hairline py-3 text-[13px] leading-relaxed text-body">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-sm font-medium text-ink">{i.verdicts[verdict]}</span>
        <span className="tabular-nums">{sizeText(size.widthMm, size.heightMm)} mm</span>
      </div>
      <div className="tabular-nums [overflow-wrap:anywhere]">
        {i.pages.replace('{pages}', text)}
        {rest > 0 && ` ${i.morePages.replace('{n}', String(rest))}`}
      </div>
      {verdict !== 'ok' && (
        <div>
          {i.notes[verdict]
            .replace(
              '{need}',
              verdict === 'size' ? sizeText(target.trimWmm, target.trimHmm) : round(target.bleedMm),
            )
            .replace('{have}', round(bleedMm))}
        </div>
      )}
    </li>
  );
}

function PageCheck({
  t,
  judgement,
  target,
}: {
  t: Labels;
  judgement: InteriorJudgement;
  target: InteriorTarget;
}) {
  const i = t.interior;
  const { groups, problems, coverLikely } = judgement;
  const isAllOk = groups.every((g) => g.verdict === 'ok');
  return (
    <>
      <VerdictBox isGood={problems === 0} title={interiorTitle(judgement, i)}>
        {coverLikely ? i.coverLikely : isAllOk && i.allOkNote}
      </VerdictBox>
      {!(isAllOk && groups.length === 1) && (
        <ul className="m-0 mt-1 list-none p-0">
          {groups.slice(0, MAX_GROUPS).map((group) => (
            <Group key={group.pages[0]} t={t} group={group} target={target} />
          ))}
        </ul>
      )}
      {groups.length > MAX_GROUPS && (
        <p className="m-0 mt-3 text-[13px] text-body">
          {i.moreGroups.replace('{n}', String(groups.length - MAX_GROUPS))}
        </p>
      )}
      {groups.some((g) => g.bleedAssumed) && (
        <p className="m-0 mt-3 text-xs leading-relaxed text-mute">{t.check.bleedAssumed}</p>
      )}
    </>
  );
}

function PageCount({
  t,
  count,
  hasSpreads,
  inputs,
  onApply,
}: {
  t: Labels;
  count: number;
  /** Null while the size fields leave the pages unjudged. */
  hasSpreads: boolean | null;
  inputs: BookInputs;
  onApply: (count: number) => void;
}) {
  const i = t.interior;
  const box = useRef<HTMLDivElement>(null);
  const typed = toNum(inputs.pages);
  const canApply = hasSpreads === false && typed !== count;

  const notes: string[] = [];
  if (hasSpreads) notes.push(i.countSpreads);
  else if (typed === count) notes.push(i.countSame);
  else if (canApply) {
    notes.push(typed > 0 ? i.countDiffers.replace('{pages}', inputs.pages) : i.countEmpty);
    // The printer's spine does not follow the page count.
    if (bookRules(inputs).usesPrinterSpine) notes.push(t.fit.askAgain);
  }

  return (
    <div
      ref={box}
      role="group"
      aria-label={i.countLabel}
      tabIndex={-1}
      className="mb-4 outline-none focus-visible:ring-2 focus-visible:ring-link"
    >
      <div className="text-[13px] text-mute">{i.countLabel}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-2xl font-semibold tabular-nums text-ink">
          {count}
          {t.pagesUnit}
        </span>
        {canApply && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onApply(count);
              box.current?.focus({ preventScroll: true }); // the button is about to go away
            }}
          >
            {i.apply}
          </Button>
        )}
      </div>
      <p className="m-0 mt-1 text-[13px] leading-relaxed text-body">{notes.join(' ')}</p>
    </div>
  );
}

/** Counts the pages of the interior PDF and compares each with the book size. */
export function InteriorCheck({
  t,
  inputs,
  value,
  onChange,
  onApplyPages,
}: {
  t: Labels;
  inputs: BookInputs;
  value: ReadFile<PageSize[]> | null;
  onChange: (value: ReadFile<PageSize[]> | null) => void;
  onApplyPages: (count: number) => void;
}) {
  const i = t.interior;
  const target = interiorTarget(inputs);
  return (
    <PdfCheckCard
      labels={{ ...t.check, title: i.title, desc: i.desc, dropTitle: i.dropTitle }}
      tool="interior-check"
      loadReader={async () => (await import('@/lib/interior/read-file')).readInteriorFile}
      value={value}
      onChange={onChange}
    >
      {(file) => {
        const judgement = target && judgeInterior(file, target);
        return (
          <>
            <PageCount
              t={t}
              count={file.length}
              hasSpreads={judgement && judgement.hasSpreads}
              inputs={inputs}
              onApply={onApplyPages}
            />
            {judgement ? (
              <PageCheck t={t} judgement={judgement} target={target} />
            ) : (
              <p className="m-0 text-sm text-body">{t.check.needInputs}</p>
            )}
          </>
        );
      }}
    </PdfCheckCard>
  );
}

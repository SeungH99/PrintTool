export type PaperKind =
  | 'art'
  | 'snow'
  | 'white'
  | 'cream'
  | 'newplus'
  | 'rendezvous'
  | 'renoir';

export interface PaperStock {
  id: string;
  kind: PaperKind;
  gsm: number;
  sheetMm: number;
}

/** One print shop's working values. They are not our measurements or a mill specification. */
export const PAPER_SOURCE = {
  url: 'https://www.dbook.world/blog/book-spine-thickness-calculator',
  published: '2026-10-09',
  checked: '2026-12-25',
} as const;

// [gsm, thickness of one sheet in mm], copied from PAPER_SOURCE.
const SHEET_MM: Record<PaperKind, readonly (readonly [number, number])[]> = {
  cream: [[80, 0.09], [100, 0.114]],
  white: [[80, 0.09], [100, 0.114], [120, 0.134]],
  newplus: [[80, 0.08], [100, 0.095]],
  art: [[100, 0.081], [120, 0.097], [150, 0.123], [180, 0.149], [200, 0.173], [250, 0.222]],
  snow: [[100, 0.096], [120, 0.115], [150, 0.146], [180, 0.18], [200, 0.2], [250, 0.253]],
  rendezvous: [[105, 0.143], [130, 0.17], [160, 0.216]],
  renoir: [[120, 0.17]],
};

export const PAPER_STOCKS: readonly PaperStock[] = (Object.keys(SHEET_MM) as PaperKind[]).flatMap(
  (kind) => SHEET_MM[kind].map(([gsm, sheetMm]) => ({ id: `${kind}-${gsm}`, kind, gsm, sheetMm })),
);

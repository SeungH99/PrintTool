// Kept free of pdf-lib, so a page can judge sizes without loading it.

export interface SizeMm {
  widthMm: number;
  heightMm: number;
}

export interface Edges {
  left: number;
  bottom: number;
  right: number;
  top: number;
}

/** The size of one page as it is displayed, after rotation and scaling. */
export interface PageSize {
  page: SizeMm;
  /** Set only when the file marks a trim smaller than its sheet. */
  trim: (SizeMm & { /** Space for bleed in mm. */ margins: Edges; bleedMarked: boolean }) | null;
}

/** The sides as seen after one clockwise quarter turn. */
export const quarterTurn = ({ left, bottom, right, top }: Edges): Edges => ({
  left: bottom,
  top: left,
  right: top,
  bottom: right,
});

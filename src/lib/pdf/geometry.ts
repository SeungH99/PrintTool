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

/** Allowed difference of a full width or height. */
export const TOLERANCE_MM = 0.5;
/** Its share for the bleed on one side. */
export const SIDE_TOLERANCE_MM = TOLERANCE_MM / 2 + 1e-6;

export const near = (a: number, b: number, tolerance = TOLERANCE_MM) =>
  Math.abs(a - b) <= tolerance + 1e-6;
export const nearSize = (a: SizeMm, b: SizeMm) =>
  near(a.widthMm, b.widthMm) && near(a.heightMm, b.heightMm);

/** The sides as seen after one clockwise quarter turn. */
export const quarterTurn = ({ left, bottom, right, top }: Edges): Edges => ({
  left: bottom,
  top: left,
  right: top,
  bottom: right,
});

import type { CSSProperties } from "react";

/**
 * Colors of the sensitivity matrix: the cell is tinted green (value above the price)
 * or red (below), with an opacity that grows with the gap between value and price.
 * Within ±FAIR_BAND % the cell has no tint, like the "fairly valued" verdict.
 * The text keeps the theme's foreground color, so it is readable in light and dark.
 */
export const FAIR_BAND = 5; // % gap, same threshold as the verdict
export const FULL_AT = 40; // % gap at which the tint reaches its maximum
export const MIN_ALPHA = 0.12;
export const MAX_ALPHA = 0.55;

/** Opacity of the tint for a gap in %: 0 inside the fair band, then linear up to MAX_ALPHA at FULL_AT. */
export const sensitivityAlpha = (diff: number): number => {
  const gap = Math.abs(diff);
  if (gap <= FAIR_BAND) return 0;
  const k = Math.min((gap - FAIR_BAND) / (FULL_AT - FAIR_BAND), 1);
  return Math.round((MIN_ALPHA + k * (MAX_ALPHA - MIN_ALPHA)) * 1000) / 1000;
};

export interface CellLook {
  className: string;
  style?: CSSProperties;
}

/** Class and inline style of one matrix cell; `diff` is null when no value can be computed. */
export const sensitivityCellLook = (diff: number | null): CellLook => {
  if (diff === null) return { className: "bg-muted text-muted-foreground" };
  const alpha = sensitivityAlpha(diff);
  if (alpha === 0) return { className: "text-foreground" };
  const color = diff > 0 ? "--success" : "--destructive";
  return { className: "text-foreground", style: { backgroundColor: `hsl(var(${color}) / ${alpha})` } };
};

/** Legend strip: red (overvalued) on the left, no tint in the middle, green (undervalued) on the right. */
export const SENSITIVITY_LEGEND_GRADIENT =
  `linear-gradient(to right, hsl(var(--destructive) / ${MAX_ALPHA}), hsl(var(--destructive) / ${MIN_ALPHA}) 42%, ` +
  `transparent 45%, transparent 55%, hsl(var(--success) / ${MIN_ALPHA}) 58%, hsl(var(--success) / ${MAX_ALPHA}))`;

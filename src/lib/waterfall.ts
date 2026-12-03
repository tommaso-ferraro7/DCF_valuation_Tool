import type { DCFResult } from "./dcf";

export interface WaterfallRow {
  name: string;
  value: number; // signed amount of the step (PV of the year or of TV, or the EV)
  range: [number, number]; // [low, high] of the floating bar
  kind: "year" | "tv" | "ev";
}

const span = (from: number, to: number): [number, number] => [Math.min(from, to), Math.max(from, to)];

/**
 * Bars of the EV waterfall: each year and the TV move the running total from `cum`
 * to `cum + PV`; the last bar is the EV, from 0. Bars are [low, high] ranges, so a
 * negative step (or one that crosses zero) is drawn in the right place.
 */
export const waterfallRows = (r: DCFResult): WaterfallRow[] => {
  let cum = 0;
  const rows: WaterfallRow[] = r.rows.map((y) => {
    const from = cum;
    cum += y.pvFCF;
    return { name: `Y${y.year}`, value: y.pvFCF, range: span(from, cum), kind: "year" };
  });
  rows.push({ name: "TV", value: r.pvTerminalValue, range: span(cum, cum + r.pvTerminalValue), kind: "tv" });
  cum += r.pvTerminalValue;
  rows.push({ name: "EV", value: cum, range: span(0, cum), kind: "ev" });
  return rows;
};

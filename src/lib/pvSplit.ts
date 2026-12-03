import type { DCFResult } from "./dcf";

export interface PvSplit {
  flows: number; // sum of the PV of the 5 explicit-period flows (millions)
  tv: number; // PV of the terminal value (millions)
  flowsPct: number | null; // share of EV in %, null when the split cannot be drawn as shares
  tvPct: number | null;
}

/**
 * Split of the EV between the 5 explicit-period flows and the terminal value, for the
 * single horizontal bar of the PV chart. Shares only make sense when both parts are
 * >= 0 and EV > 0; otherwise (negative flows in total, negative TV) the percentages
 * are null and the chart shows only the amounts.
 */
export const pvSplit = (r: DCFResult): PvSplit => {
  const flows = r.sumPV;
  const tv = r.pvTerminalValue;
  const ev = r.enterpriseValue;
  if (!(ev > 0) || flows < 0 || tv < 0) return { flows, tv, flowsPct: null, tvPct: null };
  return { flows, tv, flowsPct: (flows / ev) * 100, tvPct: (tv / ev) * 100 };
};

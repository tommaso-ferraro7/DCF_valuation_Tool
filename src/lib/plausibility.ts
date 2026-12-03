import type { DCFResult } from "./dcf";
import { VALIDATION } from "./constants";
import { t, type Lang } from "./i18n";

/**
 * Plausibility checks on a result (both modes): how much of the EV comes from the
 * terminal value. Above 85% the result rests mostly on the years after year 5; above
 * 100% the explicit-period cash flows are negative in total. The implied TV / EBITDA
 * multiple (FCFF mode) is only shown, with no threshold: it depends on the sector.
 */
export const plausibilityWarnings = (lang: Lang, r: DCFResult): string[] => {
  const share = r.tvShareOfEV;
  if (share === null) return [];
  const pct = share.toFixed(1);
  if (share > 100) return [t(lang, "warnTvShareOver100").replace("{pct}", pct)];
  if (share > VALIDATION.TV_SHARE_HIGH) return [t(lang, "warnTvShareHigh").replace("{pct}", pct)];
  return [];
};

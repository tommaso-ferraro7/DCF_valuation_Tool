import type { DCFResult } from "./dcf";
import { VALIDATION, type INDUSTRY_KEYS } from "./constants";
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

const FINANCIAL: (typeof INDUSTRY_KEYS)[number] = "Financial Services";

/**
 * Sector checks on the inputs (both modes, since both use the WACC). For banks and
 * insurers, debt is part of the business rather than its financing, so FCFF and the
 * WACC do not fit: the text points to a dividend discount model (DDM). The bucket also
 * holds asset managers and exchanges, for which the model works: the text names only
 * banks and insurers.
 */
export const sectorWarnings = (lang: Lang, industry: string): string[] =>
  industry === FINANCIAL ? [t(lang, "warnFinancialSector")] : [];

import type { DCFInputs } from "./dcf";
import { t, type Lang } from "./i18n";

/**
 * i18n key of the error that stops the calculation, or null when the inputs are valid.
 * Same checks, in the same order, as calculateDCF: TGR >= WACC, shares / price not
 * greater than zero, and (FCFF mode only) base-year revenue not greater than zero.
 */
export const blockingErrorKey = (i: DCFInputs): "errTGR" | "errInvalidInputs" | "errRevenue" | null => {
  if (i.terminalGrowthRate >= i.wacc) return "errTGR";
  if (!(i.sharesOutstanding > 0) || !(i.currentPrice > 0)) return "errInvalidInputs";
  if (i.valuationMode === "fcff" && !(i.baseRevenue > 0)) return "errRevenue";
  return null;
};

/**
 * Message shown when calculateDCF returns null, with the reason.
 * The result is computed automatically, so null always means invalid inputs.
 */
export const noResultMessage = (lang: Lang, i: DCFInputs): string => {
  const reason = blockingErrorKey(i) ?? "errInvalidInputs";
  return t(lang, "noResult").replace("{reason}", t(lang, reason));
};

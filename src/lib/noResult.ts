import type { DCFInputs } from "./dcf";
import { t, type Lang } from "./i18n";

/**
 * Message shown when calculateDCF returns null, with the reason.
 * The result is computed automatically, so null always means invalid inputs:
 * TGR >= WACC, or shares / price not greater than zero (same checks as calculateDCF).
 */
export const noResultMessage = (lang: Lang, i: DCFInputs): string => {
  const reason = i.terminalGrowthRate >= i.wacc ? "errTGR" : "errInvalidInputs";
  return t(lang, "noResult").replace("{reason}", t(lang, reason));
};

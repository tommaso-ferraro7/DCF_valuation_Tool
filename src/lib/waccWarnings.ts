import { calculateWACC, type DCFInputs } from "./dcf";
import { DEFAULT_INPUTS, VALIDATION } from "./constants";
import { t, type Lang } from "./i18n";

const fill = (text: string, values: Record<string, string>): string =>
  Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), text);

/**
 * Soft warnings on the CAPM inputs of the WACC builder.
 * Only when the WACC is built from its components (otherwise these inputs are not used).
 * The beta checks look at the raw beta (the data), even when the Blume adjustment is on.
 */
export const waccWarnings = (lang: Lang, i: DCFInputs): string[] => {
  if (!i.useWaccDecomposition) return [];
  const out: string[] = [];
  const beta = i.beta.toFixed(2);
  if (i.beta < 0) {
    // A negative beta already explains a cost of equity below Rf: one warning is enough.
    out.push(fill(t(lang, "warnBetaNegative"), { beta }));
  } else {
    if (i.beta < VALIDATION.BETA_MIN || i.beta > VALIDATION.BETA_MAX) {
      out.push(fill(t(lang, "warnBetaRange"), { beta }));
    }
    const { costOfEquity } = calculateWACC(i);
    if (costOfEquity < i.riskFreeRate) {
      out.push(fill(t(lang, "warnCostOfEquityLow"), {
        re: costOfEquity.toFixed(2),
        rf: i.riskFreeRate.toFixed(2),
      }));
    }
  }
  // The default Rf (2.5%) is meant for the euro. The rate must match the currency of the
  // cash flows (statements currency when known). Shown only while Rf is still the default.
  const cashFlowCurrency = i.financialCurrency ?? i.currency;
  if (i.riskFreeRate === DEFAULT_INPUTS.riskFreeRate && cashFlowCurrency !== "EUR") {
    out.push(fill(t(lang, "warnRfDefault"), { code: cashFlowCurrency }));
  }
  return out;
};

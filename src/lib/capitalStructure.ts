import { currencyMismatch } from "./currency";
import { t, type Lang } from "./i18n";

export interface MarketWeightInput {
  price: number | undefined;          // per share, main currency unit (after normalizeQuote)
  sharesOutstanding: number | undefined; // millions
  totalDebt: number | undefined;      // millions, gross debt, statements currency
  priceCurrency: string | undefined;  // main-unit code, e.g. "GBP" not "GBp"
  financialCurrency: string | undefined;
}

/**
 * Equity weight E/(E+D) in percent, from market values:
 *   E = price × shares (market capitalisation), D = gross debt.
 * Rounded to one decimal. Returns null when it cannot be computed safely:
 * missing or invalid inputs, or price and debt in different (or unknown)
 * currencies, since no FX conversion is done.
 */
export const marketEquityWeight = ({
  price,
  sharesOutstanding,
  totalDebt,
  priceCurrency,
  financialCurrency,
}: MarketWeightInput): number | null => {
  if (!(price > 0) || !(sharesOutstanding > 0)) return null;
  if (totalDebt === undefined || !(totalDebt >= 0)) return null;
  if (!priceCurrency || !financialCurrency || priceCurrency !== financialCurrency) return null;
  const equity = price * sharesOutstanding;
  return Math.round((equity / (equity + totalDebt)) * 1000) / 10;
};

/** Warning when the equity weight could not use market values because the currencies differ. */
export const marketWeightWarning = (
  lang: Lang,
  priceCurrency: string | undefined,
  financialCurrency: string | undefined,
): string | null =>
  currencyMismatch(priceCurrency, financialCurrency)
    ? t(lang, "warnWeightDefault").replace(/\{fin\}/g, financialCurrency!).replace(/\{price\}/g, priceCurrency!)
    : null;

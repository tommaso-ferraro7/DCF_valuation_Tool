import type { DCFInputs } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";
import { mainCurrency, normalizeQuote } from "./currency";
import { marketEquityWeight } from "./capitalStructure";
import { mapYahooIndustry } from "./industryMapper";

/** Fields sent by the fetch-live-data edge function (values in millions). Any of them can be missing. */
export interface LiveData {
  company_name?: string;
  current_price?: number;
  currency?: string;
  financial_currency?: string;
  shares_outstanding?: number;
  free_cash_flow?: number;
  industry?: string;
  total_debt?: number;
  net_debt?: number;
  beta?: number;
}

/** Inputs that a fetch should fill but did not receive (keys of DCFInputs, plus gross debt). */
export type MissingField = "currentPrice" | "currency" | "sharesOutstanding" | "baseFCF" | "netDebt" | "beta" | "totalDebt";

// Placeholders used when a field is missing: never the value of the previously loaded company.
// Price and shares = 0 block the calculation until they are entered by hand.
// Beta = 1 is the market average.
export const MISSING_PLACEHOLDERS = {
  currentPrice: 0,
  sharesOutstanding: 0,
  baseFCF: 0,
  netDebt: 0,
  beta: 1,
} as const;

const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() !== "" ? v : undefined;

/**
 * Merge a live fetch into the inputs.
 * Missing numeric fields get a placeholder (MISSING_PLACEHOLDERS) and are listed in `missing`.
 * A missing price currency falls back to the statements currency; if both are missing,
 * the previous currency is kept and listed as missing.
 */
export const applyLiveData = (inputs: DCFInputs, data: LiveData): { inputs: DCFInputs; missing: MissingField[] } => {
  const missing: MissingField[] = [];

  // Prices quoted in pence/cents/agorot are converted to the main unit.
  const quote = normalizeQuote({ price: num(data.current_price), currency: str(data.currency) });
  // Older versions of the edge function do not send it: undefined means "unknown", so no warning.
  const financialCurrency = mainCurrency(str(data.financial_currency));

  let currency = quote.currency ?? financialCurrency;
  if (currency === undefined) {
    currency = inputs.currency;
    missing.push("currency");
  }

  const pick = (key: keyof typeof MISSING_PLACEHOLDERS, value: number | undefined): number => {
    if (value !== undefined) return value;
    missing.push(key);
    return MISSING_PLACEHOLDERS[key];
  };

  const currentPrice = pick("currentPrice", quote.price);
  const sharesOutstanding = pick("sharesOutstanding", num(data.shares_outstanding));
  const baseFCF = pick("baseFCF", num(data.free_cash_flow));
  const netDebt = pick("netDebt", num(data.net_debt));
  const beta = pick("beta", num(data.beta));

  const totalDebt = num(data.total_debt);
  if (totalDebt === undefined) missing.push("totalDebt");

  // Equity weight from market values (E = price × shares, D = gross debt),
  // only when price and debt are in the same currency; otherwise the 70% default.
  const marketWeight = marketEquityWeight({
    price: quote.price,
    sharesOutstanding: num(data.shares_outstanding),
    totalDebt,
    priceCurrency: quote.currency,
    financialCurrency,
  });

  return {
    inputs: {
      ...inputs,
      companyName: str(data.company_name) ?? inputs.companyName,
      currentPrice,
      currency,
      financialCurrency,
      sharesOutstanding,
      baseFCF,
      industry: mapYahooIndustry(str(data.industry) ?? null),
      netDebt,
      beta,
      equityWeight: marketWeight ?? DEFAULT_INPUTS.equityWeight,
    },
    missing,
  };
};

import type { DCFInputs } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";
import { mainCurrency, normalizeQuote } from "./currency";
import { marketEquityWeight } from "./capitalStructure";
import { mapYahooIndustry } from "./industryMapper";
import { t, tc, type Lang } from "./i18n";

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
 * Decimals kept for each fetched value, so the inputs show what is really computed.
 * Amounts and shares are in millions: 1 decimal = 0.1 M, 3 decimals = 1,000 shares.
 * Prices keep 4 decimals below 1. The price is rounded in its quoted unit, before the
 * conversion from pence/cents, so a GBp price keeps 2 decimals of pence.
 */
export const LIVE_DECIMALS = { price: 2, smallPrice: 4, shares: 3, amount: 1, beta: 2 } as const;

/** Round to a number of decimals, halves away from zero; never returns -0. */
export const roundTo = (v: number, decimals: number): number => {
  const f = 10 ** decimals;
  return (Math.sign(v) * Math.round(Math.abs(v) * f)) / f + 0;
};

const roundOpt = (v: number | undefined, decimals: number): number | undefined =>
  v === undefined ? undefined : roundTo(v, decimals);

const roundPrice = (p: number | undefined): number | undefined =>
  p === undefined ? undefined : roundTo(p, Math.abs(p) < 1 ? LIVE_DECIMALS.smallPrice : LIVE_DECIMALS.price);

/**
 * Merge a live fetch into the inputs.
 * Missing numeric fields get a placeholder (MISSING_PLACEHOLDERS) and are listed in `missing`.
 * A missing price currency falls back to the statements currency; if both are missing,
 * the previous currency is kept and listed as missing.
 */
export const applyLiveData = (inputs: DCFInputs, data: LiveData): { inputs: DCFInputs; missing: MissingField[] } => {
  const missing: MissingField[] = [];

  // Prices quoted in pence/cents/agorot are converted to the main unit
  // (rounded first, then cleaned of float noise from the division by 100).
  const converted = normalizeQuote({ price: roundPrice(num(data.current_price)), currency: str(data.currency) });
  const quote = { ...converted, price: roundOpt(converted.price, 6) };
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
  const sharesOutstanding = pick("sharesOutstanding", roundOpt(num(data.shares_outstanding), LIVE_DECIMALS.shares));
  const baseFCF = pick("baseFCF", roundOpt(num(data.free_cash_flow), LIVE_DECIMALS.amount));
  const netDebt = pick("netDebt", roundOpt(num(data.net_debt), LIVE_DECIMALS.amount));
  const beta = pick("beta", roundOpt(num(data.beta), LIVE_DECIMALS.beta));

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

/**
 * Missing fields after the user edits an input by hand: the edited field leaves the list.
 * Editing the equity weight also removes the gross-debt note (the 70% default is no longer in use).
 * The currency has no input on the page, so it can only leave the list with a new fetch.
 */
export const withoutEdited = (missing: MissingField[], edited: keyof DCFInputs): MissingField[] => {
  const cleared: MissingField | null =
    edited === "equityWeight" ? "totalDebt"
    : (Object.prototype.hasOwnProperty.call(MISSING_PLACEHOLDERS, edited) ? (edited as MissingField) : null);
  return cleared && missing.includes(cleared) ? missing.filter((f) => f !== cleared) : missing;
};

// Fields that got a placeholder value and are shown together in one list.
type PlaceholderField = keyof typeof MISSING_PLACEHOLDERS;
const LISTED: { field: Exclude<PlaceholderField, "netDebt">; label: string }[] = [
  { field: "currentPrice", label: "currentPrice" },
  { field: "sharesOutstanding", label: "sharesOutstanding" },
  { field: "baseFCF", label: "baseFCF" },
  { field: "beta", label: "beta" },
];

export interface MissingNotice {
  key: "netDebt" | "placeholders" | "currency" | "totalDebt";
  level: "danger" | "warning";
  text: string;
}

/**
 * Messages for the missing fields, in display order. Net debt has its own red notice
 * (a placeholder of 0 overstates the value per share); the currency, which gets no
 * placeholder, has its own text, so the placeholder list is shown only when it is not empty.
 */
export const missingNotices = (lang: Lang, missing: MissingField[], currency: string): MissingNotice[] => {
  const out: MissingNotice[] = [];
  if (missing.includes("netDebt")) out.push({ key: "netDebt", level: "danger", text: t(lang, "missingNetDebt") });
  const listed = LISTED.filter((l) => missing.includes(l.field));
  if (listed.length > 0) {
    const fields = listed.map((l) => tc(lang, l.label, currency)).join(", ");
    out.push({ key: "placeholders", level: "warning", text: t(lang, "missingFields").replace("{fields}", fields) });
  }
  if (missing.includes("currency")) {
    out.push({ key: "currency", level: "warning", text: t(lang, "missingCurrency").replace("{code}", currency) });
  }
  if (missing.includes("totalDebt")) out.push({ key: "totalDebt", level: "warning", text: t(lang, "missingTotalDebt") });
  return out;
};

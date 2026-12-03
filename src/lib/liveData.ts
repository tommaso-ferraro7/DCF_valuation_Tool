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
  total_revenue?: number; // trailing 12 months
  operating_margin?: number; // percent, trailing 12 months
  da_pct_revenue?: number; // percent, estimated by the edge function (EBITDA margin − EBIT margin)
}

/**
 * Fields to check after a fetch: inputs that should have been filled but were not received
 * (keys of DCFInputs, plus gross debt and the EBIT margin pair), and "daEstimated" when the
 * D&A share was received, because it is an estimate.
 */
export type MissingField =
  | "currentPrice" | "currency" | "sharesOutstanding" | "baseFCF" | "netDebt" | "beta" | "totalDebt"
  | "baseRevenue" | "ebitMargin" | "daPctRevenue" | "daEstimated" | "industry";

// Fields used only by the operating (FCFF) model: their notices are shown only in that mode.
const FCFF_FIELDS: MissingField[] = ["baseRevenue", "ebitMargin", "daPctRevenue", "daEstimated"];

// Placeholders used when a field is missing: never the value of the previously loaded company.
// Price and shares = 0 block the calculation until they are entered by hand.
// Beta = 1 is the market average.
export const MISSING_PLACEHOLDERS = {
  currentPrice: 0,
  sharesOutstanding: 0,
  baseFCF: 0,
  netDebt: 0,
  beta: 1,
  baseRevenue: 0,
  daPctRevenue: 0,
} as const;

// The EBIT margin has two inputs (Y1 and Y5): both get this placeholder.
export const MISSING_EBIT_MARGIN = 0;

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
export const LIVE_DECIMALS = { price: 2, smallPrice: 4, shares: 3, amount: 1, beta: 2, percent: 2 } as const;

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

  // Operating (FCFF) inputs. The Y5 margin starts equal to Y1: never the previous company's value.
  const baseRevenue = pick("baseRevenue", roundOpt(num(data.total_revenue), LIVE_DECIMALS.amount));
  let ebitMargin = roundOpt(num(data.operating_margin), LIVE_DECIMALS.percent);
  if (ebitMargin === undefined) {
    missing.push("ebitMargin");
    ebitMargin = MISSING_EBIT_MARGIN;
  }
  const daPctRevenue = pick("daPctRevenue", roundOpt(num(data.da_pct_revenue), LIVE_DECIMALS.percent));
  if (!missing.includes("daPctRevenue")) missing.push("daEstimated");

  const totalDebt = num(data.total_debt);
  if (totalDebt === undefined) missing.push("totalDebt");

  // No industry from Yahoo: the dropdown needs a value, so the mapper's fallback
  // (Industrials) is shown, and the field is listed so the user picks the right one.
  const rawIndustry = str(data.industry);
  if (rawIndustry === undefined) missing.push("industry");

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
      industry: mapYahooIndustry(rawIndustry ?? null),
      netDebt,
      beta,
      equityWeight: marketWeight ?? DEFAULT_INPUTS.equityWeight,
      baseRevenue,
      ebitMarginStart: ebitMargin,
      ebitMarginEnd: ebitMargin,
      daPctRevenue,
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
  const cleared: MissingField[] =
    edited === "equityWeight" ? ["totalDebt"]
    : edited === "ebitMarginStart" || edited === "ebitMarginEnd" ? ["ebitMargin"]
    : edited === "daPctRevenue" ? ["daPctRevenue", "daEstimated"]
    : edited === "industry" ? ["industry"]
    : (Object.prototype.hasOwnProperty.call(MISSING_PLACEHOLDERS, edited) ? [edited as MissingField] : []);
  return cleared.some((f) => missing.includes(f)) ? missing.filter((f) => !cleared.includes(f)) : missing;
};

// Fields that got a placeholder value and are shown together in one list.
type PlaceholderField = keyof typeof MISSING_PLACEHOLDERS;
const LISTED: { field: Exclude<PlaceholderField, "netDebt"> | "ebitMargin"; label: string }[] = [
  { field: "currentPrice", label: "currentPrice" },
  { field: "sharesOutstanding", label: "sharesOutstanding" },
  { field: "baseFCF", label: "baseFCF" },
  { field: "beta", label: "beta" },
  { field: "baseRevenue", label: "baseRevenue" },
  { field: "ebitMargin", label: "ebitMargin" },
  { field: "daPctRevenue", label: "daPct" },
];

export interface MissingNotice {
  key: "netDebt" | "placeholders" | "currency" | "totalDebt" | "industry" | "daEstimated";
  level: "danger" | "warning";
  text: string;
}

/** True when the fetch filled both revenue and EBIT margin (the last-12-months note applies). */
export const ttmReceived = (missing: MissingField[]): boolean =>
  !missing.includes("baseRevenue") && !missing.includes("ebitMargin");

/**
 * Reminder shown in FCFF mode after a fetch: the inputs that are never fetched, plus the
 * last-12-months note only when revenue and EBIT margin were both received.
 */
export const fcffFetchReminder = (lang: Lang, ticker: string, ttm: boolean): string =>
  t(lang, "fcffManualInputs").replace("{ticker}", ticker) + (ttm ? " " + t(lang, "fcffTtmNote") : "");

/**
 * Messages for the missing fields, in display order. Net debt has its own red notice
 * (a placeholder of 0 overstates the value per share); the currency, which gets no
 * placeholder, has its own text, so the placeholder list is shown only when it is not empty.
 * Operating-model fields (revenue, EBIT margin, D&A) are listed only in FCFF mode.
 */
export const missingNotices = (lang: Lang, all: MissingField[], currency: string, fcffMode = false): MissingNotice[] => {
  const missing = fcffMode ? all : all.filter((f) => !FCFF_FIELDS.includes(f));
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
  if (missing.includes("industry")) out.push({ key: "industry", level: "warning", text: t(lang, "missingIndustry") });
  if (missing.includes("daEstimated")) out.push({ key: "daEstimated", level: "warning", text: t(lang, "estimatedDa") });
  return out;
};

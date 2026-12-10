/**
 * Pure parsing of Yahoo Finance quoteSummary data (no Deno or network APIs),
 * so it can be unit-tested with Vitest. Used by index.ts.
 *
 * All monetary outputs are in millions. Debt, cash, net debt and FCF are in the
 * statements currency (financial_currency); the price is in the quote currency.
 */

export interface FetchResult {
  success: boolean;
  error?: string;
  company_name?: string;
  current_price?: number;
  shares_outstanding?: number; // millions
  free_cash_flow?: number;     // millions
  industry?: string;          // summaryProfile.industry, else sector; undefined when Yahoo sends neither
  market_cap?: number;         // millions
  currency?: string;          // currency of the share price (e.g. "USD", "GBp")
  financial_currency?: string; // currency of the financial statements (FCF, debt, cash)
  total_debt?: number;         // millions, Yahoo financialData.totalDebt (latest quarter)
  total_cash?: number;         // millions, Yahoo financialData.totalCash (latest quarter)
  net_debt?: number;           // millions, total_debt − total_cash
  beta?: number;
  total_revenue?: number;      // millions, financialData.totalRevenue (trailing 12 months), statements currency
  operating_margin?: number;   // percent (12 = 12%), financialData.operatingMargins (trailing 12 months)
  da_pct_revenue?: number;     // percent, ESTIMATE: (ebitdaMargins − operatingMargins) × 100
  suggestions?: TickerSuggestion[]; // only when the ticker was not found: up to MAX_SUGGESTIONS stocks
}

/** A stock suggested by Yahoo's search when the typed ticker was not found. */
export interface TickerSuggestion {
  symbol: string;    // e.g. "SIE.DE"
  name: string;      // longname, else the cleaned shortname
  exchange?: string; // exchDisp, the readable exchange name (e.g. "XETRA")
}

export const MAX_SUGGESTIONS = 2;

type Obj = Record<string, unknown>;

/**
 * Extract a raw numeric value from Yahoo Finance's typical response shapes:
 *   { raw: 123.45, fmt: "123.45" }  OR  just a plain number.
 */
export const num = (v: unknown): number | undefined => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v && typeof v === "object" && "raw" in (v as Obj)) {
    const raw = (v as { raw: unknown }).raw;
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  }
  return undefined;
};

const toMillions = (v: number | undefined): number | undefined =>
  v !== undefined ? v / 1_000_000 : undefined;

/**
 * Net debt = financialData.totalDebt − financialData.totalCash (latest quarter).
 * Both values are required: if one is missing the result is undefined, never a
 * value with cash silently set to 0.
 * (Yahoo's balanceSheetHistory module only returns dates since late 2024, so it is not used.)
 */
export const netDebtFrom = (finData: Obj): number | undefined => {
  const debt = num(finData.totalDebt);
  const cash = num(finData.totalCash);
  if (debt === undefined || cash === undefined) return undefined;
  return debt - cash;
};

// Non-empty string, else undefined.
const text = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() !== "" ? v : undefined;

const toPercent = (v: number | undefined): number | undefined =>
  v !== undefined ? v * 100 : undefined;

/**
 * Estimated D&A as % of revenue: EBITDA margin − operating (EBIT) margin, both from
 * financialData (trailing 12 months), since EBITDA − EBIT = D&A. It is an estimate:
 * Yahoo's EBITDA and operating income may treat one-off items differently. Undefined
 * when a margin is missing or the difference is negative (not a possible D&A).
 */
export const daPctFrom = (finData: Obj): number | undefined => {
  const ebitda = num(finData.ebitdaMargins);
  const ebit = num(finData.operatingMargins);
  if (ebitda === undefined || ebit === undefined) return undefined;
  const da = (ebitda - ebit) * 100;
  return da >= 0 ? da : undefined;
};

/**
 * Build the response fields from the first quoteSummary result.
 * chartMeta (from the chart endpoint) is only a fallback for the price.
 */
export const parseQuoteSummary = (
  result0: Obj,
  ticker: string,
  chartMeta?: Obj,
): FetchResult => {
  const price      = (result0.price                ?? {}) as Obj;
  const summDetail = (result0.summaryDetail        ?? {}) as Obj;
  const keyStats   = (result0.defaultKeyStatistics ?? {}) as Obj;
  const profile    = (result0.summaryProfile       ?? {}) as Obj;
  const finData    = (result0.financialData        ?? {}) as Obj;
  const cfHist     = (result0.cashflowStatementHistory as { cashflowStatements?: unknown[] })?.cashflowStatements ?? [];

  // Current price
  const currentPrice =
    num(price.regularMarketPrice) ??
    num(finData.currentPrice) ??
    num(summDetail.previousClose) ??
    num(chartMeta?.regularMarketPrice) ??
    num(chartMeta?.chartPreviousClose);

  const sharesOut = num(keyStats.sharesOutstanding) ?? num(price.sharesOutstanding);
  const marketCap = num(price.marketCap) ?? num(summDetail.marketCap);

  // Free cash flow: prefer financialData.freeCashflow, else derive from CF stmt
  let fcf = num(finData.freeCashflow);
  if (fcf === undefined && cfHist.length > 0) {
    const latest = cfHist[0] as Obj;
    const ocf   = num(latest.totalCashFromOperatingActivities);
    const capex = num(latest.capitalExpenditures) ?? 0; // usually negative
    if (ocf !== undefined) fcf = ocf + capex;
  }

  return {
    success:            true,
    company_name:       (price.longName || price.shortName || ticker) as string,
    current_price:      currentPrice,
    shares_outstanding: toMillions(sharesOut),
    free_cash_flow:     toMillions(fcf),
    industry:           text(profile.industry) ?? text(profile.sector), // never a made-up default
    market_cap:         toMillions(marketCap),
    currency:           price.currency as string | undefined,
    financial_currency: finData.financialCurrency as string | undefined,
    total_debt:         toMillions(num(finData.totalDebt)),
    total_cash:         toMillions(num(finData.totalCash)),
    net_debt:           toMillions(netDebtFrom(finData)),
    beta:               num(keyStats.beta) ?? num(summDetail.beta),
    total_revenue:      toMillions(num(finData.totalRevenue)),
    operating_margin:   toPercent(num(finData.operatingMargins)),
    da_pct_revenue:     daPctFrom(finData),
  };
};

/**
 * Yahoo pads some shortnames and adds a share-class letter at the end
 * ("SIEMENS AG                    N"): drop a 1–2 character tail after a run of
 * spaces, then collapse the remaining spaces.
 */
export const cleanShortName = (v: string): string =>
  v.replace(/\s{2,}\S{1,2}$/, "").replace(/\s+/g, " ").trim();

/**
 * Suggestions from Yahoo's v1/finance/search response: only stocks
 * (quoteType "EQUITY"), in Yahoo's order, at most `max`. The typed ticker
 * itself is skipped (it was just not found, so suggesting it would not help).
 */
export const parseSearchSuggestions = (
  json: unknown,
  typed: string,
  max = MAX_SUGGESTIONS,
): TickerSuggestion[] => {
  const quotes = (json as { quotes?: unknown })?.quotes;
  if (!Array.isArray(quotes)) return [];
  const out: TickerSuggestion[] = [];
  for (const q of quotes as Obj[]) {
    if (out.length >= max) break;
    if (q?.quoteType !== "EQUITY") continue;
    const symbol = text(q.symbol)?.trim();
    if (!symbol || symbol.toUpperCase() === typed.toUpperCase()) continue;
    const short = text(q.shortname);
    const name = text(q.longname)?.trim() ?? (short ? cleanShortName(short) : symbol);
    out.push({ symbol, name, exchange: text(q.exchDisp)?.trim() });
  }
  return out;
};

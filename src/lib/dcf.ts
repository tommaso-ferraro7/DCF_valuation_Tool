export interface DCFInputs {
  companyName: string;
  industry: string;
  currency: string; // es. "EUR", "USD", "JPY"
  financialCurrency?: string; // currency of the financial statements (live data only), if known
  currentPrice: number;
  sharesOutstanding: number; // millions
  baseFCF: number; // M (in inputs.currency)
  fcfGrowthRate: number; // %
  wacc: number; // %
  terminalGrowthRate: number; // %
  netDebt: number; // M (in inputs.currency)
  riskFreeRate: number;
  beta: number;
  equityRiskPremium: number;
  costOfDebt: number;
  taxRate: number;
  equityWeight: number;
  useWaccDecomposition: boolean;
  useMidYear: boolean;
  useAdjustedBeta?: boolean; // Blume adjustment, off by default (missing in older saved inputs = off)
  // "simple": FCF = baseFCF compounding at fcfGrowthRate. "fcff": FCFF built from the
  // operating inputs below. Missing (older saved inputs) = "simple".
  valuationMode: ValuationMode;
  baseRevenue: number; // M, base year (year 0)
  revenueGrowthStart: number; // %, year 1 (straight line to year 5)
  revenueGrowthEnd: number; // %, year 5
  ebitMarginStart: number; // %, year 1 (straight line to year 5)
  ebitMarginEnd: number; // %, year 5
  daPctRevenue: number; // D&A, % of revenue
  capexPctRevenue: number; // capex, % of revenue
  nwcPctRevenue: number; // net working capital, % of revenue (ΔNWC = NWC% × Δrevenue)
}

export type ValuationMode = "simple" | "fcff";

export interface WACCResult {
  wacc: number;
  costOfEquity: number;
  afterTaxCostOfDebt: number;
  debtWeight: number;
  betaUsed: number; // raw beta, or the Blume-adjusted beta when useAdjustedBeta is on
}

// Blume (1971) adjusted beta: pulls the historical beta toward the market average of 1.
export const adjustedBeta = (beta: number): number => 0.67 * beta + 0.33;

export const calculateWACC = (i: DCFInputs): WACCResult => {
  const betaUsed = i.useAdjustedBeta ? adjustedBeta(i.beta) : i.beta;
  const costOfEquity = i.riskFreeRate + betaUsed * i.equityRiskPremium;
  const afterTaxCostOfDebt = i.costOfDebt * (1 - i.taxRate / 100);
  const eW = i.equityWeight / 100;
  const dW = 1 - eW;
  const wacc = eW * costOfEquity + dW * afterTaxCostOfDebt;
  return { wacc, costOfEquity, afterTaxCostOfDebt, debtWeight: dW * 100, betaUsed };
};

export interface YearRow {
  year: number;
  fcf: number;
  discountFactor: number;
  pvFCF: number;
}

// One forecast year of the operating (FCFF) model. Amounts in millions, rates in percent.
export interface OperatingRow {
  year: number;
  revenue: number;
  revenueGrowth: number; // %
  ebit: number;
  ebitMargin: number; // %
  taxes: number; // tax on positive EBIT only
  nopat: number;
  da: number;
  capex: number;
  deltaNwc: number;
  ebitda: number;
  fcff: number;
}

// Value for year 1..5 on a straight line from `start` (year 1) to `end` (year 5).
export const linearPath = (start: number, end: number, year: number): number =>
  start + ((end - start) * (year - 1)) / 4;

/**
 * Operating forecast for years 1..5:
 * FCFF = NOPAT + D&A − capex − ΔNWC, with ΔNWC = NWC% × (revenue_t − revenue_t−1).
 * Simplification: tax only on positive EBIT (NOPAT = EBIT − max(0, EBIT) × tax rate),
 * no loss carry-forward.
 */
export const projectOperating = (i: DCFInputs): OperatingRow[] => {
  const rows: OperatingRow[] = [];
  let prevRevenue = i.baseRevenue;
  for (let y = 1; y <= 5; y++) {
    const revenueGrowth = linearPath(i.revenueGrowthStart, i.revenueGrowthEnd, y);
    const ebitMargin = linearPath(i.ebitMarginStart, i.ebitMarginEnd, y);
    const revenue = prevRevenue * (1 + revenueGrowth / 100);
    const ebit = revenue * (ebitMargin / 100);
    const taxes = Math.max(0, ebit) * (i.taxRate / 100);
    const nopat = ebit - taxes;
    const da = revenue * (i.daPctRevenue / 100);
    const capex = revenue * (i.capexPctRevenue / 100);
    const deltaNwc = (revenue - prevRevenue) * (i.nwcPctRevenue / 100);
    const fcff = nopat + da - capex - deltaNwc;
    rows.push({ year: y, revenue, revenueGrowth, ebit, ebitMargin, taxes, nopat, da, capex, deltaNwc, ebitda: ebit + da, fcff });
    prevRevenue = revenue;
  }
  return rows;
};

const isFcffMode = (i: DCFInputs) => i.valuationMode === "fcff";

// Simple mode: base FCF compounding at a constant growth rate.
const projectSimple = (i: DCFInputs): number[] => {
  const g = i.fcfGrowthRate / 100;
  return [1, 2, 3, 4, 5].map((y) => i.baseFCF * Math.pow(1 + g, y));
};

// Cash flows of years 1..5 for the selected valuation mode.
export const projectCashFlows = (i: DCFInputs): number[] =>
  isFcffMode(i) ? projectOperating(i).map((r) => r.fcff) : projectSimple(i);

export interface DCFResult {
  valuationMode: ValuationMode;
  rows: YearRow[];
  operating?: OperatingRow[]; // FCFF mode only
  sumPV: number;
  terminalValue: number;
  pvTerminalValue: number;
  enterpriseValue: number;
  netDebt: number;
  equityValue: number;
  intrinsicValuePerShare: number;
  upsideDownside: number;
  // PV of terminal value / EV, in percent; null when EV <= 0. Above 100% when the
  // explicit-period flows are negative in total.
  tvShareOfEV: number | null;
  // Terminal value / EBITDA of year 5 (FCFF mode only); null in simple mode or when EBITDA <= 0.
  impliedTvMultiple: number | null;
  // NOT_MEANINGFUL: simple mode with base FCF <= 0 (constant growth makes the losses grow
  // and the terminal value negative), or FCFF mode with FCFF of year 5 <= 0 (negative
  // terminal value). Comparing the value per share with the price then says nothing.
  verdict: "UNDERVALUED" | "OVERVALUED" | "FAIRLY_VALUED" | "NOT_MEANINGFUL";
  wacc: number;
  terminalGrowthRate: number;
  useMidYear: boolean;
}

export const calculateDCF = (i: DCFInputs): DCFResult | null => {
  if (i.terminalGrowthRate >= i.wacc) return null;
  // Guard against division by zero / invalid inputs (also catches NaN)
  if (!(i.sharesOutstanding > 0) || !(i.currentPrice > 0)) return null;
  const fcffMode = isFcffMode(i);
  if (fcffMode && !(i.baseRevenue > 0)) return null;
  const t = i.useMidYear ? 0.5 : 0;
  const wacc = i.wacc / 100;
  const tgr = i.terminalGrowthRate / 100;

  // Only the cash flows depend on the mode: discounting, TV, EV and verdict are shared.
  const operating = fcffMode ? projectOperating(i) : undefined;
  const flows = operating ? operating.map((r) => r.fcff) : projectSimple(i);

  const rows: YearRow[] = [];
  for (let y = 1; y <= 5; y++) {
    const fcf = flows[y - 1];
    const exp = y - t;
    const df = Math.pow(1 + wacc, exp);
    rows.push({ year: y, fcf, discountFactor: 1 / df, pvFCF: fcf / df });
  }
  const sumPV = rows.reduce((a, r) => a + r.pvFCF, 0);
  const fcf5 = rows[4].fcf;
  const terminalValue = (fcf5 * (1 + tgr)) / (wacc - tgr);
  const tvExp = 5 - t;
  const pvTerminalValue = terminalValue / Math.pow(1 + wacc, tvExp);
  const enterpriseValue = sumPV + pvTerminalValue;
  const equityValue = enterpriseValue - i.netDebt;
  const intrinsicValuePerShare = equityValue / i.sharesOutstanding;
  const upsideDownside = ((intrinsicValuePerShare - i.currentPrice) / i.currentPrice) * 100;
  const notMeaningful = fcffMode ? fcf5 <= 0 : i.baseFCF <= 0;
  const verdict: DCFResult["verdict"] =
    notMeaningful ? "NOT_MEANINGFUL"
    : upsideDownside > 5 ? "UNDERVALUED"
    : upsideDownside < -5 ? "OVERVALUED"
    : "FAIRLY_VALUED";
  const tvShareOfEV = enterpriseValue > 0 ? (pvTerminalValue / enterpriseValue) * 100 : null;
  const ebitda5 = operating ? operating[4].ebitda : 0;
  const impliedTvMultiple = operating && ebitda5 > 0 ? terminalValue / ebitda5 : null;
  return {
    valuationMode: fcffMode ? "fcff" : "simple",
    rows,
    operating,
    sumPV,
    terminalValue,
    pvTerminalValue,
    enterpriseValue,
    netDebt: i.netDebt,
    equityValue,
    intrinsicValuePerShare,
    upsideDownside,
    tvShareOfEV,
    impliedTvMultiple,
    verdict,
    wacc: i.wacc,
    terminalGrowthRate: i.terminalGrowthRate,
    useMidYear: i.useMidYear,
  };
};

export interface SensitivityCell {
  wacc: number;
  tgr: number;
  intrinsicValue: number | null;
  diffPct: number | null;
  isBase: boolean;
}

export const generateSensitivityGrid = (i: DCFInputs): SensitivityCell[][] => {
  const waccs = [i.wacc - 1, i.wacc - 0.5, i.wacc, i.wacc + 0.5, i.wacc + 1];
  const tgrs = [i.terminalGrowthRate - 0.5, i.terminalGrowthRate - 0.25, i.terminalGrowthRate, i.terminalGrowthRate + 0.25, i.terminalGrowthRate + 0.5];
  return waccs.map((w) =>
    tgrs.map((g) => {
      if (w <= g) return { wacc: w, tgr: g, intrinsicValue: null, diffPct: null, isBase: false };
      const r = calculateDCF({ ...i, wacc: w, terminalGrowthRate: g });
      const iv = r?.intrinsicValuePerShare ?? null;
      const diff = iv !== null ? ((iv - i.currentPrice) / i.currentPrice) * 100 : null;
      return { wacc: w, tgr: g, intrinsicValue: iv, diffPct: diff, isBase: w === i.wacc && g === i.terminalGrowthRate };
    })
  );
};

export const getSensitivityColor = (diff: number | null): string => {
  if (diff === null) return "bg-muted text-muted-foreground";
  if (diff > 30) return "bg-green-700 text-white";
  if (diff > 15) return "bg-green-600 text-white";
  if (diff > 5) return "bg-green-500 text-white";
  if (diff >= -5) return "bg-zinc-500 text-white";
  if (diff >= -15) return "bg-red-400 text-white";
  if (diff >= -30) return "bg-red-500 text-white";
  return "bg-red-700 text-white";
};

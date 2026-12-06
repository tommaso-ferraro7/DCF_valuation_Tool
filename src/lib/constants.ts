import type { DCFInputs } from "./dcf";

export const DEFAULT_INPUTS: DCFInputs = {
  companyName: "Siemens AG",
  industry: "Industrials",
  currency: "EUR",
  currentPrice: 155.0,
  sharesOutstanding: 800,
  baseFCF: 6200,
  fcfGrowthRate: 7,
  wacc: 9,
  terminalGrowthRate: 2.5,
  netDebt: 8500,
  riskFreeRate: 2.5,
  beta: 1.1,
  equityRiskPremium: 5.5,
  costOfDebt: 3.5,
  taxRate: 25,
  equityWeight: 70,
  useWaccDecomposition: true,
  useMidYear: true,
  useAdjustedBeta: false,
  // Operating (FCFF) mode: illustrative figures, not real data.
  valuationMode: "simple",
  baseRevenue: 78000,
  revenueGrowthStart: 6,
  revenueGrowthEnd: 3,
  ebitMarginStart: 12,
  ebitMarginEnd: 14,
  daPctRevenue: 4,
  capexPctRevenue: 4.5,
  nwcPctRevenue: 10,
};

export const INDUSTRY_KEYS = [
  "Technology",
  "Healthcare",
  "Financial Services",
  "Consumer Goods",
  "Energy",
  "Industrials",
  "Real Estate",
] as const;

export const STORAGE = {
  THEME: "dcf-theme",
  LANG: "dcf-language",
  INPUTS: "dcf-inputs",
  SCENARIOS: "dcf-scenarios",
  MODE: "dcf-input-mode",
} as const;

export const VALIDATION = {
  WACC_LOW: 6,
  WACC_HIGH: 20,
  GROWTH_HIGH: 15,
  TGR_HIGH: 3,
  FCF_YIELD_HIGH: 25, // % FCF yield = FCF (FCFF year 1) / (price × shares)
  SHARES_MIN: 0,
  PRICE_MIN: 0,
  BETA_MIN: 0.3,
  BETA_MAX: 2.5,
  TV_SHARE_HIGH: 85, // % of EV from the PV of terminal value
};

const SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  GBP: "£",
  JPY: "¥",
  CHF: "CHF ",
};

// Symbol for an ISO currency code. Codes without a symbol are shown as the code
// plus a space ("SEK 12.00"); a missing code gives no symbol rather than a wrong one.
export const currencySymbol = (currency: string): string =>
  SYMBOLS[currency] ?? (currency ? currency + " " : "");

export const formatNumber = (num: number | null | undefined, decimals = 2): string => {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  return num.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

export const formatCurrency = (num: number | null | undefined, decimals = 2, currency: string): string => {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  return currencySymbol(currency) + formatNumber(num, decimals);
};

export const formatMillions = (num: number | null | undefined, decimals = 0, currency: string): string => {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  return currencySymbol(currency) + formatNumber(num, decimals) + "M";
};

export const formatBillions = (num: number | null | undefined, decimals = 2, currency: string): string => {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  return currencySymbol(currency) + formatNumber(num / 1000, decimals) + "B";
};

export const formatPercent = (num: number | null | undefined, decimals = 1): string => {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  return formatNumber(num, decimals) + "%";
};

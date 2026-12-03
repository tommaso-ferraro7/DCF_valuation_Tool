import { t, type Lang } from "./i18n";

// Yahoo quotes some markets in the minor unit (1/100 of the currency):
// London in pence (GBp), Johannesburg in cents (ZAc), Tel Aviv in agorot (ILA).
// Financial statements are in the main unit, so the price must be divided by 100.
// This is a fixed unit change, not an exchange rate.
const MINOR_UNITS: Record<string, string> = {
  GBp: "GBP",
  ZAc: "ZAR",
  ILA: "ILS",
};

export interface Quote {
  price: number | undefined;
  currency: string | undefined;
}

// Main-unit code for a currency code ("GBp" -> "GBP"); other codes are returned unchanged.
// Used for the statements currency too, so a minor-unit code there cannot cause a false warning.
const isMinorUnit = (currency: string | undefined): currency is string =>
  currency !== undefined && Object.prototype.hasOwnProperty.call(MINOR_UNITS, currency);

export const mainCurrency = (currency: string | undefined): string | undefined =>
  isMinorUnit(currency) ? MINOR_UNITS[currency] : currency;

// Converts a quote in a minor unit to the main unit; any other quote is returned unchanged.
export const normalizeQuote = ({ price, currency }: Quote): Quote => {
  if (!isMinorUnit(currency)) return { price, currency };
  return { price: price !== undefined ? price / 100 : undefined, currency: mainCurrency(currency) };
};

// True only when both currencies are known and different
// (e.g. a European company listed in the US: price in USD, statements in EUR).
export const currencyMismatch = (priceCurrency: string | undefined, financialCurrency: string | undefined): boolean =>
  !!priceCurrency && !!financialCurrency && priceCurrency !== financialCurrency;

// Warning text for a mismatch, or null when there is none.
export const currencyMismatchWarning = (
  lang: Lang,
  priceCurrency: string | undefined,
  financialCurrency: string | undefined,
): string | null =>
  currencyMismatch(priceCurrency, financialCurrency)
    ? t(lang, "warnCurrencyMismatch").replace(/\{fin\}/g, financialCurrency!).replace(/\{price\}/g, priceCurrency!)
    : null;

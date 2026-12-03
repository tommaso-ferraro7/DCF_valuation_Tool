import type { DCFInputs } from "./dcf";
import { formatPercent } from "./formatters";
import { t, type Lang } from "./i18n";

// Valuation model of a scenario, as shown in the scenarios page.
export const modelLabel = (lang: Lang, i: DCFInputs): string =>
  i.valuationMode === "fcff" ? "FCFF" : t(lang, "modelSimple");

// Growth assumption: FCF growth (simple) or revenue growth year 1 → year 5 (FCFF).
export const growthLabel = (i: DCFInputs): string =>
  i.valuationMode === "fcff"
    ? `${formatPercent(i.revenueGrowthStart)}→${formatPercent(i.revenueGrowthEnd)}`
    : formatPercent(i.fcfGrowthRate);

import { DICT, TOOLTIPS, tc, type Lang } from "./i18n";

const LANGS: Lang[] = ["en", "de", "it"];

// Every user-visible string: dictionaries plus all tooltip fields.
const allStrings = (): string[] =>
  LANGS.flatMap((l) => [
    ...Object.values(DICT[l]),
    ...Object.values(TOOLTIPS[l]).flatMap((e) => Object.values(e).filter((v): v is string => typeof v === "string")),
  ]);

describe("i18n currency labels", () => {
  it("contains no hardcoded euro sign in any language or tooltip", () => {
    expect(allStrings().filter((s) => s.includes("€"))).toEqual([]);
  });

  it("replaces {cur} with the symbol of the given currency in all three languages", () => {
    expect(tc("en", "netDebt", "USD")).toBe("Net Debt ($M)");
    expect(tc("de", "netDebt", "USD")).toBe("Nettoverschuldung ($M)");
    expect(tc("it", "netDebt", "USD")).toBe("Debito netto ($M)");
    expect(tc("en", "sensInsight", "GBP")).toBe("Intrinsic value ranges from £{min} to £{max} — a {swing}% swing.");
  });

  it("handles codes without a symbol", () => {
    expect(tc("en", "currentPrice", "CHF")).toBe("Current Stock Price (CHF)");
    expect(tc("en", "netDebt", "CHF")).toBe("Net Debt (CHF M)");
    expect(tc("en", "warnFCF", "CHF")).toBe("FCF above CHF 100B — please verify");
  });

  it("leaves no {cur} placeholder after substitution", () => {
    for (const l of LANGS) {
      for (const key of Object.keys(DICT[l])) {
        expect(tc(l, key, "EUR")).not.toContain("{cur}");
      }
    }
  });

  // de and it start from a copy of en, so a key added only to en would silently show English.
  it("translates the newer messages in de and it", () => {
    const keys = ["liveUnavailable", "missingFields", "missingNetDebt", "missingTotalDebt", "missingCurrency", "copyFailed", "v_notMeaningful", "warnFcfNonPositive",
      "noResult", "copiedToClipboard", "pdfExportFailed", "discountingMid", "discountingEnd", "sensNoValue",
      "fcffMode", "fcffModeOn", "fcffModeOff", "baseRevenue", "revenueGrowth", "ebitMargin", "daPct", "capexPct", "nwcPct",
      "fcffTaxHelp", "fcffTaxNote", "fcffPreview", "revenueShort", "fcffManualInputs", "errRevenue", "warnFcff5NonPositive",
      "buildUp", "growthPct", "ebitMarginPct", "taxes", "plusDA", "tvShare", "impliedMultiple", "warnTvShareHigh", "warnTvShareOver100",
      "model", "modelSimple", "growthCol",
      "cardWACC", "waccAuto", "waccDecomposition", "themeLight", "themeDark", "legendPvFlows", "legendPvTv", "sensAxis", "pvShort",
      "pvByYear", "pvSplitNA", "estimatedDa", "fcffTtmNote", "missingIndustry", "warnFinancialSector"];
    for (const key of keys) {
      expect(DICT.en[key]).toBeDefined();
      for (const l of ["de", "it"] as const) {
        expect(DICT[l][key], `${l}.${key}`).not.toBe(DICT.en[key]);
      }
    }
  });

  // The TV-share threshold comes from VALIDATION.TV_SHARE_HIGH, never a number written in the text.
  it("uses the {limit} placeholder for the TV-share threshold in the chart text", () => {
    for (const l of LANGS) {
      expect(DICT[l].pvChartInsight).toContain("{limit}");
      expect(DICT[l].pvChartInsight).not.toMatch(/\d+\s?%/);
    }
  });

  // Texts that name the projected cash flow say FCF or FCFF depending on the valuation mode.
  it("uses the {flow} placeholder in the same keys in all three languages", () => {
    const withFlow = (l: Lang) => Object.keys(DICT[l]).filter((k) => DICT[l][k].includes("{flow}")).sort();
    expect(withFlow("en")).toEqual(["legendPvFlows", "pv", "pvByYear", "waterfallInsight"]);
    expect(withFlow("de")).toEqual(withFlow("en"));
    expect(withFlow("it")).toEqual(withFlow("en"));
    expect(tc("en", "pv", "USD").replace("{flow}", "FCFF")).toBe("PV of FCFF ($M)");
  });

  it("has the same keys in all three languages", () => {
    for (const l of ["de", "it"] as const) {
      expect(Object.keys(DICT[l]).sort()).toEqual(Object.keys(DICT.en).sort());
      expect(Object.keys(TOOLTIPS[l]).sort()).toEqual(Object.keys(TOOLTIPS.en).sort());
    }
  });
});

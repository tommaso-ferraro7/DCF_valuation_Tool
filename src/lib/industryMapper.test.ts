import { hasKeyword, mapYahooIndustry } from "./industryMapper";

// Real Yahoo Finance industry names (summaryProfile.industry).
describe("mapYahooIndustry", () => {
  it.each([
    // Before whole-word matching these four went to Technology: "ai" inside "retail",
    // "airlines", "railroads"; "it service" inside "credit services".
    ["Specialty Retail", "Consumer Goods"],
    ["Airlines", "Industrials"],
    ["Railroads", "Industrials"],
    ["Credit Services", "Financial Services"],
    ["Banks - Diversified", "Financial Services"],
    ["Insurance - Life", "Financial Services"],
    ["Semiconductors", "Technology"],
    ["Software - Infrastructure", "Technology"],
    ["Asset Management", "Financial Services"],
    // Keywords that used to match only as fragments ("health", "biotech", "tech").
    ["Healthcare", "Healthcare"],
    ["Biotechnology", "Healthcare"],
    ["Scientific & Technical Instruments", "Technology"],
    // Every REIT goes to Real Estate before any other rule.
    ["REIT - Retail", "Real Estate"],
    ["REIT - Mortgage", "Real Estate"],
    ["REIT - Healthcare Facilities", "Real Estate"],
    ["REIT - Industrial", "Real Estate"],
    // "building" alone is a Real Estate keyword; building materials are industrial.
    ["Building Materials", "Industrials"],
  ])("%s -> %s", (raw, bucket) => {
    expect(mapYahooIndustry(raw)).toBe(bucket);
  });

  it("falls back to Industrials when the industry is missing or unknown", () => {
    expect(mapYahooIndustry(undefined)).toBe("Industrials");
    expect(mapYahooIndustry("")).toBe("Industrials");
    expect(mapYahooIndustry("Shell Companies")).toBe("Industrials");
  });
});

describe("hasKeyword", () => {
  it("matches whole words, also plural, never inside another word", () => {
    expect(hasKeyword("banks - regional", "bank")).toBe(true);
    expect(hasKeyword("utilities - diversified", "utilities")).toBe(true);
    expect(hasKeyword("specialty retail", "ai")).toBe(false);
    expect(hasKeyword("credit services", "it service")).toBe(false);
    expect(hasKeyword("information technology services", "it service")).toBe(false);
  });
});

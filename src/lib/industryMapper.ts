/**
 * Maps raw Yahoo Finance industry/sector strings to the fixed INDUSTRY_KEYS
 * used by the DCF tool's Select dropdown.
 */

import { INDUSTRY_KEYS } from "@/lib/constants";

type IndustryKey = (typeof INDUSTRY_KEYS)[number];

/**
 * Lower-cased keywords → canonical bucket, matched as whole words (see hasKeyword).
 * L'ordine è importante: le categorie più specifiche o "pesanti" (come Technology) 
 * dovrebbero stare in alto.
 */
const RULES: Array<{ keywords: string[]; bucket: IndustryKey }> = [
  {
    keywords: [
      "software", "technology", "semiconductor", "tech", "technical", "internet",
      "electronic", "electronics", "computer", "hardware", "telecom", 
      "communication", "information", "it service", "data processing", 
      "cloud", "ai", "artificial intelligence", "cybersecurity",
    ],
    bucket: "Technology",
  },
  {
    keywords: [
      "health", "healthcare", "drug", "pharma", "pharmaceutical", "biotech", "biotechnology", "medical", "hospital",
      "diagnostics", "life science", "therapeutics", "clinical",
      "healthcare plan", "managed care",
    ],
    bucket: "Healthcare",
  },
  {
    keywords: [
      "bank", "insurance", "financial", "invest", "asset management",
      "credit", "capital market", "brokerage", "mortgage", "fintech",
      "savings", "securities",
    ],
    bucket: "Financial Services",
  },
  {
    keywords: [
      "consumer", "retail", "food", "beverage", "apparel", "fashion",
      "household", "personal product", "luxury", "tobacco", "restaurant",
      "grocery", "supermarket", "e-commerce", "department store",
    ],
    bucket: "Consumer Goods",
  },
  {
    keywords: [
      "oil", "gas", "energy", "utility", "utilities", "electric",
      "power", "solar", "wind", "nuclear", "coal", "petroleum",
      "mining", "metal", "chemical",
    ],
    bucket: "Energy",
  },
  {
    keywords: [
      "industrial", "aerospace", "defense", "machinery", "manufacturing", "building materials",
      "construction", "engineering", "logistics", "transport", "airline",
      "shipping", "railroad", "conglomerate",
    ],
    bucket: "Industrials",
  },
  {
    keywords: [
      "real estate", "reit", "property", "land", "building", "housing",
      "apartment", "commercial property",
    ],
    bucket: "Real Estate",
  },
];

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * True when the keyword appears as whole word(s) in the text, optionally plural
 * ("bank" matches "Banks"). Never inside another word: "ai" does not match "Retail"
 * or "Airlines", "it service" does not match "Credit Services".
 */
export const hasKeyword = (lower: string, kw: string): boolean =>
  new RegExp(`(^|[^a-z0-9])${escapeRegExp(kw)}(s|es)?(?![a-z0-9])`).test(lower);

export function mapYahooIndustry(raw: string | undefined | null): IndustryKey {
  if (!raw) return "Industrials";

  const lower = raw.toLowerCase();

  // Every REIT is real estate, before any other rule ("REIT - Retail", "REIT - Mortgage").
  if (/^reit(?![a-z0-9])/.test(lower)) return "Real Estate";

  for (const { keywords, bucket } of RULES) {
    if (keywords.some((kw) => hasKeyword(lower, kw))) {
      return bucket;
    }
  }

  return "Industrials";
}

/**
 * Yahoo Finance live data fetch — Deno Edge Function (Supabase)
 *
 * Yahoo Finance (as of late 2024) requires a two-step auth handshake for
 * server-side calls:
 *   1. Hit https://fc.yahoo.com to obtain a session cookie (A1 / A3).
 *   2. Use that cookie to GET /v1/test/getcrumb → receive a short crumb string.
 *   3. Append &crumb=<crumb> to every quoteSummary / chart call.
 *
 * Without this the API returns an empty result set → "No data for X".
 */

import {
  type FetchResult,
  parseQuoteSummary,
  parseSearchSuggestions,
  type TickerSuggestion,
} from "./parse.ts";
import { PublicError, publicMessage, withoutCrumb, yahooHttpError } from "./errors.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36";

// ─── helpers ──────────────────────────────────────────────────────────────────

/**
 * Extract all Set-Cookie values and reassemble them into a single Cookie
 * header string suitable for subsequent requests.
 *
 * Deno's fetch returns multiple Set-Cookie headers; Headers.get() joins them
 * with ", " which can confuse cookie parsers, so we split carefully.
 */
function extractCookieHeader(headers: Headers): string {
  // Deno exposes getSetCookie() which returns an array of raw Set-Cookie values.
  // Fall back to splitting the joined header if getSetCookie is unavailable.
  const raw: string[] = (headers as unknown as { getSetCookie?: () => string[] })
    .getSetCookie?.() ?? (headers.get("set-cookie") ?? "").split(/,(?=[^ ])/);

  return raw
    .map((c) => c.split(";")[0].trim())   // keep only name=value
    .filter(Boolean)
    .join("; ");
}

/**
 * Step 1 + 2: visit fc.yahoo.com for the consent cookie, then fetch the crumb.
 * Returns { cookie, crumb } or throws on failure.
 */
async function getYahooCrumb(): Promise<{ cookie: string; crumb: string }> {
  // ── Step 1: consent cookie ──────────────────────────────────────────────
  // fc.yahoo.com is a lightweight endpoint that issues the A1/A3 cookies
  // required by the finance APIs.
  const cookieRes = await fetch("https://fc.yahoo.com", {
    headers: { "User-Agent": UA, Accept: "*/*" },
    redirect: "follow",
  });
  const cookie = extractCookieHeader(cookieRes.headers);

  if (!cookie) {
    throw new PublicError("Failed to obtain Yahoo Finance session cookie");
  }

  // ── Step 2: crumb ───────────────────────────────────────────────────────
  const crumbRes = await fetch(
    "https://query1.finance.yahoo.com/v1/test/getcrumb",
    {
      headers: { "User-Agent": UA, Cookie: cookie, Accept: "text/plain" },
    },
  );
  if (!crumbRes.ok) {
    throw new PublicError(`Crumb fetch failed: HTTP ${crumbRes.status}`);
  }
  const crumb = (await crumbRes.text()).trim();
  if (!crumb || crumb.toLowerCase().includes("unauthorized")) {
    throw new PublicError("Received invalid crumb from Yahoo Finance");
  }

  return { cookie, crumb };
}

/**
 * Authenticated fetch against Yahoo Finance APIs.
 * An HTTP error is logged with the URL (crumb removed) and thrown as a short
 * PublicError with the code only: the URL never reaches the browser.
 */
async function yahooFetch(
  url: string,
  cookie: string,
  ticker: string,
): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      Cookie: cookie,
    },
  });
  if (!res.ok) {
    console.error("[fetch-live-data] Yahoo HTTP", res.status, withoutCrumb(url));
    throw yahooHttpError(res.status, ticker);
  }
  return await res.json() as Record<string, unknown>;
}

/**
 * Up to 2 stocks that Yahoo's search finds for a ticker that was not found
 * (e.g. "APPL" → AAPL, APP). Called only in that case. Any failure gives no
 * suggestions, never an error: the "not found" answer is what matters.
 */
async function searchSuggestions(ticker: string): Promise<TickerSuggestion[]> {
  try {
    const url =
      `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ticker)}` +
      `&quotesCount=6&newsCount=0&listsCount=0`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) return [];
    return parseSearchSuggestions(await res.json(), ticker);
  } catch {
    return [];
  }
}

// ─── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const jsonResponse = (body: FetchResult, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json().catch(() => ({}));
    const ticker = String(body?.ticker ?? "").trim().toUpperCase();

    if (!ticker) {
      return jsonResponse({ success: false, error: "ticker required" }, 400);
    }

    // ── Auth handshake ──────────────────────────────────────────────────────
    const { cookie, crumb } = await getYahooCrumb();

    // ── Data fetch ──────────────────────────────────────────────────────────
    const modules = [
      "price",
      "summaryDetail",
      "defaultKeyStatistics",
      "summaryProfile",
      "financialData",
      "cashflowStatementHistory",
    ].join(",");

    const encodedTicker = encodeURIComponent(ticker);
    const encodedCrumb  = encodeURIComponent(crumb);

    const qsUrl    = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodedTicker}?modules=${modules}&crumb=${encodedCrumb}`;
    const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodedTicker}?interval=1d&range=5d&crumb=${encodedCrumb}`;

    const [qsJson, chartJson] = await Promise.allSettled([
      yahooFetch(qsUrl, cookie, ticker),
      yahooFetch(chartUrl, cookie, ticker),
    ]);

    // quoteSummary is essential
    if (qsJson.status === "rejected") {
      // HTTP 404 = ticker not found: answer with search suggestions.
      // Other failures (429, network) go to the catch below, without a search.
      const reason = qsJson.reason;
      if (reason instanceof PublicError && reason.status === 404) {
        return jsonResponse({
          success: false,
          error: reason.message, // e.g. "Yahoo returned 404 for APPL"
          suggestions: await searchSuggestions(ticker),
        });
      }
      throw reason;
    }

    const qs      = qsJson.value as { quoteSummary?: { result?: unknown[] } };
    const result0 = (qs?.quoteSummary?.result ?? [])[0] as Record<string, unknown> | undefined;

    if (!result0) {
      return jsonResponse({
        success: false,
        error:
          `No data found for "${ticker}". ` +
          `Check that the ticker is correct (e.g. SAP.DE for European stocks) ` +
          `and try again.`,
        suggestions: await searchSuggestions(ticker),
      });
    }

    // ── Parse fields (pure logic in parse.ts) ──────────────────────────────
    const chartMeta = chartJson.status === "fulfilled"
      ? (chartJson.value as { chart?: { result?: Array<{ meta?: Record<string, unknown> }> } })
          ?.chart?.result?.[0]?.meta
      : undefined;
    const output: FetchResult = parseQuoteSummary(result0, ticker, chartMeta);

    return jsonResponse(output);
  } catch (err) {
    // Full detail only in the Supabase logs (a network error may carry the URL):
    // the browser gets a PublicError's short text or a generic one.
    const detail = err instanceof Error ? err.message : String(err);
    console.error("[fetch-live-data]", withoutCrumb(detail));
    return jsonResponse({ success: false, error: publicMessage(err) });
  }
});

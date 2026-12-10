/**
 * Error texts sent to the browser. Pure code (no Deno or network APIs), so it
 * can be unit-tested with Vitest. Used by index.ts.
 *
 * Only a PublicError's message reaches the response: it never contains a URL,
 * cookie or crumb. Any other error becomes GENERIC_ERROR, and its full detail
 * goes only to the Supabase logs.
 */

/** An error whose message is safe to send to the browser: no URL, cookie or crumb. */
export class PublicError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "PublicError";
  }
}

/** Yahoo answered with an HTTP error: short text with the code only. */
export const yahooHttpError = (status: number, ticker: string): PublicError =>
  new PublicError(`Yahoo returned ${status} for ${ticker}`, status);

export const GENERIC_ERROR = "Unexpected error while fetching data";

/** Text for the response: a PublicError's message, else a generic text (details go to the logs). */
export const publicMessage = (err: unknown): string =>
  err instanceof PublicError ? err.message : GENERIC_ERROR;

/**
 * The URL without its crumb query parameter, for the Supabase logs.
 * Keeps the other parameters and their order as written.
 */
export const withoutCrumb = (url: string): string =>
  url.replace(/([?&])crumb=[^&#]*(&|$)/g, (_m, sep: string, next: string) => (next ? sep : ""));

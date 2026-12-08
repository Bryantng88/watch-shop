import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";

import { ingestStorefrontAnalytics } from "@/domains/analytics/storefront/storefront-analytics.server";
import { AnalyticsBusyError } from "@/domains/analytics/storefront/analytics-admission";

let lastFailureLog = 0;
let failuresSinceLog = 0;

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > 24_000) return new NextResponse(null, { status: 413 });
    const result = await ingestStorefrontAnalytics(JSON.parse(body), request);
    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    if (error instanceof AnalyticsBusyError || error instanceof Error && error.message === "STOREFRONT_ANALYTICS_RATE_LIMITED") {
      return new NextResponse(null, { status: 429, headers: { "Retry-After": "10", "Cache-Control": "no-store" } });
    }
    if (!(error instanceof ZodError) && !(error instanceof SyntaxError)) {
      failuresSinceLog++;
      if (Date.now() - lastFailureLog >= 60_000) {
        // Keep a bounded operational signal without dumping stack traces or
        // request payloads on every rejected analytics request.
        console.error("[storefront-analytics] ingest unavailable", { failuresSinceLog, code: error && typeof error === "object" && "code" in error ? String(error.code) : "UNKNOWN" });
        lastFailureLog = Date.now();
        failuresSinceLog = 0;
      }
    }
    return new NextResponse(null, { status: error instanceof ZodError || error instanceof SyntaxError ? 400 : 202 });
  }
}

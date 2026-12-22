import { NextResponse } from "next/server";
import { readCounters } from "@/lib/counters";

export const dynamic = "force-dynamic";

// The CDN header does the caching: `revalidate` has no effect here, because the readers fetch with `no-store`.
export async function GET() {
  const counters = await readCounters();
  const maxAge = counters.some((c) => c.value === null) ? 30 : 300;
  return NextResponse.json(
    { counters },
    { headers: { "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=600` } }
  );
}

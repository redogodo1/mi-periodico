import { NextResponse } from "next/server";
import { fetchAnyPS5LibraryPercent } from "@/lib/repo-monitor";
import { getLatestAnyPS5Percent } from "@/lib/storage";

export const revalidate = 300;

export async function GET() {
  const live = await fetchAnyPS5LibraryPercent();
  if (live !== null) {
    return NextResponse.json({
      percent: live,
      updatedAt: new Date().toISOString(),
      source: "live",
    });
  }
  const cached = await getLatestAnyPS5Percent();
  return NextResponse.json({
    percent: cached.percent,
    updatedAt: cached.updatedAt,
    source: "cached",
  });
}

import { NextResponse } from "next/server";
import { fetchPortWatchVIProgress } from "@/lib/repo-monitor";

export async function GET() {
  const progress = await fetchPortWatchVIProgress();
  return NextResponse.json({
    percent: progress.percent,
    leader: progress.leader,
    updatedAt: progress.updatedAt,
    source: progress.percent !== null ? "live" : "unavailable",
  });
}

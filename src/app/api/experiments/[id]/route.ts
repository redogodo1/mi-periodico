import { NextRequest, NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import { actOnExperiment } from "@/lib/experiments";
import { isReadyExperiment } from "@/lib/experiments/catalog";
import { ExperimentError } from "@/lib/experiments/types";
import { getEditionWithArticles, getEnabledExperiments } from "@/lib/storage";

export const maxDuration = 60;

/** Something the reader did in an experiment. Each one validates its own actions. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const journalId = await getSessionJournalId();
  if (!journalId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  if (!isReadyExperiment(id) || !(await getEnabledExperiments(journalId)).includes(id)) {
    return NextResponse.json({ error: "Ese experimento no está activado." }, { status: 404 });
  }
  const action = await req.json().catch(() => null);
  const { edition, articles } = await getEditionWithArticles(journalId, req.nextUrl.searchParams.get("editionId") ?? undefined);
  try {
    return NextResponse.json({ data: await actOnExperiment(journalId, id, edition, articles, action) });
  } catch (err) {
    if (err instanceof ExperimentError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

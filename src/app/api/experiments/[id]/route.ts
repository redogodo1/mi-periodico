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
  const editionId = req.nextUrl.searchParams.get("editionId");
  const { edition, articles } = await getEditionWithArticles(journalId, editionId ?? undefined);
  // An old tab may ask about an edition that is gone, and the newest one would come instead
  if (editionId && edition?.id !== editionId) {
    return NextResponse.json({ error: "Esa edición ya no está. Recarga la página." }, { status: 409 });
  }
  try {
    return NextResponse.json({ data: await actOnExperiment(journalId, id, edition, articles, action) });
  } catch (err) {
    if (err instanceof ExperimentError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

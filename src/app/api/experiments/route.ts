import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionJournalId } from "@/lib/auth";
import { readExperiments } from "@/lib/experiments";
import { isReadyExperiment } from "@/lib/experiments/catalog";
import { getEditionWithArticles, getEnabledExperiments, saveEnabledExperiments } from "@/lib/storage";

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });
const PatchSchema = z.object({ id: z.string().refine(isReadyExperiment), on: z.boolean() });

async function state(req: NextRequest, journalId: string) {
  const editionId = req.nextUrl.searchParams.get("editionId") ?? undefined;
  const { edition, articles } = await getEditionWithArticles(journalId, editionId);
  return NextResponse.json(await readExperiments(journalId, edition, articles));
}

export async function GET(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  return state(req, journalId);
}

/** Switches an experiment on or off. Its state is kept, so switching it back on resumes it. */
export async function PATCH(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const { id, on } = parsed.data;
  const others = (await getEnabledExperiments(journalId)).filter((e) => e !== id);
  await saveEnabledExperiments(journalId, on ? [...others, id] : others);
  return state(req, journalId);
}

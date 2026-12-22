import { NextRequest, NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import { resolveTrackedRepo } from "@/lib/repo-monitor";
import { addTrackedRepo, getTrackedRepos, removeTrackedRepo } from "@/lib/storage";

export async function GET() {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json({ repos: await getTrackedRepos(journalId) });
}

export async function POST(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { url?: string };
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url) {
    return NextResponse.json({ error: "Escribe el enlace del repositorio." }, { status: 400 });
  }
  const config = await resolveTrackedRepo(url);
  if (!config) {
    return NextResponse.json(
      { error: "No se encontró el repositorio. Usa un enlace https://servidor/autor/repo público de GitHub o Forgejo." },
      { status: 400 }
    );
  }
  if (!(await addTrackedRepo(journalId, config))) {
    return NextResponse.json({ error: "Ese repositorio ya está vigilado." }, { status: 409 });
  }
  return NextResponse.json({ repos: await getTrackedRepos(journalId) });
}

export async function DELETE(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { repoKey?: string };
  if (!body.repoKey) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  await removeTrackedRepo(journalId, body.repoKey);
  return NextResponse.json({ repos: await getTrackedRepos(journalId) });
}

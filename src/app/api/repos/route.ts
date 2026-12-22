import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { resolveTrackedRepo } from "@/lib/repo-monitor";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { addTrackedRepo, getTrackedRepos, removeTrackedRepo } from "@/lib/storage";

export async function GET() {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json({ repos: await getTrackedRepos(FIRST_JOURNAL_ID) });
}

export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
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
  if (!(await addTrackedRepo(FIRST_JOURNAL_ID, config))) {
    return NextResponse.json({ error: "Ese repositorio ya está vigilado." }, { status: 409 });
  }
  return NextResponse.json({ repos: await getTrackedRepos(FIRST_JOURNAL_ID) });
}

export async function DELETE(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { repoKey?: string };
  if (!body.repoKey) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  await removeTrackedRepo(FIRST_JOURNAL_ID, body.repoKey);
  return NextResponse.json({ repos: await getTrackedRepos(FIRST_JOURNAL_ID) });
}

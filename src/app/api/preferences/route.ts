import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { applyUserPreferenceInstruction } from "@/lib/preference-updater";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import {
  deleteTopicPreference,
  getTopicPreferences,
  listFeedbackLog,
  toggleTopicStatus,
} from "@/lib/storage";

export async function GET() {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const [topics, feedback] = await Promise.all([
    getTopicPreferences(FIRST_JOURNAL_ID),
    listFeedbackLog(FIRST_JOURNAL_ID, 10),
  ]);
  return NextResponse.json({ topics, feedback });
}

export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { message?: string };
  const msg = body.message?.trim();
  if (!msg) {
    return NextResponse.json({ error: "Escribe qué te gustaría cambiar." }, { status: 400 });
  }
  const result = await applyUserPreferenceInstruction(FIRST_JOURNAL_ID, msg);
  const [topics, feedback] = await Promise.all([
    getTopicPreferences(FIRST_JOURNAL_ID),
    listFeedbackLog(FIRST_JOURNAL_ID, 10),
  ]);
  return NextResponse.json({ ...result, topics, feedback });
}

export async function PATCH(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    status?: "active" | "muted";
  };
  if (!body.id || (body.status !== "active" && body.status !== "muted")) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  await toggleTopicStatus(FIRST_JOURNAL_ID, body.id, body.status);
  return NextResponse.json({ ok: true, topics: await getTopicPreferences(FIRST_JOURNAL_ID) });
}

export async function DELETE(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (!body.id) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  await deleteTopicPreference(FIRST_JOURNAL_ID, body.id);
  return NextResponse.json({ ok: true, topics: await getTopicPreferences(FIRST_JOURNAL_ID) });
}

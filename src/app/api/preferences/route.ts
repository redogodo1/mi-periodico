import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { applyUserPreferenceInstruction } from "@/lib/preference-updater";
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
    getTopicPreferences(),
    listFeedbackLog(10),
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
  const result = await applyUserPreferenceInstruction(msg);
  const [topics, feedback] = await Promise.all([
    getTopicPreferences(),
    listFeedbackLog(10),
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
  await toggleTopicStatus(body.id, body.status);
  return NextResponse.json({ ok: true, topics: await getTopicPreferences() });
}

export async function DELETE(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (!body.id) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  await deleteTopicPreference(body.id);
  return NextResponse.json({ ok: true, topics: await getTopicPreferences() });
}

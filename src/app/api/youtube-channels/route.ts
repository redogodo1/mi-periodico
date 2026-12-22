import { NextRequest, NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import {
  addYouTubeChannel,
  listYouTubeChannels,
  removeYouTubeChannel,
  setYouTubeChannelStatus,
} from "@/lib/storage";
import { lookupChannel, parseChannelInput } from "@/lib/youtube";

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const channelList = async (journalId: string) => NextResponse.json({ channels: await listYouTubeChannels(journalId) });

export async function GET() {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  return channelList(journalId);
}

export async function POST(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { input?: string };
  const query = typeof body.input === "string" ? parseChannelInput(body.input) : null;
  if (!query) return fail("Escribe el @handle, la URL del canal o su ID (UC…).", 400);
  let channel;
  try {
    channel = await lookupChannel(query);
  } catch (err) {
    console.warn("lookupChannel:", err instanceof Error ? err.message : err);
    return fail("No se puede consultar YouTube ahora. Inténtalo más tarde.", 503);
  }
  if (!channel) return fail("No se encontró ese canal en YouTube.", 404);
  if (!(await addYouTubeChannel(journalId, channel))) return fail("Ya sigues ese canal.", 409);
  return channelList(journalId);
}

export async function PATCH(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { channelId?: string; status?: string };
  if (typeof body.channelId !== "string" || (body.status !== "active" && body.status !== "muted")) {
    return fail("Datos inválidos", 400);
  }
  await setYouTubeChannelStatus(journalId, body.channelId, body.status);
  return channelList(journalId);
}

export async function DELETE(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { channelId?: string };
  if (typeof body.channelId !== "string" || !body.channelId) return fail("Datos inválidos", 400);
  await removeYouTubeChannel(journalId, body.channelId);
  return channelList(journalId);
}

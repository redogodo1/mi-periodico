import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import {
  addYouTubeChannel,
  listYouTubeChannels,
  removeYouTubeChannel,
  setYouTubeChannelStatus,
} from "@/lib/storage";
import { lookupChannel, parseChannelInput } from "@/lib/youtube";

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const channelList = async () => NextResponse.json({ channels: await listYouTubeChannels(FIRST_JOURNAL_ID) });

export async function GET() {
  if (!(await isSessionAuthenticated())) return unauthorized();
  return channelList();
}

export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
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
  if (!(await addYouTubeChannel(FIRST_JOURNAL_ID, channel))) return fail("Ya sigues ese canal.", 409);
  return channelList();
}

export async function PATCH(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { channelId?: string; status?: string };
  if (typeof body.channelId !== "string" || (body.status !== "active" && body.status !== "muted")) {
    return fail("Datos inválidos", 400);
  }
  await setYouTubeChannelStatus(FIRST_JOURNAL_ID, body.channelId, body.status);
  return channelList();
}

export async function DELETE(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { channelId?: string };
  if (typeof body.channelId !== "string" || !body.channelId) return fail("Datos inválidos", 400);
  await removeYouTubeChannel(FIRST_JOURNAL_ID, body.channelId);
  return channelList();
}

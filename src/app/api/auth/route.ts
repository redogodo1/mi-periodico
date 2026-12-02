import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookie, isPinEnabled, isSessionAuthenticated, setAuthCookie } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({
    pinEnabled: isPinEnabled(),
    authenticated: await isSessionAuthenticated(),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { pin?: string };
  const ok = await setAuthCookie(body.pin ?? "");
  if (!ok) {
    return NextResponse.json({ error: "Frase incorrecta" }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearAuthCookie();
  return NextResponse.json({ ok: true });
}

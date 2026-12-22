import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_GLOBAL_LIMIT,
  AUTH_GLOBAL_WINDOW_SECONDS,
  AUTH_IP_LIMIT,
  AUTH_IP_WINDOW_SECONDS,
  clearAuthCookie,
  getClientIpBucket,
  isAuthMisconfigured,
  isPinEnabled,
  getSessionJournalId,
  logIn,
} from "@/lib/auth";
import { beginAuthAttempt, refundAuthAttempt, type AuthAttemptResult } from "@/lib/storage";

export async function GET() {
  return NextResponse.json({
    pinEnabled: isPinEnabled(),
    authenticated: (await getSessionJournalId()) !== null,
  });
}

export async function POST(req: NextRequest) {
  if (isAuthMisconfigured()) {
    return NextResponse.json({ error: "El servidor no está configurado (APP_PIN o SESSION_SECRET). Revisa Vercel." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { pin?: unknown };
  if (typeof body.pin !== "string" || body.pin.length < 1 || body.pin.length > 256) {
    return NextResponse.json({ error: "Frase no válida" }, { status: 400 });
  }

  let ipBucket: string | null = null;
  if (isPinEnabled()) {
    ipBucket = getClientIpBucket(req.headers);
    let attempt: AuthAttemptResult;
    try {
      attempt = await beginAuthAttempt(ipBucket, {
        ipLimit: AUTH_IP_LIMIT,
        ipWindowSeconds: AUTH_IP_WINDOW_SECONDS,
        globalLimit: AUTH_GLOBAL_LIMIT,
        globalWindowSeconds: AUTH_GLOBAL_WINDOW_SECONDS,
      });
    } catch (err) {
      console.error("Login throttle unavailable, denying login:", err);
      return NextResponse.json({ error: "No se puede comprobar el acceso ahora" }, { status: 503 });
    }
    if (!attempt.allowed) {
      return NextResponse.json(
        { error: "Demasiados intentos", retryAfterSeconds: attempt.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(attempt.retryAfterSeconds) } },
      );
    }
  }

  let ok: boolean;
  try {
    ok = await logIn(body.pin);
  } catch (err) {
    console.error("Could not read the journals, denying login:", err);
    return NextResponse.json({ error: "No se puede comprobar el acceso ahora" }, { status: 503 });
  }
  if (!ok) {
    return NextResponse.json({ error: "Frase incorrecta" }, { status: 401 });
  }
  if (ipBucket) {
    try {
      await refundAuthAttempt(ipBucket);
    } catch (err) {
      console.error("Could not refund login attempt:", err);
    }
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearAuthCookie();
  return NextResponse.json({ ok: true });
}

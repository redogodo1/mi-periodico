import crypto from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "mp_session";

const MIN_PIN_LENGTH = 12;
const DEV_SECRET = "mi-periodico-dev-salt";

type AuthConfig =
  | { status: "open" }
  | { status: "misconfigured" }
  | { status: "ready"; pin: string; secret: string };

function getAuthConfig(): AuthConfig {
  const pin = process.env.APP_PIN?.trim() ?? "";
  const secret = process.env.CRON_SECRET?.trim() ?? "";

  if (process.env.NODE_ENV !== "production") {
    if (!pin) return { status: "open" };
    return { status: "ready", pin, secret: secret || DEV_SECRET };
  }

  if (pin.length < MIN_PIN_LENGTH || !secret) {
    console.error(
      `Auth misconfigured: production needs APP_PIN of at least ${MIN_PIN_LENGTH} characters and CRON_SECRET. All access is denied.`,
    );
    return { status: "misconfigured" };
  }
  return { status: "ready", pin, secret };
}

function signToken(pin: string, secret: string): string {
  return crypto.createHmac("sha256", `${pin}:${secret}`).update("authorized").digest("hex");
}

export function isAuthMisconfigured(): boolean {
  return getAuthConfig().status === "misconfigured";
}

export function isPinEnabled(): boolean {
  return getAuthConfig().status !== "open";
}

export async function isSessionAuthenticated(): Promise<boolean> {
  const config = getAuthConfig();
  if (config.status === "open") return true;
  if (config.status === "misconfigured") return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return false;
  const expected = signToken(config.pin, config.secret);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

export async function setAuthCookie(pinInput: string): Promise<boolean> {
  const config = getAuthConfig();
  if (config.status === "open") return true;
  if (config.status === "misconfigured") return false;
  if (pinInput.trim() !== config.pin) return false;

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, signToken(config.pin, config.secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return true;
}

export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

import crypto from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "mp_session";

const MIN_PIN_LENGTH = 12;
const DEV_SECRET = "mi-periodico-dev-salt";

export const AUTH_IP_LIMIT = 5;
export const AUTH_IP_WINDOW_SECONDS = 900;
export const AUTH_GLOBAL_LIMIT = 30;
export const AUTH_GLOBAL_WINDOW_SECONDS = 3600;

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

function expandIpv6Prefix(ip: string): string {
  const [head, tail = ""] = ip.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missing = ip.includes("::") ? 8 - headGroups.length - tailGroups.length : 0;
  const groups = [...headGroups, ...Array<string>(Math.max(missing, 0)).fill("0"), ...tailGroups];
  return groups
    .slice(0, 4)
    .map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""))
    .join(":");
}

/** Hashed rate-limit bucket for the caller's IP. IPv6 addresses share one bucket per /64. */
export function getClientIpBucket(headers: Headers): string {
  const raw =
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const key = raw.includes(":") && !raw.includes(".") ? expandIpv6Prefix(raw) : raw;
  const config = getAuthConfig();
  const secret = config.status === "ready" ? config.secret : DEV_SECRET;
  return "ip:" + crypto.createHmac("sha256", secret).update(key).digest("hex").slice(0, 32);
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

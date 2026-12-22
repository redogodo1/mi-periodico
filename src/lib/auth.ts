import crypto from "node:crypto";
import { cookies } from "next/headers";
import { FIRST_JOURNAL_ID } from "./journal";
import { SESSION_SECONDS, createSessionToken, findJournal, readSessionToken } from "./session";
import { getJournal, listJournals } from "./storage";

const COOKIE_NAME = "mp_session";

const MIN_PIN_LENGTH = 6;
const MIN_SECRET_LENGTH = 32;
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
  const secret = process.env.SESSION_SECRET?.trim() ?? "";

  if (process.env.NODE_ENV !== "production") {
    if (!pin) return { status: "open" };
    return { status: "ready", pin, secret: secret || DEV_SECRET };
  }

  if (pin.length < MIN_PIN_LENGTH || secret.length < MIN_SECRET_LENGTH) {
    console.error(
      `Auth misconfigured: production needs APP_PIN (${MIN_PIN_LENGTH}+ characters) and SESSION_SECRET (${MIN_SECRET_LENGTH}+). All access is denied.`,
    );
    return { status: "misconfigured" };
  }
  return { status: "ready", pin, secret };
}

/** The first journal's key includes APP_PIN, so changing it closes the sessions it opened. */
function signingKey(config: { pin: string; secret: string }, journalId: string): string {
  return journalId === FIRST_JOURNAL_ID ? `${config.secret}:${config.pin}` : config.secret;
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

/** The journal of the caller's session, or null without a valid one. Every private route starts here. */
export async function getSessionJournalId(): Promise<string | null> {
  const config = getAuthConfig();
  if (config.status === "open") return FIRST_JOURNAL_ID;
  if (config.status === "misconfigured") return null;
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const claims = token ? readSessionToken(token, (id) => signingKey(config, id)) : null;
  if (!claims) return null;
  const journal = await getJournal(claims.journalId);
  return journal?.isActive && journal.sessionVersion === claims.sessionVersion ? journal.id : null;
}

/** Opens a session in the journal of this passphrase. Returns false when it opens none. */
export async function logIn(passphrase: string): Promise<boolean> {
  const config = getAuthConfig();
  if (config.status === "open") return true;
  if (config.status === "misconfigured") return false;
  const journal = await findJournal(passphrase.trim(), await listJournals(), config.pin);
  if (!journal) return false;

  const claims = { journalId: journal.id, sessionVersion: journal.sessionVersion };
  (await cookies()).set(COOKIE_NAME, createSessionToken(claims, signingKey(config, journal.id)), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return true;
}

export async function clearAuthCookie(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

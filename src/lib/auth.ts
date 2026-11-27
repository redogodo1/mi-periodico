import crypto from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "mp_session";

function signToken(pin: string): string {
  const secret = process.env.CRON_SECRET || "mi-periodico-default-salt";
  return crypto.createHmac("sha256", `${pin}:${secret}`).update("authorized").digest("hex");
}

export function isPinEnabled(): boolean {
  return Boolean(process.env.APP_PIN && process.env.APP_PIN.trim().length > 0);
}

export async function isSessionAuthenticated(): Promise<boolean> {
  if (!isPinEnabled()) return true;
  const pin = process.env.APP_PIN!.trim();
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return false;
  const expected = signToken(pin);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

export async function setAuthCookie(pinInput: string): Promise<boolean> {
  const expectedPin = process.env.APP_PIN?.trim();
  if (!expectedPin) return true;
  if (pinInput.trim() !== expectedPin) return false;

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, signToken(expectedPin), {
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

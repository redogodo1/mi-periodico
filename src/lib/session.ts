import crypto from "node:crypto";
import { promisify } from "node:util";
import type { Journal, PassphraseHash } from "./types";

const scrypt = promisify<crypto.BinaryLike, crypto.BinaryLike, number, crypto.ScryptOptions, Buffer>(crypto.scrypt);

const KDF = "scrypt:16384:8:1";
const HASH_BYTES = 32;

export const SESSION_SECONDS = 60 * 60 * 24 * 30;

export async function hashPassphrase(passphrase: string): Promise<PassphraseHash> {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, kdf: KDF, hash: (await derive(passphrase, salt, KDF)).toString("hex") };
}

/** `kdf` holds the scrypt cost, so raising it later keeps the stored hashes valid. */
function derive(passphrase: string, salt: string, kdf: string): Promise<Buffer> {
  const [name, N, r, p] = kdf.split(":");
  if (name !== "scrypt") throw new Error(`Unknown kdf: ${kdf}`);
  return scrypt(passphrase, salt, HASH_BYTES, { N: Number(N), r: Number(r), p: Number(p) });
}

/** Compares digests, so neither the time nor the length tells anything about the expected value. */
function sameText(a: string, b: string): boolean {
  const digest = (text: string) => crypto.createHash("sha256").update(text).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

async function opens(journal: Journal, passphrase: string, appPin: string): Promise<boolean> {
  if (!journal.passphrase) return appPin !== "" && sameText(passphrase, appPin);
  const { salt, hash, kdf } = journal.passphrase;
  return sameText((await derive(passphrase, salt, kdf)).toString("hex"), hash);
}

/**
 * The active journal that a passphrase opens. A journal without its own passphrase opens with APP_PIN.
 * Tries every journal, so the time does not tell which one matched. One that opens two opens none.
 */
export async function findJournal(passphrase: string, journals: Journal[], appPin: string): Promise<Journal | null> {
  const active = journals.filter((j) => j.isActive);
  const results = await Promise.all(active.map((j) => opens(j, passphrase, appPin)));
  const matches = active.filter((_, i) => results[i]);
  if (matches.length > 1) console.error("Login denied: the passphrase opens more than one journal.");
  return matches.length === 1 ? matches[0] : null;
}

export interface SessionClaims {
  journalId: string;
  sessionVersion: number;
}

function signature(payload: string, key: string): string {
  return crypto.createHmac("sha256", key).update(payload).digest("hex");
}

/** `journalId.expiry.sessionVersion.signature`, with the expiry in seconds. */
export function createSessionToken({ journalId, sessionVersion }: SessionClaims, key: string, now = Date.now()): string {
  const payload = `${journalId}.${Math.floor(now / 1000) + SESSION_SECONDS}.${sessionVersion}`;
  return `${payload}.${signature(payload, key)}`;
}

/** The claims of a genuine token that has not expired. `keyFor` gives the signing key of the journal it names. */
export function readSessionToken(
  token: string,
  keyFor: (journalId: string) => string,
  now = Date.now()
): SessionClaims | null {
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [journalId, expiry, version, signed] = parts;
  if (!sameText(signed, signature(`${journalId}.${expiry}.${version}`, keyFor(journalId)))) return null;
  if (Number(expiry) * 1000 <= now) return null;
  return { journalId, sessionVersion: Number(version) };
}

import crypto from "node:crypto";

// The link must lead to a journal without naming it, and no table maps links to journals.
// So the token carries the journal's id encrypted: `secret (24) + encrypted id (16) + tag (16)`.
// A forged one fails to decrypt and never reaches the database.

const SECRET_BYTES = 24;
const TOKEN_BYTES = SECRET_BYTES + 16 + 16;
const TOKEN_LENGTH = Math.ceil((TOKEN_BYTES * 4) / 3);
/** Every token has its own key, so the nonce never repeats under one. */
const NONCE = Buffer.alloc(12);
const DEV_SECRET = "mi-periodico-dev-salt";

function masterSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim() ?? "";
  if (process.env.NODE_ENV !== "production") return secret || DEV_SECRET;
  if (secret.length < 32) throw new Error("SESSION_SECRET is missing or too short");
  return secret;
}

const keyFor = (secret: Buffer) =>
  Buffer.from(crypto.hkdfSync("sha256", masterSecret(), secret, "mi-periodico gift link", 32));

export function createGiftToken(journalId: string): string {
  const id = Buffer.from(journalId.replaceAll("-", ""), "hex");
  if (id.length !== 16) throw new Error("The journal id is not a UUID");
  const secret = crypto.randomBytes(SECRET_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyFor(secret), NONCE);
  return Buffer.concat([secret, cipher.update(id), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

/** The journal of a token this server made, or null. It may still be expired or withdrawn. */
export function readGiftToken(token: string): string | null {
  if (token.length !== TOKEN_LENGTH || !/^[\w-]+$/.test(token)) return null;
  const bytes = Buffer.from(token, "base64url");
  if (bytes.length !== TOKEN_BYTES) return null;
  const secret = bytes.subarray(0, SECRET_BYTES);
  const decipher = crypto.createDecipheriv("aes-256-gcm", keyFor(secret), NONCE, { authTagLength: 16 });
  decipher.setAuthTag(bytes.subarray(-16));
  try {
    const hex = Buffer.concat([decipher.update(bytes.subarray(SECRET_BYTES, -16)), decipher.final()]).toString("hex");
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  } catch {
    return null;
  }
}

export const hashGiftToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export function sameHash(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a, "hex"), Buffer.from(b, "hex")];
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

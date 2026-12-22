import assert from "node:assert/strict";
import { test } from "node:test";
import { SESSION_SECONDS, createSessionToken, findJournal, hashPassphrase, readSessionToken } from "./session";
import type { Journal } from "./types";

const journal = (id: string, extra: Partial<Journal> = {}): Journal => ({
  id, name: id, sessionVersion: 1, isActive: true, passphrase: null, ...extra,
});
const own = async (id: string, passphrase: string, extra: Partial<Journal> = {}) =>
  journal(id, { passphrase: await hashPassphrase(passphrase), ...extra });

test("each passphrase opens its own journal, and APP_PIN the one without a passphrase", async () => {
  const journals = [journal("first"), await own("second", "frase dos")];
  assert.equal((await findJournal("pin-de-antes", journals, "pin-de-antes"))?.id, "first");
  assert.equal((await findJournal("frase dos", journals, "pin-de-antes"))?.id, "second");
  assert.equal(await findJournal("otra", journals, "pin-de-antes"), null);
});

test("an empty APP_PIN opens nothing", async () => {
  assert.equal(await findJournal("", [journal("first")], ""), null);
});

test("APP_PIN stops working once the first journal has its own passphrase", async () => {
  assert.equal(await findJournal("pin-de-antes", [await own("first", "nueva")], "pin-de-antes"), null);
});

test("a disabled journal, or a passphrase that opens two, is denied", async () => {
  assert.equal(await findJournal("a", [await own("off", "a", { isActive: false })], ""), null);
  assert.equal(await findJournal("a", [await own("x", "a"), await own("y", "a")], ""), null);
});

test("a token is only valid untouched, in time and with its key", () => {
  const now = Date.now();
  const token = createSessionToken({ journalId: "j1", sessionVersion: 3 }, "key", now);
  const read = (value: string, key = "key", at = now) => readSessionToken(value, () => key, at);
  assert.deepEqual(read(token), { journalId: "j1", sessionVersion: 3 });
  assert.equal(read(token.replace("j1", "j2")), null);
  assert.equal(read(token.replace(".3.", ".4.")), null);
  assert.equal(read(token, "other"), null);
  assert.equal(read(token, "key", now + SESSION_SECONDS * 1000), null);
  assert.equal(read("a".repeat(64)), null, "the cookie from before multi-user");
});

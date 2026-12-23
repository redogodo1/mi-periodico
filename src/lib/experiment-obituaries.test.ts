import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";

import { diagnose, lastWords, obituaries, type ObituariesView, type Patient } from "./experiments/obituaries";
import { writeObituary, writeResurrection } from "./experiments/obituary-texts";
import type { GenerationContext, ReadContext } from "./experiments/types";
import { getTrackedRepos } from "./storage";
import type { Edition } from "./types";

const ago = (days: number) => new Date(Date.now() - days * 86_400_000 - 60_000).toISOString();
const patient = (id: string, days: number, over: Partial<Patient> = {}): Patient => ({
  id, days, name: id, url: `https://github.com/o/${id}`, host: "GitHub", commitsUrl: "", born: ago(days + 800), last: ago(days),
  archived: false, stars: 3, language: "Rust", openIssues: 0, branch: "main", ...over,
});
const grave = (p: Patient) => ({ name: p.name, url: p.url, at: ago(1), last: p.last, days: p.days, archived: p.archived, contested: false });

test("a repo dies at the threshold or when it is archived, and only once", () => {
  const old = patient("old", 90);
  const archived = patient("archived", 2, { archived: true });
  const all = [old, archived, patient("alive", 89)];
  assert.deepEqual(diagnose(all, { threshold: 90, buried: {} }).dead.map((p) => p.id), ["archived", "old"]);
  assert.deepEqual(diagnose(all, { threshold: 90, buried: { old: grave(old) } }).dead.map((p) => p.id), ["archived"]);
  assert.equal(diagnose(all, { threshold: 90, buried: {} }).palest?.id, "alive");
});

test("only activity or being unarchived brings a repo back, not a higher threshold", () => {
  const buried = { r: grave(patient("r", 100)) };
  const same = { ...patient("r", 100), last: buried.r.last };
  assert.equal(diagnose([same], { threshold: 365, buried }).risen.length, 0);
  assert.equal(diagnose([patient("r", 1)], { threshold: 90, buried }).risen.length, 1);
  const shelved = { r: grave({ ...patient("r", 5), archived: true }) };
  assert.equal(diagnose([{ ...patient("r", 5), last: shelved.r.last }], { threshold: 90, buried: shelved }).risen.length, 1);
});

test("last words never name anybody", () => {
  for (const message of ["fix typo", "Initial commit", "Update README.md", "chore: bump version to 1.2.0"]) {
    assert.equal(lastWords(`${message}\n\nlong body`), message);
  }
  for (const message of ["Merge pull request #1 from somebody/x", "Thanks to Somebody", "fix by Somebody", "cc @somebody", "", "Add photos of Somebody", "fix 600123123", "Update a@b.md", "🎉"]) {
    assert.equal(lastWords(message), null, message);
  }
});

test("texts keep the facts, leave no placeholder and vary from one to the next", () => {
  const seen = new Set<string>();
  for (let turn = 0; turn < 40; turn++) {
    for (const p of [patient("r", 94), patient("r", 0, { archived: true, stars: 1, openIssues: 1, language: null })]) {
      const text = writeObituary(p, turn);
      assert.match(text.death, p.archived ? /oficial.* 0 días sin commits/ : /tras 94 días sin commits/);
      assert.doesNotMatch(Object.values(text).join(" "), /[{}]|undefined|null|\.\./);
      seen.add(Object.values(text).join());
    }
  }
  assert.equal(seen.size, 80);
  const back = writeResurrection(patient("r", 0), { at: ago(9), days: 94, archived: false, contested: true }, 3);
  assert.match(back.news, /94 días/);
  assert.match(back.comment, /un lector ya lo había advertido/);
});

// The whole cycle, with the APIs and the state in memory
let state: unknown = null;
let repos: Record<string, unknown>[] = [];
let failing = false;
let commitAge = 1;
let trackedAnswer = true;
let silent = "";
let duringCensus = () => {};
globalThis.fetch = async (input) => {
  const { pathname } = new URL(String(input));
  if (failing || (silent && pathname.includes(silent))) return new Response("{}", { status: 403 });
  if (pathname.endsWith("/commits")) {
    return Response.json([{ commit: { message: "arreglo final", committer: { date: ago(commitAge) } } }]);
  }
  if (pathname.startsWith("/users/")) {
    duringCensus();
    return Response.json(repos);
  }
  return trackedAnswer ? Response.json(repo(100, 1)) : new Response("{}", { status: 404 });
};
const repo = (id: number, days: number, over = {}) => ({
  id, name: `r${id}`, full_name: `someone/r${id}`, created_at: ago(900), pushed_at: ago(days), stargazers_count: 1, size: 5, ...over,
});
const ctx = (editionId: string) =>
  ({
    journalId: "11111111-1111-4111-8111-111111111111", slot: "morning", log() {},
    loadState: async () => structuredClone(state), saveState: async (value: unknown) => { state = structuredClone(value); },
    askGemini: async () => assert.fail("no Gemini here"), edition: { id: editionId }, articles: [],
  }) as unknown as ReadContext & GenerationContext;
const act = async (editionId: string, action: unknown) => (await obituaries.act!(ctx(editionId), action)) as ObituariesView;

beforeEach(() => {
  state = null;
  failing = false;
  commitAge = 1;
  trackedAnswer = true;
  silent = "";
  duringCensus = () => {};
  repos = [repo(1, 100), repo(2, 400), repo(3, 1), repo(4, 500, { fork: true }), repo(5, 500, { size: 0 })];
});

test("one obituary per edition, a reply, and a resurrection that remembers it", async () => {
  await act("e1", { type: "settings", user: "someone" });
  const first = await act("e1", { type: "roll" });
  assert.equal(first.obituary?.facts.name, "r1");
  assert.equal(first.obituary?.lastWords, "arreglo final");
  assert.equal(first.roll?.waiting, 1);
  assert.equal((await act("e1", { type: "roll" })).obituary?.id, first.obituary?.id);

  const replied = await act("e1", { type: "reply", id: first.obituary!.id, text: "Está descansando" });
  assert.equal(replied.obituary?.reply?.reader, "Está descansando");
  await assert.rejects(act("e1", { type: "reply", id: first.obituary!.id, text: "Otra vez" }), /ya está rectificada/);

  repos[0] = repo(1, 0);
  await obituaries.afterSave!(ctx("e2"), { id: "e2" } as Edition, []);
  const second = (await obituaries.read!(ctx("e2"))) as ObituariesView;
  assert.equal(second.obituary?.facts.name, "r2");
  assert.equal(second.resurrection?.facts.name, "r1");
  assert.match(second.resurrection!.text.comment, /un lector ya lo había advertido/);

  const third = await act("e3", { type: "roll" });
  assert.equal(third.obituary, null);
  assert.ok(third.roll?.calm);
});

test("says so when no source answers, and refuses a bad user name", async () => {
  await assert.rejects(act("e1", { type: "settings", user: "../orgs/x" }), /no es válido/);
  await assert.rejects(act("e1", { type: "settings", user: "a--b" }), /no es válido/);
  await act("e1", { type: "settings", user: "someone" });
  failing = true;
  await assert.rejects(act("e1", { type: "roll" }), /nadie contesta/);
});

test("does not claim that nobody died when most sources are silent", async () => {
  await act("e1", { type: "settings", user: "someone" });
  repos = [repo(3, 1)];
  trackedAnswer = false;
  await assert.rejects(act("e1", { type: "roll" }), /No podemos asegurar/);
});

test("a silent repo makes the calm notice say what it does not know", async () => {
  await act("e1", { type: "settings", user: "someone" });
  repos = [repo(3, 1)];
  silent = "/repos/" + (await getTrackedRepos("11111111-1111-4111-8111-111111111111"))[0].owner;
  const { roll, obituary } = await act("e1", { type: "roll" });
  assert.ok(roll!.unreachable > 0);
  assert.equal(obituary, null);
  assert.match(roll!.calm!.title, /Que sepamos/);
});

test("removing the user leaves no trace of it, even with a roll call on its way", async () => {
  await act("e1", { type: "settings", user: "someone" });
  await act("e1", { type: "roll" });
  assert.match(JSON.stringify(state), /someone/);
  await act("e1", { type: "settings", user: "" });
  assert.doesNotMatch(JSON.stringify(state), /someone/);

  await act("e1", { type: "settings", user: "someone" });
  duringCensus = () => { state = { ...(state as object), user: null }; };
  await act("e1", { type: "roll" });
  assert.doesNotMatch(JSON.stringify(state), /someone/);
});

test("a repo named after its owner has no obituary", async () => {
  await act("e1", { type: "settings", user: "someone" });
  repos = ["someone", "someone.github.io", "cv-Someone"].map((name, i) => repo(10 + i, 400, { name, full_name: `someone/${name}` }));
  assert.equal((await act("e1", { type: "roll" })).obituary, null);
});

test("an unarchived repo comes back without borrowing old words, and an imported one is not older than itself", async () => {
  await act("e1", { type: "settings", user: "someone" });
  repos = [repo(1, 3, { archived: true })];
  await act("e1", { type: "roll" });
  repos = [repo(1, 0.5)];
  commitAge = 5;
  const back = await act("e2", { type: "roll" });
  assert.equal(back.resurrection?.facts.name, "r1");
  assert.equal(back.resurrection?.lastWords, null);

  repos = [repo(8, 2000, { created_at: ago(100) })];
  const imported = await act("e3", { type: "roll" });
  assert.equal(imported.obituary?.facts.last, imported.obituary?.facts.born);
});

test("starts again from a state it cannot read", async () => {
  state = [1];
  assert.equal(((await obituaries.read!(ctx("e1"))) as ObituariesView).settings.threshold, 90);
  state = { threshold: "x", buried: 3, notices: [{ kind: "?" }] };
  const view = (await obituaries.read!(ctx("e1"))) as ObituariesView;
  assert.equal(view.settings.threshold, 90);
  assert.equal(view.obituary, null);
});

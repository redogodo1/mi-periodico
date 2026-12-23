import { getEnabledExperiments, getExperimentState, getJournal, listEditions, listJournals, saveExperimentState } from "../storage";
import type { Target } from "./hijack-shared";
import { readState, restsUntil, startHijack, type HijackPlan } from "./hijack-state";
import { ExperimentError } from "./types";

// The only file of this experiment that touches the data of a journal other than the reader's own.

const hasConsent = async (journalId: string) => (await getEnabledExperiments(journalId)).includes("hijack");

/** The readers who play, with nothing else about them. Those who don't are not even counted. */
export async function listTargets(hijackerId: string, now: number): Promise<Target[]> {
  const others = (await listJournals()).filter((j) => j.isActive && j.id !== hijackerId);
  const targets = await Promise.all(
    others.map(({ id, name }) =>
      // What fails in the journal of another reader must not keep this one from getting their page back
      readTarget(hijackerId, id, name, now).catch((err) => {
        console.error(`Hijack: could not read ${id}:`, err);
        return null;
      })
    )
  );
  return targets.filter((t) => t !== null);
}

async function readTarget(hijackerId: string, id: string, name: string, now: number): Promise<Target | null> {
  if (!(await hasConsent(id))) return null;
  const state = readState(await getExperimentState(id, "hijack"), now);
  const { current, last } = state;
  const mine = current?.by === hijackerId && !current.rehearsal;
  const rest = restsUntil(state, hijackerId);
  return {
    id,
    name,
    self: false,
    status: mine ? "yours" : current && !current.rehearsal ? "busy" : rest > now ? "resting" : "free",
    leftMs: Math.max(0, (mine ? current.endsAt : rest) - now),
    report: last?.by === hijackerId && !last.rehearsal ? { outcome: last.outcome, confession: last.confession } : null,
  };
}

/**
 * Takes the front page of another reader. Everything is checked here, against what is stored now: who
 * the hijacker is, that the victim plays, that nobody else holds the page and that the pair has rested.
 */
export async function takeFrontPage(
  hijackerId: string,
  victimId: string,
  demands: Omit<HijackPlan, "by" | "byName" | "rehearsal" | "editionId">,
  now: number
): Promise<void> {
  const [hijacker, victim] = await Promise.all([
    getJournal(hijackerId),
    listJournals().then((all) => all.find((j) => j.id === victimId && j.isActive)),
  ]);
  if (!hijacker || !victim || victim.id === hijacker.id || !(await hasConsent(victim.id))) {
    throw new ExperimentError("Esa portada ya no se puede secuestrar: quien la lee ha dejado de jugar.");
  }
  const [edition] = await listEditions(victim.id, 1);
  const state = readState(await getExperimentState(victim.id, "hijack"), now);
  if (state.current && !state.current.rehearsal) throw new ExperimentError("Llegas tarde: esa portada ya está secuestrada.");
  if (restsUntil(state, hijacker.id) > now) {
    throw new ExperimentError("Ya la secuestraste hace poco. Deja que se confíe unos días.");
  }
  const plan: HijackPlan = { ...demands, by: hijacker.id, byName: hijacker.name, rehearsal: false, editionId: edition?.id ?? null };
  await saveExperimentState(victim.id, "hijack", startHijack(state, plan, now));
}

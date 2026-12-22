import { fetchJsonSafe } from "./repo-monitor";
import { getCounterSettings } from "./storage";
import type { Counter, CounterList, CustomCounter } from "./types";
import { locateNumber, readPageNumbers } from "./web-number";

interface CounterReading {
  value: string | null;
  /** Replaces the counter's tooltip when the source gives more detail. */
  title?: string;
}

interface CounterDefinition extends Omit<Counter, "value"> {
  read: () => Promise<CounterReading>;
}

/** Built-in header counters, in display order. The reader can remove them; their own ones follow. */
const COUNTERS: CounterDefinition[] = [
  {
    id: "portwatch",
    label: "GTA VI PC",
    title: "Progreso general GTA VI en PC (PortWatch VI)",
    href: "https://portwatch-vi.xyz/",
    read: readPortWatch,
  },
];

export const isBuiltInCounter = (id: string) => COUNTERS.some((c) => c.id === id);

async function listDefinitions(journalId: string): Promise<CounterDefinition[]> {
  const { custom, hidden } = await getCounterSettings(journalId);
  return [...COUNTERS.filter((c) => !hidden.includes(c.id)), ...custom.map(toDefinition)];
}

/** The counters for "Preferencias": the ones in the header, and the built-in ones the reader removed. */
export async function listCounters(journalId: string): Promise<CounterList> {
  const { custom, hidden } = await getCounterSettings(journalId);
  const builtIn = COUNTERS.map(({ id, label, href }) => ({ id, label, url: href }));
  return {
    counters: [
      ...builtIn.filter((c) => !hidden.includes(c.id)),
      ...custom.map(({ id, label, url }) => ({ id, label, url })),
    ],
    removed: builtIn.filter((c) => hidden.includes(c.id)),
  };
}

/** The reader's counters without a value, for the first paint. */
export async function emptyCounters(journalId: string): Promise<Counter[]> {
  return (await listDefinitions(journalId)).map(({ read: _read, ...counter }) => ({ ...counter, value: null }));
}

/** Reads every counter at once. One that fails keeps its place with a null value. */
export async function readCounters(journalId: string): Promise<Counter[]> {
  return Promise.all(
    (await listDefinitions(journalId)).map(async ({ read, ...counter }) => {
      const reading = await read().catch((): CounterReading => ({ value: null }));
      return { ...counter, ...reading };
    })
  );
}

function toDefinition(counter: CustomCounter): CounterDefinition {
  return {
    id: counter.id,
    label: counter.label,
    title: `${counter.label} (${new URL(counter.url).hostname})`,
    href: counter.url,
    read: async () => {
      const page = await readPageNumbers(counter.url);
      return { value: page && locateNumber(page.numbers, counter) };
    },
  };
}

const LAB_MIN_TESTERS = 25;

interface LabView {
  testers?: number;
  lab?: { score?: number };
  need?: { perf?: number; render?: number; memory?: number };
}

/** Best PortWatch Lab score among builds with enough testers and complete metrics, as the site ranks them. */
async function readPortWatch(): Promise<CounterReading> {
  const data = await fetchJsonSafe<{
    builds?: Record<string, LabView & { name?: string; modes?: Record<string, LabView> }>;
  }>("https://portwatch-vi.xyz/data/community.json");

  let best: { score: number; leader?: string } | null = null;
  for (const build of Object.values(data?.builds ?? {})) {
    for (const view of build.modes ? Object.values(build.modes) : [build]) {
      const score = view?.lab?.score;
      const need = view?.need;
      const complete = !need?.perf && !need?.render && !need?.memory;
      if (typeof score !== "number" || !Number.isFinite(score)) continue;
      if ((view.testers ?? 0) < LAB_MIN_TESTERS || !complete) continue;
      if (!best || score > best.score) best = { score, leader: build.name };
    }
  }
  if (!best) return { value: null };
  const value = `${best.score.toFixed(1)}%`;
  return best.leader
    ? { value, title: `Progreso general GTA VI PC en PortWatch Lab (Líder: ${best.leader})` }
    : { value };
}

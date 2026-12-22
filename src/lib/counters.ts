import { fetchJsonSafe } from "./repo-monitor";
import type { Counter } from "./types";

interface CounterReading {
  value: number | null;
  /** Replaces the counter's tooltip when the source gives more detail. */
  title?: string;
}

interface CounterDefinition extends Omit<Counter, "value"> {
  read: () => Promise<CounterReading>;
}

/** Header counters, in display order. To add one, add an entry here. */
const COUNTERS: CounterDefinition[] = [
  {
    id: "portwatch",
    label: "GTA VI PC",
    title: "Progreso general GTA VI en PC (PortWatch VI)",
    href: "https://portwatch-vi.xyz/",
    decimals: 1,
    read: readPortWatch,
  },
];

/** The counters without a value, for the first paint. */
export function emptyCounters(): Counter[] {
  return COUNTERS.map(({ read: _read, ...counter }) => ({ ...counter, value: null }));
}

/** Reads every counter at once. One that fails keeps its place with a null value. */
export async function readCounters(): Promise<Counter[]> {
  return Promise.all(
    COUNTERS.map(async ({ read, ...counter }) => {
      const reading = await read().catch((): CounterReading => ({ value: null }));
      return { ...counter, ...reading };
    })
  );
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
  return best.leader
    ? { value: best.score, title: `Progreso general GTA VI PC en PortWatch Lab (Líder: ${best.leader})` }
    : { value: best.score };
}

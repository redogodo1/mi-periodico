import { GoogleGenAI } from "@google/genai";
import { generateJsonWithGemini } from "../gemini";
import { GeminiRpmLimiter } from "../gemini-limiter";
import { getEnabledExperiments, getExperimentState, saveExperimentState } from "../storage";
import type { Article, Edition } from "../types";
import { EXPERIMENTS, type ExperimentId, type ExperimentsState } from "./catalog";
import type { DraftArticle, GenerationContext, JournalContext, ReadContext, ServerExperiment } from "./types";
import { bet } from "./bet";
import { director } from "./director";
import { gift } from "./gift";
import { hijack } from "./hijack";
import { mole } from "./mole";
import { mutiny } from "./mutiny";
import { obituaries } from "./obituaries";
import { personality } from "./personality";
import { shape } from "./shape";

const SERVER: Record<ExperimentId, ServerExperiment> = {
  personality, shape, bet, obituaries, mutiny, mole, director, hijack, gift,
};

const HOOK_TIMEOUT_MS = 90_000;
const ACTION_GEMINI_TIMEOUT_MS = 45_000;

type AskGemini = JournalContext["askGemini"];

/** The ready experiments the reader has on. Costs no query while none is ready. */
async function listEnabled(journalId: string): Promise<ExperimentId[]> {
  const ready = EXPERIMENTS.filter((e) => e.ready).map((e) => e.id);
  if (!ready.length) return [];
  const enabled = await getEnabledExperiments(journalId);
  return ready.filter((id) => enabled.includes(id));
}

function journalContext(journalId: string, id: ExperimentId, askGemini: AskGemini): JournalContext {
  return {
    journalId,
    loadState: <T>() => getExperimentState(journalId, id) as Promise<T | null>,
    saveState: (value) => saveExperimentState(journalId, id, value),
    askGemini,
  };
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`sin respuesta en ${ms / 1000} s`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export interface EditionExperiments {
  draftingInstructions(): Promise<string>;
  afterDraft(articles: DraftArticle[]): Promise<DraftArticle[]>;
  afterSave(edition: Edition, articles: Article[]): Promise<void>;
}

/** Runs the enabled experiments of an edition one after another. A failing one is logged and skipped. */
export async function startEditionExperiments(
  base: Omit<GenerationContext, "loadState" | "saveState" | "askGemini">,
  { ai, limiter, deadlineMs }: { ai: GoogleGenAI; limiter: GeminiRpmLimiter; deadlineMs?: number }
): Promise<EditionExperiments> {
  const askGemini: AskGemini = <T>(prompt: string) =>
    generateJsonWithGemini<T>(ai, limiter, prompt, undefined, 2, deadlineMs);
  let enabled: ExperimentId[] = [];
  try {
    enabled = await listEnabled(base.journalId);
  } catch (err) {
    base.log(`Aviso: experimentos omitidos (${err instanceof Error ? err.message : String(err)})`);
  }

  async function each(run: (experiment: ServerExperiment, ctx: GenerationContext) => Promise<void> | undefined) {
    for (const id of enabled) {
      const budget = Math.min(HOOK_TIMEOUT_MS, (deadlineMs ?? Infinity) - Date.now());
      if (budget <= 0) return;
      try {
        const work = run(SERVER[id], { ...base, ...journalContext(base.journalId, id, askGemini) });
        if (work) await withTimeout(work, budget);
      } catch (err) {
        base.log(`Aviso: experimento ${id} omitido (${err instanceof Error ? err.message : String(err)})`);
      }
    }
  }

  return {
    async draftingInstructions() {
      const parts: string[] = [];
      await each((e, ctx) => e.draftingInstructions?.(ctx).then((text) => void (text && parts.push(text))));
      return parts.join("\n\n");
    },
    async afterDraft(articles) {
      let current = articles;
      await each((e, ctx) =>
        // A copy, so one that fails half way leaves nothing changed
        e.afterDraft?.(ctx, structuredClone(current)).then((changed) => {
          if (changed.length) current = changed;
        })
      );
      return current;
    },
    async afterSave(edition, articles) {
      await each((e, ctx) => e.afterSave?.(ctx, edition, articles));
    },
  };
}

function readContext(journalId: string, id: ExperimentId, edition: Edition | null, articles: Article[]): ReadContext {
  const askGemini: AskGemini = async <T>(prompt: string) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return generateJsonWithGemini<T>(
      new GoogleGenAI({ apiKey }), new GeminiRpmLimiter(11, 62000), prompt, undefined, 2, Date.now() + ACTION_GEMINI_TIMEOUT_MS
    );
  };
  return { ...journalContext(journalId, id, askGemini), edition, articles };
}

/** What the browser needs to draw the experiments of an edition. One that fails to read arrives without data. */
export async function readExperiments(
  journalId: string,
  edition: Edition | null,
  articles: Article[]
): Promise<ExperimentsState> {
  const enabled = await listEnabled(journalId);
  const entries = await Promise.all(
    enabled.map(async (id) => {
      const data = await SERVER[id].read?.(readContext(journalId, id, edition, articles)).catch((err) => {
        console.error(`Experiment ${id}: read failed:`, err);
        return null;
      });
      return [id, data ?? null] as const;
    })
  );
  return { enabled, data: Object.fromEntries(entries) };
}

/** Runs an action of the reader and returns the experiment's new data. */
export async function actOnExperiment(
  journalId: string,
  id: ExperimentId,
  edition: Edition | null,
  articles: Article[],
  action: unknown
): Promise<unknown> {
  return (await SERVER[id].act?.(readContext(journalId, id, edition, articles), action)) ?? null;
}

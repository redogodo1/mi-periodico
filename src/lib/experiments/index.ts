import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { generateJsonWithGemini } from "../gemini";
import { GeminiRpmLimiter } from "../gemini-limiter";
import { getEnabledExperiments, getExperimentState, saveExperimentState } from "../storage";
import type { Article, Edition } from "../types";
import { EXPERIMENTS, type ExperimentId, type ExperimentsState } from "./catalog";
import type { DraftArticle, GenerationContext, JournalContext, ServerExperiment } from "./types";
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

const INSTRUCTIONS_BUDGET_MS = 20_000;
const DRAFT_BUDGET_MS = 120_000;
const SAVE_BUDGET_MS = 60_000;
/** What a late edition still gives the experiments before it goes out. */
const LATE_DRAFT_BUDGET_MS = 30_000;
const ACTION_BUDGET_MS = 45_000;
const READ_BUDGET_MS = 3_000;

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** What the database accepts. One bad article would lose the whole edition. */
const DraftArticlesSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1),
      subtitle: z.string(),
      bodyMarkdown: z.string().trim().min(1),
      sectionSlug: z.string().min(1),
      sectionName: z.string().min(1),
      importance: z.number().int().min(1).max(10),
      verificationStatus: z.enum(["official", "corroborated", "rumor", "repo_update"]),
      sourceLinks: z.array(z.object({ url: z.string() })),
    })
  )
  .min(1);

/** The ready experiments the reader has on. Costs no query while none is ready. */
async function listEnabled(journalId: string): Promise<ExperimentId[]> {
  const ready = EXPERIMENTS.filter((e) => e.ready).map((e) => e.id);
  if (!ready.length) return [];
  const enabled = await getEnabledExperiments(journalId);
  return ready.filter((id) => enabled.includes(id));
}

/**
 * Runs one hook until `deadlineMs`. The work of one that is late goes on in the background, so its
 * context stops saving and asking Gemini: what the log calls skipped must not change anything later.
 */
async function runHook<T>(
  { journalId, id, ai, limiter, deadlineMs }: { journalId: string; id: ExperimentId; ai: GoogleGenAI | null; limiter: GeminiRpmLimiter; deadlineMs: number },
  hook: (ctx: JournalContext) => Promise<T>
): Promise<T> {
  let expired = false;
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(new Error("se acabó el tiempo"));
    }, Math.max(deadlineMs - Date.now(), 0));
  });
  const ctx: JournalContext = {
    journalId,
    loadState: <S>() => getExperimentState(journalId, id) as Promise<S | null>,
    async saveState(value) {
      if (expired) throw new Error("El experimento ya no tiene tiempo para guardar");
      await saveExperimentState(journalId, id, value);
    },
    // Gives up a little before the hook does, to leave it time for its fallback
    askGemini: async <G>(prompt: string) =>
      ai && !expired ? generateJsonWithGemini<G>(ai, limiter, prompt, undefined, 2, deadlineMs - 2_000, undefined, { minWindowMs: 5_000 }) : null,
  };
  try {
    return await Promise.race([(async () => hook(ctx))(), timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export interface EditionExperiments {
  draftingInstructions(): Promise<string>;
  afterDraft(articles: DraftArticle[]): Promise<DraftArticle[]>;
  afterSave(edition: Edition, articles: Article[]): Promise<void>;
}

/**
 * Runs the enabled experiments of an edition one after another. A failing one is logged and skipped.
 * They share one time budget per phase, so several slow ones cannot eat the time to draft or publish.
 */
export async function startEditionExperiments(
  base: Pick<GenerationContext, "journalId" | "slot" | "log">,
  { ai, limiter, deadlineMs = Infinity, publishNotBefore }: { ai: GoogleGenAI; limiter: GeminiRpmLimiter; deadlineMs?: number; publishNotBefore?: Date }
): Promise<EditionExperiments> {
  let enabled: ExperimentId[] = [];
  try {
    enabled = await listEnabled(base.journalId);
  } catch (err) {
    base.log(`Aviso: experimentos omitidos (${message(err)})`);
  }

  async function each<T>(
    phaseDeadlineMs: number,
    hook: (experiment: ServerExperiment, ctx: GenerationContext) => Promise<T> | undefined,
    onResult: (result: T) => void = () => {}
  ) {
    const until = Math.min(phaseDeadlineMs, deadlineMs);
    for (const id of enabled) {
      try {
        const result = await runHook({ journalId: base.journalId, id, ai, limiter, deadlineMs: until }, async (ctx) =>
          hook(SERVER[id], { ...ctx, ...base })
        );
        if (result !== undefined) onResult(result);
      } catch (err) {
        base.log(`Aviso: experimento ${id} omitido (${message(err)})`);
      }
    }
  }

  return {
    async draftingInstructions() {
      const parts: string[] = [];
      await each(Date.now() + INSTRUCTIONS_BUDGET_MS, (e, ctx) => e.draftingInstructions?.(ctx), (text) => {
        if (text.trim()) parts.push(text.trim());
      });
      return parts.join("\n\n");
    },
    async afterDraft(articles) {
      let current = articles;
      // Ends before the publish time: a late scheduled edition races with the one an open tab launches
      const publishMs = publishNotBefore ? Math.max(publishNotBefore.getTime(), Date.now() + LATE_DRAFT_BUDGET_MS) : Infinity;
      await each(
        Math.min(publishMs, Date.now() + DRAFT_BUDGET_MS),
        // A copy, so one that fails half way leaves nothing changed
        (e, ctx) => e.afterDraft?.(ctx, structuredClone(current)),
        (changed) => {
          const issue = DraftArticlesSchema.safeParse(changed).error?.issues[0];
          if (issue) throw new Error(`artículos no válidos: ${issue.path.join(".")} ${issue.message}`);
          current = changed.sort((a, b) => b.importance - a.importance);
        }
      );
      return current;
    },
    async afterSave(edition, articles) {
      await each(Date.now() + SAVE_BUDGET_MS, (e, ctx) => e.afterSave?.(ctx, edition, articles));
    },
  };
}

function runForReader<T>(journalId: string, id: ExperimentId, budgetMs: number, hook: (ctx: JournalContext) => Promise<T>): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
  return runHook({ journalId, id, ai, limiter: new GeminiRpmLimiter(11, 62000), deadlineMs: Date.now() + budgetMs }, hook);
}

/** What the browser needs to draw the experiments of an edition. A failure here never costs the page. */
export async function readExperiments(
  journalId: string,
  edition: Edition | null,
  articles: Article[]
): Promise<ExperimentsState> {
  const enabled = await listEnabled(journalId).catch((err) => {
    console.error("Experiments: could not read which ones are on:", err);
    return [];
  });
  const entries = await Promise.all(
    enabled.map(async (id) => {
      const data = await runForReader(journalId, id, READ_BUDGET_MS, async (ctx) =>
        SERVER[id].read?.({ ...ctx, edition, articles })
      ).catch((err) => {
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
  const data = await runForReader(journalId, id, ACTION_BUDGET_MS, async (ctx) =>
    SERVER[id].act?.({ ...ctx, edition, articles }, action)
  );
  return data ?? null;
}

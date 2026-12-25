import type { Article, Edition, EditionSlot } from "../types";

export type DraftArticle = Omit<Article, "id" | "editionId" | "publishedAt"> & {
  /** Its prompt carried the `draftingInstructions`. Not so for videos, newsletters and batches the fallback model rescued. */
  withExtraInstructions?: boolean;
};

export interface JournalContext {
  journalId: string;
  /** The experiment's own state, one JSON value per journal. It outlives the editions, which are deleted after 14 days. */
  loadState<T>(): Promise<T | null>;
  /** Replaces the whole value. Load it again right before saving if you waited for Gemini: the reader may have acted meanwhile. */
  saveState(value: unknown): Promise<void>;
  /** One Gemini call that answers JSON. Null when it fails or runs out of time: always have a way on without it. */
  askGemini<T>(prompt: string): Promise<T | null>;
}

export interface GenerationContext extends JournalContext {
  slot: EditionSlot;
  /** Adds a line to the edition log. */
  log(message: string): void;
}

export interface ReadContext extends JournalContext {
  edition: Edition | null;
  articles: Article[];
}

/**
 * The server side of an experiment. Every hook is optional and only runs while the reader has it on.
 * One that throws or takes too long in generation is skipped: an experiment never costs the edition.
 */
export interface ServerExperiment {
  /** Text added to the drafting prompts of news and repos. All experiments share 20 s here, so do not ask Gemini. */
  draftingInstructions?(ctx: GenerationContext): Promise<string>;
  /** Changes the finished articles before they are saved. They arrive sorted by importance, which sets the order on the page. */
  afterDraft?(ctx: GenerationContext, articles: DraftArticle[]): Promise<DraftArticle[]>;
  /** Runs once the edition is published, when its articles have ids. */
  afterSave?(ctx: GenerationContext, edition: Edition, articles: Article[]): Promise<void>;
  /** What the browser needs. Runs on every page load, so only read the database here: no Gemini and no other sites. */
  read?(ctx: ReadContext): Promise<unknown>;
  /** Handles something the reader did. `action` comes from the browser: validate it with zod. Returns what `read` would. */
  act?(ctx: ReadContext, action: unknown): Promise<unknown>;
}

/** Thrown by `act` to answer 400 with a message for the reader, in Spanish. */
export class ExperimentError extends Error {}

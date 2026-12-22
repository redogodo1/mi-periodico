import type { ExperimentsState } from "@/lib/experiments/catalog";
import type { Article, Counter, Edition } from "@/lib/types";

export interface InitialData {
  /** The journal of the session, or null when the reader has to log in. */
  journalId: string | null;
  editions: Edition[];
  edition: Edition | null;
  articles: Article[];
  counters: Counter[];
  experiments: ExperimentsState;
}

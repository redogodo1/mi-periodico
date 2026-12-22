import type { Article, Counter, Edition } from "@/lib/types";

export interface InitialData {
  authenticated: boolean;
  editions: Edition[];
  edition: Edition | null;
  articles: Article[];
  counters: Counter[];
}

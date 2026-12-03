import type { Article, Edition } from "@/lib/types";

export interface InitialData {
  authenticated: boolean;
  editions: Edition[];
  edition: Edition | null;
  articles: Article[];
  anyps5Percent: number | null;
  portwatchPercent?: number | null;
  portwatchLeader?: string | null;
}

import type { ComponentType, ReactNode } from "react";
import type { Article, Edition } from "@/lib/types";

export interface ExperimentProps {
  /** What the server's `read` or last `act` returned. Null when it failed or there is nothing. */
  data: unknown;
  /** Sends an action to the server's `act` and replaces `data`. Resolves to an error message, or null when it went well. */
  act(action: unknown): Promise<string | null>;
}

export interface CoverProps extends ExperimentProps {
  edition: Edition | null;
  /** The articles on screen, in order, after the reader's filters. */
  articles: Article[];
  openArticle(article: Article): void;
  /** Loads the edition again, after an action that changed its articles. */
  reloadEdition(): Promise<void>;
  /** The front page as it would be without this experiment. Draw it, wrap it or replace it. */
  children: ReactNode;
}

export interface ArticleExtraProps extends ExperimentProps {
  /** As `drawArticle` left it, unless it is `asStored`. */
  article: Article;
  /** Opened from the search box, which always shows the text in the database. */
  asStored: boolean;
}

/** The browser side of an experiment. Everything is optional and only drawn while the reader has it on. */
export interface ClientExperiment {
  Cover?: ComponentType<CoverProps>;
  /**
   * Changes how an article of the edition on screen reads, without touching the stored one. Runs on every draw, so
   * keep it pure and cheap. Never change a fact without an `ArticleTop` that says so.
   */
  drawArticle?(article: Article, data: unknown): Article;
  /** Inside the article reader, above its text. */
  ArticleTop?: ComponentType<ArticleExtraProps>;
  /** Inside the article reader, after its sources. */
  ArticleExtra?: ComponentType<ArticleExtraProps>;
  /** Under its switch in "Preferencias". */
  Settings?: ComponentType<ExperimentProps>;
}

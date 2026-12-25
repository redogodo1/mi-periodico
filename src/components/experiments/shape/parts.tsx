import type { CSSProperties, ReactNode } from "react";
import type { Article, Edition } from "@/lib/types";
import css from "./shape.module.css";

export interface ShapeProps {
  edition: Edition;
  /** The story that gives the day its shape. */
  hero: Article;
  /** Every article that justifies the shape, `hero` included. Empty when the reader forces it. */
  topic: Article[];
  /** All the others, most important first. Tragic news is not here: it goes in `SoberStrip`. */
  rest: Article[];
  open(article: Article): void;
  /** The like and save buttons. They go inside `Marks`. */
  marks(article: Article): ReactNode;
}

/** Holds the like and save buttons above the area that opens the article. `className` places and colors them. */
export const Marks = ({ className, children }: { className?: string; children: ReactNode }) => (
  <span className={`${css.marks} ${className ?? ""}`}>{children}</span>
);

/** Lets a stylesheet stagger an animation. */
export const nth = (i: number) => ({ "--i": Math.min(i, 24) }) as CSSProperties;

export const slotName = (edition: Edition) =>
  edition.slot === "morning" ? "de la mañana" : edition.slot === "evening" ? "de la tarde" : "manual";

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A headline that opens its article, always with the warning when it is a rumor. */
export function Headline({ article, open, className }: { article: Article; open(article: Article): void; className?: string }) {
  return (
    <button type="button" onClick={() => open(article)} className={`${css.headline} ${className ?? ""}`}>
      {article.title}
      {article.verificationStatus === "rumor" && <span className={css.rumor}>Rumor</span>}
    </button>
  );
}

/** Deaths and disasters keep out of the game, whatever shape the day has. */
export function SoberStrip({ articles, open, marks }: Pick<ShapeProps, "open" | "marks"> & { articles: Article[] }) {
  if (!articles.length) return null;
  return (
    <section className={css.sober} aria-labelledby="shape-sober">
      <h2 id="shape-sober">Aparte y sin juegos</h2>
      <ul>
        {articles.map((a) => (
          <li key={a.id}>
            <Headline article={a} open={open} />
            <p>{a.subtitle}</p>
            <Marks className={css.soberMarks}>{marks(a)}</Marks>
          </li>
        ))}
      </ul>
    </section>
  );
}

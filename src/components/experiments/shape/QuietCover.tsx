import { useState } from "react";
import type { CSSProperties } from "react";
import { groupBySection } from "@/lib/experiments/shape-rules";
import { Headline, Marks, type ShapeProps } from "./parts";
import css from "./quiet.module.css";

// Percentages of the empty space, away from the sentence
const PERCHES = [
  { x: 82, y: 14, turn: 35 },
  { x: 90, y: 62, turn: 160 },
  { x: 60, y: 88, turn: -70 },
  { x: 6, y: 92, turn: 80 },
  { x: 70, y: 6, turn: 200 },
];

/** So quiet you can hear a fly. It leaves when the pointer gets close. */
function Fly() {
  const [perch, setPerch] = useState(0);
  const { x, y, turn } = PERCHES[perch % PERCHES.length];
  return (
    <div
      aria-hidden
      className={css.fly}
      style={{ "--x": `${x}%`, "--y": `${y}%`, "--turn": `${turn}deg` } as CSSProperties}
      onPointerEnter={() => setPerch((p) => p + 1)}
    >
      <svg viewBox="0 0 24 24" width="17" height="17">
        <path d="M8 9 3 5M8 13H2M9 17l-4 4M16 9l5-4M16 13h6M15 17l4 4" stroke="currentColor" strokeWidth="1.1" fill="none" />
        <ellipse cx="12" cy="14" rx="3.6" ry="5.6" fill="currentColor" />
        <circle cx="12" cy="6.6" r="2.7" fill="currentColor" />
        <path d="M11 9C5 11 4 18 7 21c3-1 5-6 4-12ZM13 9c6 2 7 9 4 12-3-1-5-6-4-12Z" fill="currentColor" opacity=".35" />
      </svg>
    </div>
  );
}

/** Nothing happened, and the front page says so. The rest of the paper stays folded. */
export function QuietCover({ hero, rest, open, marks }: ShapeProps) {
  return (
    <div className={css.page}>
      <div className={css.sheet}>
        <Fly />
        <h2 className={css.statement}>Hoy no ha pasado gran cosa.</h2>
        <article className={css.only}>
          <p className={css.lede}>Bueno, esto:</p>
          <h3><Headline article={hero} open={open} /></h3>
          <p className={css.subtitle}>{hero.subtitle}</p>
          <Marks className={css.onlyMarks}>{marks(hero)}</Marks>
        </article>
      </div>

      {rest.length > 0 && (
        <details className={css.fold}>
          <summary>
            <span className={css.closed}>
              {rest.length === 1 ? "Hay otra noticia doblada" : `Hay otras ${rest.length} noticias dobladas`} aquí debajo. Sin prisa.
            </span>
            <span className={css.opened}>Volver a doblarlo</span>
          </summary>
          <div className={css.inside}>
            {groupBySection(rest).map((g) => (
              <section key={g.slug}>
                <h3>{g.name}</h3>
                <ul>
                  {g.articles.map((a) => (
                    <li key={a.id}>
                      <Headline article={a} open={open} />
                      <Marks>{marks(a)}</Marks>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

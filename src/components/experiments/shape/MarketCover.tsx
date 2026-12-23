import { useState } from "react";
import type { CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { findFigure, groupBySection, treemap, type Figure } from "@/lib/experiments/shape-rules";
import { SECTIONS } from "@/lib/profile";
import { marketFont } from "./fonts";
import { Headline, Marks, nth, plural, type ShapeProps } from "./parts";
import css from "./market.module.css";

const shortName = (slug: string, name: string) => SECTIONS.find((s) => s.slug === slug)?.shortName ?? name;

function Quote({ figure }: { figure: Figure }) {
  return (
    <span className={css.quote} data-trend={figure.trend ?? undefined}>
      {figure.trend && <i aria-label={figure.trend === "up" ? "sube" : "baja"} role="img">{figure.trend === "up" ? "▲" : "▼"}</i>}
      {figure.text}
    </span>
  );
}

/** The edition as a trading floor: sections are the stocks and importance is what they trade in. */
export function MarketCover({ hero, rest, open, marks }: ShapeProps) {
  const [section, setSection] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  const all = [hero, ...rest];
  const groups = groupBySection(all);
  const values = groups.map((g) => g.points);
  const wide = treemap(values, 2.5);
  const tall = treemap(values, 0.85);
  const quoted = all.flatMap((article) => {
    const figure = findFigure(article);
    return figure ? [{ article, figure }] : [];
  });
  const heroFigure = findFigure(hero, { subtitle: true });
  const listed = rest.filter((a) => !section || a.sectionSlug === section);
  const chosen = groups.find((g) => g.slug === section);

  return (
    <div className={`${css.board} ${marketFont.className}`}>
      {quoted.length > 2 && (
        <div className={css.tape}>
          <div className={css.window} aria-hidden>
            <div className={css.belt} data-paused={paused || undefined} style={{ "--n": quoted.length } as CSSProperties}>
              {[0, 1].map((copy) => (
                <ul key={copy}>
                  {quoted.map(({ article, figure }) => (
                    <li key={article.id}>
                      <b>{shortName(article.sectionSlug, article.sectionName)}</b> {article.title} <Quote figure={figure} />
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Mover la cinta" : "Parar la cinta"}>
            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
          </button>
        </div>
      )}

      <article className={css.hero}>
        {heroFigure && <p className={css.big}><Quote figure={heroFigure} /></p>}
        <div>
          <h2><Headline article={hero} open={open} /></h2>
          <p>{hero.subtitle}</p>
          <Marks className={css.marks}>{marks(hero)}</Marks>
        </div>
      </article>

      <section aria-label="Mapa de la sesión">
        <p className={css.caption}>
          Mapa de la sesión. Cada valor ocupa lo que suma la importancia de sus noticias, según la redacción. Toca uno para ver las suyas.
        </p>
        <div className={css.map}>
          {groups.map((g, i) => (
            <button
              key={g.slug}
              type="button"
              aria-pressed={section === g.slug}
              onClick={() => setSection(section === g.slug ? null : g.slug)}
              className={css.tile}
              data-size={wide[i].w * wide[i].h > 900 ? "l" : wide[i].w * wide[i].h > 350 ? "m" : "s"}
              style={{
                ...nth(i),
                "--x": `${wide[i].x}%`, "--y": `${wide[i].y}%`, "--w": `${wide[i].w}%`, "--h": `${wide[i].h}%`,
                "--mx": `${tall[i].x}%`, "--my": `${tall[i].y}%`, "--mw": `${tall[i].w}%`, "--mh": `${tall[i].h}%`,
                "--heat": `${Math.round((g.points / groups[0].points) * 46) + 6}%`,
              } as CSSProperties}
            >
              <b>{shortName(g.slug, g.name).replace("/", "/\u200b")}</b>
              <span>{plural(g.articles.length, "noticia", "noticias")}</span>
              <strong aria-label={`${g.points} puntos de importancia`}>{g.points}</strong>
            </button>
          ))}
        </div>
      </section>

      <section aria-live="polite">
        <div className={css.listHead}>
          <h2>{chosen ? chosen.name : "Todos los valores"}</h2>
          {chosen && <button type="button" onClick={() => setSection(null)}>Ver todos</button>}
        </div>
        <ol className={css.list}>
          {listed.map((a) => {
            const figure = findFigure(a);
            return (
              <li key={a.id}>
                <span className={css.ticker}>{shortName(a.sectionSlug, a.sectionName)}</span>
                <h3><Headline article={a} open={open} /></h3>
                <span className={css.cell}>{figure && <Quote figure={figure} />}</span>
                <Marks className={css.marks}>{marks(a)}</Marks>
                <span className={css.weight} role="img" aria-label={`Importancia ${a.importance} de 10`}>
                  <i style={{ width: `${a.importance * 10}%` }} />
                </span>
              </li>
            );
          })}
          {listed.length === 0 && <li>Su única noticia abre el panel, ahí arriba.</li>}
        </ol>
      </section>
      <p className={css.caption}>Las cifras salen de los titulares. Aquí no hay cotizaciones en directo ni consejos de inversión.</p>
    </div>
  );
}

import { useState } from "react";
import { RotateCw } from "lucide-react";
import { findScore, findTeams, groupBySection } from "@/lib/experiments/shape-rules";
import { jerseyFont } from "./fonts";
import { Headline, Marks, nth, plural, type ShapeProps } from "./parts";
import css from "./match.module.css";

// A volleyball rotation as seen from above: 4-3-2 at the net, 5-6-1 behind
const COURT = [4, 3, 2, 5, 6, 1];

/** The edition as a match: scoreboard, six stories on court, the rest on the bench. */
export function MatchCover({ hero, topic, rest, open, marks }: ShapeProps) {
  const [turn, setTurn] = useState(0);
  const score = findScore(hero);
  const teams = findTeams(hero);
  const moreMatches = topic.filter((a) => a !== hero);
  const squad = rest.filter((a) => !moreMatches.includes(a)).map((article, i) => ({ article, number: i + 1 }));
  const turns = Math.max(1, Math.ceil(squad.length / COURT.length));
  const first = (turn % turns) * COURT.length;
  const playing = squad.slice(first, first + COURT.length);
  const bench = squad.filter((p) => !playing.includes(p));
  const table = groupBySection([hero, ...rest]);

  return (
    <div className={`${css.stadium} ${jerseyFont.variable}`}>
      <article className={css.scoreboard}>
        {score ? (
          <p className={css.score} aria-label={`Resultado: ${score[0]} a ${score[1]}`}>
            <span className={css.flap}>{score[0]}</span>
            <i aria-hidden />
            <span className={css.flap}>{score[1]}</span>
          </p>
        ) : (
          teams && (
            <p className={css.teams}>
              <span>{teams[0]}</span>
              <em>contra</em>
              <span>{teams[1]}</span>
            </p>
          )
        )}
        <div className={score || teams ? css.report : css.reportAlone}>
          <h2><Headline article={hero} open={open} /></h2>
          <p className={css.subtitle}>{hero.subtitle}</p>
          <Marks className={css.heroMarks}>{marks(hero)}</Marks>
        </div>
      </article>

      {moreMatches.length > 0 && (
        <ul className={css.fixtures} aria-label="Más de la jornada">
          {moreMatches.map((a) => (
            <li key={a.id}>
              {findScore(a) && <b>{findScore(a)!.join("-")}</b>}
              <h3><Headline article={a} open={open} /></h3>
              <Marks>{marks(a)}</Marks>
            </li>
          ))}
        </ul>
      )}

      {squad.length > 0 && (
        <section className={css.game}>
          <div className={css.gameHead}>
            <h2>En la pista</h2>
            {turns > 1 && (
              <button type="button" onClick={() => setTurn((t) => t + 1)}>
                <RotateCw className="size-4" aria-hidden style={{ rotate: `${turn * 360}deg` }} />
                Rotar <span className="sr-only">y sacar a las seis siguientes</span>
              </button>
            )}
          </div>
          <div aria-live="polite">
          <ol className={css.court} key={turn}>
            {playing.map(({ article, number }, i) => (
              <li key={article.id} style={nth(i)} data-spot={COURT[i]}>
                <span aria-hidden>{number}</span>
                <h3><Headline article={article} open={open} /></h3>
                <Marks className={css.courtMarks}>{marks(article)}</Marks>
              </li>
            ))}
          </ol>
          </div>
        </section>
      )}

      <div className={css.lower}>
        {bench.length > 0 && (
          <section>
            <h2>Banquillo</h2>
            <ol className={css.bench}>
              {bench.map(({ article, number }) => (
                <li key={article.id}>
                  <span aria-hidden>{number}</span>
                  <h3><Headline article={article} open={open} /></h3>
                  <Marks>{marks(article)}</Marks>
                </li>
              ))}
            </ol>
          </section>
        )}
        <section className={css.standings}>
          <h2>Clasificación</h2>
          <table>
            <thead>
              <tr><th scope="col">Sección</th><th scope="col">Noticias</th><th scope="col">Puntos</th></tr>
            </thead>
            <tbody>
              {table.map((g) => (
                <tr key={g.slug}><th scope="row">{g.name}</th><td>{g.articles.length}</td><td>{g.points}</td></tr>
              ))}
            </tbody>
          </table>
          <p>
            {plural(table.length, "sección", "secciones")} en liza. Los puntos son la importancia que la redacción da a cada noticia,
            sumada. De momento no hay descenso.
          </p>
        </section>
      </div>
    </div>
  );
}

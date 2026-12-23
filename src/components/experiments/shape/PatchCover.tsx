import type { Article } from "@/lib/types";
import { bulletPoints, changeKind, findVersion, type ChangeKind } from "@/lib/experiments/shape-rules";
import { patchFont } from "./fonts";
import { Headline, Marks, nth, plural, slotName, type ShapeProps } from "./parts";
import css from "./patch.module.css";

const GROUPS: { kind: ChangeKind; title: string; sign: string }[] = [
  { kind: "added", title: "Añadido", sign: "+" },
  { kind: "improved", title: "Mejorado", sign: "~" },
  { kind: "changed", title: "Cambiado", sign: "*" },
  { kind: "removed", title: "Aplazado o retirado", sign: "-" },
  { kind: "unconfirmed", title: "Rama experimental", sign: "?" },
];

const KNOWN_ISSUES = [
  "El lunes sigue apareciendo justo después del domingo. No se ha podido reproducir en vacaciones.",
  "El café baja de nivel sin intervención del usuario. Investigando.",
  "«Cinco minutos y me pongo» devuelve valores superiores a cuarenta.",
  "La bandeja de entrada regenera correos al vaciarla. Funciona según lo previsto.",
  "Los calcetines siguen perdiendo la sincronización por pares.",
  "Abrir la nevera por tercera vez no actualiza su contenido.",
];

const seed = (id: string) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0);

function Release({ article, open, marks, bullets, lead }: Pick<ShapeProps, "open" | "marks"> & { article: Article; bullets: number; lead?: boolean }) {
  const version = findVersion(article);
  const Title = lead ? "h2" : "h3";
  return (
    <article className={lead ? css.leadRelease : css.release}>
      <p className={css.hunk}>
        @@ {article.repoKey ?? article.sectionName} {version && <b>{version}</b>} @@
      </p>
      <Title>
        <Headline article={article} open={open} />
      </Title>
      <Marks className={css.corner}>{marks(article)}</Marks>
      {lead && <p className={css.subtitle}>{article.subtitle}</p>}
      <ul className={css.diff}>
        {bulletPoints(article, bullets).map((line, i) => (
          <li key={line} style={nth(i)}>
            <span aria-hidden>+</span>
            {line}
          </li>
        ))}
      </ul>
    </article>
  );
}

/** The edition as the release notes of the world. */
export function PatchCover({ edition, hero, topic, rest, open, marks }: ShapeProps) {
  const releases = rest.filter((a) => topic.includes(a));
  const news = rest.filter((a) => !topic.includes(a));
  // The big story of the day, when it is not a release, breaks compatibility with yesterday
  const breaking = topic.length && news[0]?.importance >= hero.importance ? news[0] : null;
  const others = news.filter((a) => a !== breaking);
  const groups = GROUPS.map((g) => ({ ...g, articles: others.filter((a) => changeKind(a) === g.kind) })).filter(
    (g) => g.articles.length
  );
  const [year, month, day] = edition.editionDate.split("-");

  return (
    <div className={`${css.page} ${patchFont.className}`}>
      <header className={css.head}>
        <p className={css.file}>NOVEDADES.md</p>
        <p className={css.version} aria-label={`Versión ${year}.${month}.${day}, compilación ${slotName(edition)}`}>
          <span>{year}</span>
          <span>.{month}</span>
          <span>.{day}</span>
          <i aria-hidden />
        </p>
        <p className={css.meta}>
          Compilación {slotName(edition)}. {plural(rest.length + 1, "cambio", "cambios")} en el mundo
          {topic.length > 0 && <>, {plural(topic.length, "repositorio actualizado", "repositorios actualizados")}</>}.
        </p>
        <nav aria-label="Secciones de las notas" className={css.index}>
          {groups.map((g) => (
            <a key={g.kind} href={`#patch-${g.kind}`} data-kind={g.kind}>
              <b aria-hidden>{g.sign}</b> {g.title} <span>{g.articles.length}</span>
            </a>
          ))}
        </nav>
      </header>

      <Release article={hero} open={open} marks={marks} bullets={5} lead />
      {breaking && (
        <article className={css.breaking}>
          <p>! Cambio incompatible con ayer</p>
          <h2><Headline article={breaking} open={open} /></h2>
          <p>{breaking.subtitle}</p>
          <Marks className={css.corner}>{marks(breaking)}</Marks>
        </article>
      )}
      {releases.length > 0 && (
        <div className={css.releases}>
          {releases.map((a) => (
            <Release key={a.id} article={a} open={open} marks={marks} bullets={2} />
          ))}
        </div>
      )}

      {groups.map((g) => (
        <section key={g.kind} id={`patch-${g.kind}`} className={css.group} data-kind={g.kind}>
          <h2>
            <span aria-hidden>## </span>
            {g.title}
          </h2>
          <ul>
            {g.articles.map((a, i) => (
              <li key={a.id} style={nth(i)}>
                <span className={css.sign} aria-hidden>{g.sign}</span>
                <div>
                  <h3><Headline article={a} open={open} /></h3>
                  <p>{a.sectionName}</p>
                  <Marks>{marks(a)}</Marks>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <footer className={css.group} data-kind="joke">
        <h2><span aria-hidden>## </span>Problemas conocidos</h2>
        <p className={css.joke}>
          {KNOWN_ISSUES[seed(edition.id) % KNOWN_ISSUES.length]} <em>(broma de la redacción)</em>
        </p>
      </footer>
    </div>
  );
}

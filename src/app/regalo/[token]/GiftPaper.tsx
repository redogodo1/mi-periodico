import type { CSSProperties } from "react";
import { handFont, mastheadFont } from "@/components/experiments/gift/fonts";
import { makeWordSearch, puzzleWords } from "@/lib/experiments/gift-puzzle";
import { mastheadFor, type GiftIssue, type GiftStory } from "@/lib/experiments/gift-rules";
import { Photo } from "./Photo";
import { PrintButton } from "./PrintButton";
import styles from "./regalo.module.css";

const inMadrid = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", ...options });
const dateFormat = inMadrid({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayFormat = inMadrid({ weekday: "long" });
const timeFormat = inMadrid({ hour: "2-digit", minute: "2-digit" });

const list = new Intl.ListFormat("es", { type: "conjunction" });

/** The date goes once when it is the same for all. */
function sourceLabels({ sources }: GiftStory) {
  return sources.map((source, i) => ({ ...source, date: sources[i + 1]?.date === source.date ? "" : source.date }));
}

function Sources({ story, sample }: { story: GiftStory; sample?: boolean }) {
  if (sample) return <p className={styles.sources}>Noticia inventada para la muestra</p>;
  return (
    <p className={styles.sources}>
      {story.sources.length > 1 ? "Fuentes: " : "Fuente: "}
      {sourceLabels(story).map(({ name, url, date }, i) => (
        <span key={url}>
          {i > 0 && " · "}
          <a href={url} target="_blank" rel="noopener noreferrer">{name}</a>{date && `, ${date}`}
        </span>
      ))}
    </p>
  );
}

const photoCredit = (story: GiftStory, sample?: boolean) => (sample ? "Ilustración de la muestra" : `Imagen: ${story.sources[0]?.name ?? "la fuente"}`);

/**
 * The type size that puts the whole copy in one A4, from the letters it has to hold. The line was fitted
 * to the largest size that fits with 2 to 6 stories, short and at the limits of `gift-issue.ts`.
 */
function printLayout({ stories, missing }: GiftIssue) {
  const letters = [
    ...missing,
    ...stories.flatMap((s) => [s.topic, s.title, s.body, ...s.sources.map(({ name, date }) => `${name}${date}`)]),
  ].join("").length;
  const dense = letters > 1600;
  return { dense, printSize: Math.min(dense ? 10.15 - letters * 0.00067 : 8.3, 9).toFixed(2) };
}

/** The whole copy: a sheet on a table on screen, an A4 on paper. Always in paper colors, whatever the theme of the reader. */
export function GiftPaper({ issue, createdAt, expiresAt, sample }: { issue: GiftIssue; createdAt: number; expiresAt: number; sample?: boolean }) {
  const { recipient, topics, dedication, stories, horoscope, correction, missing, written } = issue;
  const [lead, ...rest] = stories;
  const masthead = mastheadFor(recipient);
  const longestWord = Math.max(...masthead.split(" ").map((w) => w.length));
  const { dense, printSize } = printLayout(issue);
  const puzzle = makeWordSearch(puzzleWords(recipient, topics), `${recipient}${createdAt - (createdAt % 86_400_000)}`);
  const expiry = `el ${dayFormat.format(expiresAt)} a las ${timeFormat.format(expiresAt)}`;

  return (
    <div data-theme="warm" className={styles.desk}>
      <div className={styles.bar}>
        <p>{sample ? "Ejemplar de muestra: personas, pueblos y noticias son inventados." : `Este ejemplar se borra ${expiry}. En papel dura más.`}</p>
        <PrintButton className={styles.print} />
      </div>

      <main className={styles.sheet} data-dense={dense} style={{ "--print-size": `${printSize}pt` } as CSSProperties}>
        <header>
          <p className={styles.folio}>
            <span>Año I, y último</span>
            <span>{dateFormat.format(createdAt)}</span>
            <span>Número único</span>
          </p>
          <div className={styles.mast}>
            <p className={styles.ear}><b>Tirada</b> un ejemplar,<br />y es este</p>
            <h1 className={mastheadFont.className} style={{ "--letters": Math.max(masthead.length, 14), "--longest-word": longestWord } as CSSProperties}>{masthead}</h1>
            <p className={styles.ear}><b>Precio</b> ninguno:<br />es un regalo</p>
          </div>
          <p className={styles.motto}>Diario independiente, especializado en: {topics.join("\u00a0· ")}</p>
        </header>

        <section className={styles.band} aria-label="Dedicatoria">
          <span className={styles.bandLabel}>Dedicatoria</span>
          <p className={handFont.className}>{dedication}</p>
        </section>

        {!written && (
          <p className={styles.notice}>
            La redacción no llegó al cierre. Estos son titulares y extractos de otros medios, entre comillas y con su enlace.
          </p>
        )}

        {lead && (
          <article className={styles.lead} data-photo={Boolean(lead.image)}>
            <p className={styles.topic}>{lead.topic}</p>
            <h2>{lead.title}</h2>
            <div className={styles.leadBody}>
              {lead.image && <Photo src={lead.image} credit={photoCredit(lead, sample)} className={styles.photo} />}
              <div className={styles.leadText}>
                {lead.body && <p className={written ? styles.dropCap : styles.quote}>{lead.body}</p>}
                <Sources story={lead} sample={sample} />
              </div>
            </div>
          </article>
        )}

        <div className={styles.columns}>
          {rest.map((story, i) => (
            <article key={`${i}-${story.title}`} className={styles.story}>
              <p className={styles.topic}>{story.topic}</p>
              {/* One more picture at most: a page of thumbnails is a web page, not a newspaper */}
              {story.image && i === rest.findIndex((s) => s.image) && (
                <Photo src={story.image} credit={photoCredit(story, sample)} className={styles.photo} />
              )}
              <h3>{story.title}</h3>
              {story.body && <p>{story.body}</p>}
              <Sources story={story} sample={sample} />
            </article>
          ))}

          {puzzle.words.length > 1 && (
            <section className={styles.box}>
              <h3>Sopa de letras</h3>
              <table className={styles.grid} aria-label="Sopa de letras">
                <tbody>
                  {puzzle.grid.map((row, r) => (
                    <tr key={r}>{row.map((letter, c) => <td key={c}>{letter}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              <p>
                Busca {list.format(puzzle.words)}.
                {puzzle.words.includes(puzzleWords(recipient, [])[0]) && " Si te atascas, empieza por ti."}
              </p>
            </section>
          )}

          <section className={styles.box}>
            <h3>Horóscopo de un solo signo</h3>
            <p><b>{recipient.charAt(0).toLocaleUpperCase("es") + recipient.slice(1)}.</b> {horoscope}</p>
            <p className={styles.sources}>Inventado, como todos</p>
          </section>

          <section className={styles.errata}>
            <h3>Fe de erratas</h3>
            <p>{correction}</p>
            {missing.length > 0 && (
              <p>De {list.format(missing.map((t) => `«${t}»`))} no llegaron noticias comprobadas antes del cierre.</p>
            )}
          </section>
        </div>

        <footer className={styles.foot}>
          <p className={styles.onScreen}>
            {written && !sample && "Escrito por una inteligencia artificial a partir de las fuentes enlazadas. "}
            {sample ? "Un ejemplar de verdad lleva noticias reales, con sus fuentes." : `Se borra ${expiry}. Si te gusta, imprímelo.`}
          </p>
          <p className={styles.onPaper}>
            {written && !sample && "Escrito por una inteligencia artificial a partir de las fuentes citadas. "}
            {sample ? "Ejemplar de muestra: todo es inventado." : "La versión digital de este ejemplar se borró a las 24 horas. Este papel es el único que queda."}
          </p>
        </footer>
      </main>
    </div>
  );
}

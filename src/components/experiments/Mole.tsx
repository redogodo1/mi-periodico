"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { MoleCorrection, MoleOpenGame, MoleView } from "@/lib/experiments/mole";
import { applyPatch, listFigures, unseal } from "@/lib/experiments/mole-figures";
import type { Article } from "@/lib/types";
import styles from "./mole.module.css";
import { MoleArt } from "./MoleArt";
import type { ArticleExtraProps, ClientExperiment, CoverProps, ExperimentProps } from "./types";

const TRIES = 3;

const timeOf = (ms: number) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(ms);
const dayOf = (date: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", day: "numeric", month: "long" }).format(Date.parse(date));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const withUnit = (figure: string, unit: string) => `${figure} ${unit}`;

/** Open until the server says otherwise, not by the clock: the lie, its warning and its correction change together. */
const openGame = (data: unknown): MoleOpenGame | null => (data as MoleView | null)?.open ?? null;

/** Tells the server when the time runs out, which brings the correction without reloading. */
function useClosingTime(data: unknown, act: ExperimentProps["act"]) {
  const game = openGame(data);
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  useEffect(() => {
    if (!game) return;
    let timer: ReturnType<typeof setTimeout>;
    // Goes on until the game leaves the page: the network may fail, or this clock run ahead of the server's
    const settle = () => {
      timer = setTimeout(settle, 30_000);
      actRef.current({ type: "settle" });
    };
    timer = setTimeout(settle, Math.max(game.closesAt - Date.now(), 0) + 500);
    return () => clearTimeout(timer);
  }, [game?.id, game?.closesAt]);
}

function useAct(act: ExperimentProps["act"]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: unknown) => {
    setBusy(true);
    setError(null);
    const message = await act(action);
    setError(message);
    setBusy(false);
    return message === null;
  };
  return { busy, error, run };
}

function Lamps({ left }: { left: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-sm">
      <span className={styles.lamps} aria-hidden="true">
        {Array.from({ length: TRIES }, (_, i) => (
          <span key={i} className={`${styles.lamp} ${i < left ? "" : styles.lampOff}`} />
        ))}
      </span>
      {left === 1 ? "Te queda 1 acusación" : `Te quedan ${left} acusaciones`}
    </span>
  );
}

function Surrender({ game, busy, run, onStart }: { game: MoleOpenGame; busy: boolean; run: (action: unknown) => Promise<boolean>; onStart?: () => void }) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  // Without the server there is no correction, but the browser already holds the answer: nobody is left with the lie
  const answer = failed && game.lineup.map((s) => ({ title: s.title, patch: unseal(game.sealed, s.id) })).find((s) => s.patch);
  if (answer) {
    return (
      <p role="status" className="max-w-[58ch] text-sm">
        La rendición no se ha podido guardar, pero aquí tienes la respuesta. En «{answer.title}» lees{" "}
        <del>{answer.patch!.fake}</del> y el dato verdadero es <strong>{answer.patch!.original}</strong>.
      </p>
    );
  }
  if (!asking) {
    return (
      <button type="button" className={`${styles.button} ${styles.ghost}`} onClick={() => setAsking(true)}>
        Me rindo
      </button>
    );
  }
  return (
    <div role="group" aria-label="¿Te rindes?" className="flex flex-wrap items-center gap-2">
      <span className="text-sm">¿Seguro? Te enseño dónde estaba.</span>
      <button type="button" autoFocus disabled={busy} className={`${styles.button} ${styles.primary}`} onClick={async () => {
        onStart?.();
        setFailed(!(await run({ type: "surrender", gameId: game.id })));
      }}>
        Sí, me rindo
      </button>
      <button type="button" className={`${styles.button} ${styles.ghost}`} onClick={() => setAsking(false)}>
        Sigo cavando
      </button>
    </div>
  );
}

function SoilError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm font-semibold" style={{ color: "#ffb4a2" }}>
      {children}
    </p>
  );
}

const VERDICT_STAMP = { absolved: "Absuelta", close: "Huele a topo", guilty: "Culpable" };

function OpenCover({ game, score, articles, openArticle, act, onSurrender }: { game: MoleOpenGame; score: MoleView["score"]; onSurrender: () => void } & CoverProps) {
  const { busy, error, run } = useAct(act);
  const last = game.accusations.at(-1);
  return (
    <section aria-labelledby="mole-title" className={styles.earth}>
      <div className={styles.surface}>
        <div className={`${styles.intro} space-y-4`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={styles.tag}>Juego · El topo</span>
            {game.test && <span className={`${styles.tag} ${styles.tagTest}`}>Prueba, no puntúa</span>}
          </div>
          <h2 id="mole-title" className={`${styles.headline} font-editorial`}>
            Hoy una noticia de esta edición contiene un dato falso, metido a propósito. <em>Encuéntralo en sus fuentes.</em>
          </h2>
          <p className="max-w-[58ch] text-base leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            Es una cifra, y está en el texto de una de estas {["tres", "cuatro", "cinco"][game.lineup.length - 3] ?? game.lineup.length}{" "}
            sospechosas. Ábrelas, compara sus números con los de sus fuentes y, cuando lo tengas, acusa al final de la noticia. A las{" "}
            <strong>{timeOf(game.closesAt)}</strong> el topo se esfuma y el periódico rectifica.
          </p>
        </div>
        <figure className={`${styles.note} font-editorial`}>
          <blockquote>{game.chapter.note}</blockquote>
          <figcaption className="text-right not-italic">El topo</figcaption>
        </figure>
        <MoleArt mood="loose" className={styles.art} />
      </div>

      <div className={`${styles.soil} ${styles.underground}`}>
        <h3 className="font-editorial text-xl font-bold">Rueda de reconocimiento</h3>
        <ul className={styles.rooms}>
          {game.lineup.map((suspect) => {
            const article = articles.find((a) => a.id === suspect.id);
            const verdicts = game.accusations.filter((a) => a.articleId === suspect.id);
            const verdict = verdicts.at(-1)?.verdict;
            return (
              <li key={suspect.id} className="min-w-0">
                <button
                  type="button"
                  disabled={!article}
                  onClick={() => article && openArticle(article)}
                  className={`${styles.room} ${verdict === "absolved" ? styles.absolved : ""}`}
                >
                  <span className="text-xs" style={{ color: "var(--clay)" }}>{suspect.section}</span>
                  <span className={`${styles.roomTitle} font-editorial`}>{suspect.title}</span>
                  {verdict && <span className={`${styles.stamp} ${verdict === "close" ? styles.stampClose : ""}`}>{VERDICT_STAMP[verdict]}</span>}
                  {!article && <span className="text-xs" style={{ color: "var(--clay)" }}>Quita el filtro de la portada para abrirla</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {last && (
          <p role="status" className="mb-4 text-sm">
            Última acusación: «{last.figure}».{" "}
            {last.verdict === "close" ? "La noticia es esa, pero la cifra no." : "Esa noticia está limpia."}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Lamps left={game.triesLeft} />
          <Surrender game={game} busy={busy} run={run} onStart={onSurrender} />
        </div>
        {error && <SoilError>{error}</SoilError>}
        <div className="mt-4 flex flex-wrap justify-between gap-x-8 gap-y-2 border-t pt-3 text-sm" style={{ borderColor: "var(--root)", color: "var(--clay)" }}>
          <p className="max-w-[62ch]">
            <strong className="font-editorial" style={{ color: "var(--cream)" }}>
              Capítulo {game.chapter.number}. {game.chapter.title}.
            </strong>{" "}
            {game.chapter.gossip}
          </p>
          <Score score={score} />
        </div>
      </div>
    </section>
  );
}

function Score({ score }: { score: MoleView["score"] }) {
  return (
    <p className="shrink-0 tabular-nums">
      Tú {score.caught}, topo {score.escaped}
      {score.streak > 1 && `, racha de ${score.streak}`}
    </p>
  );
}

const RESULT_TITLE: Record<MoleCorrection["result"], string> = {
  caught: "¡Cazado! Tenías razón",
  outOfTries: "Tres acusaciones y el topo, tan fresco",
  surrendered: "Te rindes y el topo se quita el sombrero",
  expired: "Se acabó el tiempo y el topo se ha esfumado",
};

function Correction({ correction: c, onOpen }: { correction: MoleCorrection; onOpen?: () => void }) {
  return (
    <section aria-label="Fe de erratas del topo" className={`${styles.correction} ${styles.earth}`}>
      <div className="space-y-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className={styles.tag}>Fe de erratas</span>
          {c.test && <span className={`${styles.tag} ${styles.tagTest}`}>Prueba, no puntúa</span>}
          {!c.onScreen && (
            <span className="text-sm" style={{ color: "var(--text-muted)" }}>Edición del {dayOf(c.editionDate)}</span>
          )}
        </div>
        <h3 className="font-editorial text-xl sm:text-2xl font-bold leading-tight">{RESULT_TITLE[c.result]}</h3>
        <p className={`${styles.swap} font-editorial`}>
          <del aria-label={`Decíamos ${withUnit(c.fake, c.unit)}`}>{c.fake}</del>
          <ins className="no-underline" aria-label={`El dato verdadero es ${withUnit(c.original, c.unit)}`}>
            {c.original} <small>{c.unit}</small>
          </ins>
        </p>
        <blockquote className="max-w-[68ch] border-l-4 pl-4 text-base leading-relaxed" style={{ borderColor: "var(--accent)", color: "var(--text-secondary)" }}>
          {c.before}
          <strong style={{ color: "var(--text-primary)" }}>{c.original}</strong>
          {c.after}
        </blockquote>
        <div className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          <p>Lo cambió el topo en esta noticia:</p>
          {onOpen ? (
            <button type="button" onClick={onOpen} className="min-h-11 cursor-pointer text-left font-semibold underline" style={{ color: "var(--accent-text)" }}>
              {c.articleTitle}
            </button>
          ) : (
            <p className="py-2 font-semibold">{c.articleTitle}</p>
          )}
          <p>Ya se lee con el dato verdadero, el que siempre ha estado guardado.</p>
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {c.sources.map((s) => (
            <li key={s.url} className="min-w-0">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-2 underline" style={{ color: "var(--accent-text)" }}>
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Compruébalo en su fuente: {s.title}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className={`${styles.soil} flex items-end gap-4 px-4 pt-3 sm:px-7`}>
        <MoleArt mood={c.result === "caught" ? "caught" : "gone"} className="w-28 shrink-0 sm:w-32" />
        <p className="font-editorial self-center pb-3 text-base italic leading-snug sm:text-lg">«{c.farewell}»</p>
      </div>
    </section>
  );
}

function Quiet({ view }: { view: MoleView }) {
  return (
    <aside aria-label="El topo" className={`${styles.earth} ${styles.quiet}`}>
      <MoleArt mood="gone" className="w-14 shrink-0" />
      <p className="min-w-0 flex-1">
        {view.elsewhere ? (
          <>
            <strong style={{ color: "var(--text-primary)" }}>Aquí no hay topo.</strong> Está en la edición del {dayOf(view.elsewhere.editionDate)}
            {view.elsewhere.test && ", de prueba"}.
          </>
        ) : (
          <>
            <strong style={{ color: "var(--text-primary)" }}>Edición sin topo: nadie ha cambiado ningún dato a propósito.</strong> {view.quietLine}
            {view.nextDate && ` No se le espera antes del ${dayOf(view.nextDate)}.`}
          </>
        )}
      </p>
      <Score score={view.score} />
    </aside>
  );
}

// The button pressed is gone, and the focus with it
const takeFocus = (el: HTMLElement | null) => el?.focus();

function Cover({ children, ...props }: CoverProps) {
  const { data, articles, openArticle, act, edition } = props;
  useClosingTime(data, act);
  const [surrendered, setSurrendered] = useState<string | null>(null);
  const view = data as MoleView | null;
  if (!view || !edition) return children;
  const game = openGame(data);
  return (
    <>
      {game && <OpenCover {...props} game={game} score={view.score} onSurrender={() => setSurrendered(game.id)}>{null}</OpenCover>}
      {view.corrections.map((c) => {
        const article = articles.find((a) => a.id === c.articleId);
        return (
          <div key={c.id} tabIndex={-1} ref={c.id === surrendered ? takeFocus : undefined} className="outline-none">
            <Correction correction={c} onOpen={article && (() => openArticle(article))} />
          </div>
        );
      })}
      {!game && !view.corrections.length && <Quiet view={view} />}
      {children}
    </>
  );
}

function drawArticle(article: Article, data: unknown): Article {
  const game = openGame(data);
  if (!game?.lineup.some((s) => s.id === article.id)) return article;
  const patch = unseal(game.sealed, article.id);
  return patch ? { ...article, bodyMarkdown: applyPatch(article.bodyMarkdown, patch) } : article;
}

/** The warning goes above the text: whoever opens an article must know before reading it. */
function ArticleTop({ article, asStored, data, act }: ArticleExtraProps) {
  useClosingTime(data, act);
  const game = openGame(data);
  const correction = (data as MoleView | null)?.corrections.find((c) => c.articleId === article.id);
  if (game) {
    const suspect = game.lineup.some((s) => s.id === article.id);
    return (
      <aside aria-label="Aviso del topo" className={`${styles.earth} ${styles.soil} ${styles.notice}`}>
        <MoleArt mood="loose" className={styles.noticeArt} />
        <p>
          {asStored ? (
            <>
              <strong>Aquí lees el texto del archivo, sin tocar.</strong> El topo solo enreda en las noticias que abres desde la portada.
            </>
          ) : (
            <>
              <strong>Una noticia de esta edición contiene un dato falso, metido a propósito.</strong>{" "}
              {suspect
                ? "Esta es una de las sospechosas: compara sus cifras con las fuentes y acusa al final del texto."
                : "Esta no está entre las sospechosas, puedes leerla tranquilamente."}
              {game.test && " Partida de prueba."}
            </>
          )}
        </p>
      </aside>
    );
  }
  if (!correction) return null;
  return (
    <aside aria-label="Fe de erratas" className={`${styles.earth} ${styles.soil} ${styles.notice}`}>
      <MoleArt mood="gone" className={styles.noticeArt} />
      <p>
        <strong>Fe de erratas.</strong> Durante el juego del topo esta noticia decía <del>{withUnit(correction.fake, correction.unit)}</del>. El dato
        verdadero es <strong>{withUnit(correction.original, correction.unit)}</strong>, y es el que lees ahora.
      </p>
    </aside>
  );
}

function ArticleExtra({ article, asStored, data, act }: ArticleExtraProps) {
  const { busy, error, run } = useAct(act);
  const [chosen, setChosen] = useState<number | null>(null);
  // The game played here, to show its end in place of the form
  const [played, setPlayed] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const game = openGame(data);
  const ended = played ? (data as MoleView | null)?.corrections.find((c) => c.id === played) : undefined;
  const verdicts = game?.accusations.filter((a) => a.articleId === article.id) ?? [];
  const verdict = verdicts.at(-1)?.verdict;

  // The button pressed is gone, and the focus with it
  useEffect(() => {
    if (ended || (played && verdict)) resultRef.current?.focus();
  }, [ended?.id, verdicts.length]);

  if (ended) {
    return (
      <div ref={resultRef} tabIndex={-1}>
        <Correction correction={ended} />
      </div>
    );
  }
  if (!game || asStored || !game.lineup.some((s) => s.id === article.id)) return null;

  const accuse = async () => {
    if (chosen === null) return;
    setPlayed(game.id);
    if (await run({ type: "accuse", gameId: game.id, articleId: article.id, at: chosen })) setChosen(null);
  };

  return (
    <section aria-labelledby="mole-desk" className={`${styles.earth} ${styles.soil} ${styles.desk} space-y-4`}>
      <h3 id="mole-desk" className="font-editorial text-xl font-bold leading-tight">
        {verdict === "absolved" ? "Noticia absuelta" : "¿Está aquí el topo?"}
      </h3>
      {verdict && (
        <div ref={resultRef} tabIndex={-1} role="status" className="outline-none">
          {verdict === "absolved"
            ? `«${verdicts.at(-1)!.figure}» es lo que siempre dijo esta noticia, y el resto de sus cifras también. El periódico le pide disculpas. El topo está en otra.`
            : `Esta es la noticia, pero «${verdicts.at(-1)!.figure}» es verdad. Estás justo encima del túnel: vuelve a mirar las fuentes.`}
        </div>
      )}
      {verdict !== "absolved" && (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm" style={{ color: "var(--clay)" }}>
              Señala la cifra que no cuadra con las fuentes.
            </legend>
            {listFigures(article.bodyMarkdown).map((f) => (
              <label key={f.at} className={styles.figure}>
                <input
                  type="radio"
                  name="mole-figure"
                  checked={chosen === f.at}
                  disabled={verdicts.some((v) => v.at === f.at)}
                  onChange={() => setChosen(f.at)}
                />
                <span className="min-w-0">
                  <strong className="font-editorial">{withUnit(f.text, f.unit)}</strong>
                  <span className="block" style={{ color: "var(--clay)" }}>{snippet(f.before, f.text, f.after)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <button type="button" disabled={chosen === null || busy} onClick={accuse} className={`${styles.button} ${styles.primary} w-full sm:w-auto`}>
            {busy ? "Deliberando…" : "Acusar a esta cifra"}
          </button>
        </>
      )}
      {error && <SoilError>{error}</SoilError>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: "var(--root)" }}>
        <Lamps left={game.triesLeft} />
        <Surrender game={game} busy={busy} run={run} onStart={() => setPlayed(game.id)} />
      </div>
    </section>
  );
}

function snippet(before: string, figure: string, after: string): string {
  const head = before.length > 60 ? `…${before.slice(-60).replace(/^\S*\s/, "")}` : before;
  const tail = after.length > 50 ? `${after.slice(0, 50).replace(/\s\S*$/, "")}…` : after;
  return `${head}${figure}${tail}`;
}

function Settings({ data, act }: ExperimentProps) {
  const { busy, error, run } = useAct(act);
  const [done, setDone] = useState(false);
  const view = data as MoleView | null;
  return (
    <div className="space-y-3 text-sm">
      <button
        type="button"
        disabled={busy}
        onClick={async () => setDone(await run({ type: "infiltrate" }))}
        className="min-h-11 w-full cursor-pointer rounded-lg px-4 font-semibold disabled:opacity-60"
        style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}
      >
        {busy ? "Cavando…" : "Infiltrar al topo ahora (prueba)"}
      </button>
      {error && <p role="alert" className="alert-error rounded-lg px-3 py-2">{error}</p>}
      {done && !error && (
        <p role="status" className="rounded-lg px-3 py-2" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}>
          Ya está dentro. Cierra este panel y mira la portada.
        </p>
      )}
      <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
        La prueba se juega en la edición que tienes en pantalla, dura dos horas y ni puntúa ni gasta la visita de la semana. El dato falso solo se
        pinta en tu navegador: la noticia guardada no se toca.
      </p>
      {view && (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Marcador: {plural(view.score.caught, "topo cazado", "topos cazados")}, {plural(view.score.escaped, "fuga", "fugas")}.
        </p>
      )}
    </div>
  );
}

export const mole: ClientExperiment = { Cover, drawArticle, ArticleTop, ArticleExtra, Settings };

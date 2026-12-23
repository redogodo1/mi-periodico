"use client";

import { useId, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import type { ObituariesView, Obituary, Resurrection } from "@/lib/experiments/obituaries";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";

const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

const daysText = (n: number) => `${n.toLocaleString("es-ES")} ${n === 1 ? "día" : "días"}`;

const solidButton =
  "inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm font-semibold disabled:opacity-50 cursor-pointer";
const solidStyle = { backgroundColor: "var(--text-primary)", color: "var(--bg-surface)" };
const fieldStyle = { backgroundColor: "var(--bg-page)", borderColor: "var(--text-muted)", color: "var(--text-primary)" };

/** Runs one action at a time and keeps its error. */
function useAction(act: ExperimentProps["act"]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: unknown): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    const problem = await act(action);
    setError(problem);
    setBusy(false);
    return problem === null;
  }
  return { busy, error, run };
}

function ErrorNote({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className="alert-error px-3 py-2 text-sm">
      {children}
    </p>
  ) : null;
}

/** A cross drawn as a commit graph: the stem is the main branch and the arm is a merge. */
function CommitCross({ risen = false }: { risen?: boolean }) {
  return (
    <svg viewBox="0 0 48 68" className="mx-auto h-13 w-auto" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M24 9v54M8 25h32" />
      {risen && <path d="M24 46c0-9 16-6 16-15" stroke="var(--accent)" />}
      <g fill="currentColor" stroke="none">
        <circle cx="8" cy="25" r="4" />
        <circle cx="40" cy="25" r="4" fill={risen ? "var(--accent)" : undefined} />
        <circle cx="24" cy="25" r="4" />
        <circle cx="24" cy="46" r="4" />
        <circle cx="24" cy="63" r="4" />
      </g>
      <circle cx="24" cy="6" r="4" fill="var(--bg-surface)" />
    </svg>
  );
}

/** The heavy black frame of a Spanish newspaper obituary, with a thin rule inside. */
function MourningFrame({ heavy, labelledBy, children }: { heavy: boolean; labelledBy: string; children: ReactNode }) {
  return (
    <article
      aria-labelledby={labelledBy}
      className={`relative p-1.5 ${heavy ? "border-[9px] sm:border-[13px]" : "border-2"}`}
      style={{ borderColor: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
    >
      <div className="flex h-full flex-col justify-center border px-4 py-5 text-center sm:px-10 sm:py-6" style={{ borderColor: "var(--text-primary)" }}>
        {children}
      </div>
    </article>
  );
}

function RepoName({ id, name, url }: { id: string; name: string; url: string }) {
  // Browsers only break a line at the hyphens, so the longest piece decides what fits in a phone
  const longest = Math.max(...name.split("-").map((piece) => piece.length));
  const phone = longest > 16 ? "text-2xl" : longest > 12 ? "text-3xl" : "text-4xl";
  const size = `${phone} ${name.length > 22 ? "sm:text-4xl" : "sm:text-6xl"}`;
  return (
    <h2 id={id} className={`font-editorial font-bold leading-none tracking-tight wrap-anywhere ${size}`}>
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 underline-offset-8 hover:underline">
        {name}
      </a>
    </h2>
  );
}

function ObituaryNotice({ notice, stampNow }: { notice: Obituary; stampNow: boolean }) {
  const titleId = useId();
  const { facts, text, lastWords, reply } = notice;
  return (
    <MourningFrame heavy labelledBy={titleId}>
      <CommitCross />
      <p className="font-editorial mt-2 text-lg italic">{text.intro}</p>
      <RepoName id={titleId} name={facts.name} url={facts.url} />
      <p className="font-editorial mt-1 text-lg italic wrap-anywhere">(descanse en {facts.branch})</p>

      <dl className="font-editorial mx-auto mt-3 flex flex-wrap justify-center gap-x-10 gap-y-1 text-base">
        <div>
          <dt className="inline" style={{ color: "var(--text-secondary)" }}>Nació el </dt>
          <dd className="inline font-semibold">{formatDay(facts.born)}</dd>
        </div>
        <div>
          <dt className="inline" style={{ color: "var(--text-secondary)" }}>Última señal, el </dt>
          <dd className="inline font-semibold">{formatDay(facts.last)}</dd>
        </div>
      </dl>

      <div className="font-editorial mx-auto mt-4 max-w-[64ch] space-y-2 text-lg leading-snug text-pretty">
        <p className="font-semibold">{text.death}</p>
        {lastWords && <p className="wrap-anywhere">Sus últimas palabras fueron: «{lastWords}».</p>}
        <p>{text.cause}</p>
        <p>{text.relatives}</p>
        <p className="italic">{text.funeral}</p>
        <p className="text-xl font-bold">{text.farewell}</p>
      </div>

      <p className="mx-auto mt-4 max-w-[62ch] border-t pt-2.5 text-xs" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
        {lastWords ? "Las fechas, las cifras y el último commit" : "Las fechas y las cifras"} son reales y vienen de {facts.host}. La causa, la familia y el funeral son broma.
      </p>
      {reply && (
        <span
          className={`obituary-stamp font-editorial absolute right-3 top-6 border-4 px-3 py-0.5 text-lg font-bold sm:right-7 sm:top-9 sm:text-2xl ${stampNow ? "obituary-stamp-now" : ""}`}
          style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
        >
          Rectificada
        </span>
      )}
    </MourningFrame>
  );
}

function ResurrectionNotice({ notice }: { notice: Resurrection }) {
  const titleId = useId();
  const { facts, text, lastWords } = notice;
  return (
    <MourningFrame heavy={false} labelledBy={titleId}>
      <CommitCross risen />
      <p className="font-editorial mt-2 text-lg italic">Con la misma solemnidad comunicamos que ha resucitado</p>
      <RepoName id={titleId} name={facts.name} url={facts.url} />
      <div className="font-editorial mx-auto mt-3 max-w-[64ch] space-y-2 text-lg leading-snug text-pretty">
        <p className="font-semibold">{text.news}</p>
        {lastWords && <p className="wrap-anywhere">Sus primeras palabras han sido: «{lastWords}».</p>}
        <p className="italic">{text.comment}</p>
      </div>
      <p className="mx-auto mt-4 max-w-[62ch] border-t pt-2.5 text-xs" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
        {lastWords ? "Las fechas y el commit" : "Las fechas"} son reales y vienen de {facts.host}. Lo demás es broma.
      </p>
    </MourningFrame>
  );
}

const EXCUSES = ["No está muerto, está descansando.", "Está terminado, que no es lo mismo.", "Lo retomo este finde."];

/** The reader's side of the page: the right to reply, and the correction once it is printed. */
function RightOfReply({ notice, act, onPrinted }: { notice: Obituary; act: ExperimentProps["act"]; onPrinted: () => void }) {
  const [text, setText] = useState(EXCUSES[0]);
  const { busy, error, run } = useAction(act);
  const fieldId = useId();

  if (notice.reply) {
    return (
      <section aria-live="polite" className="space-y-3">
        <h3 className="font-editorial text-2xl font-bold">Fe de errores</h3>
        <blockquote className="font-editorial border-l-4 pl-3 text-lg italic wrap-anywhere" style={{ borderColor: "var(--accent)" }}>
          «{notice.reply.reader}»
          <footer className="text-sm not-italic" style={{ color: "var(--text-secondary)" }}>Un lector, desde esta misma página</footer>
        </blockquote>
        <p className="font-editorial text-base leading-snug">{notice.reply.correction}</p>
      </section>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run({ type: "reply", id: notice.id, text })) onPrinted();
      }}
    >
      <h3 className="font-editorial text-2xl font-bold">Derecho de réplica</h3>
      <label htmlFor={fieldId} className="block text-sm" style={{ color: "var(--text-secondary)" }}>
        ¿Nos hemos precipitado? Escribe tu versión y publicamos la rectificación.
      </label>
      <textarea
        id={fieldId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={160}
        rows={2}
        required
        className="font-editorial block w-full resize-y border px-3 py-2 text-lg"
        style={fieldStyle}
      />
      <div className="flex flex-wrap gap-x-4">
        {EXCUSES.filter((excuse) => excuse !== text).map((excuse) => (
          <button
            key={excuse}
            type="button"
            onClick={() => setText(excuse)}
            className="font-editorial min-h-11 text-left text-base italic underline decoration-dotted underline-offset-4 cursor-pointer"
          >
            {excuse}
          </button>
        ))}
      </div>
      <ErrorNote>{error}</ErrorNote>
      <button type="submit" disabled={busy || !text.trim()} className={`${solidButton} w-full`} style={solidStyle}>
        {busy && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
        Publicar la réplica
      </button>
    </form>
  );
}

function Palest({ roll }: { roll: NonNullable<ObituariesView["roll"]> }) {
  if (!roll.palest) return null;
  const { name, url, days } = roll.palest;
  const link = (
    <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4 wrap-anywhere">
      {name}
    </a>
  );
  return days === 0 ? (
    <p>Hasta el más tranquilo, {link}, se ha movido en las últimas 24 horas.</p>
  ) : (
    <p>
      El más pálido es {link}: lleva {daysText(days)} sin commits. {days < 14 ? "Come bien y duerme bien." : "Pronóstico reservado."}
    </p>
  );
}

const waitingText = (n: number) =>
  n === 1 ? "Queda otro difunto en capilla. Saldrá en la próxima edición." : `Quedan ${n} difuntos en capilla. Sale uno por edición.`;

function missingText({ unreachable, userFailed }: NonNullable<ObituariesView["roll"]>): string {
  return [
    unreachable === 1 && "No hemos podido leer un repositorio: no consta ni como vivo ni como muerto.",
    unreachable > 1 && `No hemos podido leer ${unreachable} repositorios: no constan ni como vivos ni como muertos.`,
    userFailed && "No hemos podido leer los repositorios de tu usuario de GitHub: puede que el nombre esté mal o que GitHub no conteste ahora.",
  ]
    .filter(Boolean)
    .join(" ");
}

function CalmNotice({ roll }: { roll: NonNullable<ObituariesView["roll"]> }) {
  if (!roll.calm) return null;
  return (
    <section
      className="grid items-center gap-x-8 gap-y-4 border border-dashed px-5 py-6 sm:grid-cols-[auto_1fr] sm:px-8"
      style={{ borderColor: "var(--text-muted)", backgroundColor: "var(--bg-surface)" }}
    >
      {/* The frame of an obituary, still empty */}
      <div className="flex h-24 w-20 items-end justify-center border-[6px] pb-2" style={{ borderColor: "var(--text-primary)" }}>
        <span className="font-editorial text-xs italic" style={{ color: "var(--text-secondary)" }}>Libre</span>
      </div>
      <div className="font-editorial space-y-1.5 text-lg leading-snug">
        <h2 className="text-3xl font-bold leading-tight sm:text-4xl">{roll.calm.title}</h2>
        <p>{roll.calm.text}</p>
        <Palest roll={roll} />
        {missingText(roll) && <p className="text-base" style={{ color: "var(--text-secondary)" }}>{missingText(roll)}</p>}
      </div>
    </section>
  );
}

function RollButton({ busy, onRoll }: { busy: boolean; onRoll: () => void }) {
  return (
    <button type="button" onClick={onRoll} disabled={busy} className={solidButton} style={solidStyle}>
      {busy && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
      {busy ? "Tomando el pulso…" : "Pasar lista"}
    </button>
  );
}

function Invitation({ act }: Pick<ExperimentProps, "act">) {
  const { busy, error, run } = useAction(act);
  return (
    <section className="space-y-3 border-y-2 py-4" style={{ borderColor: "var(--text-primary)" }}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-editorial max-w-[60ch] text-lg leading-snug">
          <strong>El forense espera en la puerta.</strong> Dile que pase lista a tus repositorios y, si falta alguno, saldrá su esquela en esta página.
        </p>
        <RollButton busy={busy} onRoll={() => run({ type: "roll" })} />
      </div>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function Cover({ data, act, edition, articles, children }: CoverProps) {
  const [stampNow, setStampNow] = useState(false);
  const view = data as ObituariesView | null;
  // A reader who filters is looking for something else
  if (!view || articles.length < view.articleCount) return children;
  const { obituary, resurrection, roll } = view;

  return (
    <>
      <style href="obituaries" precedence="default">{`
        .obituary-stamp { transform: rotate(-9deg); }
        @media (prefers-reduced-motion: no-preference) {
          .obituary-stamp-now { animation: obituary-stamp 380ms cubic-bezier(.2, .9, .3, 1) both; }
          @keyframes obituary-stamp { from { transform: rotate(-22deg) scale(2.4); opacity: 0; } }
        }
      `}</style>
      {resurrection && <ResurrectionNotice notice={resurrection} />}
      {obituary && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8">
          <ObituaryNotice notice={obituary} stampNow={stampNow} />
          <div className="space-y-6 lg:self-center">
            <RightOfReply notice={obituary} act={act} onPrinted={() => setStampNow(true)} />
            {roll && roll.waiting > 0 && (
              <p className="font-editorial border-t pt-4 text-base" style={{ borderColor: "var(--text-muted)" }}>
                {waitingText(roll.waiting)}
              </p>
            )}
          </div>
        </div>
      )}
      {/* An ordinary edition does not need to announce that everybody is fine */}
      {!obituary && !resurrection && roll?.byReader && <CalmNotice roll={roll} />}
      {view.neverRolled && edition && <Invitation act={act} />}
      {children}
    </>
  );
}

function rollSummary({ obituary, roll }: ObituariesView): string | null {
  if (!roll) return null;
  const result = obituary
    ? `La esquela de ${obituary.facts.name} está en la portada.`
    : (roll.calm && `${roll.calm.title}. Repositorios revisados: ${roll.checked}.`);
  return [result, roll.waiting > 0 && waitingText(roll.waiting), missingText(roll)].filter(Boolean).join(" ");
}

function Settings({ data, act }: ExperimentProps) {
  const view = data as ObituariesView | null;
  const { busy, error, run } = useAction(act);
  const [draft, setDraft] = useState<string | null>(null);
  const thresholdId = useId();
  const userId = useId();
  if (!view) return null;
  const { threshold, thresholds, user } = view.settings;
  const typed = draft ?? user ?? "";
  const changed = typed.trim() !== (user ?? "");
  const summary = rollSummary(view);

  return (
    <div className="space-y-4 border-t pt-3 text-sm" style={{ borderColor: "var(--border-color)" }}>
      <div className="space-y-1.5">
        <label htmlFor={thresholdId} className="block font-semibold">Damos por muerto un repositorio tras</label>
        <select
          id={thresholdId}
          value={threshold}
          disabled={busy}
          onChange={(e) => run({ type: "settings", threshold: Number(e.target.value) })}
          className="min-h-11 w-full border px-3"
          style={fieldStyle}
        >
          {thresholds.map((days) => (
            <option key={days} value={days}>{days} días sin commits</option>
          ))}
        </select>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Los archivados no esperan: su muerte es oficial.</p>
      </div>

      <form
        className="space-y-1.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run({ type: "settings", user: typed })) setDraft(null);
        }}
      >
        <label htmlFor={userId} className="block font-semibold">Usuario de GitHub (opcional)</label>
        <p id={`${userId}-help`} className="text-xs" style={{ color: "var(--text-muted)" }}>
          Además de los que vigilas, el forense visitará sus repositorios públicos. Los forks no cuentan. Si lo cambias o lo dejas vacío, se borran también sus esquelas.
        </p>
        <div className="flex gap-2">
          <input
            id={userId}
            aria-describedby={`${userId}-help`}
            value={typed}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={39}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            className="min-h-11 min-w-0 flex-1 border px-3 text-base"
            style={fieldStyle}
          />
          <button type="submit" disabled={busy || !changed} className={solidButton} style={solidStyle}>Guardar</button>
        </div>
      </form>

      <div className="space-y-2">
        <RollButton busy={busy} onRoll={() => run({ type: "roll" })} />
        <ErrorNote>{error}</ErrorNote>
        <p aria-live="polite">{summary}</p>
      </div>

      {view.cemetery.length > 0 && (
        <details>
          <summary className="min-h-11 content-center font-semibold cursor-pointer">Cementerio ({view.cemetery.length})</summary>
          <ul className="font-editorial divide-y text-base" style={{ borderColor: "var(--border-color)" }}>
            {view.cemetery.map((grave) => (
              <li key={grave.url} className="py-2" style={{ borderColor: "var(--border-color)" }}>
                <a href={grave.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4 wrap-anywhere">
                  {grave.name}
                </a>
                <span className="block text-sm" style={{ color: "var(--text-secondary)" }}>
                  Última señal, el {formatDay(grave.last)}{grave.contested && ". Descansando, según un lector"}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export const obituaries: ClientExperiment = { Cover, Settings };

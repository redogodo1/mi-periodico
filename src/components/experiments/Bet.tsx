"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { BetData, BetView, VerdictView } from "@/lib/experiments/bet";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";
import { BetPortrait } from "./BetPortrait";
import css from "./Bet.module.css";

const LABEL = "Apuesta de la redacción";
const SIDE = { with: "Voy contigo", against: "Vas a palmar" } as const;

/** Runs one action at a time and keeps its error. */
function useAction(act: ExperimentProps["act"]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: unknown): Promise<boolean> {
    setBusy(true);
    const problem = await act(action);
    setError(problem);
    setBusy(false);
    return problem === null;
  }
  return { busy, error, run };
}

function Cover({ data: raw, act, children }: CoverProps) {
  const data = raw as BetData | null;
  const { busy, error, run } = useAction(act);
  const opened = useRef(false);
  const section = useRef<HTMLElement>(null);
  const empty = data !== null && data.bet === null;

  useEffect(() => {
    if (!empty || opened.current) return;
    opened.current = true;
    void run({ type: "open" });
  }, [empty]);

  /** The button that ran it is usually gone afterwards, and the keyboard would start again from the top of the page. */
  async function runHere(action: unknown): Promise<boolean> {
    const ok = await run(action);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) section.current?.focus({ preventScroll: true });
    });
    return ok;
  }

  if (!data) return children;
  const { bet, verdict } = data;
  return (
    <>
      <section ref={section} tabIndex={-1} aria-label={LABEL} className="space-y-4">
        {verdict && <Verdict key={`${verdict.id}${verdict.penance}${verdict.outcome}`} data={data} verdict={verdict} busy={busy} run={runHere} />}
        {/* The verdict first and alone: with the next bet under it, the news would start two screens down */}
        {bet && !verdict && <Slip data={data} bet={bet} busy={busy} run={runHere} />}
        {!bet && !verdict && (
          <div className={`${css.slip} flex items-center gap-4 p-4`}>
            <Portrait mood="smug" className="size-16" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-bold">{LABEL}</p>
              {error ? (
                <button type="button" disabled={busy} onClick={() => runHere({ type: "open" })} className="min-h-11 text-left underline cursor-pointer">
                  {busy ? "Buscando otra vez..." : "Buscar otra vez algo que apostar"}
                </button>
              ) : (
                <p role="status">{data.writer.name} se ha chupado el dedo, lo ha levantado y está mirando de dónde sopla el viento...</p>
              )}
            </div>
          </div>
        )}
        {error && <p role="alert" className="alert-error rounded px-4 py-3 text-sm">{error}</p>}
      </section>
      {children}
    </>
  );
}

function Portrait({ mood, className }: { mood: "smug" | "won" | "lost"; className: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-end justify-center overflow-hidden rounded-full ${className}`}
      style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-primary)" }}
    >
      <BetPortrait mood={mood} className="h-[92%] w-[92%]" />
    </span>
  );
}

/** Ten garbanzos, the chips of the card game the writer is named after. */
function Stones({ confidence }: { confidence: number }) {
  return (
    <span aria-hidden="true" className="flex gap-1">
      {Array.from({ length: 10 }, (_, i) => {
        const filled = Math.min(100, Math.max(0, confidence * 10 - i * 100));
        return (
          <span
            key={i}
            className="size-3.5 rounded-full border-2 border-current"
            style={{ background: `linear-gradient(to right, currentColor ${filled}%, transparent ${filled}%)` }}
          />
        );
      })}
    </span>
  );
}

interface PartProps {
  data: BetData;
  busy: boolean;
  run(action: unknown): Promise<boolean>;
}

function Slip({ data, bet, busy, run }: PartProps & { bet: BetView }) {
  const { writer } = data;
  // Once the reader has taken a side there is nothing left to do, so the news gets its room back
  const settled = bet.pick !== null;
  return (
    <article className={`${css.slip} grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem]`}>
      <div className="min-w-0 p-5 sm:p-7">
        <header className="flex items-center gap-3">
          <Portrait mood="smug" className={settled ? "size-16" : "size-16 sm:size-20"} />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider">{LABEL}</p>
            <p className="font-editorial text-lg font-bold leading-tight">{writer.name}</p>
            <p className="text-xs">{writer.role} (personaje de ficción)</p>
          </div>
        </header>
        <h2 className={`font-editorial mt-4 font-bold leading-[1.08] text-balance break-words ${settled ? "text-2xl sm:text-3xl" : "text-[1.75rem] sm:text-4xl lg:text-5xl"}`}>
          {bet.claim}
        </h2>
        {!settled && <p className="font-editorial mt-4 max-w-prose text-lg italic leading-snug">«{bet.boast}»</p>}
        <p className="mt-2 text-sm font-bold">{bet.promise}</p>
      </div>

      <div className={`${css.stub} flex flex-col justify-center gap-4 p-5 sm:px-7`}>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 lg:block lg:space-y-2">
          <p>
            <span className="block text-sm font-bold">Confianza</span>
            <span className={`font-editorial block font-bold leading-none ${settled ? "text-4xl" : "text-6xl"}`}>{bet.confidence} %</span>
          </p>
          <Stones confidence={bet.confidence} />
        </div>
        {bet.pick ? (
          <div className="text-center">
            <p className={`${css.stamp} text-xl`}>{SIDE[bet.pick]}</p>
            {bet.status === "open" && <p className="mt-3 text-sm">Apuntado. Ya no se cambia.</p>}
          </div>
        ) : bet.status === "open" ? (
          <div role="group" aria-label="¿De qué lado estás?" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => run({ type: "pick", betId: bet.id, side: "with" })}
              className="min-h-12 rounded border-2 px-3 font-bold transition-transform active:translate-y-0.5 disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: "var(--on-accent)", color: "var(--accent)", borderColor: "var(--on-accent)" }}
            >
              {SIDE.with}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run({ type: "pick", betId: bet.id, side: "against" })}
              className="min-h-12 rounded border-2 border-current px-3 font-bold transition-transform active:translate-y-0.5 disabled:opacity-60 cursor-pointer"
            >
              {SIDE.against}
            </button>
          </div>
        ) : null}
        {bet.status !== "open" && (
          <div className="space-y-2 text-sm">
            <p role="status">
              {bet.status === "postponed"
                ? "Aplazada: ha vencido, pero la fuente no contesta. Sin pruebas no hay ganador."
                : "Ha vencido. La próxima edición trae el veredicto."}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => run({ type: "check" })}
              className="min-h-11 w-full rounded border-2 border-current px-3 font-bold disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Preguntando..." : bet.status === "postponed" ? "Volver a preguntar" : "No puedo esperar"}
            </button>
          </div>
        )}
      </div>

      <details className="border-t-2 border-current px-5 sm:px-7 lg:col-span-2">
        <summary className="flex min-h-11 items-center gap-2 text-sm font-bold cursor-pointer">
          <span className="underline underline-offset-4">¿Es de fiar este hombre?</span>
        </summary>
        <div className="grid gap-5 pb-6 pt-1 text-sm leading-relaxed lg:grid-cols-2 lg:gap-10">
          <div className="space-y-2">
            <p><strong>De dónde sale el {bet.confidence} %.</strong> {bet.basis}</p>
            <p>
              <strong>Qué cuenta.</strong> {bet.rules}{" "}
              <a href={bet.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Ver la fuente</a>
            </p>
            <p>Las apuestas las comprueba el programa, no él.</p>
          </div>
          <div className="space-y-2">
            <p><strong>Su historial.</strong> {data.trust}</p>
            {data.history.length > 0 && (
              <ul className="divide-y divide-current">
                {data.history.map((past) => (
                  <li key={past.id} className="py-2">
                    <strong>{OUTCOME[past.outcome].short}</strong> el {past.resolved}, con un {past.confidence} %: «{past.claim}».
                    {past.pick && <> Tú: «{SIDE[past.pick]}».</>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </details>
    </article>
  );
}

const OUTCOME = {
  won: { title: "La clavó", short: "Acertó", mood: "won" },
  lost: { title: "Palmó", short: "Palmó", mood: "lost" },
  void: { title: "Nula", short: "Nula", mood: "smug" },
} as const;

function readerLine({ pick, outcome }: VerdictView): string {
  if (outcome === "void") return "No suma para nadie.";
  if (!pick) return outcome === "won" ? "Tú no te mojaste." : "Tú no te mojaste, y mira que estaba cantado.";
  const right = (pick === "with") === (outcome === "won");
  if (right) return pick === "with" ? "Tú ibas con él. Punto para los dos." : "Tú ya se lo dijiste. Punto para ti.";
  return pick === "with" ? "Tú ibas con él. Os hundís juntos." : "Tú decías que palmaba. Te está mirando.";
}

function Verdict({ data, verdict, busy, run }: PartProps & { verdict: VerdictView }) {
  const { title, mood } = OUTCOME[verdict.outcome];
  const { tally, rehearsal, writer } = data;
  return (
    <article className="border-y-4 pb-5" style={{ borderColor: "var(--text-primary)" }}>
      {rehearsal && (
        <p role="status" className="px-4 py-2 text-center text-sm font-bold" style={{ backgroundColor: "var(--text-primary)", color: "var(--bg-page)" }}>
          ENSAYO: esto no ha pasado y no cuenta en el marcador
        </p>
      )}
      <div className="grid grid-cols-1 gap-x-10 gap-y-6 pt-4 lg:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>{LABEL} · Veredicto</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <h2 className={`${css.headline} font-editorial text-[4.25rem] font-bold leading-[0.85] tracking-tight sm:text-8xl`}>{title}</h2>
            <Portrait mood={mood} className="size-24 sm:size-32" />
          </div>
          <p className="font-editorial mt-5 text-xl leading-snug">
            {writer.name}, nuestro pronosticador de ficción, dijo con un {verdict.confidence} % de confianza: «{verdict.claim}».
          </p>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {verdict.evidence}{" "}
            {!rehearsal && <a href={verdict.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Compruébalo</a>}
          </p>
          <Scoreboard tally={tally} />
          <p className="mt-3 font-bold">{readerLine(verdict)}</p>
          {!rehearsal && <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>{data.trust}</p>}
        </div>

        <div className="flex flex-col justify-center">
          {verdict.outcome === "lost" && (
            <>
              <p className="mb-3 text-sm" style={{ color: "var(--text-secondary)" }}>
                Prometió: «{verdict.promise}» <strong style={{ color: "var(--text-primary)" }}>Y aquí está.</strong>
              </p>
              <Penance verdict={verdict} writer={writer} />
            </>
          )}
          {verdict.outcome === "won" && (
            <blockquote className="font-editorial text-3xl italic leading-tight text-balance sm:text-4xl">«{verdict.lines[0]}»</blockquote>
          )}
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => run(rehearsal ? { type: "endRehearsal" } : { type: "archive", betId: verdict.id })}
        className="mt-5 min-h-11 rounded border-2 px-5 text-sm font-bold disabled:opacity-60 cursor-pointer"
        style={{ borderColor: "var(--text-primary)" }}
      >
        {rehearsal ? "Terminar el ensayo" : data.bet ? "Visto. ¿Y ahora qué apuesta?" : "Visto, pasar página"}
      </button>
    </article>
  );
}

function Scoreboard({ tally }: { tally: BetData["tally"] }) {
  const sides = [
    { name: "Fermín", points: tally.won, detail: `de ${tally.bets}` },
    { name: "Tú", points: tally.picksRight, detail: `de ${tally.picks}` },
  ];
  return (
    <div className="mt-5">
      <p className="mb-1 text-sm font-bold">Aciertos hasta hoy</p>
      <dl className="grid grid-cols-2 gap-1">
        {sides.map(({ name, points, detail }) => (
          <div key={name} className="flex items-baseline justify-between gap-2 px-3 py-2" style={{ backgroundColor: "var(--bubble-bg)", color: "var(--bubble-text)" }}>
            <dt className="text-sm font-bold">{name}</dt>
            <dd className="whitespace-nowrap tabular-nums">
              <span className="font-editorial text-4xl font-bold leading-none">{points}</span> <span className="text-xs">{detail}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Penance({ verdict, writer }: { verdict: VerdictView; writer: BetData["writer"] }) {
  const { penance, lines } = verdict;
  if (penance === "blackboard") return <Blackboard sentence={lines[0] ?? ""} />;
  if (penance === "resignation") {
    return (
      <Paper className="relative p-5 sm:p-7">
        <div className="font-editorial space-y-3 text-lg leading-snug">
          <p>A la dirección del periódico:</p>
          {lines.map((line, i) => <p key={i}>{line}</p>)}
          <p className="text-2xl italic">{writer.name}</p>
        </div>
        <div className="mt-4 text-right" style={{ color: "var(--danger)" }}>
          <p className={`${css.stamp} ${css.late} text-2xl`}>Denegada</p>
          <p className="mt-3 text-sm">Nadie más quiere esa silla. La dirección.</p>
        </div>
      </Paper>
    );
  }
  if (penance === "classified") {
    return (
      <div>
        <p className="border-b-2 pb-1 text-center text-sm font-bold" style={{ borderColor: "var(--text-primary)" }}>Anuncios por palabras</p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {lines.map((line, i) => (
            <li
              key={i}
              className="font-editorial border-2 p-3 text-base leading-snug sm:last:odd:col-span-2"
              style={{ borderColor: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
            >
              {line} <span className="whitespace-nowrap font-bold">Razón: F. Órdago.</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <Paper className="p-5 sm:p-7">
      <h3 className="font-editorial text-2xl font-bold">Crónica de un batacazo</h3>
      <div className="font-editorial mt-3 space-y-3 text-base italic leading-snug sm:text-lg">
        {lines.map((couplet, i) => (
          <p key={i}>
            {couplet.split("\n").map((verse, j) => <span key={j} className="block pl-5 -indent-5">{verse} </span>)}
          </p>
        ))}
      </div>
      <p className="mt-4 text-sm">Por {writer.name}, en verso y bajo protesta</p>
    </Paper>
  );
}

function Paper({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`border ${className}`} style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--text-muted)" }}>
      {children}
    </div>
  );
}

function Blackboard({ sentence }: { sentence: string }) {
  return (
    <div className={`${css.board} font-editorial p-3 text-[0.9rem] italic leading-relaxed sm:p-4 sm:text-lg`}>
      <p className="sr-only">Escrito veinte veces en la pizarra: {sentence}</p>
      <ol aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => (
          <li
            key={i}
            className={`${css.chalk} truncate`}
            // Nobody writes twenty straight lines, and the last ones are the worst
            style={{ "--line": i, paddingLeft: `${(i * 7) % 5 * 2}px`, rotate: `${((i * 13) % 5 - 2) * (0.1 + i * 0.02)}deg` } as CSSProperties}
          >
            {sentence}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Settings({ data: raw, act }: ExperimentProps) {
  const data = raw as BetData | null;
  const { busy, error, run } = useAction(act);
  const [shown, setShown] = useState(false);
  if (!data) return null;

  async function rehearse(outcome: "won" | "lost") {
    // The drawer unmounts when it closes, so the last penance shown is read from the page
    const after = data?.rehearsal && data.verdict?.outcome === "lost" ? data.verdict.penance : null;
    setShown(await run({ type: "rehearse", outcome, after }));
  }

  return (
    <div className="space-y-2 text-xs" style={{ color: "var(--text-secondary)" }}>
      <p>{data.writer.name} es un personaje de ficción. Apuesta sobre tus repositorios y contadores, nunca sobre dinero ni bolsa.</p>
      <div className="rounded-lg border border-dashed p-3" style={{ borderColor: "var(--text-muted)" }}>
        <p className="font-bold" style={{ color: "var(--text-primary)" }}>Botones de prueba</p>
        <p className="mt-1">Hacen vencer la apuesta ahora, solo para ver el veredicto. No tocan el marcador. Cada derrota enseña una penitencia distinta.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["won", "lost"] as const).map((outcome) => (
            <button
              key={outcome}
              type="button"
              disabled={busy || !data.bet}
              onClick={() => rehearse(outcome)}
              className="min-h-11 rounded-lg border px-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            >
              {outcome === "won" ? "Que acierte" : "Que palme"}
            </button>
          ))}
        </div>
        {shown && data.rehearsal && <p role="status" className="mt-2 font-semibold">Listo. Cierra «Preferencias» y mira la portada.</p>}
      </div>
      {error && <p role="alert" style={{ color: "var(--danger)" }}>{error}</p>}
    </div>
  );
}

export const bet: ClientExperiment = { Cover, Settings };

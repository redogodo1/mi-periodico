"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import {
  asideFor, AUDITION_NEWS, NAME_MAX, PRESETS, TEXT_MAX,
  type PersonalityData, type Preset, type Trial, type TrialText, type Voice,
} from "@/lib/experiments/personality-voices";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";

const FIELD = "w-full rounded-lg border px-3 py-2.5 text-base sm:text-sm";
const FIELD_STYLE = { backgroundColor: "var(--bg-page)", borderColor: "var(--border-color)", color: "var(--text-primary)" };
const SECONDARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold disabled:opacity-50 cursor-pointer";
const SECONDARY_STYLE = { borderColor: "var(--text-muted)", color: "var(--text-primary)" };
const MUTED = { color: "var(--text-muted)" };

const same = (a: Voice | null, b: Voice | null) => a?.name === b?.name && a?.text === b?.text;

/** The front page's bias notice: who wrote this edition, and the instructions it followed. */
function Cover({ data, edition, articles, children }: CoverProps) {
  const { voice, signed, hiredLater } = (data ?? {}) as Partial<PersonalityData>;
  if (!edition || !articles.length) return children;
  return (
    <>
      {signed ? (
        <details className="group border-l-4 pl-4" style={{ borderColor: "var(--accent)" }}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
            <span className="flex-1 font-editorial text-base leading-snug sm:text-lg">
              <strong style={{ color: "var(--accent-text)" }}>Fe de sesgo.</strong> Esta edición la escribe{" "}
              <em>{signed.name}</em>. <span style={{ color: "var(--text-secondary)" }}>{asideFor(signed.name, edition.id)}</span>
            </span>
            <ChevronDown className="size-5 shrink-0 group-open:rotate-180" style={MUTED} aria-hidden />
            <span className="sr-only">Ver sus instrucciones</span>
          </summary>
          <div className="max-w-prose space-y-2 pb-1 pt-2 text-sm" style={{ color: "var(--text-secondary)" }}>
            {signed.text && <p className="whitespace-pre-line wrap-anywhere">{signed.text}</p>}
            <p>
              Tiene orden de no tocar datos, cifras, citas ni fuentes, y de callarse ante una tragedia. Las noticias que
              firma lo dicen en su «Contraste de fuentes»; los vídeos y las newsletters se resumen sin personaje.
            </p>
          </div>
        </details>
      ) : (
        hiredLater && voice && (
          <p className="border-l-4 pl-4 font-editorial text-base leading-snug" style={{ borderColor: "var(--border-color)", color: "var(--text-secondary)" }}>
            Esta edición salió sin personaje. Las nuevas las escribe <em>{voice.name}</em>.
          </p>
        )
      )}
      {children}
    </>
  );
}

function Clipping({ heading, text, accent }: { heading: string; text: TrialText; accent?: boolean }) {
  return (
    <section
      className="space-y-2 border-t-4 p-3.5"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: accent ? "var(--accent)" : "var(--border-color)" }}
    >
      <h4 className="text-xs font-semibold" style={accent ? { color: "var(--accent-text)" } : MUTED}>{heading}</h4>
      <p className="font-editorial text-lg font-bold leading-snug">{text.title}</p>
      {text.subtitle && <p className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>{text.subtitle}</p>}
      <p className="font-editorial text-base leading-relaxed">{text.paragraph}</p>
    </section>
  );
}

function TrialResult({ trial }: { trial: Trial }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Clipping heading="Antes, tal como se publicó" text={trial.before} />
        <Clipping heading={`Después, por ${trial.name}`} text={trial.after} accent />
      </div>
      {trial.sober && (
        <p className="text-sm">La noticia es seria y el personaje se ha quitado el sombrero. Con otra se le notará más.</p>
      )}
      {trial.strayFigures.length > 0 && (
        <p className="text-sm font-medium" style={{ color: "var(--danger)" }}>
          Ojo, ha colado cifras que no están en la noticia: {trial.strayFigures.join(", ")}.
        </p>
      )}
      <p className="text-xs" style={MUTED}>Es una prueba: la noticia publicada sigue como estaba.</p>
    </div>
  );
}

function Settings({ data, act }: ExperimentProps) {
  // Without data nobody knows who is hired, and the form starts with whoever is
  if (!data) return <p className="border-t pt-4 text-sm" style={{ ...MUTED, borderColor: "var(--border-color)" }}>No se sabe aún quién escribe tu periódico. Si esto sigue aquí en un momento, recarga la página.</p>;
  return <Casting data={data as PersonalityData} act={act} />;
}

function Casting({ data, act }: { data: PersonalityData; act: ExperimentProps["act"] }) {
  const { voice, candidates, trial: lastTrial } = data;
  const [draft, setDraft] = useState<Voice>(voice ?? { name: "", text: "" });
  // Stays while the reader edits its text, so the field does not jump up as they type
  const [heard, setHeard] = useState(() => PRESETS.find((p) => p.name === voice?.name) ?? null);
  // What the reader wrote, kept while they listen to the others
  const [own, setOwn] = useState<Voice | null>(null);
  const [articleId, setArticleId] = useState("");
  const [trial, setTrial] = useState<Trial | null>(null);
  const [busy, setBusy] = useState<"hire" | "dismiss" | "try" | null>(null);
  const [error, setError] = useState<{ from: "hire" | "try"; message: string } | null>(null);
  const id = useId();

  useEffect(() => {
    if (lastTrial) setTrial(lastTrial);
  }, [lastTrial]);

  const preset = PRESETS.find((p) => same(p, draft));
  const complete = Boolean(draft.name.trim() && draft.text.trim());
  const hired = same(voice, { name: draft.name.trim(), text: draft.text.trim() });
  const chosen = candidates.find((c) => c.id === articleId) ?? candidates[0];

  function audition(p: Preset) {
    if (!preset && draft.text.trim()) setOwn(draft);
    setDraft({ name: p.name, text: p.text });
    setHeard(p);
  }

  function backToOwn(voice: Voice) {
    setDraft(voice);
    setHeard(null);
  }

  async function run(type: "hire" | "dismiss" | "try") {
    setBusy(type);
    setError(null);
    if (type === "try") setTrial(null);
    const message = await act(
      type === "dismiss" ? { type } : { type, ...draft, ...(type === "try" && { articleId: chosen?.id }) }
    );
    if (message) setError({ from: type === "try" ? "try" : "hire", message });
    setBusy(null);
  }

  const chip = (label: string, pressed: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="min-h-11 rounded-lg border px-3 text-left text-sm font-medium cursor-pointer"
      style={
        pressed
          ? { backgroundColor: "var(--accent)", borderColor: "var(--accent)", color: "var(--on-accent)" }
          : { backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }
      }
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5 border-t pt-4" style={{ borderColor: "var(--border-color)" }}>
      <div className="space-y-3">
        <p className="text-sm">Hay una vacante en la redacción y estos se han presentado. Escúchalos o escribe tu propio personaje.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Aspirantes">
          {PRESETS.map((p) => chip(p.name, p === preset, () => audition(p)))}
          {own && chip("El que escribiste tú", same(own, draft), () => backToOwn(own))}
        </div>
        <div aria-live="polite">
          {heard && (
            <blockquote className="space-y-1.5 py-2">
              <p className="font-editorial text-2xl italic leading-snug text-balance">«{heard.audition}»</p>
              <footer className="text-xs" style={MUTED}>
                Prueba de voz con una noticia inventada: «{AUDITION_NEWS}».
              </footer>
            </blockquote>
          )}
        </div>
      </div>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run("hire");
        }}
      >
        <div className="space-y-1">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">Cómo firma</label>
          <input
            id={`${id}-name`}
            value={draft.name}
            maxLength={NAME_MAX}
            autoComplete="off"
            placeholder="La becaria con opiniones"
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className={FIELD}
            style={FIELD_STYLE}
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={`${id}-text`} className="text-sm font-medium">Qué carácter tiene</label>
            <span className="text-xs tabular-nums" style={MUTED}>{draft.text.length} de {TEXT_MAX}</span>
          </div>
          <textarea
            id={`${id}-text`}
            value={draft.text}
            maxLength={TEXT_MAX}
            rows={6}
            aria-describedby={`${id}-rules`}
            placeholder="Escribe como si le debieran dinero. Se ríe de los eslóganes, adora los proyectos hechos en un garaje…"
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            className={`${FIELD} leading-relaxed`}
            style={FIELD_STYLE}
          />
          <p id={`${id}-rules`} className="text-xs" style={MUTED}>
            Puede opinar, exagerar el gesto y tomar partido. Tiene prohibido tocar datos, cifras, citas y fuentes, y ante una
            tragedia se calla. Los vídeos y las newsletters se resumen sin él.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!hired && (
            <button
              type="submit"
              disabled={!complete || busy !== null}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {busy === "hire" && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
              Contratar
            </button>
          )}
          {voice && (
            <button type="button" disabled={busy !== null} onClick={() => run("dismiss")} className={SECONDARY} style={SECONDARY_STYLE}>
              Despedir
            </button>
          )}
          <p role="status" className="min-w-0 flex-1 basis-48 text-sm wrap-anywhere">
            {voice
              ? <><em>{voice.name}</em> está en plantilla y escribe desde la próxima edición.</>
              : "Vacante sin cubrir: el periódico sale con su tono de siempre."}
          </p>
        </div>
        {error?.from === "hire" && <div role="alert" className="alert-error rounded-lg px-3.5 py-2.5 text-sm">{error.message}</div>}
      </form>

      <div className="space-y-3 border-t pt-4" style={{ borderColor: "var(--border-color)" }}>
        {chosen ? (
          <>
            <div className="space-y-1">
              <label htmlFor={`${id}-article`} className="text-sm font-medium">Que reescriba una noticia de esta edición</label>
              <select
                id={`${id}-article`}
                value={chosen.id}
                onChange={(e) => setArticleId(e.target.value)}
                className={`${FIELD} min-h-11 text-ellipsis cursor-pointer`}
                style={FIELD_STYLE}
              >
                {candidates.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <button
              type="button"
              disabled={!complete || busy !== null}
              onClick={() => run("try")}
              className={SECONDARY}
              style={SECONDARY_STYLE}
            >
              {busy === "try" && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
              {busy === "try" ? "Afinando la pluma…" : "Ponla a prueba"}
            </button>
            {!complete && <p className="text-xs" style={MUTED}>Elige antes un aspirante o escribe el tuyo.</p>}
          </>
        ) : (
          <p className="text-sm" style={MUTED}>Cuando haya una edición podrás hacer que reescriba una de sus noticias.</p>
        )}
        <div aria-live="polite">{trial && <TrialResult trial={trial} />}</div>
        {error?.from === "try" && <div role="alert" className="alert-error rounded-lg px-3.5 py-2.5 text-sm">{error.message}</div>}
      </div>
    </div>
  );
}

export const personality: ClientExperiment = { Cover, Settings };

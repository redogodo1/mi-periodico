"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Dices, Scissors, X } from "lucide-react";
import { LIMITS, PAPERS, SCENES, type Paper, type Pick, type Scene, type Target } from "@/lib/experiments/hijack-shared";
import { SECTIONS } from "@/lib/profile";
import { backdropProps, useDialog } from "../useDialog";
import { CutOut, RansomSheet } from "./HijackNote";
import type { ExperimentProps } from "./types";
import styles from "./Hijack.module.css";

const IDEAS = [
  ["Tenemos tu periódico y no pensamos doblarlo bien", "Lo hemos leído entero y hemos arrugado las esquinas. Contesta o empezamos con el suplemento."],
  ["Tu portada por un bocadillo de calamares", "Con limón aparte. Si viene ya exprimido, rompemos la negociación."],
  ["Hoy mando yo", "He puesto los pies encima de tu mesa y estoy opinando de todo."],
  ["Sabemos que solo lees los titulares", "Así que te hemos dejado uno. Este. De nada."],
  ["No avises a tu madre", "Ya la hemos avisado nosotros. Dice que te abrigues y que contestes."],
];

const SCENE_NAMES: Record<Scene, string> = { photo: "Foto con venda", paper: "Periódico atado", cat: "Un gato" };
const PAPER_NAMES: Record<Paper, string> = { kraft: "Estraza", salmon: "Salmón", lemon: "Limón", mint: "Menta" };

const PICKS: { label: string; pick: Pick }[] = [
  { label: "La menos importante del día", pick: { kind: "last" } },
  { label: "La más corta", pick: { kind: "shortest" } },
  // The newsletters of another reader are theirs to know
  ...SECTIONS.filter((s) => s.source !== "newsletter").map((s) => ({
    label: `La última de ${s.shortName}`,
    pick: { kind: "section" as const, slug: s.slug },
  })),
];

function Choices<T extends string>({ legend, options, names, value, onChange }: {
  legend: string;
  options: readonly T[];
  names: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={styles.fieldLabel}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className={styles.choice}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {names[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string, hintId: string | undefined) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={styles.fieldLabel}>{label}</label>
      {children(id, hint && `${id}-hint`)}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>{hint}</p>}
    </div>
  );
}

/** The desk where a reader glues a ransom note together. */
export function HijackComposer({ target, act, onClose }: { target: Target; act: ExperimentProps["act"]; onClose: () => void }) {
  const dialogRef = useDialog<HTMLDivElement>(true, onClose);
  const titleId = useId();
  const [headline, setHeadline] = useState("");
  const [note, setNote] = useState("");
  const [pick, setPick] = useState(0);
  const [scene, setScene] = useState<Scene>("photo");
  const [paper, setPaper] = useState<Paper>("kraft");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [idea, setIdea] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const problem = await act({
      type: "hijack", victimId: target.id, headline, note, pick: PICKS[pick].pick, scene, paper, question, answer,
    });
    setBusy(false);
    setError(problem);
    setDone(problem === null);
  }

  function handleIdea() {
    setHeadline(IDEAS[idea][0]);
    setNote(IDEAS[idea][1]);
    setIdea((idea + 1) % IDEAS.length);
  }

  // In the body: the front page may be inside something tilted, and Preferencias is a dialog of its own
  return createPortal(
    <div {...backdropProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm sm:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex h-full w-full max-w-2xl flex-col overflow-hidden sm:h-auto sm:max-h-full sm:rounded-2xl sm:border"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}
      >
        <div className="flex items-center gap-3 border-b py-2 pl-4 pr-2 sm:pl-6" style={{ borderColor: "var(--border-color)" }}>
          <h2 id={titleId} className="font-editorial min-w-0 flex-1 truncate text-xl font-bold">
            {target.self ? "Autosecuestro (ensayo)" : `Secuestrar «${target.name}»`}
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full">
            <X className="size-5" />
          </button>
        </div>

        {done ? (
          <div role="status" className="space-y-4 p-6 text-center">
            <p className="font-editorial text-2xl font-bold">Nota entregada por debajo de la puerta</p>
            <p style={{ color: "var(--text-secondary)" }}>
              {target.self
                ? "Tu portada está secuestrada por ti. Cierra las ventanas que tengas abiertas y ve a verlo."
                : `Cuando abra «${target.name}» se lo encontrará. Aquí verás cómo acaba. Ahora, a silbar y a disimular.`}
            </p>
            <button type="button" onClick={onClose} className={styles.primary}>Aquí no ha pasado nada</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            <div className={styles.desk}>
              <RansomSheet paper={paper}>
                <div className={styles.preview}>
                  <CutOut text={headline.trim() || "Aquí tu titular"} words={new Map()} />
                </div>
              </RansomSheet>
            </div>

            <Field label="El titular del rescate">
              {(id) => (
                <input id={id} required minLength={3} maxLength={LIMITS.headline} value={headline} onChange={(e) => setHeadline(e.target.value)} className={styles.input} autoComplete="off" />
              )}
            </Field>
            <Field label="La nota (opcional)">
              {(id) => (
                <textarea id={id} rows={2} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} className={styles.input} />
              )}
            </Field>
            <button type="button" onClick={handleIdea} className={styles.secondary}>
              <Dices className="size-4" /> No se me ocurre nada
            </button>

            <Field label="La noticia que pones arriba" hint="Eliges a ciegas. Sus titulares dicen qué le interesa, y eso no se mira ni secuestrando.">
              {(id, hintId) => (
                <select id={id} aria-describedby={hintId} value={pick} onChange={(e) => setPick(Number(e.target.value))} className={styles.input}>
                  {PICKS.map(({ label }, i) => <option key={label} value={i}>{label}</option>)}
                </select>
              )}
            </Field>
            <Choices legend="La prueba de vida" options={SCENES} names={SCENE_NAMES} value={scene} onChange={setScene} />
            <Choices legend="El papel" options={PAPERS} names={PAPER_NAMES} value={paper} onChange={setPaper} />

            <Field label="Una pregunta que solo esa persona sabría">
              {(id) => (
                <input id={id} required minLength={3} maxLength={LIMITS.question} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="¿Qué se rompió en la mudanza?" className={styles.input} autoComplete="off" />
              )}
            </Field>
            <Field label="La respuesta" hint="Mejor una o dos palabras. Dan igual las mayúsculas y las tildes, y nunca sale del servidor.">
              {(id, hintId) => (
                <input id={id} aria-describedby={hintId} required maxLength={LIMITS.answer} value={answer} onChange={(e) => setAnswer(e.target.value)} className={styles.input} autoComplete="off" />
              )}
            </Field>

            {error && <p role="alert" className="alert-error rounded-xl px-3.5 py-2.5 text-sm">{error}</p>}
            <button type="submit" disabled={busy} className={`${styles.primary} w-full`}>
              <Scissors className="size-4" /> {busy ? "Pegando letras..." : "Secuestrar la portada"}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}

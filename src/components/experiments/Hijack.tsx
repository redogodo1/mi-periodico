"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Scissors, Siren, X } from "lucide-react";
import { MAX_TRIES, type Aftermath, type Captive, type HijackView, type Outcome, type Target } from "@/lib/experiments/hijack-shared";
import { scrollBehavior } from "@/lib/motion";
import { HijackComposer } from "./HijackComposer";
import { CutOut, RansomSheet } from "./HijackNote";
import { Polaroid } from "./HijackScenes";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";
import styles from "./Hijack.module.css";

const CONFESSION_START = "La dirección de este periódico reconoce que";

const TAUNTS = [
  "No era eso. Han apuntado tu respuesta en una servilleta y se están riendo.",
  "Tampoco. El que vigila la puerta ha dicho «uy».",
  "Era tu última bala. Ya solo aceptan una multa, a la policía o aburrirse.",
];

/** Counts down from what the server said was left, so a wrong clock in this device does not matter. */
function useCountdown(leftMs: number, onEnd: () => void): string {
  const [left, setLeft] = useState(leftMs);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });
  useEffect(() => {
    const end = Date.now() + leftMs;
    const tick = () => {
      const now = Math.max(0, end - Date.now());
      setLeft(now);
      if (now === 0) {
        clearInterval(timer);
        onEndRef.current();
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [leftMs]);
  const s = Math.floor(left / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

type Action = { type: string; [key: string]: unknown };

interface HijackedProps {
  captive: Captive;
  page: CoverProps;
  onAct: (action: Action) => Promise<string | null>;
}

function Hijacked({ captive, page, onAct }: HijackedProps) {
  const { id, triesLeft } = captive;
  const clock = useCountdown(captive.leftMs, () => onAct({ type: "look" }));
  const [answer, setAnswer] = useState("");
  const [showFines, setShowFines] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pinned = page.articles.find((a) => a.id === captive.pinnedId) ?? null;

  async function send(action: Action) {
    setBusy(true);
    setError(await onAct({ ...action, id }));
    setBusy(false);
  }

  const police = (
    <button type="button" disabled={busy} onClick={() => send({ type: "police" })} className={styles.police}>
      <Siren className="size-5" /> Llama a la policía
    </button>
  );

  // The reader filtered the page and the hostage is not in it: they are after something, so stay out of the way
  if (captive.pinnedId && !pinned) {
    return (
      <div className={styles.strip}>
        <p className="min-w-0 flex-1">Tu portada sigue secuestrada. Aquí dentro se puede leer tranquilamente.</p>
        {police}
      </div>
    );
  }

  return (
    <section className={styles.room} aria-label={`Portada secuestrada por ${captive.byName}`}>
      <span aria-hidden className={styles.lamp} />
      <div className={styles.topBar}>
        <div>
          <span className={styles.tag}>{captive.rehearsal ? "Ensayo · es un juego" : "Es un juego"}</span>
          <div className={styles.clock}>
            <span role="timer" aria-label="Tiempo hasta que se aburran" suppressHydrationWarning>{clock}</span>
            <small>y se aburren</small>
          </div>
        </div>
        {police}
      </div>

      <div className={styles.scene}>
        <div className={styles.noteSide}>
          <RansomSheet scene={captive.scene}>
            <h2 className={styles.ransom}>
              <CutOut text={captive.headline} />
            </h2>
            {captive.note && <p className={styles.typed}>{captive.note}</p>}
            <p className={styles.signature}>{captive.byName}</p>

            <form
              className={styles.riddle}
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                send({ type: "answer", text: answer });
                setAnswer("");
              }}
            >
              <label htmlFor={`${id}-answer`}>{captive.question}</label>
              {triesLeft > 0 && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id={`${id}-answer`}
                    required
                    maxLength={80}
                    autoComplete="off"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    aria-describedby={`${id}-tries`}
                    className={styles.answer}
                  />
                  <button type="submit" disabled={busy} className={styles.ink}>Contestar</button>
                </div>
              )}
              <p id={`${id}-tries`} className={styles.tries}>
                {triesLeft > 0 && <span aria-hidden>{"✂".repeat(triesLeft)}</span>}
                {triesLeft === 0 ? "Sin intentos" : triesLeft === 1 ? "Te queda un intento" : `Te quedan ${triesLeft} intentos`}
              </p>
              <p role="alert" className={styles.taunt}>
                {error ?? (triesLeft < MAX_TRIES ? TAUNTS[MAX_TRIES - triesLeft - 1] : null)}
              </p>
            </form>

            <button type="button" aria-expanded={showFines} onClick={() => setShowFines((v) => !v)} className={styles.fineToggle}>
              {showFines ? "Me lo pienso" : "No lo sé. Pago la multa"}
            </button>
            {showFines && (
              <div className={styles.fines}>
                <p>
                  La multa es firmar una confesión. Sale en tu portada un día, o hasta que te retractes{captive.rehearsal ? "" : ", y la lee también quien te ha secuestrado"}.
                  <strong> {CONFESSION_START}...</strong>
                </p>
                {captive.fines.map((fine, i) => (
                  <button key={fine} type="button" disabled={busy} onClick={() => send({ type: "pay", fine: i })}>
                    ...{fine}.
                  </button>
                ))}
              </div>
            )}
          </RansomSheet>
        </div>

        <div className={styles.photoSide}>
          <Polaroid scene={captive.scene} article={pinned} />
          {pinned && (
            <button type="button" onClick={() => page.openArticle(pinned)} className={styles.clipping}>
              <small>Hoy abre esta, porque lo decimos nosotros</small>
              <span className="font-editorial">{pinned.title}</span>
              <small>{pinned.sectionName} · {pinned.wordCount} pal.</small>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const ENDINGS: Record<Outcome, (name: string) => [title: string, text: string]> = {
  answered: (name) => ["Portada recuperada", `Acertaste. ${name}: visto por última vez corriendo con unas tijeras, que además es peligrosísimo.`],
  paid: (name) => ["Comunicado oficial", `Multa pagada. ${name} da el asunto por cerrado y se ha llevado un bolígrafo.`],
  police: (name) => ["Ha llegado la policía", `Han detenido a una grapadora. ${name}: en paradero desconocido, saltó por la contraportada.`],
  expired: (name) => ["Se han aburrido y se han ido", `${name}: ha dejado la portada como estaba y una nota pidiendo perdón por la cola.`],
};

function Ended({ aftermath, focus, onAct, onReturn }: {
  aftermath: Aftermath;
  /** The reader just ended it, and the button they pressed is gone. */
  focus: boolean;
  onAct: (action: Action) => Promise<string | null>;
  onReturn: (() => void) | null;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!focus) return;
    heading.current?.focus({ preventScroll: true });
    // Centered, or the sticky header would cover it
    heading.current?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
  }, [focus]);
  const { id, outcome, confession, rehearsal, byName } = aftermath;
  const [title, text] = ENDINGS[outcome](byName);
  const send = async (action: Action) => setError(await onAct(action));

  return (
    <section className={styles.ended} data-outcome={outcome}>
      {outcome === "police" && <div aria-hidden className={styles.policeTape}>{"Policía · No pasar · ".repeat(14)}</div>}
      <div className={styles.endedBody}>
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="font-editorial text-2xl font-bold leading-tight outline-none">{title}</h2>
          {confession && <p className={`font-editorial ${styles.confession}`}>{CONFESSION_START} {confession}.</p>}
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>{text}</p>
          {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onReturn && (
            <button type="button" onClick={onReturn} className={styles.primary}><Scissors className="size-4" /> Devolvérsela</button>
          )}
          {rehearsal && (
            <button type="button" onClick={() => send({ type: "rehearse" })} className={styles.secondary}>Otro ensayo</button>
          )}
          <button type="button" onClick={() => send({ type: "dismiss", id })} className={styles.secondary}>
            <X className="size-4" /> {confession ? "Me retracto" : "Cerrar"}
          </button>
        </div>
      </div>
    </section>
  );
}

function Cover(props: CoverProps) {
  const view = props.data as HijackView | null;
  const [acted, setActed] = useState(false);
  const [returning, setReturning] = useState<Target | null>(null);

  const onAct = (action: Action) => {
    // The clock ran out by itself: the reader may be far down the page, so leave them there
    setActed(action.type !== "look");
    return props.act(action);
  };
  const { captive, aftermath, targets } = view ?? {};
  const culprit = targets?.find((t) => !t.self && t.id === aftermath?.by && t.status === "free");

  return (
    <>
      {captive && <Hijacked key={captive.id} captive={captive} page={props} onAct={onAct} />}
      {aftermath && (
        <Ended key={aftermath.id} aftermath={aftermath} focus={acted} onAct={onAct} onReturn={culprit ? () => setReturning(culprit) : null} />
      )}
      {props.articles.some((a) => a.id === captive?.pinnedId) && (
        <p className={styles.hostages}>Aquí detrás sigue tu periódico, entero y sin tocar</p>
      )}
      {props.children}
      {returning && <HijackComposer target={returning} act={props.act} onClose={() => setReturning(null)} />}
    </>
  );
}

const REPORTS: Record<Outcome, string> = {
  answered: "La última vez acertó y te quedaste sin rescate.",
  paid: "La última vez pagó la multa.",
  police: "La última vez llamó a la policía.",
  expired: "La última vez te aburriste tú antes.",
};

function describe({ self, status, leftMs, report }: Target): string {
  if (self) return status === "busy" ? "Ocupada: te la han secuestrado de verdad." : "Prueba a escribir una nota y sufrirla en persona.";
  const hours = Math.ceil(leftMs / 3_600_000);
  const wait = hours > 48 ? `${Math.ceil(hours / 24)} días` : hours === 1 ? "1 hora" : `${hours} horas`;
  if (status === "yours") return `La tienes tú. Te aburres en ${wait}.`;
  if (status === "busy") return "Se te han adelantado: la tiene otra banda.";
  const story = report ? REPORTS[report.outcome] + (report.confession ? ` Reconoció que ${report.confession}.` : "") : "";
  return status === "resting" ? `${story} Que se confíe: podrás volver en ${wait}.`.trim() : story || "Portada sin vigilancia.";
}

function Settings({ data, act }: ExperimentProps) {
  const view = data as HijackView | null;
  const [target, setTarget] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  if (!view) return null;
  const alone = view.targets.every((t) => t.self);

  async function handleRehearsal() {
    setBusy(true);
    const error = await act({ type: "rehearse" });
    setMessage({ text: error ?? "Hecho. Cierra Preferencias y mira tu portada.", failed: error !== null });
    setBusy(false);
  }

  return (
    <div className="space-y-3 text-sm">
      <p style={{ color: "var(--text-secondary)" }}>
        {alone && "De momento no juega nadie más, así que eres víctima y principal sospechoso. "}
        Con esto activado te pueden secuestrar a ti. Quien también juega ve el nombre de tu periódico y si está secuestrado. Quien te
        secuestra ve además cómo acabó y qué confesaste. Nada más. Si lo apagas, tu portada queda libre al momento, pero si lo
        enciendes antes de que se aburran, siguen dentro.
      </p>

      <button type="button" disabled={busy} onClick={handleRehearsal} className={`${styles.primary} w-full`}>
        Ensayo: que me secuestre la banda del kiosco
      </button>
      {message && (
        <p role={message.failed ? "alert" : "status"} className="font-semibold" style={{ color: message.failed ? "var(--danger)" : "var(--accent-text)" }}>
          {message.text}
        </p>
      )}

      <ul className="space-y-2">
        {view.targets.map((t) => (
          <li key={t.id} className={styles.target}>
            <div className="min-w-0 flex-1">
              <div className="break-words font-semibold">{t.name}</div>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>{describe(t)}</p>
            </div>
            {t.status === "free" && (
              <button type="button" onClick={() => setTarget(t)} className={styles.secondary}>
                <Scissors className="size-4" /> {t.self ? "Autosecuestro" : "Secuestrar"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {target && <HijackComposer target={target} act={act} onClose={() => setTarget(null)} />}
    </div>
  );
}

export const hijack: ClientExperiment = { Cover, Settings };

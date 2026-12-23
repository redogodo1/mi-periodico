"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, ExternalLink, Plus, Share2, X } from "lucide-react";
import { GIFT_LIMITS, GIFT_PATH, SAMPLE_TOKEN, mastheadFor, type GiftView } from "@/lib/experiments/gift-rules";
import { backdropProps, useDialog } from "../../useDialog";
import { handFont, mastheadFont } from "./fonts";
import styles from "./gift.module.css";

const LINKS_KEY = "mp_gift_links";
const TOPIC_EXAMPLES = ["Tortugas marinas", "Pan de masa madre", "Ciclismo femenino", "Eurovisión"];
const STAGES = [
  "Buscando noticias de sus temas",
  "Abriendo cada enlace para comprobar que existe",
  "Discutiendo qué va en portada",
  "Escribiendo, tachando y volviendo a escribir",
  "Doblando el papel por donde toca",
];
const STAGE_MS = 7_000;

// The hour the copy itself prints
const whenFormat = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", hour: "2-digit", minute: "2-digit" });

type Act = (action: unknown) => Promise<string | null>;

interface KeptLink {
  path: string;
  until: number;
}

function readLinks(): Record<string, KeptLink> {
  try {
    return JSON.parse(localStorage.getItem(LINKS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * The links of the gifts made in this browser. The server keeps only their hash, so nobody else can show
 * them again. Only time clears them: another journal may have its own here.
 */
function useLinks({ link, gifts }: GiftView): Record<string, KeptLink> {
  const [links, setLinks] = useState<Record<string, KeptLink>>({});
  useEffect(() => {
    const until = gifts.find((g) => g.id === link?.id)?.expiresAt;
    const known = { ...readLinks(), ...(link && until && { [link.id]: { path: link.path, until } }) };
    const alive = Object.fromEntries(Object.entries(known).filter(([, kept]) => kept?.until > Date.now()));
    try {
      localStorage.setItem(LINKS_KEY, JSON.stringify(alive));
    } catch {
      // Private browsing: the link still works until the page closes
    }
    setLinks(alive);
  }, [link, gifts]);
  return links;
}

function GiftCard({ gift, path, act }: { gift: GiftView["gifts"][number]; path?: string; act: Act }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = path && `${window.location.origin}${path}`;
  const masthead = mastheadFor(gift.recipient);

  async function run(action: unknown) {
    setBusy(true);
    setError(await act(action));
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url!);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_500);
    } catch {
      setError("El navegador no deja copiar. Mantén pulsado el enlace y cópialo a mano.");
    }
  }

  return (
    <li className={styles.card}>
      <p className={`${styles.cardMast} ${mastheadFont.className}`}>{masthead}</p>
      <p className={styles.cardLead}>{gift.lead}</p>
      <p className={styles.small}>
        {gift.stories} noticias · se borra el {whenFormat.format(gift.expiresAt)}
      </p>
      {url ? (
        <>
          <input className={styles.link} readOnly value={url} aria-label={`Enlace de ${masthead}`} onFocus={(e) => e.target.select()} />
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={copy}>
              {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? "Copiado" : "Copiar enlace"}
            </button>
            <a className={styles.secondary} href={path} target="_blank" rel="noopener">
              <ExternalLink size={16} aria-hidden /> Ver el ejemplar
            </a>
            {"share" in navigator && (
              <button
                type="button"
                className={styles.secondary}
                // Closing the share sheet rejects too, and it is not an error
                onClick={() => navigator.share({ text: "Te he hecho un periódico. Solo hay un ejemplar y mañana ya no estará.", url }).catch(() => {})}
              >
                <Share2 size={16} aria-hidden /> Enviar
              </button>
            )}
          </div>
        </>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => run({ type: "relink", id: gift.id })}>
            Sacar un enlace nuevo
          </button>
          <p className={styles.small}>Lo hiciste en otro navegador, y del enlace no guardamos copia. El nuevo anula el anterior.</p>
        </div>
      )}
      {confirming ? (
        <div className={styles.actions} role="group" aria-label="Retirar el ejemplar">
          <span className={styles.small}>El enlace dejará de abrirse y el ejemplar se borrará.</span>
          <button type="button" className={styles.danger} disabled={busy} onClick={() => run({ type: "withdraw", id: gift.id })}>Retirar ya</button>
          <button type="button" className={styles.quiet} onClick={() => setConfirming(false)}>Dejarlo en la calle</button>
        </div>
      ) : (
        <button type="button" className={styles.quiet} onClick={() => setConfirming(true)}>Retirar de la circulación</button>
      )}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </li>
  );
}

function Press({ masthead }: { masthead: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), STAGE_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className={styles.press}>
      <div className={styles.machine} aria-hidden>
        <div className={styles.roller} />
        <div className={styles.slot}>
          <div className={styles.sheet}>
            <span className={mastheadFont.className}>{masthead}</span>
            <i /><i /><i /><i /><i />
          </div>
        </div>
      </div>
      <p role="status" className={styles.stage}>{STAGES[stage]}…</p>
      <p className={styles.small}>Tarda menos de un minuto. No cierres esta ventana.</p>
    </div>
  );
}

export function GiftDialog({ view, act, onClose }: { view: GiftView; act: Act; onClose: () => void }) {
  const [name, setName] = useState("");
  const [topics, setTopics] = useState(["", ""]);
  const [dedication, setDedication] = useState("");
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(view.gifts.length === 0);
  const links = useLinks(view);
  // A stray tap must not throw away a present that is being printed
  const close = () => !printing && onClose();
  const dialogRef = useDialog<HTMLDivElement>(true, close);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPrinting(true);
    setError(null);
    // The button that had the focus goes away with the form
    dialogRef.current?.focus();
    const problem = await act({ type: "create", recipient: name, topics, dedication });
    setPrinting(false);
    setError(problem);
    if (!problem) {
      setName("");
      setTopics(["", ""]);
      setDedication("");
      setWriting(false);
    }
  }

  const shownTopics = topics.filter((t) => t.trim());
  const masthead = mastheadFor(name.trim() || "…");

  return createPortal(
    <div className={styles.backdrop} {...backdropProps(close)}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Regalar un número único" tabIndex={-1} className={styles.dialog}>
        <button type="button" className={styles.close} onClick={close} disabled={printing} aria-label="Cerrar">
          <X size={20} aria-hidden />
        </button>

        {printing ? (
          <Press masthead={masthead} />
        ) : writing ? (
          <form onSubmit={submit} className={styles.form}>
            {/* What they are making, taking shape while they type */}
            <div className={styles.preview} aria-hidden data-theme="warm">
              <div className={styles.previewSheet}>
                <span className={styles.previewFolio}><span>Número único</span><span>Un ejemplar</span></span>
                <span className={`${styles.previewMast} ${mastheadFont.className}`}>{masthead}</span>
                <span className={styles.previewBand}>
                  <span className={handFont.className}>{dedication.trim() || "Aquí, tu dedicatoria"}</span>
                </span>
                <span className={styles.previewTopics}>
                  {(shownTopics.length ? shownTopics : ["Sus temas"]).map((t, i) => (
                    <span key={i}><b>{t}</b><i /><i /><i /></span>
                  ))}
                </span>
              </div>
            </div>

            <div className={styles.fields}>
              <h2>Un periódico para una sola persona</h2>
              <p>Noticias de verdad sobre lo que le gusta, tu dedicatoria en portada y un enlace que dura 24 horas.</p>

              <label className={styles.field}>
                <span>¿Para quién es?</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={GIFT_LIMITS.name} required autoComplete="off" placeholder="Marta, la abuela, Pichi…" />
              </label>

              <fieldset className={styles.field}>
                <legend>¿Qué le gusta? De {GIFT_LIMITS.minTopics} a {GIFT_LIMITS.maxTopics} temas</legend>
                {topics.map((topic, i) => (
                  <span key={i} className={styles.topicRow}>
                    <input
                      value={topic}
                      onChange={(e) => setTopics(topics.map((t, j) => (j === i ? e.target.value : t)))}
                      maxLength={GIFT_LIMITS.topic}
                      required={i < GIFT_LIMITS.minTopics}
                      autoComplete="off"
                      aria-label={`Tema ${i + 1}`}
                      placeholder={TOPIC_EXAMPLES[i]}
                    />
                    {i >= GIFT_LIMITS.minTopics && (
                      <button type="button" aria-label={`Quitar el tema ${i + 1}`} onClick={() => setTopics(topics.filter((_, j) => j !== i))}>
                        <X size={16} aria-hidden />
                      </button>
                    )}
                  </span>
                ))}
                {topics.length < GIFT_LIMITS.maxTopics && (
                  <button type="button" className={styles.quiet} onClick={() => setTopics([...topics, ""])}>
                    <Plus size={16} aria-hidden /> Otro tema
                  </button>
                )}
              </fieldset>

              <label className={styles.field}>
                <span>Dedicatoria</span>
                <textarea value={dedication} onChange={(e) => setDedication(e.target.value)} maxLength={GIFT_LIMITS.dedication} required rows={3} placeholder="Lo que escribirías a mano en la primera página. Fírmala." />
                <small>{dedication.length} de {GIFT_LIMITS.dedication}</small>
              </label>

              {error && <p role="alert" className={styles.error}>{error}</p>}

              <div className={styles.actions}>
                <button type="submit" className={styles.primary} disabled={!view.left}>Imprimir el ejemplar</button>
                <a className={styles.quiet} href={`${GIFT_PATH}/${SAMPLE_TOKEN}`} target="_blank" rel="noopener">Ver un ejemplar de muestra</a>
                {view.gifts.length > 0 && (
                  <button type="button" className={styles.quiet} onClick={() => setWriting(false)}>Volver a los que están en la calle</button>
                )}
              </div>
              <p className={styles.small}>
                {view.left ? `Hoy ${view.left === 1 ? "queda papel para uno" : `queda papel para ${view.left}`}.` : `No queda papel hasta el ${whenFormat.format(view.nextAt!)}.`}{" "}
                Con el nombre de pila o un mote basta. Guardamos solo lo que escribes aquí y el ejemplar: a las 24 horas el
                enlace deja de abrirse y todo se borra en la siguiente visita. Lo que escribes pasa por Gemini, de Google, para redactarlo.
                Quien tenga el enlace puede leerlo.
              </p>
            </div>
          </form>
        ) : (
          <div className={styles.shelf}>
            <h2>{view.gifts.length ? "En la calle" : "No queda ninguno en la calle"}</h2>
            <p>{view.gifts.length ? "Mándale el enlace a quien lo espera. O a quien no lo espera, que es mejor." : "Los ejemplares caducan a las 24 horas o cuando los retiras."}</p>
            <ul>
              {view.gifts.map((gift) => <GiftCard key={gift.id} gift={gift} path={links[gift.id]?.path} act={act} />)}
            </ul>
            <div className={styles.actions}>
              <button type="button" className={styles.secondary} disabled={!view.left} onClick={() => setWriting(true)}>
                {view.left ? "Regalar otro" : `No queda papel hasta el ${whenFormat.format(view.nextAt!)}`}
              </button>
              <a className={styles.quiet} href={`${GIFT_PATH}/${SAMPLE_TOKEN}`} target="_blank" rel="noopener">Ver un ejemplar de muestra</a>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

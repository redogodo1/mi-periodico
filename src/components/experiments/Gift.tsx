"use client";

import { useState } from "react";
import { mastheadFor, type GiftView } from "@/lib/experiments/gift-rules";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";
import { GiftDialog } from "./gift/GiftDialog";
import { mastheadFont } from "./gift/fonts";
import styles from "./gift/gift.module.css";

const EMPTY: GiftView = { gifts: [], left: 0, nextAt: null };

const untilFormat = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", hour: "2-digit", minute: "2-digit" });

function GiftButton({ data, act }: ExperimentProps) {
  const [open, setOpen] = useState(false);
  const view = data as GiftView | null;
  return (
    <>
      <button type="button" className={styles.primary} disabled={!view} onClick={() => setOpen(true)}>
        {view?.gifts.length ? "Ver mis regalos" : "Regalar un número"}
      </button>
      {open && <GiftDialog view={view ?? EMPTY} act={act} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The front page wears the band of a present: the offer, or the copy that is out there. */
function Cover({ data, act, children }: CoverProps) {
  const last = (data as GiftView | null)?.gifts[0];
  return (
    <>
      <aside className={styles.strip} aria-label="Número único">
        <p className={`${styles.stripMast} ${mastheadFont.className}`}>{last ? mastheadFor(last.recipient) : "El Diario de ¿quién?"}</p>
        <p className={styles.stripText}>
          {last
            ? `Está en la calle hasta el ${untilFormat.format(last.expiresAt)}. Después, solo quedará en papel.`
            : "Regala un periódico de un solo número, sobre lo que le gusta a quien tú digas. Tirada: un ejemplar."}
        </p>
        <GiftButton data={data} act={act} />
      </aside>
      {children}
    </>
  );
}

export const gift: ClientExperiment = { Cover, Settings: GiftButton };

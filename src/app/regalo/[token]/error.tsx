"use client";

import { mastheadFont } from "@/components/experiments/gift/fonts";
import styles from "./regalo.module.css";

/** The database did not answer. The receiver must not take it for a present that is gone. */
export default function GiftError() {
  return (
    <div data-theme="warm" className={styles.desk}>
      <main className={`${styles.sheet} ${styles.gone}`}>
        <p className={styles.folio}>
          <span>Número único</span>
          <span>Reparto: con retraso</span>
        </p>
        <h1 className={mastheadFont.className}>El repartidor se ha perdido</h1>
        <p>No hemos podido traer tu ejemplar. Es un fallo nuestro, no del enlace: prueba otra vez dentro de un momento.</p>
        <button type="button" className={styles.print} onClick={() => window.location.reload()}>Probar otra vez</button>
      </main>
    </div>
  );
}

import { mastheadFont } from "@/components/experiments/gift/fonts";
import styles from "./regalo.module.css";

/** Expired, withdrawn or never printed: the page does not tell which. */
export default function GiftGone() {
  return (
    <div data-theme="warm" className={styles.desk}>
      <main className={`${styles.sheet} ${styles.gone}`}>
        <p className={styles.folio}>
          <span>Número único</span>
          <span>Tirada: agotada</span>
        </p>
        <h1 className={mastheadFont.className}>Este ejemplar ya no está en la calle</h1>
        <div className={styles.blank} aria-hidden>
          <span /><span /><span />
        </div>
        <p>
          Los periódicos de un solo número duran un día, como los de siempre. Al acabar, borramos lo que decían y no
          guardamos copia, así que aquí no queda nada que leer.
        </p>
        <p>
          Si esperabas uno, puede que el enlace llegara cortado o que haya pasado su hora. Quien te lo mandó puede
          imprimir otro.
        </p>
        <p className={styles.goneNote}>Si lo pasaste a papel, enhorabuena: el tuyo es el único que existe.</p>
      </main>
    </div>
  );
}

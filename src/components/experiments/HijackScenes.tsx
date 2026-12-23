import type { Scene } from "@/lib/experiments/hijack-shared";
import type { Article } from "@/lib/types";
import { useCoverImage } from "../newspaper/useCoverImage";
import styles from "./Hijack.module.css";

const INK = "#1b1712";
const NEWSPRINT = "#f6f0e2";

/** The cloth over the eyes and a worried mouth, so any photo becomes a hostage. */
function Blindfold() {
  return (
    <svg viewBox="0 24 320 180" className={styles.blindfold} aria-hidden>
      <path d="M296 84 q22 -20 34 -6 q-10 16 -34 14z M298 92 q26 8 24 40 q-20 -8 -28 -34z" fill="#0d0b0a" stroke="#3a332d" strokeWidth="2" />
      <path d="M-8 74 Q80 60 160 70 T330 66 L330 112 Q240 124 160 114 T-8 122Z" fill="#14100e" />
      <path d="M-8 84 Q80 72 160 82 T330 78 M-8 108 Q90 98 170 104 T330 98" fill="none" stroke="#4b423a" strokeWidth="2.5" />
      <path d="M118 178 q10 -15 21 0 t21 0 t21 0 t21 0" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
      <path d="M118 178 q10 -15 21 0 t21 0 t21 0 t21 0" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M262 142 q-10 16 0 21 q10 -5 0 -21z" fill="#8fd0ee" stroke={INK} strokeWidth="2.5" />
    </svg>
  );
}

/** A newspaper with legs, tied to its chair. */
function TiedPaper() {
  return (
    <svg viewBox="0 0 320 240" className="block w-full" aria-hidden>
      <rect width="320" height="240" fill="#c9b28d" />
      <path d="M0 190h320v50H0z" fill="#8f7350" />
      <g stroke={INK} strokeWidth="5" fill="#a5592c">
        <path d="M82 34h16v190H82z M222 34h16v190h-16z" />
        <path d="M82 40h156v20H82z" />
      </g>
      <g stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M138 182v34h-20 M182 182v34h20" />
      </g>
      <g transform="rotate(-3 160 118)">
        <path d="M106 52h108v134H106z" fill={NEWSPRINT} stroke={INK} strokeWidth="5" />
        <text x="160" y="75" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="18" fill={INK}>EL DIARIO</text>
        <path d="M116 83h88" stroke={INK} strokeWidth="3" />
        <path d="M100 92 Q160 84 220 92 V114 Q160 122 100 114Z" fill="#14100e" />
        <path d="M138 134 q6 -9 11 0 t11 0 t11 0 t11 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M116 170h40 M116 178h34 M164 170h40 M164 178h30" stroke={INK} strokeWidth="3" opacity=".55" />
      </g>
      <g fill="none" stroke={INK} strokeWidth="10"><path d="M80 146 Q160 166 240 144 M80 160 Q160 180 240 158" /></g>
      <g fill="none" stroke="#e8cf9b" strokeWidth="5"><path d="M80 146 Q160 166 240 144 M80 160 Q160 180 240 158" /></g>
      <path d="M216 146 q22 -14 20 6 q-2 14 -20 2 M216 154 l14 22 M212 156 l-4 24" fill="none" stroke="#e8cf9b" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** The cat, in charge. */
function CatOnTop() {
  return (
    <svg viewBox="0 0 320 240" className="block w-full" aria-hidden>
      <rect width="320" height="240" fill="#d8a7a0" />
      <path d="M0 178h320v62H0z" fill="#7d4a4a" />
      <path d="M36 186 L252 170 L292 214 L62 230Z" fill={NEWSPRINT} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <text x="112" y="221" transform="rotate(-4 112 221)" fontFamily="Georgia, serif" fontWeight="700" fontSize="20" fill={INK}>ÚLTIMA HORA</text>
      <path d="M238 180 Q300 178 286 122 Q282 102 268 110 Q276 154 230 156" fill="#2a2523" stroke={INK} strokeWidth="5" />
      <path d="M72 194 Q58 116 118 106 H206 Q258 116 246 188 Q160 206 72 194Z" fill="#2a2523" stroke={INK} strokeWidth="5" />
      <path d="M86 122 L80 50 L114 76 Q134 70 154 76 L188 50 L182 122 Q170 152 134 152 Q98 152 86 122Z" fill="#2a2523" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M90 66 l14 14 l-12 12z M178 66 l-14 14 l12 12z" fill="#d8837c" />
      <ellipse cx="114" cy="106" rx="14" ry="12" fill="#f2c230" /><ellipse cx="154" cy="106" rx="14" ry="12" fill="#f2c230" />
      <path d="M100 98 h28 M140 98 h28" stroke="#2a2523" strokeWidth="9" />
      <ellipse cx="114" cy="108" rx="3.5" ry="8" fill={INK} /><ellipse cx="154" cy="108" rx="3.5" ry="8" fill={INK} />
      <path d="M129 122 h10 l-5 6z" fill="#d8837c" />
      <path d="M134 128 q-6 9 -14 4 M134 128 q6 9 14 4" fill="none" stroke="#f6f0e2" strokeWidth="3" strokeLinecap="round" />
      <path d="M100 126 l-34 -5 M100 132 l-33 6 M168 126 l34 -5 M168 132 l33 6" stroke="#f6f0e2" strokeWidth="2" />
      <path d="M112 192 q12 -16 24 0 M146 192 q12 -16 24 0" fill="none" stroke="#6b605a" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

const CAPTIONS: Record<Scene, string> = {
  photo: "Prueba de vida. Está bien, solo le molesta la venda",
  paper: "Tu periódico, hoy. Ha pedido agua y un sudoku",
  cat: "El cerebro de la operación",
};

function HostagePhoto({ article }: { article: Article }) {
  const { src, imgProps } = useCoverImage(article);
  if (!src) return <TiedPaper />;
  return (
    <div className="relative">
      <img key={src} {...imgProps} alt="" referrerPolicy="no-referrer" className={styles.photo} />
      <Blindfold />
    </div>
  );
}

/** A polaroid of the hostage. The photo is always one of the edition's own. */
export function Polaroid({ scene, article }: { scene: Scene; article: Article | null }) {
  return (
    <figure className={styles.polaroid}>
      {scene === "cat" ? <CatOnTop /> : scene === "photo" && article ? <HostagePhoto article={article} /> : <TiedPaper />}
      <figcaption>{CAPTIONS[scene]}</figcaption>
    </figure>
  );
}

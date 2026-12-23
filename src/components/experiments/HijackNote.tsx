import type { CSSProperties, ReactNode } from "react";
import type { Paper } from "@/lib/experiments/hijack-shared";
import styles from "./Hijack.module.css";

const FACES: CSSProperties[] = [
  { fontFamily: "var(--font-serif), Georgia, serif", fontWeight: 800 },
  { fontFamily: "var(--font-sans), Arial, sans-serif", fontWeight: 900 },
  { fontFamily: "Impact, 'Arial Narrow', sans-serif", fontWeight: 400 },
  { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, fontStyle: "italic" },
  { fontFamily: "'Courier New', Courier, monospace", fontWeight: 700 },
  { fontFamily: "'Times New Roman', Times, serif", fontWeight: 400 },
  { fontFamily: "'Arial Black', Arial, sans-serif", fontWeight: 900 },
];
const INKS = [
  ["#f6f0e2", "#1b1712"],
  ["#191512", "#f8f2e4"],
  ["#b3191f", "#ffffff"],
  ["#f2c230", "#1b1712"],
  ["#ffffff", "#1b1712"],
  ["#1c4f86", "#ffffff"],
  ["#f3b796", "#1b1712"],
  ["var(--accent)", "var(--on-accent)"],
];

/** The same numbers for the same text on the server and in the browser. */
function dice(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
}

/** Four corners cut by someone in a hurry. */
function snip(roll: () => number, max: number): string {
  const cut = () => `${(roll() * max).toFixed(1)}%`;
  const far = () => `${(100 - roll() * max).toFixed(1)}%`;
  return `polygon(${cut()} ${cut()}, ${far()} ${cut()}, ${far()} ${far()}, ${cut()} ${far()})`;
}

const plain = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The words of the edition's headlines that are worth cutting out whole, as they were printed. */
export function headlineWords(titles: string[]): Map<string, string> {
  return new Map(titles.flatMap((t) => t.match(/\p{L}{5,}/gu) ?? []).map((w) => [plain(w), w]));
}

/** A ransom text glued together from newspaper letters. Words that today's headlines have are cut out whole. */
export function CutOut({ text, words }: { text: string; words: Map<string, string> }) {
  let glued = 0;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className={styles.cutout} data-long={text.length > 34 || undefined}>
        {text.split(" ").map((word, w) => {
          const roll = dice(`${w}${word}${text.length}`);
          const [, before, core, after] = word.match(/^([^\p{L}]*)(.*?)([^\p{L}]*)$/u) ?? ["", "", word, ""];
          const whole = words.get(plain(core));
          const pieces = whole ? [...before, whole, ...after] : [...word];
          let ink = Math.floor(roll() * INKS.length);
          let face = Math.floor(roll() * FACES.length);
          return (
            <span key={w} className={styles.word}>
              {pieces.map((piece, i) => {
                const scrap = piece === whole && piece.length > 1;
                // Never the same as the letter before, or it would look typeset
                ink = (ink + 1 + Math.floor(roll() * (INKS.length - 1))) % INKS.length;
                face = (face + 1 + Math.floor(roll() * (FACES.length - 1))) % FACES.length;
                const [backgroundColor, color] = scrap ? INKS[0] : INKS[ink];
                return (
                  <span
                    key={i}
                    className={styles.scrap}
                    style={{
                      ...(scrap ? FACES[0] : FACES[face]),
                      backgroundColor,
                      color,
                      fontSize: `${(scrap ? 0.92 : 0.86 + roll() * 0.32).toFixed(2)}em`,
                      clipPath: snip(roll, scrap ? 5 : 11),
                      rotate: `${((roll() - 0.5) * (scrap ? 4 : 15)).toFixed(1)}deg`,
                      translate: `0 ${((roll() - 0.5) * 0.16).toFixed(2)}em`,
                      animationDelay: `${Math.min(glued++ * 32, 1300)}ms`,
                    }}
                  >
                    {scrap ? piece : roll() > 0.35 ? piece.toLocaleUpperCase("es") : piece}
                  </span>
                );
              })}
            </span>
          );
        })}
      </span>
    </>
  );
}

/** The sheet of paper under the lamp. */
export function RansomSheet({ paper, children }: { paper: Paper; children: ReactNode }) {
  return (
    <div className={styles.sheetShadow}>
      <span aria-hidden className={styles.tape} />
      <div className={styles.sheet} data-paper={paper}>
        {children}
      </div>
    </div>
  );
}

import type { CSSProperties, ReactNode } from "react";
import type { Scene } from "@/lib/experiments/hijack-shared";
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
function snip(roll: () => number): string {
  const cut = () => `${(roll() * 11).toFixed(1)}%`;
  const far = () => `${(100 - roll() * 11).toFixed(1)}%`;
  return `polygon(${cut()} ${cut()}, ${far()} ${cut()}, ${far()} ${far()}, ${cut()} ${far()})`;
}

/** A ransom text glued together from newspaper letters. */
export function CutOut({ text }: { text: string }) {
  let glued = 0;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className={styles.cutout} data-long={text.length > 34 || undefined}>
        {text.split(" ").map((word, w) => {
          const roll = dice(`${w}${word}${text.length}`);
          let ink = Math.floor(roll() * INKS.length);
          let face = Math.floor(roll() * FACES.length);
          return (
            <span key={w} className={styles.word}>
              {[...word].map((letter, i) => {
                // Never the same as the letter before, or it would look typeset
                ink = (ink + 1 + Math.floor(roll() * (INKS.length - 1))) % INKS.length;
                face = (face + 1 + Math.floor(roll() * (FACES.length - 1))) % FACES.length;
                const [backgroundColor, color] = INKS[ink];
                return (
                  <span
                    key={i}
                    className={styles.scrap}
                    style={{
                      ...FACES[face],
                      backgroundColor,
                      color,
                      fontSize: `${(0.86 + roll() * 0.32).toFixed(2)}em`,
                      clipPath: snip(roll),
                      rotate: `${((roll() - 0.5) * 15).toFixed(1)}deg`,
                      translate: `0 ${((roll() - 0.5) * 0.16).toFixed(2)}em`,
                      animationDelay: `${Math.min(glued++ * 32, 1300)}ms`,
                    }}
                  >
                    {roll() > 0.35 ? letter.toLocaleUpperCase("es") : letter}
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
export function RansomSheet({ scene, children }: { scene: Scene; children: ReactNode }) {
  return (
    <div className={styles.sheetShadow}>
      <span aria-hidden className={styles.tape} />
      <div className={styles.sheet} data-scene={scene}>
        {children}
      </div>
    </div>
  );
}

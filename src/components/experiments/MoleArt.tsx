import styles from "./mole.module.css";

export type MoleMood = "loose" | "caught" | "gone";

/** The mole on its mound. Drawn in the colours of the soil below, so the mound grows out of it. */
export function MoleArt({ mood, className }: { mood: MoleMood; className?: string }) {
  return (
    <svg viewBox="0 0 220 180" className={className} aria-hidden="true" focusable="false">
      <ellipse cx="110" cy="146" rx="62" ry="15" fill="#120b07" />
      {mood === "gone" ? (
        <g transform="translate(6 62) rotate(-9 110 70)">
          <Hat />
        </g>
      ) : (
        <g className={styles.peek}>
          <path d="M58 160V92c0-34 22-56 52-56s52 22 52 56v68Z" fill="#54433c" />
          <path d="M74 160v-44c0-22 14-34 36-34s36 12 36 34v44Z" fill="#6b574e" />
          <g stroke="#d9c3b2" strokeWidth="1.6" strokeLinecap="round" opacity=".75">
            <path d="M84 106 60 100M84 112l-25 2M136 106l24-6M136 112l25 2" />
          </g>
          <g className={styles.blink} fill="#f6ead6">
            <circle cx="92" cy="80" r="15" stroke="#1b120d" strokeWidth="4" />
            <circle cx="128" cy="80" r="15" stroke="#1b120d" strokeWidth="4" />
          </g>
          <path d="M107 78q3-4 6 0" fill="none" stroke="#1b120d" strokeWidth="4" />
          <circle cx="95" cy="82" r="3.6" fill="#1b120d" />
          <circle cx="125" cy="82" r="3.6" fill="#1b120d" />
          <path d="M94 104c0-9 7-13 16-13s16 4 16 13-7 13-16 13-16-4-16-13Z" fill="#f0a08e" />
          <path d="M101 100q3-3 6-2" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d={mood === "caught" ? "M101 128q9-8 18 0" : "M100 124q10 8 20 0"} stroke="#1b120d" strokeWidth="3" strokeLinecap="round" fill="none" />
          {mood === "loose" && <path d="M106 126h8v7h-8z" fill="#f6ead6" />}
          <Hat />
        </g>
      )}
      <path d="M0 180c22-4 34-26 52-32 12-5 20 5 34 6 16 2 34 2 50 0 12-2 20-11 32-6 18 6 30 28 52 32Z" fill="var(--soil)" />
      <g fill="#4b3525">
        <circle cx="46" cy="164" r="4" />
        <circle cx="176" cy="167" r="5" />
        <circle cx="150" cy="172" r="3" />
        <circle cx="78" cy="171" r="3" />
      </g>
      {mood === "loose" && (
        <g fill="#f0a08e" className={styles.peek}>
          <Paw x={58} />
          <Paw x={140} />
        </g>
      )}
      {mood === "caught" && (
        <g>
          <path d="M44 150V58" stroke="#8a6a4d" strokeWidth="4" strokeLinecap="round" />
          <path className={styles.flag} d="M44 56q16-9 30 0t28-2v28q-14 8-28 2t-30 2Z" transform="translate(-86 0) scale(-1 1) translate(-174 0)" fill="#f6ead6" />
          <g fill="#f0a08e">
            <Paw x={34} y={112} />
            <Paw x={140} />
          </g>
        </g>
      )}
    </svg>
  );
}

function Hat() {
  return (
    <g>
      <path d="M50 54c18 9 102 9 120 0 5 9-14 17-60 17S45 63 50 54Z" fill="#241a2b" />
      <path d="M72 56c-1-26 8-40 20-40 8 0 12 5 18 5s10-5 18-5c12 0 21 14 20 40-18 6-58 6-76 0Z" fill="#33263c" />
      <path d="M72 48c20 6 56 6 76 0v10c-20 6-56 6-76 0Z" fill="#c2412d" />
      <g transform="rotate(8 134 38)">
        <rect x="116" y="28" width="40" height="19" rx="1.5" fill="#f6ead6" />
        <text x="136" y="41" textAnchor="middle" fontSize="9" fontWeight="800" fill="#1b120d">PRENSA</text>
      </g>
    </g>
  );
}

function Paw({ x, y = 142 }: { x: number; y?: number }) {
  return (
    <path
      transform={`translate(${x} ${y})`}
      d="M0 8q0-8 5-8 3 0 4 4 1-5 5-5 3 0 4 5 2-4 5-3 4 1 3 9 0 9-13 9T0 8Z"
    />
  );
}

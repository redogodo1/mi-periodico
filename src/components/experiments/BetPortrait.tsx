type Mood = "smug" | "won" | "lost";

/** The writer, drawn in ink: visor, moustache and a cigar that has been out for years. Donkey ears when he loses. */
export function BetPortrait({ mood, className }: { mood: Mood; className?: string }) {
  const ink = { stroke: "currentColor", strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg viewBox={mood === "lost" ? "0 0 140 150" : "12 20 116 124"} className={className} aria-hidden="true" fill="none">
      {mood === "lost" && (
        <g {...ink} fill="var(--bg-subtle)">
          <path d="M42 50C22 36 15 16 22 4c15 4 29 20 33 40z" />
          <path d="M98 50c20-14 27-34 20-46-15 4-29 20-33 40z" />
          <path d="M42 36c-7-7-11-14-12-21M98 36c7-7 11-14 12-21" strokeWidth={2} />
        </g>
      )}
      {/* Shoulders, collar and bow tie */}
      <path d="M14 148c3-22 20-31 38-34l18 13 18-13c18 3 35 12 38 34z" fill="currentColor" />
      <path d="M52 113l18 15 18-15-4-9H56z" fill="var(--bg-surface)" {...ink} />
      <path d="M70 126l-13-7v14zM70 126l13-7v14z" fill="var(--accent)" {...ink} strokeWidth={2} />
      {/* Head */}
      <path d="M37 60c0-22 13-36 33-36s33 14 33 36c0 30-13 52-33 52S37 90 37 60z" fill="var(--bg-surface)" {...ink} />
      <path d="M36 66c-8-3-10 5-7 12 2 5 6 7 10 6M104 66c8-3 10 5 7 12-2 5-6 7-10 6" fill="var(--bg-surface)" {...ink} />
      {/* Visor */}
      <path d="M37 47c10-7 56-7 66 0l1 6H36z" fill="currentColor" />
      <path d="M35 52c18-7 52-7 70 0 8 4 13 9 14 14-30-9-68-9-98 0 1-5 6-10 14-14z" fill="var(--accent)" {...ink} />
      {/* Eyes */}
      {mood === "smug" && (
        <g {...ink}>
          <path d="M48 76h13M79 75h13" />
          <circle cx="56" cy="78.5" r="2.5" fill="currentColor" stroke="none" />
          <circle cx="87" cy="77.5" r="2.5" fill="currentColor" stroke="none" />
          <path d="M79 69c4-3 9-3 13-1" strokeWidth={2.4} />
        </g>
      )}
      {mood === "won" && <path d="M48 78c3-6 10-6 13 0M79 78c3-6 10-6 13 0" {...ink} />}
      {mood === "lost" && (
        <g {...ink}>
          <path d="M47 74l13-4M93 74l-13-4" strokeWidth={2.4} />
          <circle cx="55" cy="79" r="2.8" fill="currentColor" stroke="none" />
          <circle cx="85" cy="79" r="2.8" fill="currentColor" stroke="none" />
          <path d="M91 84c4 6 4 9 0 10-4-1-4-4 0-10z" fill="var(--accent)" strokeWidth={1.8} />
        </g>
      )}
      <path d="M70 76c-1 6-6 9-4 13 2 2 6 2 8 0" {...ink} strokeWidth={2.6} />
      {/* Mouth and moustache */}
      {mood === "won" && <path d="M57 97c4 10 22 10 26 0z" fill="currentColor" />}
      {mood === "lost" && <path d="M61 106c4-5 14-5 18 0" {...ink} />}
      <path
        d={mood === "lost"
          ? "M70 92c-7-3-17 0-24 13 10-2 19-3 24-8 5 5 14 6 24 8-7-13-17-16-24-13z"
          : "M70 92c-8-4-17 5-28-3 2 13 20 15 28 7 8 8 26 6 28-7-11 8-20-1-28 3z"}
        fill="currentColor"
      />
      {mood === "smug" && (
        <g {...ink} strokeWidth={2.4}>
          <path d="M78 102l25 6-1.500 6-25-6z" fill="var(--accent)" />
          <path d="M103 108l5 1-1.500 6-5-1z" fill="var(--bg-subtle)" />
        </g>
      )}
    </svg>
  );
}

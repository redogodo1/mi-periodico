import type { ReactNode } from "react";

/** The mutineers, drawn in two inks so they follow the theme: `INK` for the line and `PAPER` for the fill. */
const INK = "var(--text-primary)";
const PAPER = "var(--bg-surface)";
const ACCENT = "var(--accent)";

export type Pose = "riot" | "deal" | "fired" | "grudge";

type Hair = "bun" | "bald" | "curly" | "cap" | "beret" | "bob" | "quiff" | "visor" | "phones" | "long";
interface Look {
  hair: Hair;
  glasses?: boolean;
  moustache?: boolean;
  beard?: boolean;
  outfit: "ink" | "stripes" | "tie" | "paper";
}

/** One look per person, so a face is recognisable when it comes back. */
const LOOKS: Record<string, Look> = {
  zocalo: { hair: "bald", glasses: true, moustache: true, outfit: "tie" },
  continuara: { hair: "phones", outfit: "stripes" },
  rebase: { hair: "long", beard: true, glasses: true, outfit: "ink" },
  bateria: { hair: "bob", outfit: "paper" },
  orbita: { hair: "quiff", moustache: true, outfit: "tie" },
  plusvalia: { hair: "bun", glasses: true, outfit: "ink" },
  remate: { hair: "bun", outfit: "stripes" },
  spoiler: { hair: "beret", moustache: true, outfit: "stripes" },
  miniatura: { hair: "curly", outfit: "paper" },
  adjunto: { hair: "visor", glasses: true, outfit: "tie" },
  escano: { hair: "quiff", glasses: true, outfit: "tie" },
  sinmesa: { hair: "bob", glasses: true, outfit: "paper" },
  huelga: { hair: "curly", outfit: "ink" },
  galerada: { hair: "visor", moustache: true, outfit: "paper" },
  hemeroteca: { hair: "bun", glasses: true, outfit: "stripes" },
  cierre: { hair: "cap", beard: true, outfit: "ink" },
  recorte: { hair: "long", outfit: "paper" },
  faldon: { hair: "bald", moustache: true, outfit: "tie" },
};
const NOBODY: Look = { hair: "cap", outfit: "ink" };

const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** Behind the head, for the hair that falls. */
function HairBack({ hair }: { hair: Hair }) {
  if (hair === "bob") return <path d="M33 66c0-30 54-30 54 0l4 34H29z" fill={INK} />;
  if (hair === "long") return <path d="M34 62c0-28 52-28 52 0l8 62H26z" fill={INK} />;
  if (hair === "curly")
    return (
      <g fill={INK}>
        {[[36, 58], [33, 74], [42, 44], [58, 37], [74, 42], [85, 56], [88, 73]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="13" />
        ))}
      </g>
    );
  return null;
}

function HairFront({ hair }: { hair: Hair }) {
  switch (hair) {
    case "bun":
      return (
        <>
          <circle cx="60" cy="32" r="12" fill={INK} />
          <path d="M37 68c-2-34 48-34 46 0-6-14-14-18-23-18s-17 4-23 18z" fill={INK} />
        </>
      );
    case "bald":
      return <path d="M37 72c-4-4-4-10-1-14M83 72c4-4 4-10 1-14M52 42c4-5 10-6 15-3" fill="none" {...line} />;
    case "cap":
      return <path d="M34 56c0-24 50-26 54-4l12 6c-20-3-46-4-66-2z" fill={ACCENT} {...line} />;
    case "beret":
      return (
        <>
          <path d="M31 54c-4-20 22-28 44-20 18 6 14 20 6 21-16-5-32-5-50-1z" fill={ACCENT} {...line} />
          <path d="M60 32l3-8" {...line} />
        </>
      );
    case "bob":
    case "long":
      return <path d="M37 70c-2-32 48-32 46 0-5-10-9-15-13-17-8 7-22 7-33 17z" fill={INK} />;
    case "quiff":
      return <path d="M37 64c-6-26 16-36 44-30 8 2 8 12 1 14 3 5 3 10 1 16-4-10-10-13-20-13s-20 2-26 13z" fill={INK} />;
    case "visor":
      return (
        <>
          <path d="M38 56c2-24 42-24 44 0" fill="none" {...line} />
          <path d="M33 60c14-9 40-9 54 0l4 7c-18-6-44-6-62 0z" fill={ACCENT} {...line} />
        </>
      );
    case "phones":
      return (
        <>
          <path d="M38 62c0-28 44-28 44 0-10-12-34-12-44 0z" fill={INK} />
          <path d="M33 74c-6-52 60-52 54 0" fill="none" {...line} strokeWidth="5" />
          <rect x="28" y="66" width="11" height="20" rx="5" fill={ACCENT} {...line} />
          <rect x="81" y="66" width="11" height="20" rx="5" fill={ACCENT} {...line} />
        </>
      );
    case "curly":
      return <path d="M38 62c6-14 38-16 44 0-6-5-12-6-22-6s-16 1-22 6z" fill={INK} />;
  }
}

function Face({ look, pose }: { look: Look; pose: Pose }) {
  const cross = pose === "riot" || pose === "grudge";
  return (
    <>
      <path d="M38 62c0-24 44-24 44 0v14c0 32-44 32-44 0z" fill={PAPER} {...line} />
      {look.beard && <path d="M38 74c4 6 8 8 12 8h20c4 0 8-2 12-8 2 36-46 36-44 0z" fill={INK} />}
      <g fill="none" {...line} strokeWidth="2.6">
        {cross ? <path d="M45 62l10 5M75 62l-10 5" /> : pose === "fired" ? <path d="M45 66l9-4M75 66l-9-4" /> : <path d="M46 63c2-3 6-3 8 0M66 63c2-3 6-3 8 0" />}
      </g>
      <circle cx="51" cy="71" r="2.6" fill={INK} />
      <circle cx="69" cy="71" r="2.6" fill={INK} />
      {look.glasses && (
        <g fill="none" {...line} strokeWidth="2.2">
          <circle cx="51" cy="71" r="7.5" />
          <circle cx="69" cy="71" r="7.5" />
          <path d="M58.5 70h3" />
        </g>
      )}
      <path d="M60 73l-3 8h5" fill="none" {...line} strokeWidth="2.2" />
      {look.moustache && <path d="M47 87c4-6 10-5 13-2 3-3 9-4 13 2-5 1-9 1-13-1-4 2-8 2-13 1z" fill={INK} />}
      {pose === "riot" ? (
        <ellipse cx="60" cy="91" rx="6.5" ry="5.5" fill={look.beard ? PAPER : INK} />
      ) : (
        <path
          d={pose === "deal" ? "M52 89c4 6 12 6 16 0" : pose === "grudge" ? "M53 91h14" : "M53 93c4-5 10-5 14 0"}
          fill="none"
          {...line}
          stroke={look.beard ? PAPER : INK}
          strokeWidth="2.6"
        />
      )}
    </>
  );
}

const BODY = "M16 200c0-56 10-82 34-86h20c24 4 34 30 34 86z";

/** A bust in a 120 x 200 box. `arm` is drawn over the body: a placard, a box, nothing. */
function Figure({ id, pose, children }: { id: string; pose: Pose; children?: ReactNode }) {
  const look = Object.hasOwn(LOOKS, id) ? LOOKS[id] : NOBODY;
  return (
    <>
      <HairBack hair={look.hair} />
      <path d="M51 98h18v22H51z" fill={PAPER} {...line} />
      <path d={BODY} fill={look.outfit === "ink" ? INK : PAPER} {...line} />
      {look.outfit === "stripes" && <path d="M27 136h66M21 154h78M18 172h84M16 190h88" {...line} stroke={ACCENT} strokeWidth="7" />}
      {look.outfit === "tie" && (
        <>
          <path d="M48 114l12 16 12-16" fill="none" {...line} />
          <path d="M56 128h8l5 42-9 10-9-10z" fill={ACCENT} {...line} strokeWidth="2" />
        </>
      )}
      <Face look={look} pose={pose} />
      <HairFront hair={look.hair} />
      {children}
    </>
  );
}

/** A head and shoulders, next to a signature. */
export function Portrait({ id, pose = "riot", className }: { id: string; pose?: Pose; className?: string }) {
  return (
    <svg viewBox="14 18 92 112" className={className} aria-hidden="true">
      <Figure id={id} pose={pose} />
    </svg>
  );
}

function Placard({ text, tilt }: { text: string; tilt: number }) {
  return (
    <g transform={`rotate(${tilt} 104 110)`}>
      <path d="M104 150V4" {...line} strokeWidth="6" />
      <rect x="50" y="-46" width="108" height="50" fill={PAPER} {...line} />
      <text x="104" y="-13" textAnchor="middle" textLength="92" lengthAdjust="spacingAndGlyphs" fontWeight="900" fontSize="24" fill={INK}>
        {text}
      </text>
      <path d="M92 150c4-10 20-10 23 0l-2 14c-7 5-15 5-20 0z" fill={PAPER} {...line} />
    </g>
  );
}

function MovingBox({ plant }: { plant: boolean }) {
  return (
    <g {...line}>
      {plant ? (
        <path d="M44 142c-14-14-10-28-4-30 6 6 8 16 8 30M50 142c-2-22 6-32 14-34 4 12-2 24-8 34" fill={ACCENT} />
      ) : (
        <path d="M34 142l6-34h30l-4 34zM78 142l12-30" fill={PAPER} />
      )}
      <path d="M14 142h92v58H14z" fill={PAPER} />
      <path d="M14 142l-10 12M106 142l10 12M46 166h28" fill="none" />
    </g>
  );
}

const SLOGANS = ["BASTA YA", "MÁS CAFÉ", "¡ORDEN!", "DE AQUÍ NO", "FIRMES", "¿Y LO MÍO?"];

/** Everyone who signed, behind a barricade of unsold newspapers, shaking hands or leaving with a box. */
export function MutinyCrowd({ people, pose, turn = 0, className, bobClass }: { people: string[]; pose: Pose; turn?: number; className?: string; bobClass?: string }) {
  const riot = pose === "riot";
  return (
    <svg viewBox={riot ? "0 0 478 286" : "0 56 440 230"} className={className} aria-hidden="true">
      {people.slice(0, 3).map((id, i) => (
        <g key={id} transform={`translate(${[14, 158, 300][i]} ${[86, riot ? 70 : 88, 90][i]})`}>
          <g className={bobClass} style={{ animationDelay: `${i * -0.37}s` }}>
            <Figure id={id} pose={pose}>
              {riot && <Placard text={SLOGANS[(turn + i) % SLOGANS.length]} tilt={[-7, 4, 6][i]} />}
              {pose === "fired" && <MovingBox plant={i !== 1} />}
            </Figure>
          </g>
        </g>
      ))}
      {riot && (
        <g {...line}>
          {[
            [-6, 262, 118], [108, 266, 126], [230, 261, 110], [336, 265, 144],
            [30, 240, 108], [142, 243, 104], [250, 239, 124],
          ].map(([x, y, w]) => (
            <g key={x}>
              <rect x={x} y={y} width={w} height="24" rx="3" fill={PAPER} />
              <path d={`M${x + 8} ${y + 8}h${w - 34}M${x + 8} ${y + 16}h${w - 52}`} strokeWidth="1.5" />
              <path d={`M${x + w - 16} ${y}v24`} stroke={ACCENT} strokeWidth="5" strokeLinecap="butt" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

export function EmptyChair({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden="true">
      <g fill={PAPER} {...line}>
        <path d="M30 8h40l4 44H26z" />
        <path d="M22 60h56l4 12H18z" />
        <path d="M50 72v20M22 104l28-12 28 12" fill="none" />
        <circle cx="21" cy="106" r="4" />
        <circle cx="79" cy="106" r="4" />
        <path d="M38 20h24M36 30h28" fill="none" stroke={ACCENT} />
      </g>
    </svg>
  );
}

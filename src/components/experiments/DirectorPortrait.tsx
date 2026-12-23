"use client";

import { useId, type ReactNode } from "react";
import css from "./director.module.css";

type Sitter =
  | "evaristo" | "hermelinda" | "fermin" | "casilda" | "baltasar"
  | "praxedes" | "teodora" | "maximo" | "ildefonsa" | "nicanor" | "ficus";

const INK = "#1f1812";
const PAPER = "#f3e7cf";
const line = { fill: "none", stroke: INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const solid = { fill: INK } as const;

/** The colour of the wall behind each one. Their election poster is printed on it too. */
export const WALL: Record<Sitter, string> = {
  evaristo: "#cbb07a", hermelinda: "#d98a7e", fermin: "#8fa3c4", casilda: "#e6b84c", baltasar: "#e08f63",
  praxedes: "#9dbb7f", teodora: "#9cc0c6", maximo: "#b89ac9", ildefonsa: "#86b8ab", nicanor: "#b9c4e4", ficus: "#d9cfb4",
};

const Eyes = ({ y = 112, gap = 17, r = 3.6 }: { y?: number; gap?: number; r?: number }) => (
  <g className={css.eyes} style={{ transformOrigin: `100px ${y}px` }}>
    <circle cx={100 - gap} cy={y} r={r} {...solid} />
    <circle cx={100 + gap} cy={y} r={r} {...solid} />
  </g>
);

const Shoulders = ({ fill, d = "M18 240 C22 196 58 184 84 178 L116 178 C142 184 178 196 182 240 Z" }: { fill: string; d?: string }) => (
  <path d={d} fill={fill} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
);

const Neck = ({ skin }: { skin: string }) => <path d="M84 146 V182 Q100 196 116 182 V146 Z" fill={skin} stroke={INK} strokeWidth={3} />;

/** Each one: the head outline, which also carries the engraved shadow, and what goes behind and in front of it. */
const SITTERS: Record<Exclude<Sitter, "ficus">, { skin: string; head: string; back?: ReactNode; front: ReactNode }> = {
  evaristo: {
    skin: "#ecd0ad",
    head: "M68 84 C64 120 68 150 84 168 Q100 180 116 168 C132 150 136 120 132 84 Z",
    back: <><Neck skin="#ecd0ad" /><Shoulders fill="#4b4a45" /><path d="M84 180 L100 206 L116 180 L124 190 L108 240 H92 L76 190 Z" fill={PAPER} stroke={INK} strokeWidth={2.5} /><path d="M95 200 h10 l4 40 h-18 z" fill="#8a2f2a" stroke={INK} strokeWidth={2} /></>,
    front: <>
      <path d="M42 82 Q100 62 158 82 Q160 92 150 92 Q100 78 50 92 Q40 92 42 82 Z" fill="#3b3631" stroke={INK} strokeWidth={3} />
      <path d="M64 76 C62 42 76 30 88 36 Q100 42 112 36 C124 30 138 42 136 76 Q100 66 64 76 Z" fill="#4a443d" stroke={INK} strokeWidth={3} />
      <path d="M64 75 Q100 64 136 75 L136 64 Q100 54 64 64 Z" fill="#8a2f2a" />
      <path d="M72 101 q10 -8 20 -2 M108 99 q10 -6 20 2" {...line} strokeWidth={5} stroke="#8d8579" />
      <Eyes y={113} gap={18} />
      <circle cx="82" cy="113" r="12" {...line} strokeWidth={2.5} /><circle cx="118" cy="113" r="12" {...line} strokeWidth={2.5} /><path d="M94 112 q6 -4 12 0" {...line} strokeWidth={2.5} />
      <path d="M100 116 q-8 16 -4 20 q4 4 9 1" {...line} strokeWidth={2.5} />
      <path d="M100 141 C88 132 70 140 62 156 C78 156 92 156 100 148 C108 156 122 156 138 156 C130 140 112 132 100 141 Z" fill="#a49b8d" stroke={INK} strokeWidth={2.5} />
      <g transform="rotate(-24 142 104)"><rect x="124" y="100" width="42" height="7" fill="#e0b13f" stroke={INK} strokeWidth={2} /><path d="M166 100 l9 3.5 l-9 3.5 z" fill={PAPER} stroke={INK} strokeWidth={2} /></g>
    </>,
  },
  hermelinda: {
    skin: "#f0d2b6",
    head: "M66 88 C64 128 76 162 100 172 C124 162 136 128 134 88 Z",
    back: <><path d="M52 90 C48 40 152 40 148 90 L152 158 Q140 166 128 158 L72 158 Q60 166 48 158 Z" {...solid} /><Neck skin="#f0d2b6" /><Shoulders fill={PAPER} /><path d="M18 240 C22 196 58 184 78 180 L92 240 Z M182 240 C178 196 142 184 122 180 L108 240 Z" fill="#7b2530" stroke={INK} strokeWidth={3} /></>,
    front: <>
      <path d="M58 98 C54 48 146 48 142 98 Q120 88 100 88 Q80 88 58 98 Z" {...solid} />
      <path d="M48 84 Q100 58 152 84 Q156 100 146 102 Q100 80 54 102 Q44 100 48 84 Z" fill="#2f7d55" fillOpacity={0.9} stroke={INK} strokeWidth={3} />
      <path d="M74 116 q9 -7 19 0 M107 116 q9 -7 19 0" {...line} strokeWidth={3.5} />
      <g className={css.eyes} style={{ transformOrigin: "100px 118px" }}><path d="M78 116 a6 6 0 0 0 11 0 z M111 116 a6 6 0 0 0 11 0 z" {...solid} /></g>
      <path d="M72 106 l18 -4 M128 106 l-18 -4" {...line} />
      <path d="M100 118 l-4 18 h8" {...line} strokeWidth={2.5} />
      <path d="M87 149 q7 -5 13 -1 q6 -4 13 1 q-13 10 -26 0 Z" fill="#a32632" stroke={INK} strokeWidth={2} />
      <circle cx="120" cy="140" r="2" {...solid} />
      <g fill={PAPER} stroke={INK} strokeWidth={2}><rect x="50" y="140" width="13" height="13" transform="rotate(12 56 146)" /><rect x="137" y="140" width="13" height="13" transform="rotate(-12 143 146)" /></g>
      <circle cx="56.5" cy="146.5" r="1.8" {...solid} /><circle cx="143.5" cy="146.5" r="1.8" {...solid} />
      <path d="M100 194 L78 183 V206 Z M100 194 L122 183 V206 Z" {...solid} /><circle cx="100" cy="194" r="5" fill="#a32632" />
      <g transform="rotate(14 158 206)"><rect x="142" y="184" width="32" height="44" rx="3" fill={PAPER} stroke={INK} strokeWidth={2.5} /><path d="M158 196 c-9 -7 -12 4 0 14 c12 -10 9 -21 0 -14" fill="#a32632" /></g>
    </>,
  },
  fermin: {
    skin: "#dfe0dc",
    head: "M72 86 C68 126 76 156 88 170 Q100 180 112 170 C124 156 132 126 128 86 Z",
    back: <><rect width="200" height="240" fill="#26344f" /><circle cx="152" cy="46" r="22" fill="#f3e2a4" /><circle cx="161" cy="40" r="19" fill="#26344f" /><g fill="#f3e2a4"><circle cx="32" cy="40" r="2.4" /><circle cx="54" cy="22" r="1.6" /><circle cx="24" cy="92" r="1.8" /><circle cx="176" cy="96" r="2.2" /><circle cx="112" cy="18" r="1.6" /><circle cx="168" cy="140" r="1.5" /></g><Neck skin="#dfe0dc" /><Shoulders fill="#5a6a86" /></>,
    front: <>
      <path d="M66 92 C60 38 140 38 134 92 Q100 80 66 92 Z" fill="#8c3b36" stroke={INK} strokeWidth={3} />
      <path d="M62 94 Q100 76 138 94 L137 80 Q100 62 63 80 Z" fill="#a9524a" stroke={INK} strokeWidth={3} />
      <circle cx="100" cy="42" r="9" fill={PAPER} stroke={INK} strokeWidth={2.5} />
      <circle cx="83" cy="112" r="13" fill="#fff" stroke={INK} strokeWidth={2.5} /><circle cx="117" cy="112" r="13" fill="#fff" stroke={INK} strokeWidth={2.5} />
      <Eyes y={109} gap={17} r={5.5} />
      <path d="M72 130 q11 6 21 0 M107 130 q11 6 21 0 M75 135 q8 4 15 0 M110 135 q8 4 15 0" {...line} strokeWidth={1.8} />
      <path d="M100 118 q6 14 0 18 h-4" {...line} strokeWidth={2.5} />
      <path d="M91 154 q9 5 18 0" {...line} />
      <path d="M64 178 Q100 206 136 178 L142 196 Q100 224 58 196 Z" fill="#d8a63c" stroke={INK} strokeWidth={3} />
      <path d="M118 206 l16 34 h-20 l-8 -30 z" fill="#d8a63c" stroke={INK} strokeWidth={3} />
      <g className={css.glow}><circle cx="40" cy="206" r="28" fill="#f7d774" opacity="0.45" /></g>
      <path d="M30 192 h20 l5 32 h-30 z" fill="#f7e7a1" stroke={INK} strokeWidth={3} /><path d="M32 192 q8 -18 16 0 M25 224 h30" {...line} /><path d="M40 218 q-6 -8 0 -16 q6 8 0 16" fill="#d2692f" />
    </>,
  },
  casilda: {
    skin: "#d9a57e",
    head: "M66 92 C64 134 76 164 100 172 C124 164 136 134 134 92 Z",
    back: <><path d="M58 96 Q30 150 24 200 Q48 190 66 168 Z M142 96 Q172 140 186 178 Q158 180 134 168 Z" fill={PAPER} stroke={INK} strokeWidth={3} /><Neck skin="#d9a57e" /><Shoulders fill="#2c2623" /><path d="M84 180 L100 214 L116 180 L134 188 L116 240 H84 L66 188 Z" fill="#453c37" stroke={INK} strokeWidth={2.5} /></>,
    front: <>
      <ellipse className={css.glow} cx="100" cy="22" rx="38" ry="9" fill="none" stroke="#fff4c4" strokeWidth={5} /><ellipse cx="100" cy="22" rx="38" ry="9" {...line} strokeWidth={1.5} />
      <path d="M54 104 C46 30 154 30 146 104 L136 108 Q134 86 100 84 Q66 86 64 108 Z" fill="#b2372f" stroke={INK} strokeWidth={3} />
      <path d="M97 48 h6 v36 h-6 z" fill={PAPER} />
      <path d="M60 70 Q100 54 140 70 L138 86 Q120 82 106 86 Q100 80 94 86 Q80 82 62 86 Z" fill="#7a5a34" stroke={INK} strokeWidth={3} /><path d="M68 71 q12 -5 24 -4 l-3 13 q-10 -2 -19 1 z M132 71 q-12 -5 -24 -4 l3 13 q10 -2 19 1 z" fill="#cfe5e8" stroke={INK} strokeWidth={2} />
      <path d="M73 104 q10 -8 19 -1 M108 103 q9 -7 19 1" {...line} strokeWidth={3.5} />
      <Eyes y={114} />
      <path d="M100 116 q-7 14 0 18 q6 1 8 -2" {...line} strokeWidth={2.5} />
      <path d="M80 142 Q100 150 120 142 Q116 164 100 164 Q84 164 80 142 Z" fill={PAPER} stroke={INK} strokeWidth={2.5} /><path d="M82 149 Q100 156 118 149" {...line} strokeWidth={1.5} />
      <path d="M66 108 Q66 158 92 172 M134 108 Q134 158 108 172" {...line} strokeWidth={2.5} />
      <path d="M100 200 l9 5 v11 l-9 5 l-9 -5 v-11 z" fill="#c9c3b6" stroke={INK} strokeWidth={2.5} /><circle cx="100" cy="210.5" r="4" {...solid} />
    </>,
  },
  baltasar: {
    skin: "#e2a988",
    head: "M58 90 C54 140 70 170 100 174 C130 170 146 140 142 90 Z",
    back: <><Neck skin="#e2a988" /><Shoulders fill={PAPER} d="M6 240 C10 196 46 184 78 178 L122 178 C154 184 190 196 194 240 Z" /><path d="M100 200 V240" {...line} strokeWidth={2} /><g {...solid}><circle cx="84" cy="214" r="4" /><circle cx="116" cy="214" r="4" /><circle cx="84" cy="232" r="4" /><circle cx="116" cy="232" r="4" /></g></>,
    front: <>
      <path d="M56 130 C50 190 80 212 100 212 C120 212 150 190 144 130 Q130 146 118 140 Q100 132 82 140 Q70 146 56 130 Z" fill="#a5441f" stroke={INK} strokeWidth={3} />
      <path d="M72 160 q4 22 14 32 M100 168 v32 M128 160 q-4 22 -14 32 M86 164 q2 18 8 28 M114 164 q-2 18 -8 28" {...line} strokeWidth={1.8} />
      <path d="M100 138 C88 130 74 136 68 146 Q86 154 100 146 Q114 154 132 146 C126 136 112 130 100 138 Z" fill="#c15a2b" stroke={INK} strokeWidth={2.5} />
      <path d="M88 154 Q100 164 112 154 Z" fill="#5c1a14" stroke={INK} strokeWidth={2} />
      <path d="M56 92 Q100 74 144 92 L146 74 Q100 54 54 74 Z" fill="#2d5d8c" stroke={INK} strokeWidth={3} /><path d="M56 78 Q58 48 100 48 Q142 48 144 78 Q100 60 56 78 Z" fill="#2d5d8c" stroke={INK} strokeWidth={3} />
      <g fill={PAPER}><circle cx="76" cy="66" r="3.5" /><circle cx="100" cy="58" r="3.5" /><circle cx="124" cy="66" r="3.5" /><circle cx="88" cy="75" r="3" /><circle cx="112" cy="75" r="3" /></g>
      <path d="M144 80 q18 -4 22 10 q-12 2 -20 -4" fill="#2d5d8c" stroke={INK} strokeWidth={3} />
      <path d="M70 102 q10 -9 20 -2 M110 100 q10 -7 20 2" {...line} strokeWidth={5} stroke="#a5441f" />
      <Eyes y={112} gap={19} />
      <path d="M92 124 q8 10 16 0" fill="#d48a68" stroke={INK} strokeWidth={2.5} />
      <circle cx="70" cy="126" r="6" fill="#d0633f" opacity="0.55" /><circle cx="130" cy="126" r="6" fill="#d0633f" opacity="0.55" />
      <g transform="rotate(18 166 190)"><rect x="162" y="178" width="8" height="62" fill="#b98a4e" stroke={INK} strokeWidth={2.5} /><ellipse cx="166" cy="164" rx="13" ry="18" fill="#cfa063" stroke={INK} strokeWidth={2.5} /></g>
    </>,
  },
  praxedes: {
    skin: "#a8714e",
    head: "M64 92 C62 134 76 166 100 174 C124 166 138 134 136 92 Z",
    back: <><path d="M48 104 C30 60 60 30 100 34 C140 30 170 60 152 104 Q160 122 144 128 L56 128 Q40 122 48 104 Z" {...solid} /><Neck skin="#a8714e" /><Shoulders fill="#f0c53d" /><path d="M84 180 L100 204 L116 180" fill={INK} stroke={INK} strokeWidth={6} /><path d="M46 194 L50 240 M154 194 L150 240" {...line} strokeWidth={8} /></>,
    front: <>
      <path d="M60 96 Q100 74 140 96 L140 82 Q100 60 60 82 Z" fill="#c4392f" stroke={INK} strokeWidth={3} /><path d="M61 89 Q100 67 139 89" {...line} stroke={PAPER} />
      <path d="M72 108 l20 -2 M128 108 l-20 -2" {...line} strokeWidth={5} />
      <Eyes y={118} />
      <path d="M100 118 q-9 16 0 20 q7 0 8 -4" {...line} strokeWidth={2.5} />
      <path d="M84 154 q14 -5 24 0 q-10 9 -24 0" fill="#6d2f28" stroke={INK} strokeWidth={2} />
      <g><circle cx="116" cy="158" r="10" fill="#d8dde0" stroke={INK} strokeWidth={2.5} /><rect x="100" y="150" width="16" height="8" fill="#d8dde0" stroke={INK} strokeWidth={2.5} /><circle cx="116" cy="158" r="3" {...solid} /></g>
      <path d="M124 164 Q134 190 116 204 Q92 216 78 188" {...line} strokeWidth={2} stroke="#c4392f" />
      <g className={css.card}><rect x="20" y="120" width="30" height="42" rx="3" fill="#f6d02f" stroke={INK} strokeWidth={3} /><path d="M24 172 q-6 -14 4 -18 l22 0 q8 6 2 16 l-6 40 h-24 z" fill="#a8714e" stroke={INK} strokeWidth={3} /><path d="M32 154 v12 M40 154 v12" {...line} strokeWidth={2} /></g>
    </>,
  },
  teodora: {
    skin: "#e9cdb4",
    head: "M68 90 C64 130 76 164 100 174 C124 164 136 130 132 90 Z",
    back: <><path d="M200 26 L0 78 V6 Z" fill="#fff3bf" opacity="0.75" className={css.beam} /><path d="M0 214 q25 -14 50 0 t50 0 t50 0 t50 0 V240 H0 Z" fill="#4d7f8c" /><path d="M42 108 C38 44 162 44 158 108 L164 200 H36 Z" fill="#e2b32f" stroke={INK} strokeWidth={3} /><Neck skin="#e9cdb4" /><Shoulders fill="#e2b32f" /></>,
    front: <>
      <path d="M62 128 C54 60 88 56 100 72 C112 56 146 60 138 128 Q134 100 100 80 Q66 100 62 128 Z" fill="#c9cdca" stroke={INK} strokeWidth={3} />
      <path d="M100 74 Q84 84 72 104 M100 74 Q116 84 128 104 M100 74 Q78 78 66 98 M100 74 Q122 78 134 98" {...line} strokeWidth={1.5} />
      <path d="M136 120 q14 26 4 50 q10 18 0 36 q-8 6 -12 -2 q6 -16 0 -32 q8 -24 0 -44" fill="#c9cdca" stroke={INK} strokeWidth={2.5} /><path d="M132 172 h12 M130 196 h14 M134 148 h12" {...line} strokeWidth={2} />
      <path d="M76 116 q8 5 17 0 M107 116 q8 5 17 0" {...line} strokeWidth={3.5} />
      <path d="M76 106 h16 M108 106 h16" {...line} strokeWidth={2.5} stroke="#7d807b" />
      <path d="M70 120 l-5 3 M71 124 l-4 5 M130 120 l5 3 M129 124 l4 5" {...line} strokeWidth={1.5} />
      <path d="M100 114 l-5 22 h8" {...line} strokeWidth={2.5} />
      <path d="M90 154 h20" {...line} />
      <path d="M72 176 Q100 160 128 176 L132 200 Q100 212 68 200 Z" fill="#35506b" stroke={INK} strokeWidth={3} /><path d="M80 176 v24 M90 172 v32 M100 171 v34 M110 172 v32 M120 176 v24" {...line} strokeWidth={1.5} stroke="#cbd6df" />
    </>,
  },
  maximo: {
    skin: "#f1d3bb",
    head: "M70 86 C66 126 78 164 100 176 C122 164 134 126 130 86 Z",
    back: <><path d="M0 0 H34 Q24 120 34 240 H0 Z M200 0 H166 Q176 120 166 240 H200 Z" fill="#8c2438" stroke={INK} strokeWidth={3} /><path d="M12 0 Q8 120 14 240 M24 0 Q16 120 22 240 M188 0 Q192 120 186 240 M176 0 Q184 120 178 240" {...line} strokeWidth={1.5} /><Neck skin="#f1d3bb" /><Shoulders fill="#241f2b" /><path d="M84 182 L100 240 L116 182 Z" fill={PAPER} stroke={INK} strokeWidth={2.5} /></>,
    front: <>
      <path d="M48 82 Q100 66 152 82 Q158 74 148 72 Q100 60 52 72 Q42 74 48 82 Z" fill="#241f2b" stroke={INK} strokeWidth={3} />
      <path d="M66 74 C64 32 136 32 134 74 Q100 64 66 74 Z" fill="#241f2b" stroke={INK} strokeWidth={3} /><path d="M66 72 Q100 62 134 72 L134 64 Q100 54 66 64 Z" fill="#b9892e" />
      <g className={css.dove}><path d="M92 38 q-4 -20 14 -22 q14 -2 20 8 q14 -8 22 -4 q-6 16 -26 20 q-14 4 -30 -2 Z" fill="#fff" stroke={INK} strokeWidth={2.5} /><circle cx="101" cy="24" r="1.8" {...solid} /><path d="M94 26 l-8 2 l8 3 z" fill="#d8862c" stroke={INK} strokeWidth={1.5} /><path d="M112 24 q10 4 18 -2" {...line} strokeWidth={2} /></g>
      <path d="M73 100 q9 -14 19 -4 M108 96 q9 -10 19 4" {...line} strokeWidth={4} />
      <Eyes y={112} />
      <circle cx="117" cy="112" r="12" {...line} strokeWidth={3} stroke="#b9892e" /><path d="M128 117 q8 30 -2 62" {...line} strokeWidth={1.8} stroke="#b9892e" />
      <path d="M100 114 q-8 16 -2 20 h7" {...line} strokeWidth={2.5} />
      <path d="M100 144 Q86 150 74 144 Q62 138 62 128 M100 144 Q114 150 126 144 Q138 138 138 128" {...line} strokeWidth={5} /><circle cx="64" cy="126" r="4" {...line} strokeWidth={3} /><circle cx="136" cy="126" r="4" {...line} strokeWidth={3} />
      <path d="M90 156 q10 8 20 0" {...line} strokeWidth={2.5} />
      <path d="M100 192 L74 180 V206 Z M100 192 L126 180 V206 Z" fill="#b9892e" stroke={INK} strokeWidth={2.5} /><circle cx="100" cy="193" r="5" fill="#8c2438" stroke={INK} strokeWidth={2} />
    </>,
  },
  ildefonsa: {
    skin: "#eec4a0",
    head: "M64 92 C62 134 78 166 100 174 C122 166 138 134 136 92 Z",
    back: <><path d="M84 52 C70 20 132 14 122 50 Z" fill="#6b3f22" stroke={INK} strokeWidth={3} /><path d="M86 40 q14 -14 30 2 M90 48 q12 -12 26 0" {...line} strokeWidth={1.8} /><g transform="rotate(38 126 30)"><rect x="120" y="4" width="11" height="22" rx="4" fill="#d1492f" stroke={INK} strokeWidth={2.5} /><rect x="123" y="26" width="5" height="26" fill="#c9cdd0" stroke={INK} strokeWidth={2} /></g><Neck skin="#eec4a0" /><Shoulders fill="#d9d3c4" /><path d="M58 188 L70 240 H130 L142 188 L128 184 L120 214 H80 L72 184 Z" fill="#33567c" stroke={INK} strokeWidth={3} /><circle cx="78" cy="214" r="4" fill="#d8a63c" stroke={INK} strokeWidth={2} /><circle cx="122" cy="214" r="4" fill="#d8a63c" stroke={INK} strokeWidth={2} /></>,
    front: <>
      <path d="M60 112 C50 52 84 44 100 46 C116 44 150 52 140 112 Q136 92 124 82 Q100 88 76 82 Q64 92 60 112 Z" fill="#6b3f22" stroke={INK} strokeWidth={3} />
      <path d="M56 78 Q100 58 144 78" {...line} strokeWidth={9} /><circle cx="82" cy="70" r="15" fill="#a9c9c4" stroke={INK} strokeWidth={5} /><circle cx="118" cy="70" r="15" fill="#a9c9c4" stroke={INK} strokeWidth={5} /><path d="M76 66 l7 -6 M112 66 l7 -6" {...line} stroke="#fff" strokeWidth={2.5} />
      <path d="M74 102 q8 -6 18 0 M108 100 q9 -8 18 -2" {...line} strokeWidth={3.5} />
      <Eyes y={113} r={4.2} />
      <g {...solid}><circle cx="76" cy="128" r="1.5" /><circle cx="83" cy="132" r="1.5" /><circle cx="71" cy="134" r="1.5" /><circle cx="124" cy="128" r="1.5" /><circle cx="117" cy="132" r="1.5" /><circle cx="129" cy="134" r="1.5" /></g>
      <path d="M95 128 q5 7 11 0" {...line} strokeWidth={2.5} />
      <path d="M84 148 q18 12 30 -3" {...line} /><path d="M112 141 l5 5" {...line} strokeWidth={2} />
      <path d="M118 142 q12 -4 14 6 q-8 4 -14 -2" {...solid} opacity="0.55" />
      <g><rect x="2" y="196" width="52" height="44" rx="9" fill="#c9cdd0" stroke={INK} strokeWidth={3} /><path d="M12 196 v-12 q14 -8 30 0 v12 z" fill="#cf9851" stroke={INK} strokeWidth={2.5} /><path d="M20 216 v2 M36 216 v2" {...line} strokeWidth={5} /><path d="M22 228 q6 5 12 0" {...line} strokeWidth={2.5} /></g>
    </>,
  },
  nicanor: {
    skin: "#f0cdb2",
    head: "M62 92 C58 138 76 168 100 172 C124 168 142 138 138 92 Z",
    back: <><path d="M14 72 Q100 48 186 72 Q176 130 188 188 Q100 206 12 188 Q24 130 14 72 Z" fill={PAPER} stroke={INK} strokeWidth={3} /><path d="M30 88 q12 10 10 22 M170 88 q-12 10 -10 22 M28 170 q10 -6 12 -16 M172 170 q-10 -6 -12 -16" {...line} strokeWidth={1.8} /><Neck skin="#f0cdb2" /><Shoulders fill="#dfe8f7" /><path d="M40 194 V240 M58 188 V240 M142 188 V240 M160 194 V240 M74 186 V240 M126 186 V240" {...line} strokeWidth={3} stroke="#5675ad" /><path d="M84 180 L70 200 L94 208 L100 194 L106 208 L130 200 L116 180 L100 194 Z" fill="#dfe8f7" stroke={INK} strokeWidth={2.5} /><path d="M95 200 h10 l5 40 h-20 z" fill="#8a2f2a" stroke={INK} strokeWidth={2} /></>,
    front: <>
      <path d="M58 98 C54 50 92 30 128 40 Q164 52 172 104 Q150 74 138 78 Q142 88 142 98 Q100 78 58 98 Z" fill="#5675ad" stroke={INK} strokeWidth={3} /><path d="M56 100 Q100 78 144 100 L143 86 Q100 66 57 86 Z" fill={PAPER} stroke={INK} strokeWidth={3} /><circle cx="173" cy="112" r="11" fill={PAPER} stroke={INK} strokeWidth={2.5} />
      <path d="M74 116 q9 8 19 0 M107 116 q9 8 19 0" {...line} strokeWidth={3.5} /><path d="M74 104 q9 -4 18 0 M108 104 q9 -4 18 0" {...line} strokeWidth={2.5} />
      <path d="M76 127 q8 4 15 0 M109 127 q8 4 15 0" {...line} strokeWidth={1.5} />
      <path d="M93 128 q7 9 14 0" fill="#e3a98a" stroke={INK} strokeWidth={2.5} />
      <ellipse cx="102" cy="150" rx="8" ry="6" fill="#6d2f28" stroke={INK} strokeWidth={2.5} />
      <g className={css.snore} fill={INK} fontFamily="Georgia, serif" fontWeight="700"><text x="26" y="58" fontSize="26">z</text><text x="14" y="36" fontSize="18">z</text><text x="34" y="22" fontSize="13">z</text></g>
    </>,
  },
};

function Plant() {
  const leaf = "M0 0 C-14 -10 -14 -30 0 -44 C14 -30 14 -10 0 0 Z";
  const leaves: Array<[number, number, number, number]> = [
    [100, 120, 0, 1.1], [92, 134, -48, 1.1], [110, 132, 46, 1.1], [86, 152, -78, 1], [116, 150, 76, 1],
    [96, 92, -26, 1.1], [106, 90, 30, 1.1], [100, 66, 2, 1.1], [82, 116, -62, 0.9], [120, 112, 64, 0.9],
  ];
  return (
    <>
      <path d="M100 196 C96 150 104 110 100 50" {...line} strokeWidth={5} />
      <g className={css.sway}>
        {leaves.map(([x, y, angle, scale], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
            <path d={leaf} fill={i % 3 ? "#4f7d46" : "#6d9a55"} stroke={INK} strokeWidth={2.5} /><path d="M0 -3 V-36" {...line} strokeWidth={1.5} />
          </g>
        ))}
      </g>
      <path d="M66 184 H134 L126 234 H74 Z" fill="#b8623c" stroke={INK} strokeWidth={3} /><path d="M60 176 H140 V192 H60 Z" fill="#cd7750" stroke={INK} strokeWidth={3} />
      <path d="M100 196 L78 206 V222 Z M100 206 L122 196 V222 Z" fill="#8a2f2a" stroke={INK} strokeWidth={2} transform="translate(0 2)" />
    </>
  );
}

export function DirectorPortrait({ id, alt, mourning = false, className = "" }: { id: Sitter; alt: string; mourning?: boolean; className?: string }) {
  const uid = useId();
  const sitter = id === "ficus" ? null : SITTERS[id];
  return (
    <svg viewBox="0 0 200 240" role="img" aria-label={alt} className={`${css.portrait} ${mourning ? css.portraitDead : ""} ${className}`}>
      <defs>
        <pattern id={`${uid}h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 0 V5" stroke={INK} strokeWidth="1.6" /></pattern>
        {sitter && <clipPath id={`${uid}c`}><path d={sitter.head} /></clipPath>}
      </defs>
      <rect width="200" height="240" fill={WALL[id]} />
      <path d="M0 0 H200 V240 H0 Z" fill={`url(#${uid}h)`} opacity="0.13" />
      {sitter ? (
        <>
          {sitter.back}
          <path d={sitter.head} fill={sitter.skin} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d="M118 70 Q122 130 98 180 H150 V70 Z" fill={`url(#${uid}h)`} opacity="0.4" clipPath={`url(#${uid}c)`} />
          {sitter.front}
        </>
      ) : (
        <Plant />
      )}
      {mourning && <path d="M128 -10 L210 72 V104 L96 -10 Z" fill="#0c0a09" />}
    </svg>
  );
}

/** What the server and the browser agree on. Safe to import from the browser: it never holds an answer. */

export const LIMITS = { headline: 60, note: 180, question: 120, answer: 40 } as const;
export const MAX_TRIES = 3;
export const HIJACK_HOURS = 24;
export const REHEARSAL_MINUTES = 10;
/** Days before the same reader can take the same front page again. */
export const REST_DAYS = 3;

export const SCENES = ["photo", "paper", "cat"] as const;
export type Scene = (typeof SCENES)[number];
export const PAPERS = ["kraft", "salmon", "lemon", "mint"] as const;
export type Paper = (typeof PAPERS)[number];

/** Which article goes on top. Chosen blind, so nobody sees the headlines of another reader. */
export type Pick = { kind: "last" } | { kind: "shortest" } | { kind: "section"; slug: string };

export type Outcome = "answered" | "paid" | "police" | "expired";

export interface Captive {
  id: string;
  byName: string;
  rehearsal: boolean;
  headline: string;
  note: string;
  pinnedId: string | null;
  scene: Scene;
  paper: Paper;
  question: string;
  leftMs: number;
  triesLeft: number;
  /** The confessions on offer as a fine. */
  fines: string[];
}

export interface Aftermath {
  id: string;
  /** Who did it, to pay them back. Null for the gang. */
  by: string | null;
  byName: string;
  rehearsal: boolean;
  outcome: Outcome;
  confession: string | null;
}

export interface Target {
  id: string;
  name: string;
  /** Your own front page, always a rehearsal. */
  self: boolean;
  status: "free" | "busy" | "yours" | "resting";
  /** When it frees up, for "yours" and "resting". */
  leftMs: number;
  /** How your last hijack there ended. */
  report: { outcome: Outcome; confession: string | null } | null;
}

export interface HijackView {
  captive: Captive | null;
  aftermath: Aftermath | null;
  targets: Target[];
}

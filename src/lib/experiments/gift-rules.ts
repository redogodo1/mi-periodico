// Shared by the server, the public page and the form. Safe to import from the browser.

export const GIFT_LIMITS = { name: 24, topic: 40, dedication: 240, minTopics: 2, maxTopics: 4, perDay: 3 } as const;
export const GIFT_HOURS = 24;
export const GIFT_PATH = "/regalo";
/** Opens the made-up copy. A real token is never this short. */
export const SAMPLE_TOKEN = "muestra";

export interface GiftSource {
  name: string;
  url: string;
  date: string;
}

export interface GiftStory {
  topic: string;
  title: string;
  body: string;
  image: string | null;
  sources: GiftSource[];
}

/** Everything the receiver sees, and nothing else: it is what the public page draws. */
export interface GiftIssue {
  recipient: string;
  topics: string[];
  dedication: string;
  stories: GiftStory[];
  horoscope: string;
  correction: string;
  /** Topics without verified news. */
  missing: string[];
  /** False when Gemini failed and the stories are quoted headlines. */
  written: boolean;
}

/** What the giver's browser gets. The link comes only once, right after making it: only its hash is stored. */
export interface GiftView {
  gifts: Array<{ id: string; recipient: string; lead: string; stories: number; expiresAt: number }>;
  left: number;
  /** When the next gift will be possible, if none is left. */
  nextAt: number | null;
  link?: { id: string; path: string };
}

/** "El Diario de Marta", and "El Diario del abuelo" for "el abuelo". */
export function mastheadFor(name: string): string {
  return /^el\s/i.test(name) ? `El Diario del ${name.slice(3).trim()}` : `El Diario de ${name}`;
}

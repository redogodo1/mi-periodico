import type { Article } from "../types";
import type { Paper, Pick, Scene } from "./hijack-shared";

/** The made-up kidnappers of the rehearsals. Their questions come from the edition, so reading it is enough. */
export const GANG_NAME = "La banda del kiosco";

interface GangNote {
  member: string;
  headline: string;
  note: string;
  pick: Pick;
  scene: Scene;
  paper: Paper;
  ask: QuestionMaker;
}

export interface Riddle {
  question: string;
  answers: string[];
}
/** `turn` makes the next rehearsal ask about something else. */
type QuestionMaker = (articles: Article[], turn?: number) => Riddle | null;

const NUMBER_WORDS = [
  "cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce",
];
const BLANK = "______";

/** Every article from one that depends on the edition, so two editions do not start at the same place. */
function fromSomewhere(articles: Article[], turn: number): Article[] {
  const seed = [...(articles[0]?.id ?? "")].reduce((sum, c) => sum + c.charCodeAt(0), turn * 7);
  const start = articles.length ? seed % articles.length : 0;
  return [...articles.slice(start), ...articles.slice(0, start)];
}

function firstRiddle(articles: Article[], turn: number, make: (article: Article) => Riddle | null): Riddle | null {
  for (const article of fromSomewhere(articles, turn)) {
    const riddle = make(article);
    if (riddle) return riddle;
  }
  return null;
}

export const askMissingWord: QuestionMaker = (articles, turn = 0) =>
  firstRiddle(articles, turn, ({ title }) => {
    if (title.length > 130) return null;
    const words = title.match(/\p{L}+/gu) ?? [];
    const [word] = words
      .filter((w) => w.length >= 6 && words.filter((o) => o.toLowerCase() === w.toLowerCase()).length === 1)
      .sort((a, b) => b.length - a.length);
    if (!word) return null;
    return {
      question: `Hemos recortado una palabra de tu titular «${title.replace(word, BLANK)}». ¿Cuál?`,
      answers: [word],
    };
  });

export const askSectionCount: QuestionMaker = (articles, turn = 0) => {
  const counts = new Map<string, number>();
  for (const a of articles) counts.set(a.sectionName, (counts.get(a.sectionName) ?? 0) + 1);
  if (!counts.size) return null;
  const [name, count] = [...counts][turn % counts.size];
  return {
    question: `¿Cuántos rehenes tenemos de la sección «${name}»? Cuenta bien, que nosotros nos hemos perdido dos veces.`,
    answers: [String(count), ...(NUMBER_WORDS[count] ? [NUMBER_WORDS[count]] : []), ...(count === 1 ? ["uno"] : [])],
  };
};

export const askSection: QuestionMaker = (articles, turn = 0) =>
  firstRiddle(articles, turn, ({ title, sectionName }) =>
    title.length > 130
      ? null
      : {
          question: `¿En qué sección vive «${title}»? Con una palabra de su nombre nos vale.`,
          answers: [sectionName, ...(sectionName.match(/\p{L}{4,}|IA/gu) ?? [])],
        }
  );

export const askMissingNumber: QuestionMaker = (articles, turn = 0) =>
  firstRiddle(articles, turn, ({ title, bodyMarkdown }) => {
    if (title.length > 130) return null;
    const text = bodyMarkdown.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_#>`]/g, "");
    for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
      if (sentence.length < 40 || sentence.length > 190) continue;
      const numbers = sentence.match(/(?<![\p{L}\p{N}.,:])\d+(?:[.,]\d+)*(?![\p{L}\p{N}:])/gu) ?? [];
      const number = numbers.find((n) => n.length >= 2 && sentence.split(n).length === 2);
      if (number) {
        return {
          question: `En «${title}» falta un número: «${sentence.replace(number, BLANK).replace(/^[-\s]+|[.\s]+$/g, "")}». Entra, léela y dinos cuál.`,
          answers: [number],
        };
      }
    }
    return null;
  });

const NOTES: GangNote[] = [
  {
    member: "El Grapas",
    headline: "Tenemos tu portada",
    note: "No llames a la policía. Bueno, llama si quieres, que tiene su botón. Pero estaría feo, con lo que nos ha costado recortar las letras.",
    pick: { kind: "last" },
    scene: "photo",
    paper: "kraft",
    ask: askMissingWord,
  },
  {
    member: "El Becario",
    headline: "Esto es un secuestro (es mi primer día)",
    note: "Me han dicho que ponga voz grave. Estoy poniendo voz grave. Contesta pronto, por favor, que tengo que devolver las tijeras a las seis.",
    pick: { kind: "shortest" },
    scene: "paper",
    paper: "salmon",
    ask: askSectionCount,
  },
  {
    member: "Suplemento Dominical",
    headline: "El gato se queda con la portada",
    note: "Ha sido él, nosotros solo pasábamos por aquí. No negocia, no parpadea y se ha sentado justo encima de la noticia que querías leer.",
    pick: { kind: "last" },
    scene: "cat",
    paper: "mint",
    ask: askSection,
  },
  {
    member: "La Faldones",
    headline: "Queremos un helicóptero y un crucigrama",
    note: "El helicóptero es negociable. El crucigrama no, y que sea de los fáciles: el último nos lo tuvo que terminar un rehén.",
    pick: { kind: "shortest" },
    scene: "photo",
    paper: "lemon",
    ask: askMissingNumber,
  },
  {
    member: "Tinta Fresca",
    headline: "La noticia está bien, de momento",
    note: "Le damos agua, conversación y dos comas al día. Si contestas, volverá a casa sin una sola errata. Si no, empezamos con los gerundios.",
    pick: { kind: "last" },
    scene: "photo",
    paper: "salmon",
    ask: askMissingWord,
  },
  {
    member: "El Grapas y su madre",
    headline: "Soltamos rehenes por orden alfabético",
    note: "Luego hemos visto que son muchos y que nadie se sabe dónde va la H. Mejor contesta tú y nos vamos todos a cenar.",
    pick: { kind: "shortest" },
    scene: "paper",
    paper: "kraft",
    ask: askSectionCount,
  },
];

/** The gang's note number `n`, with a question the edition can answer. */
export function gangHijack(n: number, articles: Article[]) {
  const { member, ask, ...note } = NOTES[n % NOTES.length];
  const riddle = ask(articles, n) ?? askMissingWord(articles, n) ?? askSectionCount(articles, n);
  return riddle && { ...note, ...riddle, byName: `${member}, de ${GANG_NAME}` };
}

/** Each one completes "La dirección de este periódico reconoce que...". */
const CONFESSIONS = [
  "ha leído el titular y ha opinado del resto",
  "tiene 43 pestañas abiertas «para luego» y sabe que no habrá luego",
  "dijo «lo leí en un estudio» y era un vídeo",
  "acepta todas las cookies. Todas. Desde siempre",
  "dijo «ya estoy saliendo» y estaba en pijama",
  "recarga la portada por si ha pasado algo en el último minuto",
  "ha contestado «qué interesante» sin haber escuchado nada",
  "puso «me interesa mucho la bolsa» y no sabe qué es un bono",
  "hizo el crucigrama a boli y ahora hay ríos de cinco letras inventados",
  "saludó a alguien que saludaba al de detrás",
  "una vez aplaudió al aterrizar y lo volvería a hacer",
  "tiene opinión sobre la tortilla y piensa compartirla",
];

/** Three confessions to choose from as a fine, always the same ones for a hijack. */
export function finesFor(hijackId: string): string[] {
  const seed = [...hijackId].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);
  return [0, 1, 2].map((i) => CONFESSIONS[(seed + i * 5) % CONFESSIONS.length]);
}

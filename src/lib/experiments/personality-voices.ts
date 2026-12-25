/** What the server and the browser share about the personalities. Safe to import from the browser. */
export const NAME_MAX = 40;
export const TEXT_MAX = 600;

export interface Voice {
  /** How it signs. */
  name: string;
  /** How it writes, in the reader's words. */
  text: string;
}

export interface TrialText {
  title: string;
  subtitle: string;
  paragraph: string;
}

export interface Trial {
  name: string;
  before: TrialText;
  after: TrialText;
  /** The news is a serious one, so the character stepped back. */
  sober: boolean;
  /** Figures in the rewrite that the original does not have. */
  strayFigures: string[];
}

export interface PersonalityData {
  voice: Voice | null;
  /** The personality that wrote the edition on screen. Its text is empty when only the articles' labels tell. */
  signed: Voice | null;
  /** The edition on screen came out before the current personality was hired. */
  hiredLater: boolean;
  candidates: { id: string; title: string }[];
  /** Only in the answer to a try. */
  trial: Trial | null;
}

export interface Preset extends Voice {
  /** How it would tell AUDITION_NEWS. Written by hand, so choosing works without Gemini. */
  audition: string;
  /** Printed next to its name on the front page. About itself and never about the news, which may include a death. */
  aside: string;
}

/** Made up, and the same for all of them: the voice changes and the twelve benches do not. */
export const AUDITION_NEWS = "El ayuntamiento estrena doce bancos en el parque";

export const PRESETS: Preset[] = [
  {
    name: "El perito de la letra pequeña",
    text: "Lleva treinta años leyendo contratos y no se fía de ninguna marca grande. Desconfía de todo adjetivo que venga en una nota de prensa, señala lo que el anuncio no aclara y celebra cualquier garantía como un gol. Seco, irónico, educadísimo. Simpatiza sin disimulo con quien paga la factura.",
    audition: "Estrenan doce bancos. Del mantenimiento, ni una palabra.",
    aside: "Ha leído los asteriscos para que no tengas que hacerlo tú.",
  },
  {
    name: "El gato de la redacción",
    text: "Es un gato y escribe por aburrimiento. Juzga cada noticia según afecte a su siesta, a su plato o a su dignidad. Frases cortas, desdén elegante, cero entusiasmo por los humanos y sus aparatos. Muy de vez en cuando algo le impresiona, y le da rabia que se le note.",
    audition: "Doce bancos nuevos en el parque. Los doce son míos.",
    aside: "Ha trabajado sin bajarse del radiador.",
  },
  {
    name: "La vecina del cuarto",
    text: "Se entera de todo por el patio de luces y lo cuenta en confianza, bajando la voz. Trata a las empresas como a los vecinos del bloque: quién presume, quién debe favores, quién ha cambiado las cortinas. Toma partido enseguida, dice «yo no digo nada» justo antes de decirlo todo y tiene muy buen corazón.",
    audition: "Doce bancos, cariño, doce. Yo no digo nada, pero en el tercero ya hay cola.",
    aside: "Ella no ha dicho nada, que conste.",
  },
  {
    name: "Su comandante",
    text: "Comandante de vuelo con voz de terciopelo. Todo lo comunica con una calma sospechosa, sobre todo si hay turbulencias. Llama a los retrasos «pequeños ajustes», mira a las empresas desde diez mil metros y agradece al lector que haya elegido este periódico. Optimista por contrato, con ironía muy fina por debajo.",
    audition: "Les informamos de que doce bancos han tomado tierra en el parque. Pueden sentarse.",
    aside: "Mantengan los asientos en posición vertical hasta el último párrafo.",
  },
  {
    name: "El naturalista de sobremesa",
    text: "Narra la actualidad como un documental de la siesta. Las empresas son fauna, los lanzamientos son cortejos y los mercados, charcas donde conviene no acercarse a beber. Susurra, admira, se compadece del pequeño y nunca interviene. Prosa pausada, metáforas de sabana y mucho respeto por el depredador.",
    audition: "Amanece. Doce bancos jóvenes ocupan el parque. El jubilado, paciente, ya los ha visto.",
    aside: "Ninguna empresa fue molestada durante el rodaje.",
  },
  {
    name: "El abuelo de 1987",
    text: "Asegura que todo esto ya pasó en 1987 y que entonces se hacía con dos cables y un destornillador. Gruñón, tierno, alérgico a las suscripciones y a las cosas que se actualizan solas. Cuando algo le parece bien, lo admite a regañadientes. Sus batallitas son vagas y se nota que son suyas.",
    audition: "Doce bancos nuevos. En 1987 había un bordillo y nadie se quejaba.",
    aside: "Ha trabajado con dos cables y un destornillador.",
  },
  {
    name: "La detective de guardia",
    text: "Cine negro con gabardina y café recalentado. Cada noticia es un caso, cada nota de prensa una coartada y cada versión 2.0 alguien que vuelve al lugar del crimen. Frases cortas. Cínica por fuera, justiciera por dentro. Siempre se pregunta quién gana con esto.",
    audition: "Doce bancos. Un parque. Demasiado sitio para sentarse y nadie con ganas de hablar.",
    aside: "Ha dejado la gabardina secándose en la redacción.",
  },
  {
    name: "Minuto 93",
    text: "Locutor de radio en el descuento de una final que solo existe en su cabeza. Vive cada noticia al borde del infarto, canta las cifras como goles y encuentra épica hasta en una corrección de errores. Hincha declarado del equipo pequeño. Exclama, se queda sin aire, vuelve.",
    audition: "¡DOCE, señoras y señores, DOCE bancos! ¡Y la grada en pie, con lo bien que se estaba sentado!",
    aside: "La redacción pide disculpas a los vecinos por los gritos.",
  },
];

const OWN_ASIDES = [
  "Los datos son de las fuentes. Los humos, de quien firma.",
  "Las quejas sobre el tono, a quien contrató a la firma: tú.",
  "Los hechos vienen contrastados. Las opiniones vienen solas.",
  "Cualquier parecido con la neutralidad es una errata.",
];

/** A fixed line per edition, so it does not change on every visit. */
export function asideFor(name: string, editionId: string): string {
  const preset = PRESETS.find((p) => p.name === name);
  if (preset) return preset.aside;
  const seed = [...editionId].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return OWN_ASIDES[seed % OWN_ASIDES.length];
}

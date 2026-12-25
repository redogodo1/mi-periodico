/**
 * Optional features each reader switches on in "Preferencias", off by default.
 * One that is not `ready` is invisible and never runs. Safe to import from the browser.
 */
export const EXPERIMENTS = [
  {
    id: "personality",
    name: "Personalidad",
    description: "Elige quién escribe tu periódico, manías incluidas. Cambia el tono, no los hechos.",
    ready: true,
  },
  {
    id: "shape",
    name: "La forma del día",
    description: "La portada cambia de forma según lo que haya pasado.",
    ready: false,
  },
  {
    id: "bet",
    name: "Me juego el puesto",
    description: "La redacción apuesta sobre lo que va a pasar y paga cuando falla.",
    ready: false,
  },
  {
    id: "obituaries",
    name: "Esquelas",
    description: "Los repositorios que llevan tiempo parados reciben su esquela.",
    ready: false,
  },
  {
    id: "mutiny",
    name: "El motín",
    description: "De vez en cuando la redacción toma la portada y tú decides qué hacer con ella.",
    ready: false,
  },
  {
    id: "mole",
    name: "El topo",
    description: "Como mucho una vez por semana, una noticia lleva un dato falso y la portada te avisa. Encuéntralo en sus fuentes.",
    ready: true,
  },
  {
    id: "director",
    name: "El director",
    description: "El periódico tiene un director con manías. Un día muere y eliges a su sucesor.",
    ready: true,
  },
  {
    id: "hijack",
    name: "Secuestro de portada",
    description: "Otro lector puede tomar tu portada. La recuperas contestando una pregunta.",
    ready: false,
  },
  {
    id: "gift",
    name: "Número único",
    description: "Regala a alguien un periódico sobre sus gustos, con un enlace que caduca.",
    ready: false,
  },
] as const satisfies ReadonlyArray<{ id: string; name: string; description: string; ready: boolean }>;

export type ExperimentId = (typeof EXPERIMENTS)[number]["id"];

/** What the browser gets: which ones are on, and what each of those returned from `read`. */
export interface ExperimentsState {
  enabled: ExperimentId[];
  data: Partial<Record<ExperimentId, unknown>>;
}

export const isReadyExperiment = (id: string): id is ExperimentId => EXPERIMENTS.some((e) => e.id === id && e.ready);

import type { GiftIssue } from "./gift-rules";

/** The made-up copy that shows the design. Every story is fiction, and the page says so on each one. */
export const GIFT_SAMPLE: GiftIssue = {
  recipient: "Marta",
  topics: ["Tortugas", "Pan de pueblo", "Trenes nocturnos", "Ajedrez"],
  dedication: "Para que un día, por fin, el periódico hable solo de lo que te gusta.\nEl café lo pones tú.",
  stories: [
    {
      topic: "Tortugas",
      title: "Una tortuga cruza la rotonda de Villaespera y el pueblo decide que no hay prisa",
      body: "Tardó cuarenta y siete minutos y nadie tocó el claxon. La tortuga, a la que los vecinos ya llaman Concejala, entró ayer en la única rotonda de Villaespera del Río a las nueve y cuarto, por el carril correcto. El autobús de línea paró, el conductor apagó el motor y repartió mandarinas. A las diez menos cuarto había sillas plegables, dos termos y una pancarta. «Llevábamos años pidiendo que el tráfico fuera más tranquilo», resume la panadera, que perdió la hornada y dice que volvería a perderla. El pleno estudia ahora poner un paso de tortugas. La interesada salió por la segunda salida, sin intermitente, y no ha hecho declaraciones.",
      image: "/regalo-muestra.svg",
      sources: [],
    },
    {
      topic: "Pan de pueblo",
      title: "Un horno abre dos minutos tarde y recibe catorce cartas de apoyo",
      body: "Las cartas llegaron antes que las barras. El horno de Peñas de Miga, puntual desde 1961, levantó la persiana a las siete y dos. El panadero achaca el retraso a una hogaza «que pedía un poco más». Los clientes la probaron y le dan la razón. La hogaza no quiso esperar a la foto.",
      image: null,
      sources: [],
    },
    {
      topic: "Trenes nocturnos",
      title: "El nocturno llega a su hora y los viajeros piden dormir un rato más",
      body: "El tren entró en la estación a las 7:04, exactamente como decía el billete, y nadie bajó. Tras una breve asamblea en pijama, el pasaje acordó dar otra vuelta. El revisor, que ya había guardado la gorra, la volvió a sacar. Se servirá un segundo desayuno.",
      image: null,
      sources: [],
    },
    {
      topic: "Ajedrez",
      title: "Tablas en el parque después de treinta y un años de partida",
      body: "Empezaron en 1994 y ayer se dieron la mano. Los dos jugadores del banco norte del parque de los Olmos firmaron tablas en la jugada 212. Ninguno recuerda qué se jugaban. Hoy, a las cinco, la revancha: esta vez, prometen, a partida rápida.",
      image: null,
      sources: [],
    },
    {
      topic: "Tortugas",
      title: "Concejala, vista de nuevo: ahora camina hacia la biblioteca",
      body: "Última hora. La tortuga más famosa de la comarca avanza por la calle Mayor en dirección a la biblioteca. Al cierre de esta edición le faltaban once metros. La bibliotecaria ha confirmado que hoy no cerrará a mediodía, por si acaso.",
      image: null,
      sources: [],
    },
  ],
  horoscope: "Venus se detiene en un paso de tortugas y te recomienda lo mismo: despacio, por tu carril y con pan recién hecho. Evita hoy las aperturas arriesgadas, salvo la de la mermelada.",
  correction: "En nuestro número anterior no cometimos ningún error. Tampoco hubo número anterior.",
  missing: [],
  written: true,
};

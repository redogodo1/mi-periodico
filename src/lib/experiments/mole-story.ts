/** The serial behind the game. Each infiltration tells the next chapter, and it starts over after the last one. */
export interface Chapter {
  title: string;
  /** What the mole leaves pinned to the front page. */
  note: string;
  /** What the newsroom mutters meanwhile. */
  gossip: string;
  caught: string;
  escaped: string;
}

export const CHAPTERS: Chapter[] = [
  {
    title: "Tierra en la moqueta",
    note: "Estimada redacción: he movido una cifra. Una sola, que soy topo, no ministro. La moqueta la pago yo.",
    gossip: "Remedios, de corrección, ha encontrado tierra en su teclado. Dice que esta vez no es del becario.",
    caught: "Vale, me has visto. En mi defensa diré que yo a ti no: tengo ocho dioptrías.",
    escaped: "Me voy por donde vine. Os dejo el agujero, que hace corriente y se está fresquito.",
  },
  {
    title: "Falta una grapadora",
    note: "Una cifra de hoy es mía. La he criado a mano, entre el archivo y la caldera. Tratádmela bien.",
    gossip: "Ha desaparecido la grapadora buena. Fermín, de archivo, asegura que oye grapar debajo del suelo.",
    caught: "Reconozco la cifra y devuelvo la grapadora. Las grapas no: ya son estructura.",
    escaped: "Nadie miró las fuentes. Lo pondré en mi currículum, debajo de «excavación».",
  },
  {
    title: "El becario tiene coartada",
    note: "Dicen que el becario soy yo. Le agradezco el ascenso en su nombre. Mientras discutís, hay un número que no es.",
    gossip: "El becario presenta una coartada: a la hora del crimen estaba peleándose con la impresora. Hay testigos. Hay tóner.",
    caught: "Buen ojo. Con uno así, yo no viviría bajo tierra.",
    escaped: "El becario queda libre, y yo también. Qué bonito es el periodismo.",
  },
  {
    title: "La máquina de café",
    note: "He dejado una cifra falsa y un café pagado. Solo una de las dos cosas os sentará mal.",
    gossip: "La máquina de café da el cambio en lombrices. Mantenimiento lo llama «incidencia».",
    caught: "Me pillas con las garras en la masa. El café corre de tu cuenta.",
    escaped: "Era fácil: bastaba con abrir un enlace. Pero, claro, había que abrirlo.",
  },
  {
    title: "Un plano en la fotocopiadora",
    note: "Si encontráis un plano en la fotocopiadora, es arte abstracto. Si encontráis una cifra rara, eso sí es mío.",
    gossip: "Alguien fotocopió un mapa de túneles. Todos llevan a la mesa de Remedios. Remedios pide un abogado.",
    caught: "Me has seguido el túnel hasta el final. Pocos aguantan la humedad.",
    escaped: "Cierro el túnel tres, abro el cuatro. La rotativa hace unas cosquillas estupendas.",
  },
  {
    title: "La gabardina",
    note: "Hoy he entrado por la puerta principal, con gabardina. Me han dado acreditación y una cifra que estropear.",
    gossip: "Hay un colaborador nuevo: bajito, con gabardina y gafas de sol en un sótano. Escribe muy bien.",
    caught: "La gabardina era alquilada y el dato también. Devuelvo ambos.",
    escaped: "Me han ofrecido una columna. Les he dicho que prefiero los cimientos.",
  },
  {
    title: "Remedios confiesa",
    note: "No creáis a Remedios. Lo que confiesa es verdad, pero de otra semana. La de hoy es una cifra, como siempre.",
    gossip: "Remedios confiesa que le deja galletas. «Es el único que entrega a tiempo», ha dicho antes de apagar la luz.",
    caught: "Remedios me avisó de que contigo no iba a colar. Se lo dije: déjame intentarlo.",
    escaped: "Galletas, impunidad y silencio. Así no hay quien se reforme.",
  },
  {
    title: "Por qué cava",
    note: "Os cuento un secreto: no cavo para esconderme. Cavo para que alguien baje a mirar. Hoy también hay una cifra.",
    gossip: "Fermín ha encontrado su carné: «Departamento de Verificación, 1987». Nunca lo despidieron. Se olvidaron de él.",
    caught: "Treinta y tantos años esperando a que alguien comprobase una cifra. Gracias. El lunes empiezo otra vez.",
    escaped: "Nadie ha bajado a mirar. No pasa nada. Llevo desde 1987 y no tengo prisa.",
  },
];

/** For the editions without a mole, so the character does not vanish between one game and the next. */
export const QUIET_LINES = [
  "Se oye rascar bajo la sección de deportes, pero las cifras están donde estaban.",
  "Remedios ha puesto una trampa con queso. Le han explicado que eso es para otra especie.",
  "El topo ha dejado una nota: «Hoy libro». Va sellada por recursos humanos.",
  "Fermín ha tapado un agujero con el tomo del 92. El agujero lo ha devuelto leído.",
  "Hay huellas en el pasillo. Van a la cocina y vuelven con más calma.",
  "La planta del pasillo está cinco centímetros más hundida que ayer. Nadie quiere hablar de ello.",
];

/** Said when no article of the edition is fit for a lie. */
export const NO_TARGET_LINES = [
  "El topo ha leído la edición entera, ha suspirado y se ha ido: aquí no hay ninguna cifra que se pueda tocar sin hacer daño.",
  "El topo dice que con esto no se puede trabajar. Solo toca cifras inofensivas y en esta edición no encuentra ninguna.",
  "Hoy el topo se queda sin faena: todo son versiones, dinero o asuntos serios, y ahí no mete la zarpa.",
];

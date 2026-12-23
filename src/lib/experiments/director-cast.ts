import type { Article } from "../types";

/** The invented people who run the paper. Any likeness to a real one is a bug: rename or rewrite them. */

type Judged = Pick<Article, "title" | "sectionSlug" | "verificationStatus" | "wordCount" | "sourceLinks" | "youtubeVideos">;

/** What a director may like or dislike in an article. Never its topic's people, only its shape or its field. */
export const TRAITS = {
  rumor: { label: "los rumores", test: (a: Judged) => a.verificationStatus === "rumor" },
  wellSourced: { label: "lo que trae dos fuentes o más", test: (a: Judged) => a.sourceLinks.length >= 2 },
  numbers: { label: "los titulares con cifras", test: (a: Judged) => /\d/.test(a.title) },
  long: { label: "las noticias largas", test: (a: Judged) => a.wordCount >= 300 },
  short: { label: "las noticias cortas", test: (a: Judged) => a.wordCount < 200 },
  question: { label: "los titulares con interrogación", test: (a: Judged) => a.title.includes("?") },
  video: { label: "lo que viene en vídeo", test: (a: Judged) => a.youtubeVideos.length > 0 || a.sectionSlug === "youtube" },
  repo: { label: "el código abierto y sus repositorios", test: (a: Judged) => a.verificationStatus === "repo_update" || /repo/.test(a.sectionSlug) },
  machines: { label: "los cacharros y las máquinas que piensan", test: (a: Judged) => /hardware|ia-|motor|tecno/.test(a.sectionSlug) },
  screens: { label: "los juegos, el cine y el espectáculo", test: (a: Judged) => /videojuegos|creadores|entretenimiento|cine|cultura/.test(a.sectionSlug) },
  sport: { label: "el deporte", test: (a: Judged) => /voleibol|deport|futbol|baloncesto/.test(a.sectionSlug) },
  money: { label: "el dinero", test: (a: Judged) => /bolsa|econom/.test(a.sectionSlug) || /€|\beuros?\b|\bdólares\b/i.test(a.title) },
  sky: { label: "lo que pasa por encima de los tejados", test: (a: Judged) => /espaci|telescopi|galaxia|cohete|starship|\bluna\b|\bmarte\b|astron|órbita/i.test(a.title) },
} as const;

export type Trait = keyof typeof TRAITS;

/** Counted from the edition, so a reserve editorial says nothing that is not on the page. */
export interface Facts {
  articles: number;
  sections: number;
  sources: number;
  rumors: number;
  words: number;
  topSection: string;
  topCount: number;
  /** Title of the article the director picks on. */
  hook: string;
}

export interface Piece {
  title: string;
  body: string[];
}

export interface Character {
  name: string;
  feminine: boolean;
  /** Where they come from, in one line. */
  past: string;
  manias: [string, string, string];
  motto: string;
  up: Trait[];
  down: Trait[];
  slogan: string;
  promises: [string, string];
  speech: Piece;
  editorials: Array<(f: Facts) => Piece>;
  notes: Array<{ on?: Trait; text: string }>;
  omens: { cough: string[]; delegates: string[]; will: string[] };
  falseAlarm: string;
  death: string;
  farewell: string;
  epitaph: string;
  will: [string, string, string];
  /** What stays on the desk for the next one. */
  legacy: string;
  /** How they sound, for Gemini. */
  voice: string;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-ES")} ${n === 1 ? one : many}`;

export const CHARACTER_IDS = [
  "evaristo", "hermelinda", "fermin", "casilda", "baltasar", "praxedes", "teodora", "maximo", "ildefonsa", "nicanor",
] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

export const CAST: Record<CharacterId, Character> = {
  evaristo: {
    name: "Evaristo Quintanapalla",
    feminine: false,
    past: "Cuarenta años corrigiendo esquelas ajenas. Entró a por un paraguas y se quedó.",
    manias: ["Tacha los adverbios acabados en «-mente»", "Lleva siempre tres lápices y solo usa el más corto", "No se quita el sombrero ni en la ducha, dicen"],
    motto: "Primero la fuente. Luego, si acaso, el café.",
    up: ["wellSourced"],
    down: ["rumor"],
    slogan: "Un lápiz, dos fuentes y ninguna prisa",
    promises: ["Cada adverbio pagará alquiler", "Se restituirá el punto y coma; con honores"],
    speech: {
      title: "Que nadie se levante",
      body: [
        "Me han dado las llaves, una silla coja y la contraseña del wifi, que contiene un adverbio. Lo primero que he hecho es cambiarla. Lo segundo, calzar la silla con un manual de estilo, que por fin sirve para sostener algo.",
        "Prometo poco. Que lo dudoso esperará en el pasillo hasta que traiga a un segundo testigo, y que en esta casa se seguirá diciendo «no lo sabemos», que son las tres palabras más caras del oficio.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Elogio del segundo testigo",
        body: [
          `Hoy damos ${plural(f.articles, "noticia", "noticias")} con ${plural(f.sources, "fuente enlazada", "fuentes enlazadas")}. He hecho la división en el margen del periódico de ayer y me he quedado mirándola. No está mal. Mi madre, para creerse que llovía, pedía tres.`,
          `De «${f.hook}» solo diré que abran el enlace. Leer la fuente es como oler la leche: lleva un segundo y a veces te cambia la mañana.`,
        ],
      }),
      (f) => ({
        title: "He matado un adverbio",
        body: [
          `Venía escondido, como vienen todos, al final de una frase que ya había acabado. No diré cuál. Su familia lo sabe. La edición ha quedado en ${plural(f.words, "palabra", "palabras")} y les aseguro que alguna más sobraba.`,
          `Miren «${f.hook}». Cuando un titular necesita que se lo expliquen, el problema es del titular. Cuando no lo necesita, el problema es mío, porque me quedo sin trabajo.`,
        ],
      }),
      (f) => ({
        title: "Contra la palabra «histórico»",
        body: [
          `Llevo toda la vida esperando que algo sea histórico y casi todo ha resultado ser martes. Hoy tenemos ${plural(f.sections, "sección", "secciones")} y, con suerte, un par de cosas que alguien recordará en Navidad.`,
          `Si «${f.hook}» es una de ellas, lo dirá el tiempo, que cobra menos que nosotros y se equivoca menos. Yo guardo el recorte. Por si acaso.`,
        ],
      }),
      (f) => ({
        title: f.rumors ? "Hay un rumor sentado en recepción" : "Hoy no ha venido ningún rumor",
        body: [
          f.rumors
            ? `Hoy se nos ${f.rumors === 1 ? "ha colado un rumor" : `han colado ${f.rumors} rumores`}, y lo decimos en la etiqueta, que para eso está. Un rumor avisado es un invitado. Sin avisar, es un ladrón con buena conversación.`
            : `He preguntado en recepción y nada: ni un rumor en toda la edición. Me he puesto nervioso. Un día sin rumores es como una casa sin ruidos, que da más miedo que la otra.`,
          `Me quedo con «${f.hook}», aunque le he puesto un interrogante a lápiz en la esquina. No es desconfianza. Es cariño, pero con gafas.`,
        ],
      }),
    ],
    notes: [
      { on: "rumor", text: "¿Quién lo dice? ¿Y ese, de qué lo sabe? Sigan tirando del hilo." },
      { on: "wellSourced", text: "Más de una fuente. Así da gusto. Que le suban la calefacción a quien lo ha escrito." },
      { on: "question", text: "Si el titular pregunta, es que no hemos acabado de trabajar." },
      { on: "numbers", text: "Números en el titular. Los he contado: están todos." },
      { on: "long", text: "Largo. He encontrado dónde cortar, pero me ha dado pena." },
      { text: "Leído dos veces. A la segunda, sin sombrero." },
      { text: "Correcto. No lo digo nunca, así que recórtenlo." },
    ],
    omens: {
      cough: ["Ha tosido durante todo el cierre. Dice que es el polvo de los adverbios."],
      delegates: ["Ha dejado que otro tachara. Se ha quedado mirando el lápiz rojo como quien mira un tren."],
      will: ["Ha pedido papel del bueno y ha escrito «última voluntad». Luego ha tachado «última»."],
    },
    falseAlarm: "Se ha desplomado sobre la mesa a las once. Falsa alarma: estaba leyendo muy de cerca.",
    death: "Se quedó dormido sobre unas pruebas de imprenta, con el lápiz en la mano, y ya no despertó. La última marca del papel es una coma perfecta.",
    farewell: "Sus últimas palabras fueron «quita ese». Buscamos el adverbio durante horas. Lo encontramos.",
    epitaph: "Aquí yace, sin más.",
    will: [
      "Mis tres lápices, a la redacción. El corto no se toca hasta que haya una noticia que lo merezca.",
      "Mi sombrero, a quien se atreva a mirar qué había debajo.",
      "Pido un entierro breve. Si alguien dice que fui «verdaderamente» algo, que salga de la sala.",
    ],
    legacy: "un cabo de lápiz mordido",
    voice: "corrector viejo, seco y tierno a su pesar; frases cortas, odia los adverbios acabados en -mente (no uses ninguno) y la palabra histórico; exige dos fuentes para todo",
  },

  hermelinda: {
    name: "Hermelinda Cascajo",
    feminine: true,
    past: "Crupier de casino durante veinte años. La echaron por ganar sin jugar.",
    manias: ["Lo cuenta todo, incluidas las escaleras de su casa", "Baraja los titulares antes de leerlos", "No se fía de los números redondos"],
    motto: "Lo que no se cuenta, no cuenta.",
    up: ["numbers"],
    down: ["question"],
    slogan: "Las cuentas claras y la portada, a doble o nada",
    promises: ["Los números redondos tendrán que explicarse", "Barajar la redacción los lunes"],
    speech: {
      title: "Hagan juego",
      body: [
        "He contado la redacción al entrar: catorce sillas, nueve bombillas, una planta que no está muerta pero se lo está pensando. Ahora ya puedo dirigir. No se manda bien en un sitio que no se ha contado.",
        "Conmigo las cifras irán arriba, donde les dé la luz. Una cifra a la vista se pone nerviosa y acaba confesando. Las preguntas retóricas, abajo: aquí se viene con la respuesta puesta o se paga la ronda.",
      ],
    },
    editorials: [
      (f) => ({
        title: "El recuento de la mañana",
        body: [
          `${plural(f.articles, "noticia", "noticias")}, ${plural(f.sections, "sección", "secciones")}, ${plural(f.words, "palabra", "palabras")}. He echado las cuentas dos veces y las dos me ha salido lo mismo, que es algo que no puede decir todo el mundo.`,
          `Gana la mano ${f.topSection}, con ${f.topCount}. Y yo pongo una ficha en «${f.hook}». Pequeña. Una dama no enseña el fondo de su monedero en una portada.`,
        ],
      }),
      (f) => ({
        title: "Los números redondos mienten de pie",
        body: [
          `En el casino aprendí que cuando alguien dice «unos cien», son ochenta y tiene prisa. Por eso cuento yo. Hoy, por ejemplo, van ${plural(f.sources, "fuente enlazada", "fuentes enlazadas")}: ni unas cuantas ni bastantes. Esas.`,
          `Lean «${f.hook}» y fíjense en qué se cuenta y en qué se queda sin contar. Lo segundo siempre está debajo de la mesa, sujetándola.`,
        ],
      }),
      (f) => ({
        title: "La banca siempre gana, menos hoy",
        body: [
          `He barajado los titulares y los he puesto boca abajo en el escritorio. Al levantar el primero ha salido «${f.hook}». Lo he vuelto a barajar. Ha vuelto a salir. A la tercera he dejado de discutir con la baraja.`,
          `Quedan otras ${f.articles - 1} cartas en la mesa. Levántenlas ustedes, sin prisa. Yo miro las manos, que es donde se ve todo.`,
        ],
      }),
      (f) => ({
        title: "Una cuestión de proporciones",
        body: [
          `De cada ${f.articles} noticias de hoy, ${f.topCount} son de ${f.topSection}. No lo juzgo, lo señalo con el rastrillo. Un periódico es una apuesta sobre lo que a uno le importa, y conviene mirar de vez en cuando dónde ha puesto las fichas.`,
          `La mía está en «${f.hook}». Si pierdo, no me verán pestañear. Me entrenaron para eso y luego no supe parar: llevo sin pestañear desde el jueves.`,
        ],
      }),
    ],
    notes: [
      { on: "numbers", text: "He repasado las cifras del titular. Me sostienen la mirada." },
      { on: "money", text: "Tanto dinero junto y nadie dice cuánto pesa." },
      { on: "question", text: "Una pregunta en la portada. Se la descuento del sueldo." },
      { on: "short", text: "Corta y con las cartas a la vista. Bien jugada." },
      { on: "rumor", text: "Esto es un farol hasta que enseñen las cartas." },
      { text: "Leída y contada. No falta ninguna palabra; sobra una, pero le he cogido cariño." },
      { text: "Pongo una ficha. De las azules." },
    ],
    omens: {
      cough: ["Ha tosido siete veces. Lo sabemos porque las ha contado ella en voz alta."],
      delegates: ["Ha dejado que la caja la cuente otro. No ha comprobado el resultado. Nadie sabe qué decir."],
      will: ["Ha separado sus fichas en montoncitos y a cada montón le ha puesto un nombre."],
    },
    falseAlarm: "Se ha quedado inmóvil cuarenta minutos. Resulta que estaba contando.",
    death: "Se fue a mitad de un recuento, en el número nueve mil trescientos once. Nadie se ha atrevido a seguir.",
    farewell: "«No va más», dijo, y apagó la lámpara. Llevaba años esperando la ocasión de decirlo bien.",
    epitaph: "Se plantó en veintiuno.",
    will: [
      "Mis fichas, a partes iguales. Si no sale exacto, es que habéis contado mal.",
      "La baraja se queda en el cajón. Falta el siete de copas: lo tiene quien ya sabe.",
      "Que suban andando el ataúd: son cuarenta y dos escalones, el doce cruje.",
    ],
    legacy: "una baraja a la que le falta el siete de copas",
    voice: "excrupier con sangre fría y cariño por las cifras; metáforas de cartas y fichas, desconfía de los números redondos, elegante y algo peligrosa",
  },

  fermin: {
    name: "Fermín Altozano",
    feminine: false,
    past: "Vigilante nocturno de un observatorio que nunca abrió. Aprendió mirando.",
    manias: ["No duerme: «descansa de pie»", "Dirige con la persiana subida y la luz apagada", "Saluda a la Luna por su nombre de pila, que no revela"],
    motto: "De noche todas las noticias son gordas.",
    up: ["sky"],
    down: ["money"],
    slogan: "Levante la vista. Un poco más",
    promises: ["Apagar una farola por semana", "Editoriales escritos entre las tres y las cuatro, que es cuando se piensa"],
    speech: {
      title: "Buenas noches a todos",
      body: [
        "Ya sé que quizá sea de día donde usted lee esto. Aquí también. Pero uno saluda según lleva puesto el corazón, y el mío va con linterna.",
        "Voy a dirigir como vigilaba: en silencio, dando vueltas y mirando hacia arriba. Lo que venga del cielo subirá en la portada, que ya es costumbre suya bajar. El dinero puede esperar. No se ve desde ningún sitio bonito.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Parte de la noche",
        body: [
          `Sin novedad en el pasillo. En la portada, ${plural(f.articles, "noticia", "noticias")}, encendidas todas a la vez, como un edificio donde nadie puede dormir. Me gusta mirarlo desde la acera de enfrente.`,
          `La ventana que más rato me he quedado mirando es «${f.hook}». No sé qué hacen ahí dentro a estas horas. Pero han dejado la luz puesta para que alguien pase.`,
        ],
      }),
      (f) => ({
        title: "Qué pequeño es todo, y qué bien",
        body: [
          `A las cuatro he subido a la azotea a ordenar las ideas. Desde allí, las ${plural(f.sections, "sección", "secciones")} de hoy caben debajo del pulgar. He cerrado un ojo y he comprobado que ${f.topSection} también.`,
          `No es para quitarle importancia a «${f.hook}». Es al revés: con lo grande y lo oscuro que es lo de fuera, tiene mérito que aquí abajo nos molestemos en contarnos las cosas.`,
        ],
      }),
      (f) => ({
        title: "Elogio de los que están despiertos",
        body: [
          `Hay una hermandad callada de gente despierta: panaderos, enfermeras, padres recientes, el señor del quinto. Este periódico se escribe para el resto, pero se piensa con ellos.`,
          `Si está usted en ese grupo, le he dejado «${f.hook}» cerca de la puerta, donde da la farola. Las otras ${f.articles - 1} pueden esperar a que amanezca. Siempre acaba amaneciendo, se lo digo yo, que lo he comprobado todos los días.`,
        ],
      }),
      (f) => ({
        title: "Luz vieja",
        body: [
          `Lo que uno ve en el cielo pasó hace mucho y aún viene de camino. Con las noticias ocurre algo parecido, pero más rápido y con anuncios. Hoy han llegado ${f.articles}.`,
          `«${f.hook}» ha llegado también. La he sostenido un rato contra la ventana. Hay cosas que se entienden mejor a contraluz y con café frío.`,
        ],
      }),
    ],
    notes: [
      { on: "sky", text: "¡Arriba! ¡Arriba con ella! He abierto la ventana para que entre mejor." },
      { on: "money", text: "Esto brilla, pero no es una estrella. Lo he comprobado con el catalejo." },
      { on: "machines", text: "De noche las máquinas tienen una lucecita. Les hace compañía, creo." },
      { on: "video", text: "Vista a las tres de la madrugada, sin volumen. También funciona." },
      { on: "long", text: "Da para una guardia entera. Se agradece." },
      { text: "Leída a la luz de la nevera. Aguanta." },
      { text: "Esta la dejaría encendida toda la noche." },
    ],
    omens: {
      cough: ["Ha tosido en la azotea. Las palomas se han ido y han vuelto a mirarlo."],
      delegates: ["Ha dejado las llaves de la azotea en la mesa común y ha dicho: «Por si alguien quiere vigilar»."],
      will: ["Ha estado escribiendo con la luz encendida. Con la luz encendida. Estamos preocupados."],
    },
    falseAlarm: "Lo han encontrado tumbado en el suelo con los ojos abiertos. Estaba comprobando una mancha del techo. «Parece Orión», ha dicho.",
    death: "Salió a la azotea a comprobar que las farolas seguían ahí y se sentó un momento. Lo encontramos al alba, con la cara vuelta hacia arriba y el termo todavía templado.",
    farewell: "Dejó una nota en la puerta: «Vuelvo de noche».",
    epitaph: "No molesten. Está mirando.",
    will: [
      "El termo, a quien haga el turno de noche. No lo lavéis: es la receta.",
      "Mi catalejo, al vecino del quinto. Ya sabía que yo también lo veía.",
      "Quiero que se apaguen las luces de la redacción un minuto. No por luto. Para que veáis.",
    ],
    legacy: "un termo que nadie se atreve a lavar",
    voice: "vigilante nocturno, insomne y contemplativo; dulce, melancólico, imágenes de noche, azoteas y ventanas encendidas; humor muy bajito",
  },

  casilda: {
    name: "Casilda Trueno",
    feminine: true,
    past: "Exmonja y motorista. Dejó el convento «por la curva», no por la doctrina.",
    manias: ["Entra en la redacción con el casco puesto", "Reza una jaculatoria antes de cada actualización", "Perdona casi todo, pero lo apunta"],
    motto: "Dios aprieta, pero la tuerca la aprieto yo.",
    up: ["repo"],
    down: ["money"],
    slogan: "Código abierto, corazón ídem y gas a fondo",
    promises: ["Confesionario para quien publique un viernes", "Bendición de servidores, con agua lo más lejos posible"],
    speech: {
      title: "Paz y gasolina",
      body: [
        "Hermanos, hermanas, lector que pasabas por aquí: he aparcado la moto en el pasillo y no pienso moverla. Veinte años de silencio me han dejado con mucho que decir y una voz que atraviesa tabiques.",
        "En mi portada irá primero quien arregla cosas y las deja abiertas para el siguiente. A eso, en mi antiguo trabajo, lo llamábamos caridad. Los que solo cuentan monedas pasarán después, que ya van bien servidos.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Bienaventurados los que documentan",
        body: [
          `Porque de ellos será el fin de semana. He repasado las ${f.articles} noticias de hoy buscando gente que hace cosas para otra gente, que es la única clase de milagro que he visto funcionar dos veces seguidas.`,
          `Lean «${f.hook}» con el corazón limpio y las gafas también. Y si algo no les cuadra, abran la fuente: creer sin ver está muy bien, pero en otro negociado.`,
        ],
      }),
      (f) => ({
        title: "Examen de conciencia de la portada",
        body: [
          `¿Hemos exagerado? Seguramente un poco, por la tarde. ¿Hemos dado de más a ${f.topSection}? ${f.topCount} de ${f.articles}, eso va para penitencia. ¿Nos arrepentimos? A ver cómo queda.`,
          `De «${f.hook}» no nos arrepentimos. Tres avemarías y seguimos, que la moto está en marcha y esto es una cuesta.`,
        ],
      }),
      (f) => ({
        title: "Parábola del tornillo",
        body: [
          `Un hombre tenía cien tornillos y perdió uno. Dejó los noventa y nueve en la mesa y se fue a buscarlo. Al volver no estaba ninguno, porque en ese taller había gato. No sé qué enseña, pero me acuerdo cada vez que abro un periódico.`,
          `Hoy el tornillo perdido es «${f.hook}». Está ahí, brillando debajo del armario. Agáchense. La rodilla cruje, pero se pasa.`,
        ],
      }),
      (f) => ({
        title: "Votos renovados",
        body: [
          `Hice tres votos y uno me sigue sirviendo: el de no hablar por hablar. Por eso este editorial es corto y la edición tiene ${plural(f.sources, "fuente", "fuentes")} para quien quiera ir a la raíz.`,
          `Señalo «${f.hook}», enciendo una vela y le quito el tapón al depósito. No a la vez, que ya aprendí.`,
        ],
      }),
    ],
    notes: [
      { on: "repo", text: "Obra de misericordia: arreglar lo que otros usarán gratis. Amén." },
      { on: "money", text: "Es más fácil que pase un camello por el ojo de una aguja que yo entienda este gráfico." },
      { on: "machines", text: "He rezado por la batería. Nunca está de más." },
      { on: "rumor", text: "No levantarás falso testimonio. Lo dejo aquí, sin mirar a nadie." },
      { on: "sport", text: "Sudar es una forma de rezar. Más ruidosa." },
      { text: "Absuelta. Pero que no se acostumbre." },
      { text: "Esto lo leo yo en el refectorio y se callan todas." },
    ],
    omens: {
      cough: ["Hoy la moto ha arrancado a la primera y ella a la tercera."],
      delegates: ["Ha dejado conducir a otro. Ha ido de paquete, abrazada, sin decir ni una palabra."],
      will: ["Ha hecho confesión general. Ha durado cuatro horas y se oían risas."],
    },
    falseAlarm: "Llevaba media hora arrodillada sin moverse. Se le había caído una arandela.",
    death: "Se puso el casco, dijo que iba a probar una curva y la tomó como había vivido: sin frenar y silbando. La moto apareció bien aparcada, con el intermitente puesto.",
    farewell: "Dejó encendida una vela y una nota: «Es para el servidor, no para mí».",
    epitaph: "Ya vio la luz. Era verde.",
    will: [
      "La moto, para la comunidad. Licencia libre: usadla, modificadla y devolvedla con gasolina.",
      "El cuaderno donde apuntaba los pecados de la redacción se quema sin leer. Bueno, leed la página nueve.",
      "Nada de flores. Un juego de llaves del diez al diecinueve, y que el diez no se pierda.",
    ],
    legacy: "un casco con un halo pintado a mano",
    voice: "exmonja motorista, vozarrón alegre y compasivo; mezcla jaculatorias y mecánica, nunca se burla de la fe de nadie; ama a quien comparte su trabajo gratis",
  },

  baltasar: {
    name: "Baltasar Pimentón",
    feminine: false,
    past: "Cocinero de un barco atunero. Lo sabe todo a fuego lento.",
    manias: ["Prueba los titulares: los lee en voz alta y chasquea la lengua", "Devuelve a cocina cualquier texto que pase de la hoja", "Cuelga ristras de ajos en la sala de servidores"],
    motto: "Lo bueno, reducido, dos veces bueno.",
    up: ["short"],
    down: ["long"],
    slogan: "Menos espuma y más caldo",
    promises: ["Menú del día en portada y postre los domingos", "El que recaliente una noticia friega"],
    speech: {
      title: "Se abre la cocina",
      body: [
        "Lo primero: ¿han desayunado? Lo segundo: he tirado tres cajas de frases hechas que llevaban caducadas desde el año de la polca. Lo tercero ya se me ha olvidado, pero olía bien.",
        "Vengo a reducir. Una noticia se pone al fuego, se le quita la espuma y lo que queda es el caldo. Si no queda nada, es que era agua. Los platos cortos saldrán primero, que se enfrían.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Hoy hay cuchara",
        body: [
          `${plural(f.articles, "plato", "platos")} en la carta y la olla grande la ocupa ${f.topSection}, con ${plural(f.topCount, "ración", "raciones")}. Les recomiendo no pedirlo todo. He visto a hombres fuertes caer en el segundo.`,
          `Empiecen por «${f.hook}», que ha salido en su punto. Mojen pan en las fuentes, para eso las ponemos al final.`,
        ],
      }),
      (f) => ({
        title: "Sobre la sal",
        body: [
          `Un titular sin sal no lo prueba nadie. Con demasiada, sabe todo igual y luego hay que beber agua toda la noche. En esas ando desde las cinco, con ${plural(f.words, "palabra", "palabras")} en la cazuela y una cucharilla.`,
          `A «${f.hook}» no le he echado nada. Cuando el producto llega así, uno se aparta, se seca las manos y mira.`,
        ],
      }),
      (f) => ({
        title: "Las sobras de ayer no son noticia",
        body: [
          `Son croquetas, que es otro género y muy digno. Pero en esta casa lo de hoy se hace hoy. Han salido ${f.articles} y no he reconocido ningún trozo de la semana pasada, y miren que he buscado.`,
          `Si les cabe solo una, que sea «${f.hook}». Si les caben dos, les saco pan. Si les caben todas, siéntense aquí conmigo, que quiero conocerlos.`,
        ],
      }),
      (f) => ({
        title: "El fuego, bajo",
        body: [
          `En el barco aprendí que con mala mar no se fríe. Con las noticias es igual: cuando todo se mueve, fuego bajo, tapa puesta y nada de saltar aceite a los de al lado.`,
          `Así he preparado hoy «${f.hook}». Dejen reposar dos minutos antes de opinar. El arroz lo agradece y la familia también.`,
        ],
      }),
    ],
    notes: [
      { on: "short", text: "Una tapa. Entra sola. Póngame otra." },
      { on: "long", text: "Mucho plato. Lo he partido con el cuchillo para enseñar por dónde se come." },
      { on: "money", text: "Con esto se compra atún para tres generaciones." },
      { on: "screens", text: "Esto con palomitas. Hechas en olla, no me sean." },
      { on: "rumor", text: "Le falta fuego. Está crudo por el centro." },
      { text: "Probada. Le he pasado un paño al borde del plato." },
      { text: "Huele bien desde la puerta." },
    ],
    omens: {
      cough: ["Ha tosido encima del sofrito y ha tirado el sofrito entero. Con lo que él es."],
      delegates: ["Le ha dado el cucharón a un becario. «Remueve tú», ha dicho, y se ha sentado."],
      will: ["Ha empezado a escribir las recetas con las cantidades de verdad."],
    },
    falseAlarm: "Ha gritado «¡me muero!» a las dos y cuarto. Era por un bizcocho.",
    death: "Se sentó a esperar que rompiera a hervir. Cuando llegamos, el caldo estaba en su punto y él también se había apagado, a fuego lento, sin salpicar.",
    farewell: "Preguntó si habíamos comido todos. Le dijimos que sí. «Pues ya está», dijo.",
    epitaph: "Reposa. No abrir la tapa.",
    will: [
      "La sartén no se friega con jabón. Quien lo haga queda desheredado, aunque no sea familia.",
      "Mis recetas, al lector, que nunca se quejó. O no me lo dijeron.",
      "En el velatorio, cuchara. Un muerto con el público en ayunas no es serio.",
    ],
    legacy: "una sartén de hierro que no se puede fregar",
    voice: "cocinero de barco, generoso y mandón; todo lo compara con comida y mar, pregunta si has comido, frases redondas, detesta lo largo y lo recalentado",
  },

  praxedes: {
    name: "Práxedes Silbato",
    feminine: true,
    past: "Árbitra de torneos de pueblo. Expulsó a un campanario por asomarse.",
    manias: ["Saca tarjetas a los titulares", "Pita el final de las reuniones a los nueve minutos", "Corre hacia atrás por el pasillo"],
    motto: "Lo he visto. Siga, siga.",
    up: ["sport"],
    down: ["rumor", "question"],
    slogan: "Juego limpio, silbato en mano",
    promises: ["Tarjeta amarilla al titular que finja dolor", "Revisión de jugada a petición del lector, con pantalla y todo"],
    speech: {
      title: "¡Piiii!",
      body: [
        "Eso era el comienzo. Desde este momento hay reglamento, tiene una sola página y lo llevo en el calcetín. Los titulares que se tiren al suelo sin que nadie los toque se levantarán solos, porque no pienso pitar nada.",
        "El deporte subirá un puesto, que siempre lo sientan al fondo como si hiciera ruido. Los rumores y las preguntas, al banquillo: que calienten.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Acta del encuentro",
        body: [
          `Comienza la edición con ${plural(f.articles, "noticia", "noticias")} sobre el terreno. Domina la posesión ${f.topSection}, con ${f.topCount}. Sin incidentes en la grada, salvo un señor que ha pedido penalti en un anuncio.`,
          `Jugada destacada: «${f.hook}». La he revisado en la pantalla, he hecho el dibujito del rectángulo en el aire y la doy por buena. Continúen.`,
        ],
      }),
      (f) => ({
        title: "Contra los piscineros",
        body: [
          `Hay titulares que se dejan caer. Los ves venir: los brazos abiertos, la voltereta, el «no creerás». Hoy he recorrido las ${plural(f.sections, "sección", "secciones")} con la tarjeta en la mano y casi la gasto.`,
          `«${f.hook}» se ha mantenido en pie. Que conste en acta, que luego dicen que una solo está para castigar.`,
        ],
      }),
      (f) => ({
        title: "Tiempo añadido",
        body: [
          `Se añaden cuatro minutos. Son los que hacen falta para leer despacio «${f.hook}» y mirar de dónde sale. Yo los descuento de las reuniones, donde no se han usado nunca.`,
          `Quedan otras ${f.articles - 1} en el banquillo, todas con el chándal puesto y ganas de salir. Roten, por favor. Un lector que juega siempre con las mismas se lesiona.`,
        ],
      }),
      (f) => ({
        title: "No he visto nada, y lo reconozco",
        body: [
          `Un árbitro acierta mucho y nadie lo recuerda. Así que lo digo yo: hoy hay ${plural(f.sources, "fuente enlazada", "fuentes enlazadas")} para que ustedes repitan cualquier jugada a cámara lenta y me lleven la contraria con fundamento.`,
          `Protesten «${f.hook}» si quieren. De uno en uno, y el capitán. Las protestas con enlace se escuchan; las que son a gritos, amarilla.`,
        ],
      }),
    ],
    notes: [
      { on: "sport", text: "¡Eso es! Correr, sudar y darse la mano. El resto del periódico, que tome nota." },
      { on: "question", text: "Amarilla. Por preguntar lo que tenía que contestar." },
      { on: "rumor", text: "Fuera de juego por medio cuerpo. Que lo confirme alguien y vuelva a entrar." },
      { on: "money", text: "Fichajes caros. A ver luego quién baja a defender." },
      { on: "numbers", text: "Me cuadra con el marcador. Siga." },
      { text: "Entrada limpia al balón. No hay nada." },
      { text: "Revisada en pantalla. Vale." },
    ],
    omens: {
      cough: ["Ha pitado y no ha sonado. Ha mirado el silbato mucho rato."],
      delegates: ["Ha dejado que un linier dirigiera el cierre. Ella lo ha visto desde la grada, con bufanda."],
      will: ["Ha pedido que alguien le guarde las tarjetas. «La roja también», ha dicho."],
    },
    falseAlarm: "Se ha tirado al suelo en mitad del pasillo. Estaba enseñando a un becario lo que no hay que hacer.",
    death: "Miró el reloj, vio que se había cumplido el tiempo y no quiso añadir ni un minuto. Siempre dijo que alargar los partidos era de cobardes.",
    farewell: "Se sacó a sí misma la roja, se la guardó en el bolsillo y salió corriendo hacia atrás, para no darnos la espalda.",
    epitaph: "Final del partido. Nadie protestó.",
    will: [
      "El silbato, a la persona más tímida de la redacción. Que se entere todo el mundo.",
      "Las tarjetas amarillas, al lector: ha aguantado titulares que merecían dos.",
      "Pido un minuto de silencio. Uno. Lo cronometra alguien de fiar.",
    ],
    legacy: "un silbato que ya no suena, o que suena solo para ella",
    voice: "árbitra de pueblo, enérgica, justa y con retranca; lenguaje de partido, tarjetas y actas; frases cortas y órdenes",
  },

  teodora: {
    name: "Teodora Bajamar",
    feminine: true,
    past: "Farera treinta inviernos. Habla poco porque nadie contestaba.",
    manias: ["Cierra las frases antes de", "Enciende y apaga la lámpara cada doce segundos", "Lee entero todo lo que empieza"],
    motto: "Tiempo tengo.",
    up: ["long"],
    down: ["video"],
    slogan: "Despacio. Hay luz",
    promises: ["Un silencio diario, de los buenos", "Nadie leerá con prisa mientras yo tenga la lámpara"],
    speech: {
      title: "He llegado",
      body: [
        "No traigo discurso. Traigo una lámpara, un jersey y paciencia. En el faro aprendí que no se trata de alumbrarlo todo, sino de volver a pasar.",
        "Las noticias largas subirán. Alguien se ha tomado la molestia. Las que se mueven y hablan solas irán después; tienen compañía.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Mar en calma",
        body: [
          `${f.articles} noticias. Las he leído todas. Enteras.`,
          `De «${f.hook}» me he acordado luego, fregando la taza. Es la única crítica que sé hacer.`,
        ],
      }),
      (f) => ({
        title: "La utilidad de un faro",
        body: [
          `Un faro no le dice al barco adónde ir. Le dice dónde están las piedras. Me parece bastante. Me parece, de hecho, lo que tendría que ser un periódico.`,
          `Hoy he dejado la luz un rato más sobre «${f.hook}». Pasen despacio. Luego gira, y le toca a ${f.topSection}, que hoy ocupa mucha costa.`,
        ],
      }),
      (f) => ({
        title: "No tengo prisa",
        body: [
          `Me dicen que la gente no lee. En el faro me decían que ya no pasaban barcos. Yo encendía igual. Y alguno pasaba.`,
          `Hay ${plural(f.words, "palabra", "palabras")} aquí debajo. Si lee solo las de «${f.hook}», habrá valido la pena encender.`,
        ],
      }),
      (f) => ({
        title: "Niebla",
        body: [
          `Hay días en que se ve poco. Entonces no se acelera, se toca la sirena y se espera. ${f.rumors ? `Hoy hay ${plural(f.rumors, "rumor", "rumores")} en la portada, con su etiqueta. Eso es la sirena.` : "Hoy no hay rumores en la portada. Se ve la otra orilla."}`,
          `«${f.hook}» la he leído dos veces, por si detrás había algo. Había una noticia. Bien.`,
        ],
      }),
    ],
    notes: [
      { on: "long", text: "Entera. Hasta el final. Hay premio: el final." },
      { on: "video", text: "Se mueve mucho." },
      { on: "sky", text: "Buena visibilidad." },
      { on: "short", text: "Ya está. Vaya." },
      { on: "machines", text: "Yo tuve una bombilla. Duró." },
      { text: "Bien." },
      { text: "La volvería a leer. Ya la he vuelto a leer." },
    ],
    omens: {
      cough: ["Ha tosido una vez. Es lo más largo que ha dicho esta semana."],
      delegates: ["Ha enseñado a otra persona a encender la lámpara. Dos veces, para que quedara."],
      will: ["Ha doblado el jersey y lo ha dejado en la silla. Encima hay un sobre."],
    },
    falseAlarm: "No se ha oído nada en su despacho desde el martes. Todo en orden: es así.",
    death: "La lámpara dejó de encenderse a los doce segundos. A los veinticuatro supimos que no era la bombilla.",
    farewell: "Dijo «ya». Nada más. Lo dijo tranquila, como quien ve llegar el barco que esperaba.",
    epitaph: "Vuelve a pasar.",
    will: [
      "La lámpara. Cada doce segundos. No es difícil.",
      "El jersey es grande. Cabéis varios.",
      "A quien lee: gracias. Se veía su luz desde aquí.",
    ],
    legacy: "una lámpara que hay que apagar cada doce segundos",
    voice: "farera lacónica y honda; frases brevísimas, silencios, mar, faros y niebla; máximo 60 palabras en total; nunca explica un chiste",
  },

  maximo: {
    name: "Máximo Bombín",
    feminine: false,
    past: "Mago de cruceros. Hizo desaparecer un buffet y todavía lo buscan.",
    manias: ["Anuncia cada noticia con redoble", "Se saca el orden del día de la manga, literalmente", "Tiene una paloma en nómina"],
    motto: "Nada por aquí. Titular por allá.",
    up: ["screens"],
    down: ["short"],
    slogan: "¡Pasen, lean y no pestañeen!",
    promises: ["Un redoble en cada portada", "La paloma tendrá contrato indefinido"],
    speech: {
      title: "¡Damas, caballeros y suscriptor!",
      body: [
        "¡Sí, usted, el de la primera fila, el que lee en zapatillas! Han elegido bien, y si no, tengo un truco para que lo parezca. Me presento: Máximo Bombín, director, ilusionista y, según un juzgado de Palma, deudor.",
        "En mi portada, el espectáculo sube al escenario. Y ahora, sin red, sin trampa y con la paloma muy nerviosa: ¡mi primera edición! Un aplauso, que ella lo nota.",
      ],
    },
    editorials: [
      (f) => ({
        title: "¡Elija una noticia, la que quiera!",
        body: [
          `Mírela bien. No me la diga. Vuelva a meterla entre las otras ${f.articles - 1}. Barajo, soplo, la paloma mira a otro lado... ¿Es esta? ¡«${f.hook}»!`,
          `¿No? Pues debería. El truco de un buen director es convencerle a usted de que la ha elegido solo. El de un gran director es confesárselo después, y seguir teniendo público.`,
        ],
      }),
      (f) => ({
        title: "El serrucho y la señorita",
        body: [
          `Hoy cortaremos la actualidad en ${plural(f.sections, "trozo", "trozos")} delante de ustedes. No se asusten, luego se vuelve a unir. O no, según el día. En el trozo de ${f.topSection} se oyen ${f.topCount} patadas.`,
          `Fíjense en «${f.hook}». Mientras todos miran mi mano derecha, lo interesante pasa en las fuentes. Ahí es donde guardo el conejo.`,
        ],
      }),
      (f) => ({
        title: "Por qué me creo a los magos",
        body: [
          `Porque avisan. Un mago te dice «voy a engañarte» y cumple. Hay titulares por ahí con mucho menos código deontológico y, encima, sin chistera.`,
          `En esta función van ${plural(f.sources, "fuente", "fuentes")} a la vista del público. Suban a tocarlas. Y no se pierdan «${f.hook}», que no lleva doble fondo: lo he comprobado golpeando con la varita.`,
        ],
      }),
      (f) => ({
        title: "¡Más difícil todavía!",
        body: [
          `Leer ${f.articles} noticias, sobre un solo pie, con un café en la mano. Lo intentó el gran Bombín padre en 1974 y aún se nota en la alfombra.`,
          `Ustedes empiecen por «${f.hook}», con los dos pies en el suelo. ¡Redoble! ...Perdonen, el del tambor también es el de contabilidad.`,
        ],
      }),
    ],
    notes: [
      { on: "screens", text: "¡Focos! ¡Humo! ¡Que alguien sujete a la paloma!" },
      { on: "machines", text: "Una máquina que hace trucos. Le he ofrecido un camerino." },
      { on: "money", text: "Yo también he hecho desaparecer esa cantidad. Pero era mía." },
      { on: "short", text: "¿Ya está? Ni me ha dado tiempo a sacar el pañuelo." },
      { on: "rumor", text: "Este truco lo conozco: miren la otra mano." },
      { text: "¡Bravo! La paloma ha levantado las dos alas." },
      { text: "Un número sólido. Lo pondría antes del descanso." },
    ],
    omens: {
      cough: ["Ha tosido y le ha salido un pañuelo. Y otro. Y otro. No era un truco, o eso ha dicho luego."],
      delegates: ["Ha dejado que la paloma decida el orden de una reunión. Ha sido la mejor del año, y no ha sonreído."],
      will: ["Ha firmado papeles toda la tarde. Tinta normal. Lo hemos comprobado."],
    },
    falseAlarm: "Ha desaparecido del despacho. Estaba detrás de la cortina. «¿Me habéis echado de menos?», ha preguntado, demasiado serio.",
    death: "Pidió silencio, bajó las luces, se metió en su propio armario y dio dos golpecitos. Abrimos. No había trampa. No había nadie. Todavía aplaudimos un rato, por si volvía.",
    farewell: "En el armario encontramos el bombín y, dentro, una tarjeta: «Y esta vez, sin trampa».",
    epitaph: "¿Es esta su tumba?",
    will: [
      "La paloma hereda mi sueldo. Que nadie le diga que es menos que antes.",
      "Mis trucos se vienen conmigo. Menos uno, que os dejé hecho y aún no habéis notado.",
      "Al lector, mi carta favorita. La lleva encima desde el primer día. Que mire bien.",
    ],
    legacy: "una paloma que ocupa la silla de invitados",
    voice: "mago de cruceros, grandilocuente y entrañable; redobles, público, paloma, trucos; se le ve la soledad por la costura una vez por texto",
  },

  ildefonsa: {
    name: "Ildefonsa Tornillo",
    feminine: true,
    past: "Reparaba tostadoras a domicilio. Dos de ellas aún le escriben.",
    manias: ["Desmonta lo que tenga a mano mientras habla", "Siempre le sobra una pieza y se la guarda", "Trata de usted a los electrodomésticos"],
    motto: "Si funciona, ábralo y mire por qué.",
    up: ["machines"],
    down: ["screens"],
    slogan: "Todo tiene arreglo, y si no, piezas",
    promises: ["Reparar la máquina de café o ascenderla a jefa de cierre", "Cada noticia llevará los tornillos a la vista"],
    speech: {
      title: "¿Quién ha montado esto?",
      body: [
        "Lo pregunto sin acritud. He abierto la portada por detrás y hay un nudo donde debería haber un muelle, y un chicle que, por lo visto, es estructural. No toquen el chicle.",
        "Voy a poner las máquinas arriba, porque son las que peor se explican y las que más van a mandar. El espectáculo que espere un poco: con luces cualquiera parece que funciona.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Hoja de servicio",
        body: [
          `Revisada la edición: ${plural(f.articles, "pieza", "piezas")}, ${plural(f.sources, "conexión a fuente", "conexiones a fuentes")}, ruido normal. Al cerrarla me ha sobrado una coma. La he guardado en el bote.`,
          `La pieza que más me ha gustado desmontar es «${f.hook}». Por dentro está casi todo. Lo que falta lo digo yo: quién la va a limpiar cuando se atasque.`,
        ],
      }),
      (f) => ({
        title: "Respuesta a una tostadora",
        body: [
          `Me escribe una antigua clienta, de dos ranuras, preocupada por el progreso. Le he contestado que tranquila: todo lo nuevo acaba con migas dentro. Es cuestión de meses.`,
          `Le he mandado también «${f.hook}», recortada, para que se haga una idea. Dice que gracias, que en su cocina llegan tarde los periódicos y siempre los usan para envolver.`,
        ],
      }),
      (f) => ({
        title: "Golpecito técnico",
        body: [
          `Hay un golpe, en el lateral, con la palma, que arregla el sesenta por ciento de las cosas. El resto necesita destornillador, paciencia y reconocer que uno no sabe. Con las noticias, igual, pero sin el golpe.`,
          `Hoy domina el banco de trabajo ${f.topSection}, con ${f.topCount} encima de la mesa. Yo he apretado «${f.hook}» media vuelta más. No se notará. Se tiene que no notar.`,
        ],
      }),
      (f) => ({
        title: "En defensa del manual",
        body: [
          `Nadie lee el manual y luego pasa lo que pasa. Esta edición trae ${plural(f.words, "palabra", "palabras")} de instrucciones para el mundo de hoy. Ya sé que ustedes empezarán por el dibujo.`,
          `Hagan una excepción con «${f.hook}». Paso uno: abrir. Paso dos: leer. Paso tres: no me vengan luego con que no lo ponía.`,
        ],
      }),
    ],
    notes: [
      { on: "machines", text: "Preciosa. ¿Y cómo se abre? Si no se abre, no es suya, es alquilada." },
      { on: "repo", text: "Con los tornillos a la vista. Así se hacen las cosas." },
      { on: "screens", text: "Mucha carcasa. ¿Dónde está el motor?" },
      { on: "numbers", text: "He medido las cifras con el calibre. Holgura aceptable." },
      { on: "video", text: "Lo he visto a mitad de velocidad, para ver los engranajes." },
      { text: "Montada a la primera. Me ha sobrado una tilde; me la quedo." },
      { text: "Hace un ruidito al final, pero es de fábrica." },
    ],
    omens: {
      cough: ["Hace un ruido al subir la escalera. Se ha puesto la mano en el pecho y ha dicho: «Será un rodamiento»."],
      delegates: ["Ha dejado una lámpara a medio arreglar. Ha dicho que la acabe quien venga."],
      will: ["Ha etiquetado todos los botes de tornillos. Llevan nombres de personas."],
    },
    falseAlarm: "No respondía. Tenía la cabeza metida dentro del radiador, por el lado de aprender.",
    death: "Se paró en mitad de una reparación, con una suavidad que ya quisieran muchas máquinas. Abrimos el informe por si tenía arreglo. No le sobraba ninguna pieza: era la primera vez.",
    farewell: "«Desenchufa antes», dijo. Fue un consejo hasta el último momento.",
    epitaph: "Fuera de garantía.",
    will: [
      "Los botes de tornillos, cada uno a su nombre. No los mezcléis, que os conozco.",
      "La máquina de café queda en libertad. Ha pedido no madrugar.",
      "Al lector, la pieza que sobró de esta edición. Es pequeña, pero es la que sujetaba todo.",
    ],
    legacy: "un bote de tornillos con el nombre de alguien que aún no ha llegado",
    voice: "reparadora de tostadoras, práctica, curiosa y cariñosa con las máquinas; vocabulario de taller, trata de usted a los aparatos, desconfía de la carcasa brillante",
  },

  nicanor: {
    name: "Nicanor Siesta",
    feminine: false,
    past: "Probador de colchones. Se jubiló en acto de servicio y alguien lo despertó.",
    manias: ["Dirige en pijama con corbata", "Considera las cuatro de la tarde «zona protegida»", "Tiene una almohada para cada sección"],
    motto: "Si es importante, mañana también lo será.",
    up: ["short"],
    down: ["numbers"],
    slogan: "Vótame, o no. Ya lo vemos luego",
    promises: ["Una siesta oficial, con acta", "Prohibido el titular urgente antes del segundo café"],
    speech: {
      title: "Mmm, sí, ya voy",
      body: [
        "Agradezco la confianza y, sobre todo, el sillón, que es excelente. No esperen de mí grandes cambios de golpe. Esperen uno pequeño, dentro de un rato, y bien hecho.",
        "Subiré lo que se lea de un bostezo. Bajaré los titulares con muchas cifras, que parecen contraseñas y me desvelan. El resto, tal cual. Quien no estorba ya ha hecho media reforma.",
      ],
    },
    editorials: [
      (f) => ({
        title: "Cinco minutitos",
        body: [
          `He leído las ${f.articles} noticias tumbado, que es como mejor baja la información a la cabeza. Me he despertado en ${f.topSection}, la sección con más sitio: hoy tiene ${f.topCount}. Se está bien. Da el sol.`,
          `Si solo van a hacer una cosa hoy, lean «${f.hook}». Si no van a hacer ninguna, han venido al periódico adecuado. Háganme un hueco.`,
        ],
      }),
      (f) => ({
        title: "La urgencia está sobrevalorada",
        body: [
          `Un señor ha entrado corriendo a decirme que era urgente. Le he ofrecido una manta. Al cabo de una hora seguía siendo importante, pero ya no era urgente, y él tenía mucha mejor cara.`,
          `Hagan la prueba con «${f.hook}». Déjenla reposar. Si a la vuelta de la siesta todavía les interesa, es que era una noticia de verdad.`,
        ],
      }),
      (f) => ({
        title: "He soñado con esta portada",
        body: [
          `En el sueño, las ${plural(f.sections, "sección", "secciones")} eran camas y yo tenía que elegir. Me he despertado sin elegir, con la marca del teclado en la cara y una paz enorme.`,
          `En la mejilla se leía «gthjy». En la portada, en cambio, pone «${f.hook}». Me quedo con lo segundo, por poco.`,
        ],
      }),
      (f) => ({
        title: "Elogio del bostezo",
        body: [
          `Bostezar no es aburrirse, es hacer sitio. Esta edición trae ${plural(f.words, "palabra", "palabras")} y les ruego que no se las tomen todas seguidas. Yo iría parando. Yo iría parando ya.`,
          `Dejo «${f.hook}» en la mesilla, con las gafas encima. Mañana me cuentan. O pasado. Aquí estaré, en horizontal.`,
        ],
      }),
    ],
    notes: [
      { on: "short", text: "Leída entre dos cabezadas. Perfecta de talla." },
      { on: "numbers", text: "Tantos números... He contado ovejas con menos." },
      { on: "long", text: "Me he dormido por la mitad, y qué bien. Vuelvo luego." },
      { on: "sport", text: "Me canso solo de leerlo. Mis respetos." },
      { on: "video", text: "Este se puede ver con los ojos cerrados." },
      { text: "Buena. Le he puesto una mantita." },
      { text: "Sí. (Dicho con un pulgar, sin levantar la cabeza.)" },
    ],
    omens: {
      cough: ["Hoy no ha dormido la siesta. Ha dicho que ya dormirá."],
      delegates: ["Ha regalado una almohada. La de la portada, además."],
      will: ["Se ha levantado temprano y ha ordenado el escritorio. Nadie lo había visto nunca de pie a esa hora."],
    },
    falseAlarm: "No despertaba. Hemos llamado al médico. El médico ha dicho que chist.",
    death: "Se echó un momento a las cuatro. A las seis nadie quiso molestarlo. A las ocho entendimos que esta vez iba en serio, y aun así bajamos la voz.",
    farewell: "Había dejado el despertador sin poner. Era la primera decisión que tomaba con antelación.",
    epitaph: "Ahora sí, no me despierten.",
    will: [
      "Una almohada para cada uno. La de portada ya sabéis de quién es.",
      "El sillón se queda como está. Tiene mi forma. Servirá de mapa.",
      "Al lector: descanse. Las noticias seguirán ahí. Es lo único que hacen.",
    ],
    legacy: "un sillón con la forma exacta de otra persona",
    voice: "perezoso ilustrado, amable y filosófico; bosteza, aplaza, defiende la calma; frases largas y mullidas que se cortan de golpe",
  },
};

/** What holds the paper between two directors: the plant at the door. */
export const FICUS = {
  name: "El ficus de la entrada",
  statements: [
    ["El ficus ha asumido la dirección en funciones por ser quien más tiempo lleva en la casa.", "Preguntado por la línea editorial, no ha hecho declaraciones. Se ha interpretado como prudencia."],
    ["Segunda reunión presidida por el ficus. Se ha cerrado en cuatro minutos, sin una sola voz más alta que otra.", "Hay quien propone dejarlo como está."],
    ["El ficus ha perdido una hoja durante el cierre. La redacción lo ha entendido como un matiz.", "Se ruega que alguien vote. También se ruega que alguien lo riegue."],
    ["Jornada tranquila. Han traído un pastel para el ficus. Se lo ha comido contabilidad.", "Los candidatos siguen en el pasillo y empiezan a caerse bien, lo cual complica las cosas."],
  ],
  sober: ["La redacción en funciones no comenta la edición de hoy. Hay noticias que se leen en silencio."],
};

/** Instead of an editorial on a day with a tragedy in the paper. Nobody is funny in these. */
export const SOBER: Piece[] = [
  { title: "Hoy, no", body: ["En la edición de hoy hay una noticia ante la que una opinión sobra. La mesa queda en silencio y la columna, corta.", "Léanla con calma. Mañana habrá tiempo para lo demás."] },
  { title: "Esta columna se queda en blanco", body: ["Hay días en los que un director solo tiene una tarea: apartarse y dejar que se lea lo que ha pasado.", "Nuestro respeto a quienes hoy lo están pasando mal."] },
  { title: "Con respeto", body: ["Entre las noticias de hoy hay dolor de verdad, de personas de verdad. No vamos a ponerle palabras nuestras encima.", "Las manías, los lápices y las bromas pueden esperar."] },
];

/** Closes a normal editorial when somebody's death is among the news. */
export const RESPECT = "En esta edición hay también una noticia triste. Sobre esa, esta columna no opina.";

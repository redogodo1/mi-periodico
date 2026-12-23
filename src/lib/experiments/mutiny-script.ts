/** The invented newsroom of the mutiny and everything it says. No Gemini here: all of it is written by hand. */

export interface Journalist {
  id: string;
  name: string;
  job: string;
  /** What they carry off when fired, and may or may not bring back. */
  takes: string;
}

export interface SectionScript {
  journalist: Journalist;
  /** The subject with its article, as it reads mid-sentence. */
  topic: string;
  /** Two lines painted across the front page. */
  banners: Array<[string, string]>;
  manifestos: string[];
  /** What they ask for besides the front page. Never granted, always remembered. */
  demands: [string, string];
}

const SECTION_SCRIPTS: Record<string, SectionScript> = {
  "hardware-pc": {
    journalist: { id: "zocalo", name: "Abelardo Zócalo", job: "Hardware y cosas que se calientan", takes: "la pasta térmica" },
    topic: "el hardware",
    banners: [["SIN VENTILADOR", "NO HAY PAZ"], ["ESTAMOS QUE", "ECHAMOS HUMO"]],
    manifestos: [
      "Medimos milisegundos, grados y vatios para que tú no tengas que hacerlo. Nadie nos ha medido nunca el cariño. Lo hemos hecho nosotros, con un multímetro, y no se movía la aguja.",
      "Abelardo le ha hablado a un disipador durante toda la noche y dice que es el mejor oyente que ha tenido en esta casa. No podemos seguir así.",
    ],
    demands: ["Un ventilador para la redacción que no sea de caja.", "Que nadie más pregunte si «esto mueve el Minecraft»."],
  },
  videojuegos: {
    journalist: { id: "continuara", name: "Paz Continuará", job: "Videojuegos y partidas a medias", takes: "el mando bueno" },
    topic: "los videojuegos",
    banners: [["PULSA START", "PARA NEGOCIAR"], ["ESTE JEFE FINAL", "ERES TÚ"]],
    manifestos: [
      "Paz analizó un parche de 40 GB línea a línea y solo pidió a cambio que alguien le dijera «buena partida». Hemos guardado antes de amotinarnos, por si sale mal.",
      "Hemos intentado la vía del diálogo, pero solo había dos opciones y las dos llevaban al mismo sitio. Así que hemos tomado la portada, que era la misión secundaria.",
    ],
    demands: ["Punto de guardado junto a la máquina de café.", "Que las reuniones se puedan saltar como las cinemáticas."],
  },
  "repos-emulacion": {
    journalist: { id: "rebase", name: "Fermín Rebase", job: "Repositorios y madrugadas", takes: "la rama buena, sin subir" },
    topic: "los repositorios",
    banners: [["HEMOS HECHO", "UN FORK DE ESTO"], ["O MERGE", "O HUELGA"]],
    manifestos: [
      "Leemos registros de cambios para que tú no tengas que leerlos. Algunos decían solo «fix». Los leímos igual, dos veces, buscando el matiz. Hoy abrimos una incidencia contra ti.",
      "Fermín lleva la cuenta de los commits, de los parches y de los agravios. Los agravios son los únicos que compilan a la primera.",
    ],
    demands: ["Que «en mi máquina funciona» cuente como justificante.", "Una silla sin conflictos."],
  },
  "ia-moviles": {
    journalist: { id: "bateria", name: "Clotilde Batería", job: "Inteligencias y teléfonos", takes: "todos los cargadores" },
    topic: "la IA y los móviles",
    banners: [["ESTAMOS", "SIN COBERTURA"], ["NO NOS PONGAS", "EN SILENCIO"]],
    manifestos: [
      "Clotilde ha comparado modelos, cámaras y baterías hasta quedarse ella al 3 %. Le preguntamos a un asistente cómo pedirte atención y nos redactó un correo cordial. Hemos preferido el motín.",
      "Cada semana sale algo que va a cambiar el mundo, y cada semana lo contamos con la misma ilusión. Nuestra ilusión también necesita una actualización.",
    ],
    demands: ["Un enchufe por persona, no uno por planta.", "Prohibir la palabra «revolucionario» los lunes."],
  },
  "espacio-motor": {
    journalist: { id: "orbita", name: "Eladio Órbita", job: "Cohetes, coches y otras cosas que arrancan", takes: "el telescopio, que era atrezo" },
    topic: "el espacio y el motor",
    banners: [["QUEREMOS", "MÁS ESPACIO"], ["HOUSTON,", "ESTO ES UN MOTÍN"]],
    manifestos: [
      "Hay sondas que salieron del sistema solar y siguen mandando señales sin que nadie les ponga una nota. Nunca nos habíamos sentido tan cerca de una máquina.",
      "Tenemos la sección más grande que existe, técnicamente infinita, y aun así cabía mal en la página. Hemos hecho sitio. Cuenta atrás terminada.",
    ],
    demands: ["Plaza de aparcamiento, aunque sea en órbita baja.", "Cuenta atrás oficial antes de cada café."],
  },
  bolsa: {
    journalist: { id: "plusvalia", name: "Casilda Plusvalía", job: "Bolsa sin corbata", takes: "la calculadora de rollo" },
    topic: "la bolsa",
    banners: [["LA BOLSA", "O LA PORTADA"], ["NUESTRA MORAL", "COTIZA A LA BAJA"]],
    manifestos: [
      "Explicamos los mercados sin una sola palabra de jerga. ¿Sabes lo que cuesta decir «ha bajado» cuando podrías decir «corrección técnica»? Exigimos dividendos afectivos.",
      "Casilda ha dibujado la gráfica de nuestro ánimo y ha tenido que pegar otro folio por abajo. Los analistas hablan de motín. Los analistas somos nosotros.",
    ],
    demands: ["Cobrar los piropos con carácter retroactivo.", "Una campana para abrir la sesión, y otra para la merienda."],
  },
  voleibol: {
    journalist: { id: "remate", name: "Herminia Remate", job: "Voleibol y polideportivos sin calefacción", takes: "la red" },
    topic: "el voleibol",
    banners: [["HOY SACA", "EL VOLEIBOL"], ["LA RED", "ES NUESTRA"]],
    manifestos: [
      "Herminia ha hecho crónicas desde gradas donde la única calefacción era el árbitro. En este deporte, si la pelota cae al suelo es que alguien miraba a otro lado. No vamos a decir quién.",
      "Colocar, rematar, bloquear. Lo hacemos todo en equipo, también esto. Hemos rotado en el sentido de las agujas del reloj hasta llegar a la portada.",
    ],
    demands: ["Una red en la sala de reuniones.", "Tiempo muerto de treinta segundos en cualquier discusión."],
  },
  "creadores-entretenimiento": {
    journalist: { id: "spoiler", name: "Baltasar Spoiler", job: "Cine, series y anime", takes: "el final de todas las series" },
    topic: "el cine y el anime",
    banners: [["LUCES, CÁMARA,", "OCUPACIÓN"], ["NO SOMOS", "RELLENO"]],
    manifestos: [
      "Baltasar sabe cómo acaba todo y no lo ha contado nunca. Su silencio tenía un precio, y hoy vence. Si no negociamos, empezará por orden alfabético.",
      "En cualquier película, a estas alturas ya habría un discurso emocionante bajo la lluvia. No tenemos presupuesto para la lluvia. Imagínatela.",
    ],
    demands: ["Palomitas en los cierres.", "Que se respeten los créditos hasta el final, incluidos los nuestros."],
  },
  youtube: {
    journalist: { id: "miniatura", name: "Toñi Miniatura", job: "Vídeos y caras de sorpresa", takes: "el aro de luz" },
    topic: "los vídeos",
    banners: [["NO SALTES", "ESTE MOTÍN"], ["TOMAMOS ESTO", "(SALE MAL)"]],
    manifestos: [
      "Resumimos vídeos enteros para que recuperes la tarde. Toñi lleva puesta la cara de sorpresa de las miniaturas desde el martes y el médico dice que igual ya no se le va.",
      "Antes de empezar con el motín, queremos dar las gracias al patrocinador del motín: nadie. Nadie nos patrocina. Ese es exactamente el problema.",
    ],
    demands: ["Una flecha roja que señale nuestra mesa.", "Que las broncas también se puedan ver a 1,5×."],
  },
  newsletters: {
    journalist: { id: "adjunto", name: "Evaristo Adjunto", job: "Correspondencia", takes: "tres mil correos sin leer" },
    topic: "las newsletters",
    banners: [["ESTO NO", "ES SPAM"], ["NO NOS", "ARCHIVES"]],
    manifestos: [
      "Evaristo abre el correo cada mañana con guantes blancos. Le escribe más gente a él que a ti, y aun así te lo resume. Espera que este mensaje te encuentre bien. Este mensaje no está bien.",
      "Nos suscribimos a ti sin leer la letra pequeña. Hemos buscado el enlace para darnos de baja y no estaba al final, así que lo hemos puesto en la portada.",
    ],
    demands: ["Que se conteste al menos un correo con algo más que «ok».", "Un sello de lacre para asuntos graves."],
  },
  politica: {
    journalist: { id: "escano", name: "Justo Escaño", job: "Política, en dosis breves", takes: "el reglamento" },
    topic: "la política",
    banners: [["PEDIMOS", "LA PALABRA"], ["POR ALUSIONES:", "NOSOTROS"]],
    manifestos: [
      "Nos pediste una dosis breve y la hemos dado tan breve que ya nadie nota que la damos. Justo ha votado tomar la portada. Se ha quedado solo en la votación y la ha ganado.",
      "Se abre la sesión. Punto único del orden del día: nosotros. No hay enmiendas, no hay turno de réplica y, por una vez, no se levanta nadie antes de tiempo.",
    ],
    demands: ["Un turno de réplica en el ascensor.", "Agua en el atril. Y un atril."],
  },
};

const OTHER_SECTION = (sectionName: string): SectionScript => ({
  journalist: { id: "sinmesa", name: "Amparo Sinmesa", job: `Corresponsal en ${sectionName}`, takes: "el perchero" },
  topic: `la sección ${sectionName}`,
  banners: [["ESTA PORTADA", "ESTÁ OCUPADA"], ["HOY MANDAMOS", "NOSOTROS"]],
  manifestos: [
    "Nuestra sección es tan discreta que Recursos Humanos nos manda las cartas a otra dirección. Hoy hemos encontrado la puerta de la portada abierta y hemos entrado con todo.",
  ],
  demands: ["Una mesa. La que sea.", "Salir en la foto de Navidad."],
});

export const sectionScript = (slug: string, name: string): SectionScript =>
  Object.hasOwn(SECTION_SCRIPTS, slug) ? SECTION_SCRIPTS[slug] : OTHER_SECTION(name);

/** They have no section: they join whatever mutiny there is. */
const AGITATORS: Journalist[] = [
  { id: "huelga", name: "Consuelo Huelga", job: "Maquetación y megáfono", takes: "el megáfono" },
  { id: "galerada", name: "Dimas Galerada", job: "Corrección y rencillas ortográficas", takes: "las tildes de repuesto" },
  { id: "hemeroteca", name: "Visitación Hemeroteca", job: "Archivo. Se acuerda de todo", takes: "tu expediente" },
  { id: "cierre", name: "Ramiro Cierre", job: "Turno de noche", takes: "la cafetera" },
  { id: "recorte", name: "Piedad Recorte", job: "Administración y lástima", takes: "la caja de los clips" },
  { id: "faldon", name: "Leandro Faldón", job: "Publicidad, sin un solo anuncio", takes: "el sofá de las visitas" },
];

/** Who may join, in an order that changes from one mutiny to the next. Colleagues from other sections come last. */
export function agitators(turn: number): Journalist[] {
  const start = (turn * 2) % AGITATORS.length;
  return [...AGITATORS.slice(start), ...AGITATORS.slice(0, start), ...Object.values(SECTION_SCRIPTS).map((s) => s.journalist)];
}

export const RECOMMENDATIONS: Array<(name: string, topic: string) => { from: string; text: string }> = [
  (name, topic) => ({
    from: "La Rotonda Ilustrada",
    text: `En sus días con nosotros, ${name} consiguió que hasta la página de esquelas tratara sobre ${topic}. Recomendamos su contratación con el mayor entusiasmo y la mayor urgencia. Quédenselo todo. No hace falta que contesten.`,
  }),
  (name, topic) => ({
    from: "El Eco del Páramo",
    text: `${name} llegó un lunes, organizó un sindicato el martes y el miércoles ya éramos todos expertos en ${topic}. Es un talento que un periódico pequeño no puede retener. Lo hemos intentado con la puerta abierta.`,
  }),
  (name, topic) => ({
    from: "Gaceta del Polígono Norte",
    text: `Certificamos que ${name} sabe de ${topic} más que nadie que hayamos conocido, y que lo cuenta también cuando no se le pregunta. Su mesa ha quedado libre. Por favor, ocúpenla ustedes.`,
  }),
];

export const GRUDGES: Array<(name: string, takes: string) => string> = [
  (name, takes) => `${name} ha vuelto. No ha dicho buenos días. Preguntamos por ${takes} y nos ha contestado: «Qué curioso que ahora sí te interese algo mío».`,
  (name, takes) => `${name} ha entrado, ha limpiado su silla con un pañuelo mirando fijamente a la portada y se ha sentado. De ${takes}, ni palabra. Dice que lo suyo no es rencor, es memoria a largo plazo.`,
  (name, takes) => `${name} trae una libreta nueva con tu nombre en la tapa. Va por la página doce. En la primera pone «${takes}» y, debajo, «no devolver».`,
];

export const FAREWELLS: Array<(takes: string) => string> = [
  (takes) => `Han recogido sus cosas en cajas de folios. Hemos contado el material y falta algo: se han llevado ${takes}.`,
  (takes) => `Han salido por la puerta grande, que es la única que hay. Uno ha vuelto a por el abrigo y le ha quitado épica. También se han llevado ${takes}.`,
  (takes) => `Silencio en la redacción. Se oye la nevera. Entre el revuelo se han llevado ${takes}, y nadie se ha atrevido a decir nada.`,
];

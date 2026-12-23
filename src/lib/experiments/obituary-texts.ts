/** What the newsroom writes in an obituary. The facts come from the API; causes, relatives and funerals are jokes about code, never about people. */

export interface RepoFacts {
  name: string;
  url: string;
  host: string;
  born: string;
  /** Last push on GitHub, last commit elsewhere. */
  last: string;
  days: number;
  archived: boolean;
  stars: number;
  language: string | null;
  openIssues: number;
  branch: string;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-ES")} ${n === 1 ? one : many}`;
const daysText = (n: number) => plural(n, "día", "días");

const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

function ageText({ born, last }: RepoFacts): string {
  const days = Math.max(Math.floor((Date.parse(last) - Date.parse(born)) / 86_400_000), 0);
  if (days === 0) return "el mismo día en que nació";
  if (days === 1) return "al día siguiente de nacer";
  if (days < 60) return `a los ${daysText(days)} de edad`;
  if (days < 730) return `a los ${Math.floor(days / 30.44)} meses de edad`;
  return `a los ${Math.floor(days / 365.25)} años de edad`;
}

const INTROS = [
  "Rogad un merge por",
  "Una oración y un git pull por",
  "La redacción comunica la pérdida de",
  "Bajad la voz y los contenedores por",
  "Guardad los cambios y un minuto de silencio por",
  "En memoria, y ya solo en caché, de",
  "Se ruega un commit vacío por",
];

const CAUSES = [
  "un «esto lo refactorizo el lunes» que no llegó a ver el lunes",
  "complicaciones derivadas de un «en mi máquina funciona»",
  "una rama llamada «final-definitiva-2» que se extendió sin remedio",
  "un TODO de 2019 que nadie se atrevió a operar",
  "ingesta masiva de dependencias transitivas",
  "un domingo con una idea mejor",
  "un conflicto de merge no resuelto con la vida",
  "un paso a microservicios sin anestesia",
  "exposición prolongada a un archivo de configuración en YAML",
  "una reescritura desde cero, que fue desde cero y hasta ahí",
  "un número mágico en la línea 214 que nadie supo explicar a la familia",
  "la versión 2.0, que venía de camino",
  "un linter demasiado sincero",
  "un «solo falta la documentación»",
  "un bucle sin condición de salida, del que al final salió",
  "la compra de un dominio para otro proyecto",
  "una zona horaria mal guardada: para él aún es ayer",
  "un test intermitente que esta vez no volvió",
  "muerte dulce: compilaba, y nadie quiso tocarlo más",
  "un segundo factor de autenticación perdido en una mudanza",
  "una captura de pantalla del README en la que todo iba bien",
  "un puntero que señaló a la nada, y la nada lo miró",
];

const RELATIVES: Record<string, string[]> = {
  js: [
    "Su viudo, package.json; su gemelo, package-lock.json; sus 1.412 sobrinos de node_modules",
    "Su README inconsolable; sus promesas, todas pendientes; su primo undefined, que no es una función",
  ],
  python: [
    "Su entorno virtual, del que nadie recuerda la ruta; su requirements.txt, sin versiones y sin consuelo",
    "Su hermana mayor, Python 2, que ya le guardaba sitio; sus cuatro espacios de luto riguroso",
  ],
  rust: [
    "Su Cargo.lock; su verificador de préstamos, que ya no tiene a quién reñir; un unwrap() que no se lo esperaba",
    "Su dueño único, como manda el compilador; sus vidas útiles, 'a y 'static",
  ],
  c: [
    "Su Makefile; sus punteros, que no saben adónde mirar; la memoria que nunca devolvió",
    "Su cabecera y sus archivos .c; un segmento de 4 KB que aún lo espera; su hermano valgrind, que lo sabía",
  ],
  jvm: [
    "Su AbstractSingletonProxyFactoryBean; sus once interfaces, todas con una sola implementación",
    "Su recolector de basura, hoy de servicio; su XML, que guarda un silencio de 900 líneas",
  ],
  go: ["Su go.sum; su «if err != nil», que esta vez no lo capturó; sus gorrutinas, que siguen en la calle"],
  shell: ["Su shebang; su «set -e», que cumplió con su deber; un sudo que prefiere no hablar"],
  web: ["Su div centrado; su !important, que ya no lo es tanto; un z-index de 9999 que no llegó al cielo"],
  other: [
    "Su README inconsolable; su .gitignore, que hace como que no lo ha visto; su licencia, que lo permitió todo",
    "Su integración continua, en rojo por luto; su changelog, que se queda sin saber cómo acaba",
    "Su CONTRIBUTING.md, que deja instrucciones muy claras; su carpeta «old», y la carpeta «old» de esta",
  ],
};

const LANGUAGE_FAMILY: Record<string, string> = {
  javascript: "js", typescript: "js", vue: "js", svelte: "js", python: "python", "jupyter notebook": "python", rust: "rust",
  c: "c", "c++": "c", assembly: "c", zig: "c", java: "jvm", kotlin: "jvm", scala: "jvm", go: "go",
  shell: "shell", powershell: "shell", dockerfile: "shell", html: "web", css: "web", scss: "web",
};

const MOURNERS_END = ["y demás dependencias", "y demás ramas de la familia", "y todos sus forks, presentes y abandonados"];

const FUNERALS = [
  "El sepelio será en la rama principal. Se ruega no hacer push durante el acto.",
  "No se admiten flores; pull requests, sí.",
  "La capilla ardiente queda abierta en modo de solo lectura.",
  "El duelo se despide en la pestaña de incidencias y no se cierra.",
  "La familia no recibe, pero acepta parches.",
  "Se servirá café. El servidor, no.",
  "El cortejo saldrá de staging y, como siempre, no se sabe si llegará a producción.",
  "Se ruega ropa oscura. El terminal, también.",
  "Habrá misa de rebase a las ocho. Que cada cual resuelva sus conflictos en casa.",
];

const FAREWELLS = [
  "Se admiten resurrecciones.",
  "Se admiten resurrecciones. Basta un commit.",
  "Se admiten resurrecciones, también en viernes por la tarde.",
  "Se admiten resurrecciones. Razón: git push.",
];

const FACT_LINE_ENDINGS = {
  starred: ["Reunió en vida {stars}", "Lo despide el brillo de {stars}", "Sube al cielo con {stars}"],
  unknown: ["Nunca trabajó por las estrellas", "Se va ligero de equipaje"],
};

/** One of `list`. Consecutive turns never repeat until the list runs out, and lists of different length drift apart. */
const pick = <T>(list: readonly T[], turn: number): T => list[turn % list.length];

export interface ObituaryText {
  intro: string;
  death: string;
  cause: string;
  relatives: string;
  funeral: string;
  farewell: string;
}

export function writeObituary(facts: RepoFacts, turn: number): ObituaryText {
  const death = facts.archived
    ? `Muerte oficial: consta archivado en ${facts.host}. Dejó de moverse ${ageText(facts)} y llevaba ${daysText(facts.days)} sin commits.`
    : `Falleció en ${facts.host} ${ageText(facts)}, tras ${daysText(facts.days)} sin commits.`;
  const stars = pick(facts.stars ? FACT_LINE_ENDINGS.starred : FACT_LINE_ENDINGS.unknown, turn)
    .replace("{stars}", plural(facts.stars, "estrella", "estrellas"));
  const issues = facts.openIssues ? ` y deja ${plural(facts.openIssues, "asunto abierto", "asuntos abiertos")}` : "";
  const family = RELATIVES[LANGUAGE_FAMILY[facts.language?.toLowerCase() ?? ""] ?? "other"];
  // The two or three texts of a language would come back too soon on their own
  const relatives = pick([...family, ...RELATIVES.other], turn);
  return {
    intro: pick(INTROS, turn),
    death: `${death} ${stars}${issues}.`,
    cause: `Causa: ${pick(CAUSES, turn)}.`,
    relatives: `${relatives}; ${pick(MOURNERS_END, turn)}, participan tan sensible pérdida.`,
    funeral: pick(FUNERALS, turn),
    farewell: pick(FAREWELLS, turn),
  };
}

const RESURRECTIONS = [
  "La redacción retira el crespón, no así la factura de la corona.",
  "El forense mantiene su diagnóstico y ha pedido vacaciones.",
  "Los asistentes al funeral han solicitado la devolución del café.",
  "Se ruega a los herederos que devuelvan las estrellas.",
  "El marmolista pregunta si puede quedarse con la lápida, por si acaso.",
  "La familia, que ya había repartido las ramas, no ha querido hacer declaraciones.",
  "Este diario se alegra con la misma cara con la que lo enterró.",
];

export function writeResurrection(
  facts: RepoFacts,
  burial: { at: string; days: number; archived: boolean; contested: boolean },
  turn: number
): { news: string; comment: string } {
  const how =
    burial.archived && !facts.archived
      ? "ha sido desarchivado y vuelve a admitir cambios"
      : `ha vuelto a dar señales de vida el ${formatDay(facts.last)}`;
  return {
    news: `El proyecto al que este diario dedicó una esquela el ${formatDay(burial.at)}, después de ${daysText(burial.days)} sin commits, ${how}.`,
    comment: burial.contested
      ? "Consta en acta que un lector ya lo había advertido y que en esta redacción nadie le hizo caso."
      : pick(RESURRECTIONS, turn),
  };
}

const CORRECTIONS = [
  "La redacción rectifica: donde decía «falleció» debe leerse «descansa». El dato de los {days} sin commits se mantiene, porque eso sí lo contamos bien.",
  "Damos por buena la aclaración y pedimos disculpas al proyecto, que no ha podido atendernos porque lleva {days} sin contestar.",
  "Queda corregido. El forense alega que, a los {days}, la diferencia entre dormir y lo otro es de matiz.",
  "Este diario retira la esquela y conserva la corona. Tras {days} sin commits, no nos pareció una conclusión precipitada.",
  "Tomamos nota y bajamos la voz para no despertarlo. Son {days}: tiene el sueño profundo.",
  "Rectificar es de sabios, y enterrar a los {days}, de prudentes. Hoy nos toca lo primero.",
];

export const writeCorrection = ({ days }: RepoFacts, turn: number) =>
  // An archived repo may have died with its last commit still warm
  days < 2
    ? "La redacción rectifica y admite que el cuerpo aún estaba caliente."
    : pick(CORRECTIONS, turn).replace("{days}", daysText(days));

const CALM = [
  { title: "Hoy no ha muerto nadie", text: "El forense ha vuelto con el maletín cerrado y un humor de perros." },
  { title: "Sin novedad en el cementerio", text: "El enterrador ha preguntado si puede salir antes. Le hemos dicho que espere al viernes, que es cuando se despliega." },
  { title: "Se suspende el funeral por falta de difunto", text: "La corona ya estaba encargada. Se aceptan ideas para una cinta que dice «Tu equipo no te olvida»." },
  { title: "Sin bajas que lamentar", text: "Hemos pasado lista y no hay ausencias nuevas. Qué falta de solemnidad." },
  { title: "La sección de esquelas cierra por salud ajena", text: "El redactor de necrológicas dedica la jornada a afilar el lápiz y a mirar por la ventana." },
  { title: "Otro día sin estrenar la corbata negra", text: "La funeraria nos pide que dejemos de llamar para dar buenas noticias." },
];

export function writeCalm(checked: number, unread: number, turn: number): { title: string; text: string } {
  if (checked === 0) {
    return { title: "No hay a quién enterrar", text: "El forense se ha presentado y no tenía pacientes. Añade repositorios en Preferencias y volverá encantado." };
  }
  if (unread) {
    return { title: "Que sepamos, no ha muerto nadie", text: "El forense solo responde de los que le han abierto la puerta." };
  }
  return pick(CALM, turn);
}

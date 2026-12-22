# Auditoría de mi-periodico (2026-12-02)

Revisión del código, la base de datos de producción (solo lectura) y la operación. Seis agentes exploraron un área cada uno y dos revisores intentaron refutar cada hallazgo de prioridad media o alta. Aquí solo queda lo que tiene un caso concreto: una línea de código, una consulta a la base de datos o una entrada que produce un fallo. Cada arreglo debería ir en su propio Issue y PR.

**Comprobaciones base.** `npx tsc --noEmit` sale con 0, `npm run build` sale con 0, y `npm audit --omit=dev` encuentra 0 vulnerabilidades. `npm run lint` está roto (ver M2).

**Datos de producción al hacer la auditoría.** 9 ediciones, 160 artículos, 20 temas, 6 checkpoints de repos, 1 valoración, 4 logs. La base ocupa unos 12 MB de los 500 MB gratuitos.

## Prioridad alta

### A1. (Resuelto) Las ediciones rápidas pierden secciones al azar
- **Qué pasa.** En modo rápido (entonces botón web, auto-catch-up y `/api/cron`; desde #76 solo la CLI con `--quick`) caben 7 lotes. Uno es para repos, así que solo entran 6 de las 9 secciones. Las secciones se eligen en el orden en que termina su búsqueda, no por peso.
- **Evidencia.** `src/lib/news-generator.ts` (ronda de reparto cerca de la línea 1050; el orden sale de `gatheredBySection`). Las dos ediciones rápidas del 2026-12-01 no tienen `videojuegos` (peso 7, el más alto) y sí tienen `politica` (peso 1).
- **Arreglo.** Ordenar los lotes por `baseWeight × weightMultiplier` antes del reparto. Unas 10 líneas, sin llamadas extra a Gemini.

### A2. Una página lenta puede colgar la edición entera
- **Qué pasa.** `verifyWebPage` cancela su temporizador al llegar las cabeceras y después lee el cuerpo sin límite de tiempo. Todo el proceso espera con `Promise.all`.
- **Evidencia.** `src/lib/link-verifier.ts` (`clearTimeout` antes de `res.text()`). Con un servidor local que envía un byte por segundo, la función seguía esperando a los 20 s. En Vercel la lambda moría al llegar a `maxDuration` (entonces 60 s) sin edición y sin log. En Actions el job no tiene `timeout-minutes`, así que puede quedarse hasta 6 h.
- **Arreglo.** Mantener el temporizador hasta leer el cuerpo y limitar los bytes leídos. Añadir `timeout-minutes: 15` al job. Unas 15 líneas. Hecho: `verifyWebPage` limita tiempo y bytes del cuerpo, y `daily-editions.yml` tiene `timeout-minutes`.

### A3. (Resuelto) Una generación fallida bloquea el turno del día
- **Qué pasa.** Hay dos casos:
  - Si Gemini falla en todos los lotes (429, clave inválida), se guarda una edición con 0 artículos y el log dice `success`. Como el turno ya "existe", el resto de disparadores lo saltan.
  - La edición y sus artículos se insertan en dos peticiones separadas. Si la segunda falla, queda una edición vacía que además pasa a ser la portada. Puede fallar porque llega un `importance` decimal a una columna `integer`, o un `verificationStatus` fuera del CHECK.
- **Evidencia.** `news-generator.ts`: `generateJsonWithGemini` devuelve `null` y `saveEditionLog` escribe `success`. Las inserciones están en `storage.ts` (`saveEditionWithArticles`). La consulta `json_populate_record(null::articles,'{"importance":7.5}')` da el error 22P02. Además, los checkpoints de repos se guardan antes de redactar (`saveRepoCheckpoint`), así que un fallo pierde la novedad del repo. Todavía no ha ocurrido en producción.
- **Arreglo.**
  1. Lanzar un error si no hay artículos: el log queda como `error`, no se crea edición y el script sale con 1.
  2. Sanear antes de insertar: redondear `importance` y validar `verificationStatus` contra una lista.
  3. Guardar los checkpoints solo después de persistir la edición.
  4. Opcional: una función SQL que inserte la edición y los artículos en una sola transacción.

  Unas 30 líneas en total.

### A4. (Resuelto) Se repiten noticias entre ediciones
- **Qué pasa.** La deduplicación entre ediciones solo compara los títulos que reescribe Gemini (65 % de palabras en común) con las 2 últimas ediciones. No mira las URLs ya publicadas.
- **Evidencia.** 12 URLs de fuentes aparecen en 2 o 3 ediciones distintas (26 de 198 enlaces). Por ejemplo, la noticia de EFE sobre pactos PP–Vox salió en tres ediciones seguidas (12-01 21:41, 12-01 21:59 y 12-02 06:30).
- **Arreglo.** Cargar las URLs de fuentes de las últimas 6–8 ediciones en `seenUrls` antes de buscar, y normalizar los parámetros `utm_*`. Unas 15 líneas.

### A5. (Resuelto salvo la cookie única, pendiente de multiusuario) El PIN y la cookie de sesión son débiles
- **Qué pasa.**
  - `/api/auth` no limita intentos, y la guía propone un PIN de 4 cifras, que son 10 000 combinaciones.
  - La cookie es siempre el mismo HMAC de `APP_PIN` y `CRON_SECRET`. Sin `CRON_SECRET`, la clave es el texto público `mi-periodico-default-salt`.
  - `GUIA_DESPLIEGUE.md` no pide configurar `CRON_SECRET` en Vercel.
  - Cerrar sesión solo borra la cookie del navegador. Una cookie copiada sigue valiendo.
  - Sin `APP_PIN`, todo queda abierto.
- **Evidencia.** `src/lib/auth.ts` (`signToken` e `isSessionAuthenticated`) y `src/app/api/auth/route.ts`. Con la sal pública se calculan las 10 000 cookies posibles en 68 ms. No sé si producción tiene `CRON_SECRET`; hay que mirarlo en Vercel.
- **Arreglo ahora.** Comprobar que `CRON_SECRET` está en Vercel y que el PIN es largo, y añadir `CRON_SECRET` a la guía.
- **Arreglo con multiusuario.** Un `SESSION_SECRET` obligatorio, una cookie que lleve el id del diario, la caducidad y `session_version`, y un límite de intentos guardado en Supabase (ver la sección de multiusuario).
- **Coste.** Gratis.

### A6. (Resuelto) La puntualidad depende de un servicio externo que no está documentado en el repo
- **Qué pasa.** El `schedule` de GitHub Actions casi no funciona: entre el 27-11 y el 02-12 hubo 6 ejecuciones de unas 33 esperadas, la mayoría con horas de retraso, y solo una generó una edición. Las ediciones puntuales salen de cron-job.org, que llama a `workflow_dispatch` con un token personal que caduca en un año. Además, GitHub desactiva los `schedule` tras 60 días sin actividad en un repo público.
- **Evidencia.** `gh api repos/redogodo1/mi-periodico/actions/runs` y la documentación de GitHub Actions (evento `schedule`).
- **Arreglo.**
  1. Documentar en el README quién es dueño del token de cron-job.org y cuándo caduca, y apuntarlo en un calendario.
  2. Añadir una alerta barata, por ejemplo un job que falle si a las 07:30 o a las 19:30 no existe la edición del turno.
- **Coste.** Gratis.

## Prioridad media

- **M1. (Resuelto en #7) Ediciones duplicadas en el mismo turno.** La comprobación de turno es "leer y luego insertar" en tres sitios, y no hay índice único. El workflow tampoco tiene grupo `concurrency`. Ya existen dos ediciones `evening` del 2026-12-01; se crearon antes del commit 08e9b4d, pero la carrera entre Actions y el auto-catch-up sigue siendo posible durante los 80–90 s que tarda una generación.
  - Arreglo: borrar el duplicado y crear `unique index ... on editions (edition_date, slot) where slot in ('morning','evening')`. Tratar el error 23505 como "ya publicada" y añadir `concurrency` al workflow.
- **M2. (Resuelto) No hay CI ni protección de `main`, y `npm run lint` está roto.** `next lint` ya no existe en Next 16 y ESLint no está instalado. Cada push a `main` va directo a producción.
  - Arreglo: un `ci.yml` en `pull_request` que ejecute `npm ci`, `tsc --noEmit` y `build`. Después, un ruleset en `main` que exija PR y ese check; es gratis en repos públicos. Instalar ESLint con `eslint-config-next`, o quitar el script.
- **M3. (Resuelto) Los fallbacks ocultan errores reales.** `saveArticleFeedback`, `addFeedbackLog` y `saveEditionLog` (`storage.ts`) caen a `user_feedback_log` ante cualquier error, no solo cuando falta la tabla, y devuelven éxito. Una valoración puede perderse en silencio. Si faltan las variables de Supabase en Vercel, la app usa `data/local-store.json`: las lecturas salen vacías sin error y la escritura falla al final, después de gastar las llamadas a Gemini.
  - Arreglo: quitar los fallbacks, ya que las 7 tablas existen, y fallar al arrancar si faltan las variables en producción.
- **M4. (Resuelto) Cosas que se presentaban como límites de Vercel pero eran decisiones del código.** El README y el AGENTS.md antiguo decían que Vercel corta a los 60 s. Con fluid compute, Hobby permite hasta 300 s. El mantenedor confirmó que fluid compute está activo y `maxDuration` de `/api/generate` pasó a 300, con los topes de tiempo del modo rápido subidos a la vez (Gemini 240 s, preventivo 255 s). No hay `vercel.json`. Desde #76 la web usa el modo completo con esos mismos topes.
- **M5. (Resuelto) El repo en modo rápido ignoraba los límites del modo rápido.** `buildRepoArticlesBatch` usaba 26 s y 3 intentos. Ahora usa 18 s y 2 intentos en modo rápido, y tanto el repo como los lotes de sección reciben la misma fecha límite absoluta (240 s desde el inicio), que también corta la espera del limitador. El trabajo omitido marca la edición como `partial`.
- **M6. (Resuelto) El auto-catch-up se dispara al meter el PIN.** `NewspaperApp.tsx` marca la sesión como autenticada antes de cargar las ediciones, y el efecto ve una lista vacía. Si solo hay una edición `manual`, genera otra completa. Arreglo: esperar a `loadEdition()`.
- **M7. (Resuelto) La UI muestra éxito cuando falla.** `PreferencesPanel` no mira `res.ok` y enseña "Preferencias actualizadas" incluso con un 401. `loadEdition` hace `res.json()` sobre una página de error. Arreglo: un helper de `fetch` que trate el 401 como cierre de sesión.
- **M8. (Resuelto) `/api/anyps5` y `/api/portwatch` son públicos y sin caché.** Cada petición hace un fetch a un tercero, y `page.tsx` espera a PortWatch antes de pintar la página. Arreglo: `revalidate` de unos minutos.
- **M9. Retención.** Hecho (#15): `pruneOldEditions` borra las ediciones con `edition_date` de más de 14 días (hoy incluido) y los `edition_logs` de más de 30 días tras cada ejecución de Actions, y nunca borra las 14 ediciones más recientes. `article_feedback` y `article_likes` no se tocan porque `article_id` no tiene FK a propósito. Crecimiento estimado antes de la limpieza: unos 190 kB al día por diario.
- **M10. (Resuelto) `/api/cron` gasta cuota por GET con cookie.** `src/app/api/cron/route.ts` exporta GET, acepta la cookie de sesión (que es `SameSite=Lax`) y `?force=1` se salta la comprobación de turno. Una página ajena que navegue a `/api/cron?slot=manual&force=1` lanza una edición de 7–8 llamadas a Gemini en cada visita. Además acepta `?secret=` en la URL, que acaba en los logs de acceso. Arreglo: quitar GET (cron-job.org ya llama a GitHub, no a esta ruta) o exigir el secreto en la cabecera y quitar `force`.

## Prioridad baja

- **Sello "oficial".** `verificationStatus` es texto libre del modelo. 86 artículos dicen "official" y solo 9 citan una fuente oficial. Hecho (#45): el código lo baja a "corroborated" si ninguna fuente citada es oficial.
- **`looksOfficialUrl`.** Busca subcadenas en toda la URL, así que `elespanol.com/.../xiaomi-...` cuenta como oficial. Hecho (#45): ahora compara el hostname (exacto o subdominio) con la lista de dominios oficiales.
- **SSRF.** Cubierto en `src/lib/safe-fetch.ts`: hostnames normalizados, IPs privadas/loopback/link-local IPv4 e IPv6 (incluidas las mapeadas y los rangos NAT64, 6to4 y SIIT), resolución DNS antes de cada petición, redirecciones manuales (máximo 10, cada una revalidada) y `GITHUB_TOKEN` solo para `api.github.com`. Queda el DNS rebinding entre la comprobación y la conexión.
- **Entidades HTML.** (Resuelto) Las entidades numéricas no se decodifican: el 37 % de los títulos de fuentes guardados muestran cosas como `construcci&#243;n`.
- **Temas semilla.** Hecho: el generador reconoce las semillas por su etiqueta (`SEED_TOPIC_LABELS` en `profile.ts`) y no por el id `seed-`, que nunca coincidía en Supabase (ids UUID). Eso quitó hasta 14 búsquedas extra por edición.
- **Parser de preferencias.** Hecho: `preference-updater.ts` pasa por `GeminiRpmLimiter`, valida la salida de Gemini y, sin Gemini, solo guarda un tema de hasta 60 caracteres tras quitar las frases de silenciar; si no, responde que no entendió y no guarda nada.
- **Aprendizaje.** Hecho: `learning.ts` exige `MIN_RATINGS_FOR_DIRECTIVES = 3` valoraciones en la sección antes de activar las directivas de profundidad y la nota "subiendo nivel técnico".
- **Privilegios de base de datos.** `anon` y `authenticated` conservan privilegios sobre todas las tablas. Solo los frena RLS sin políticas. Resuelto en #46 con `supabase/migrations/20261203104854_revoke_anon_privileges.sql`.
- **Accesibilidad.** (Resuelto) Las tarjetas no se abren con el teclado y los modales no tienen `role="dialog"`. El acento del tema oscuro con texto blanco tiene un contraste de 2,15:1.
- **`NewspaperApp.tsx`.** (Resuelto) Tiene unas 700 líneas y seis responsabilidades. Conviene partirlo antes de hacer multiusuario, como un refactor separado.
- **Tema guardado.** (Resuelto) Se aplica después de la hidratación, así que la página parpadea con el tema cálido al cargar.
- **Documentación desactualizada.** (Resuelto) El README promete "hasta 50 noticias" y las ediciones reales tienen 25–29. Dice que el repo es privado y es público. No hay versión de Node fijada (`engines` o `.nvmrc`).

## Multiusuario

El plan vigente está en un comentario de #18. Corrige varios puntos de esta sección.

### Qué lo impide hoy
1. Ninguna tabla tiene dueño. `topic_preferences.label`, `repo_checkpoints.repo_key` y `article_feedback.article_id` son únicos globalmente, así que un usuario pisaría los datos de otro.
2. Ninguna de las 20 consultas (`.from(`) de `storage.ts` recibe un id de diario. Como la clave de servicio salta RLS, un filtro olvidado filtra datos de otro diario.
3. `auth.ts` devuelve un booleano y no un usuario, y la cookie es la misma para todos.
4. Las secciones, los planes de búsqueda, las reglas de profundidad y los repos son constantes en el código, y el cliente las importa.
5. El aprendizaje, la deduplicación de títulos y la comprobación de turno leen los datos de todos.
6. Un proceso genera una sola edición, y el limitador de Gemini vive en memoria por proceso.
7. `PinGate` no admite frases de paso, y no hay forma de cerrar sesión ni de cambiar de diario.
8. Las claves de `localStorage` (`mp_autocatchup_*`, `mp_theme`) son globales.
9. `GITHUB_TOKEN` se adjunta por subcadena de la URL. Si los usuarios meten repos, esa es una vía para filtrar el token.

### Modelo propuesto
- **`journals`.** Columnas: `id`, `name`, `passphrase_salt`, `passphrase_hash`, `kdf`, `session_version`, `is_active`. Se hashea con scrypt de `node:crypto` (N=16384, r=8, p=1), sin dependencias nativas. RLS activado.
- **`sections` y `tracked_repos` por diario.** Se siembran con las constantes actuales. `search_plan` y `depth_rules` pasan a columnas.
- **`journal_id` en todas las tablas** excepto `articles`, que cuelga de `editions`. Lleva índices y claves únicas compuestas: `(journal_id, label)` y `(journal_id, repo_key)`.
- **Turnos.** Un índice único parcial en `editions (journal_id, edition_date, slot)` para `morning`/`evening`, más una tabla `edition_claims` que reserva el turno antes de llamar a Gemini.
- **Login.** Se envía solo la frase. El servidor la prueba contra los diarios activos (como mucho 5 scrypt, siempre todos) y compara con `timingSafeEqual`. No se permite una frase que ya abra otro diario. La cookie es `journalId.exp.HMAC(SESSION_SECRET, …)`, y subir `session_version` invalida las sesiones.
- **Límite de intentos.** Una tabla `auth_attempts` y una función SQL que incrementa el contador de forma atómica: 5 fallos cada 15 min por IP y 30 por hora en total. Los contadores en memoria no sirven en Vercel.
- **Generación.** `scripts/generate-edition.ts` recorre los diarios en secuencia, con un limitador compartido y una caché de fetch compartida. Son unos 85 s por diario, unos 7 minutos por turno con 5 diarios. El refresco web genera solo el diario de la sesión, con un límite diario por diario.

### Coste en Gemini
- **Por edición.** Una edición completa hace unas 15 llamadas y una rápida unas 7,5.
- **Por diario y día.** Con 2 ediciones y 3 refrescos, todos completos desde #76, son unas 75 llamadas, unas 98 si se cuenta un 30 % de reintentos.
- **Margen.** Si el límite diario fuese 500 (sin verificar, mírese en el panel de AI Studio), 5 diarios usarían entre el 75 % y el 98 %.
- **Lo que limita.** El riesgo real son las peticiones por minuto: dos generaciones simultáneas ya superan el límite.

### Orden de migración
1. Hacer una copia de seguridad (pg_dump o CSV).
2. Crear `journals`, `sections`, `tracked_repos`, `auth_attempts` y `edition_claims`, con RLS. Insertar el diario 1 desde las constantes actuales, con una frase nueva.
3. Borrar el duplicado `evening` del 2026-12-01.
4. Añadir `journal_id` como columna nullable, con valor por defecto el diario 1, y rellenar las filas existentes.
5. Crear las nuevas claves únicas e índices junto a los viejos.
6. Configurar `SESSION_SECRET` en Vercel y desplegar el código con filtros por diario.
7. Cerrar la migración: `journal_id` pasa a `not null` y se quitan los valores por defecto y las claves viejas.

Recomendación: eliminar antes el almacenamiento local en JSON (unas 190 de las 720 líneas de `storage.ts`) y usar un segundo proyecto gratuito de Supabase para desarrollo. Así solo hay que adaptar una rama del código.

## Descartado al verificar
- **Riesgo de tiempos en el login por frase.** No es un problema real con 5 diarios si siempre se prueban todos. Queda como nota de diseño.
- **"Siempre" en A1.** Qué secciones se caen depende de la red, pero siempre caen 3 de 9 cuando hay novedades en los repos.

## Issues
Cada hallazgo de prioridad alta y media tiene su Issue (#1 a #16), los de prioridad baja están juntos en #17, y las tareas del antiguo `TODO.md` están en #15 (retención), #18 (multiusuario) y #19 (YouTube).

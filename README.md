<div align="center">
  <img src="./public/banner.svg" alt="El Diario Personal Banner" width="100%" />

  <br />
  <br />

  <img src="./public/logo.svg" alt="El Diario Personal Logo" width="72" />

  # El Diario Personal

  **Periódico técnico digital 100% automatizado, contrastado y personalizado con IA.**  
  *Ediciones automáticas a las 06:30 y 18:40 (hora de España), seguimiento de 6 repositorios de emulación/recompilación, contadores en vivo y aprendizaje continuo mediante encuestas 1–5.*

  ![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
  ![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)
  ![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
  ![Google Gemini](https://img.shields.io/badge/Gemini_3.5_Flash_Lite-Free_Tier-EA580C?style=flat-square&logo=googlegemini&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
  ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel)

</div>

---

## Qué es y por qué existe este proyecto

Las redes sociales, YouTube y los agregadores genéricos mezclan noticias viejas tratadas como nuevas, clickbait sin cifras técnicas y ruido que no aporta nada. **El Diario Personal** sustituye todo eso por un periódico privado hecho a medida que:

1. **Busca noticias realmente recientes** (filtro estricto de 3–5 días, hasta 12 días en voleibol local).
2. **Verifica cada enlace y cada foto antes de publicar**, aislando las imágenes por fuente exacta para no mezclar miniaturas entre artículos distintos.
3. **Exige profundidad técnica y cifras reales** (benchmarks como SWE-bench, GPQA, Arena Elo, nodos TSMC, TBP, frametimes, MSRP y precios $/1M tokens), prohibiendo el tono básico o relleno genérico.
4. **Vigila directamente las APIs de GitHub y Forgejo** de mis 6 proyectos clave de recompilación estática y emulación, citando fechas y horas exactas en zona horaria `Europe/Madrid`.
5. **Aprende de cada lectura** gracias a una mini encuesta de valoración (1–5) al final de cada noticia y a un panel de Preferencias en lenguaje natural.

---

## Contadores en vivo en cabecera

En la barra superior aparecen dos indicadores en tiempo real:

| Indicador | Fuente real | Qué mide |
| :--- | :--- | :--- |
| **GTA VI PC (PortWatch VI)** | [`portwatch-vi.xyz/data/community.json`](https://portwatch-vi.xyz/) | Progreso general mejor clasificado en **PortWatch Lab** (replicando el criterio oficial de ≥ 25 probadores y métricas completas de FPS, fidelidad y memoria). |
| **AnyPS5 Libs** | [`boykopovar.github.io/AnyPS5`](https://boykopovar.github.io/AnyPS5/progress.html) | Porcentaje exacto de librerías de sistema implementadas extraído del badge SVG oficial del proyecto. |

---

## Mis 9 secciones y perfil editorial

| Sección | Enfoque y fuentes principales |
| :--- | :--- |
| **Hardware PC** | AMD (Ryzen/Radeon/FSR), NVIDIA (RTX/DLSS/Ray & Path Tracing/Frame Gen con análisis crítico de ghosting e input lag), TSMC, OLED, periféricos y modding estilo Nate Gentile. *Intel menor silenciado.* Feeds: Phoronix, El Chapuzas Informático, Ars Technica, Bing/Google News y YouTube semanal. |
| **Videojuegos** | GTA VI en PC y GTA V, Minecraft mods de rendimiento (Sodium, Lithium, Distant Horizons, Voxy, C2ME), Zelda, Satisfactory, Silksong, Forza Horizon, Portal, Rocket League, etc. Feeds: Vandal, 3DJuegos, VidaExtra, DSOGaming. |
| **Repos & Emu** | Vigilancia obligatoria de los **6 repositorios clave** + escena general de emulación y recompilación estática. |
| **IA y Móviles** | Comparativas entre modelos de IA con porcentajes exactos de benchmarks y relación precio/rendimiento; Apple, Xiaomi, Samsung, Huawei y consolas. |
| **Espacio / Motor** | NASA, SpaceX, telescopios y divulgación (Pol Bertrán, QuantumFracture), además de coches eléctricos e hiperdeportivos. |
| **Bolsa Explicada** | Evolución de IBEX 35, Nasdaq, NVIDIA, AMD, TSMC y Apple con variaciones reales explicadas en lenguaje claro sin jerga financiera. |
| **Voleibol** | Federación Aragonesa de Voleibol (`favb.es`), competiciones de Zaragoza/Aragón y grandes citas nacionales. |
| **Cine & Anime** | Animes (*Haikyuu!!*, *MHA*, *HxH*, *Gachiakuta*, *OPM*, *AoT*, *Vinland Saga*) y cine/series (*Spider-Man*, *MCU*, *Project Hail Mary*, *Interstellar*, *Harry Potter*). |
| **YouTube** | Vídeos de las últimas 48 h de los canales que sigues (se gestionan en "Preferencias"), vistos por Gemini una vez al día, en la edición de la mañana. Los que son noticia van a su sección o se añaden al artículo que ya la cuenta. |
| **Política (Dosis Breve)** | Máximo 1 noticia breve y contrastada si hay actualidad relevante en España (SALF, VOX, PP). |

### Repositorios bajo vigilancia directa

- [`valentderah/totk-pc-recomp`](https://github.com/valentderah/totk-pc-recomp) — Recompilación estática de *Zelda: Tears of the Kingdom* para PC (Vulkan).
- [`boykopovar/AnyPS5`](https://github.com/boykopovar/AnyPS5) — Portado de ejecutables de PS5 a Linux, Windows y macOS.
- [`Revivedx/SavageWindRecomp`](https://github.com/Revivedx/SavageWindRecomp) — Recompilación estática de *Zelda: Breath of the Wild* (Switch v1.9.0).
- [`zortos293/Lichii`](https://github.com/zortos293/Lichii) — Emulador experimental de Nintendo Switch 2.
- [`Marvisak/VIctory`](https://github.com/Marvisak/VIctory) — Capa de compatibilidad experimental para ejecutar GTA VI en PC.
- [`MagicBeanDev/Longshot`](https://git.magicbean.dev/MagicBeanDev/Longshot) *(Forgejo)* — Recompilación nativa sin emulador.

> Filtra automáticamente commits triviales (`chore`, `docs`, `bump`, `update readme`, `typo`, `ci`) y publica siempre actualizaciones relevantes o repos con actividad reciente en las últimas 72 h que aún no hayan salido en la última edición.

---

## Cómo funciona por dentro (arquitectura y por qué es fiable)

> **Si vas a pedirle a un agente de IA que modifique o personalice el proyecto:** [`AGENTS.md`](./AGENTS.md) recoge la arquitectura técnica, las invariantes que no se deben romper y guías paso a paso para los cambios habituales.

```mermaid
flowchart TB
    subgraph Triggers ["Disparadores (con deduplicación por turno)"]
      CJ["cron-job.org (05:50 / 18:25) -> GitHub API POST"]
      GA["GitHub Actions (.github/workflows/daily-editions.yml)"]
      CRON["Auto-catchup en portada / POST /api/generate"]
    end

    subgraph Pipeline ["Motor de Generación (src/lib/)"]
      NG["news-generator.ts<br/>Cuotas dinámicas 12–50 + control <= 11 RPM"]
      WS["web-search.ts<br/>RSS especializados + Bing + Google News + YouTube semanal"]
      LV["link-verifier.ts<br/>HTTP GET real + texto + og:image aislada + fecha"]
      RM["repo-monitor.ts<br/>GitHub + Forgejo + AnyPS5 + PortWatch VI"]
      LR["learning.ts<br/>Encuestas 1-5 + Preferencias"]
    end

    Triggers --> NG
    NG --> RM & WS & LR
    WS --> LV
    NG --> GEM["Gemini 3.5 Flash Lite<br/>JSON estructurado por lotes"]
    GEM --> ST[("storage.ts<br/>Supabase Postgres (o data/local-store.json)<br/>editions · articles · feedback · logs")]
    ST --> UI["Next.js 16 + Tailwind v4<br/>Claro · Cálido · Oscuro · PIN · Logs · Contadores"]
```

### Decisiones técnicas clave (lo que se resolvió durante el desarrollo)

1. **Multi-RSS + Verificación HTML real en lugar de Google Search Grounding:**  
   La herramienta de *Google Search Grounding* requiere facturación activa (devuelve `429` en nivel gratuito). Se sustituyó por un pipeline propio que combina Bing News RSS, Google News RSS y feeds especializados rápidos (`Phoronix`, `El Chapuzas Informático`, `Ars Technica`, `Vandal`, `3DJuegos`, `VidaExtra`, `DSOGaming`, `Xataka`, `NASA`, `Motorpasión`, `Espinof`, `Ramen Para Dos`, `FAVB`) + verificación HTTP real de cada URL, fecha y metadatos OpenGraph.

2. **Control estricto del nivel gratuito de Gemini (`<= 11 RPM`):**  
   Los límites del plan gratuito de `gemini-3.5-flash-lite` no están publicados; míralos en el panel de AI Studio. Se agrupan varias noticias por cada llamada JSON y un limitador de ventana deslizante (`GeminiRpmLimiter`) mantiene la cadencia por debajo de `11 RPM` con reintentos ante picos `429`/`503`.

3. **Cupo dinámico de hasta 50 noticias con redistribución automática:**  
   Las ediciones completas (GitHub Actions y la web) reparten dinámicamente el cupo, con un tope de **50 noticias** (las ediciones reales salen con unas **25–29**): si una sección como Voleibol tiene 0–1 noticias ese día, su espacio se reasigna automáticamente a las secciones con más actualidad técnica contrastada y mejor puntuación en encuestas.

4. **Modo completo en la web con límites de tiempo por debajo del `maxDuration` de 300s de Vercel:**  
   *«Actualizar edición ahora»*, el auto-catchup y `POST /api/generate` generan una edición completa (1–2 min), con límite preventivo a los `255s`; los lotes dejan de llamar a Gemini a los `240s` y, si se llega, la edición se guarda como parcial. El modo rápido (7 lotes) queda solo en la CLI con `--quick`.

5. **Triple red de seguridad para publicaciones periódicas (06:30 y 18:40 España):**  
   - **GitHub Actions** ([`.github/workflows/daily-editions.yml`](./.github/workflows/daily-editions.yml)): ventanas amplias (`05:45–11` mañana y `18–23` tarde en `Europe/Madrid`) para absorber retrasos habituales de la cola gratuita de GitHub. Los disparos llegan 40 minutos antes por la mañana (resúmenes de vídeos) y 15 por la tarde, y la edición se guarda a las `06:30` / `18:40`, con deduplicación en base de datos para no repetir turno.
   - **Disparo externo:** la única vía es `POST /api/generate` con `Authorization: Bearer CRON_SECRET`. Las tareas de `cron-job.org` no la usan: llaman a la API de GitHub (Paso 5).
   - **Auto-catchup en la web:** si entras a la página después de las `06:35` o `18:45` y el turno correspondiente aún no se ha publicado, la web lanza automáticamente la generación pendiente una sola vez.

6. **Aprendizaje real mediante mini encuestas `1–5` y visor de `Logs`:**  
   - Al final de cada artículo puedes puntuar interés, gusto general, necesidad de mayor profundidad técnica y novedad (para detectar temas que ya dominabas). `learning.ts` recalcula pesos por sección e inyecta instrucciones de calibración en los siguientes prompts.
   - Cada edición (correcta, parcial o fallida) registra su traza completa en `edition_logs`, consultable desde el botón **Logs** de la cabecera con la **hora real exacta de publicación**.

7. **Doble backend transparente (`storage.ts`):**  
   Con `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` guarda en PostgreSQL; sin ellas (pruebas locales), guarda automáticamente en `data/local-store.json`.

---

## Estructura del proyecto

```text
mi-periodico/
├── AGENTS.md                    # Guía técnica e invariantes para agentes de IA
├── public/
│   ├── logo.svg                 # Logotipo editorial
│   └── banner.svg               # Cabecera visual del proyecto
├── .github/workflows/
│   ├── ci.yml                   # Typecheck y build en cada PR
│   └── daily-editions.yml       # Automatización diaria (06:30 y 18:40 CET/CEST)
├── scripts/
│   ├── generate-edition.ts      # Script CLI/Actions con deduplicación por turno
│   └── prune-editions.ts        # Limpieza de ediciones y registros antiguos
├── supabase/
│   ├── migrations/              # Migraciones SQL con marca de tiempo, aplicadas al fusionar en main
│   └── schema.sql               # Tablas editions, articles, preferences, feedback, logs y auth_attempts
└── src/
    ├── app/
    │   ├── api/                 # anyps5, portwatch, article-feedback, auth, edition, generate, health, logs, preferences
    │   ├── icon.svg             # Favicon automático Next.js
    │   └── page.tsx             # Portada SSR
    ├── components/              # NewspaperApp, ArticleModal (+encuesta), LogsModal, PreferencesPanel, PinGate
    └── lib/                     # profile, repo-monitor, web-search, link-verifier, learning, news-generator, storage, auth
```

---

## Requisitos previos (100% gratuitos)

1. **Node.js 26** (`.nvmrc` y `engines`; es la versión de Vercel, CI y el workflow de ediciones) y `npm`
2. **Cuenta de GitHub**. Este repositorio es público, así que nunca subas `.env*`, claves ni datos personales; tu copia puede ser pública o privada
3. **Proyecto en [Supabase](https://supabase.com/)** (capa gratuita)
4. **API Key gratuita de [Google AI Studio](https://aistudio.google.com/)** (`gemini-3.5-flash-lite`)
5. **Cuenta en [Vercel](https://vercel.com/)** conectada a tu GitHub
6. *(Opcional, muy recomendado para puntualidad exacta)* Cuenta gratuita en **[cron-job.org](https://cron-job.org/)**

---

## Guía paso a paso de instalación y despliegue

> Versión resumida para quien no programa: [`GUIA_DESPLIEGUE.md`](./GUIA_DESPLIEGUE.md).

### Paso 1: Instalar y probar en local

```bash
cd mi-periodico
npm install
cp .env.example .env.local
```

Edita `.env.local`:

```env
GEMINI_API_KEY=tu_clave_de_google_ai_studio
SUPABASE_URL=https://tuproyecto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=tu_service_role_key_de_supabase
APP_PIN=una_frase_de_al_menos_6_caracteres
CRON_SECRET=una_cadena_larga_aleatoria
YOUTUBE_API_KEY=clave_de_YouTube_Data_API_v3
```

> **Cuidado con `SUPABASE_URL`:** pon solo la raíz `https://tuproyecto.supabase.co` (**sin** `/rest/v1/`).  
> **Cuidado con `SUPABASE_SERVICE_ROLE_KEY`:** es secreta; nunca la expongas con `NEXT_PUBLIC_`.

Arranca la web y genera una edición de prueba:

```bash
npm run dev
# En otra terminal:
npm run generate -- manual --quick
```

---

### Paso 2: Crear las tablas en Supabase

1. Entra en **Supabase → SQL Editor → New Query**.
2. Pega todo el contenido de [`supabase/schema.sql`](./supabase/schema.sql).
3. Pulsa el botón verde **`Run` (`Ctrl + Enter`)** hasta que abajo ponga `Success. No rows returned`.

Tablas incluidas: `editions`, `articles`, `topic_preferences`, `repo_checkpoints`, `user_feedback_log`, `article_feedback`, `article_likes`, `article_saves`, `edition_logs`, `auth_attempts`, `youtube_channels` y `youtube_seen_videos`.

---

### Paso 3: Subir a GitHub y configurar Secretos

```bash
git init
git add .
git commit -m "Initial commit: Diario Personal"  # solo si partes de una copia sin git
git branch -M main
git remote add origin https://github.com/TU_USUARIO/TU_REPO.git
git push -u origin main
```

En tu repo de GitHub → **Settings → Secrets and variables → Actions → New repository secret**, añade:
- `GEMINI_API_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `YOUTUBE_API_KEY`

---

### Paso 4: Desplegar en Vercel

1. En **Vercel → Add New Project**, importa tu repositorio de GitHub.
2. Ve a **Settings → Environment Variables → Add New** y añade:
   - `GEMINI_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `YOUTUBE_API_KEY`
   - `APP_PIN` *(obligatoria en producción, 6 caracteres o más, mejor letras y cifras: candado al entrar con cookie HMAC de 30 días)*
   - `CRON_SECRET` *(obligatoria en producción, 32 bytes o más: firma cookies y protege `/api/generate`)*
3. Pulsa **Save** y haz **Deploy** (o **Deployments → ... → Redeploy** si añades variables después).

---

### Paso 4b: Recibir newsletters por correo (opcional)

La app no lee ningún buzón. Un servicio externo tiene que recibir cada correo y enviarlo a la web:

1. En Vercel, añade `NEWSLETTER_WEBHOOK_SECRET` con una cadena aleatoria (`openssl rand -hex 32`) y vuelve a desplegar.
2. Configura el servicio para que haga `POST https://TU_DOMINIO/api/newsletters/inbound` con la cabecera `Authorization: Bearer TU_SECRETO` y este JSON:

   ```json
   {
     "fromEmail": "hola@ejemplo.com",
     "fromName": "Ejemplo",
     "subject": "Asunto",
     "html": "<p>Cuerpo del correo</p>",
     "messageId": "<id@ejemplo.com>",
     "receivedAt": "2026-12-10T08:00:00Z"
   }
   ```

   Son obligatorios `fromEmail`, `subject` y uno de `text` o `html`.
3. Comprueba la respuesta: `200` si el correo se ha guardado, `401` si el secreto no coincide y `503` si falta en Vercel.

El correo sale en la siguiente edición del turno elegido en "Preferencias", si llegó en las últimas 72 horas.

---

### Paso 5: Publicación puntual a la hora exacta en modo completo

Los `schedule` gratuitos de GitHub Actions suelen tener retrasos de 1 a 3 horas. Para que salga **puntual al minuto y en modo completo (tope de 50, normalmente 25–29 noticias)**, la mejor combinación es usar **`cron-job.org` llamando directamente al `workflow_dispatch` de GitHub Actions**:

#### 5.1. Crear un Fine-grained Token en GitHub
1. GitHub → **Avatar (arriba derecha) → `Settings` → `Developer settings` → `Personal access tokens` → `Fine-grained tokens` → `Generate new token`**.
2. **Expiration:** elige **`Custom`** a 1 año (o el máximo disponible).
3. **Repository access:** **`Only select repositories`** → selecciona tu repo.
4. **Permissions → Repository permissions:** busca **`Actions`** y pon **`Read and write`**.
5. Pulsa **`Generate token`** y copia el token (`github_pat_...`).

#### 5.2. Crear las 2 tareas en `cron-job.org`
Crea dos tareas (**`05:50`** y **`18:25`**). El workflow genera la edición y espera para publicarla a las `06:30` y `18:40`:

1. Pestaña **`COMÚN`**:
   - **URL:** `https://api.github.com/repos/TU_USUARIO/TU_REPO/actions/workflows/daily-editions.yml/dispatches`
   - **Programación:** **`Todos los días`** (`05:50` para mañana, `18:25` para tarde).
2. Pestaña **`AVANZADO`**:
   - **Requiere autenticación HTTP:** desactivado.
   - **Encabezados** (`+ AÑADIR` 3 veces):
     - `Authorization` → `Bearer TU_TOKEN_DE_GITHUB`
     - `Accept` → `application/vnd.github+json`
     - `Content-Type` → `application/json`
   - **Zona horaria:** `Europe/Madrid` (o la tuya).
   - **Método de solicitud:** **`POST`**.
   - **Cuerpo de la solicitud:**
     - Mañana: `{"ref":"main","inputs":{"slot":"morning"}}`
     - Tarde: `{"ref":"main","inputs":{"slot":"evening"}}`
3. Pulsa **`EJECUCIÓN DE PRUEBA`** (debe responder **`204 No Content`** en <1s) y **`GUARDAR`**.

#### 5.3. Quién es el dueño y cuándo caduca
- La cuenta de `cron-job.org` y el token de GitHub son del usuario `jeregon1`.
- El token no tiene fecha de caducidad.
- Para renovarlo o cambiarlo, repite 5.1 y actualiza la cabecera `Authorization` en las dos tareas de `dispatch`. Si caduca, GitHub responde 401 y `cron-job.org` avisa del fallo.

#### 5.4. Alerta si falta una edición
La ruta `GET /api/health/edition?slot=morning|evening` solo lee la base de datos y no gasta cuota de Gemini. Exige `Authorization: Bearer <CRON_SECRET>` y responde `200` si existe la edición de hoy (fecha de Madrid) para ese turno, o `503` si falta.

Crea dos tareas más en `cron-job.org` (manual, zona horaria `Europe/Madrid`, método `GET`):
1. `07:30`: URL `https://TU_DOMINIO/api/health/edition?slot=morning`.
2. `19:30`: URL `https://TU_DOMINIO/api/health/edition?slot=evening`.
3. En ambas, cabecera `Authorization` con `Bearer TU_CRON_SECRET`, y activa los avisos de fallo en la pestaña de notificaciones.
4. Activa también los avisos de fallo en las dos tareas de `dispatch`.

Si rotas `CRON_SECRET`, cámbialo también en estas dos tareas.

> Como respaldo adicional, el proyecto ya incluye deduplicación por turno en `scripts/generate-edition.ts`, `/api/generate` y auto-catchup al abrir la portada, así que nunca habrá ediciones automáticas duplicadas en el mismo turno.

---

## Personalización rápida (para tu propia copia)

- **Secciones y gustos base:** edita `SECTIONS` y `getDefaultTopicPreferences()` en [`src/lib/profile.ts`](./src/lib/profile.ts) y empareja cada `slug` en `SECTION_SEARCH_PLANS` dentro de [`src/lib/news-generator.ts`](./src/lib/news-generator.ts).
- **Repositorios vigilados:** pega el enlace del repositorio en "Preferencias" (soporta GitHub y Forgejo). Se guardan en la tabla `tracked_repos`.
- **Canales de YouTube:** añádelos en "Preferencias" con su `@handle`, URL o ID. Requiere `YOUTUBE_API_KEY` (YouTube Data API v3, cuota gratuita).
- **Contadores en vivo y logs:** añade burbujas en cabecera siguiendo el patrón de `src/app/api/anyps5` y `src/app/api/portwatch` (helper en `repo-monitor.ts` + ruta API + fetch en `NewspaperApp.tsx`), y consulta cualquier fallo desde el botón **`Logs`** de la app.

---

## Prompt listo para pedirle a Gemini que lo adapte a ti

Si haces una copia del proyecto para otra persona, ábrela en tu editor o agente con Gemini y pídele:

```text
Lee AGENTS.md y README.md. Quiero personalizar este periódico digital para mí:
1. Cambia SECTIONS, getDefaultTopicPreferences y SECTION_SEARCH_PLANS para cubrir estos temas: [tus temas, idiomas, RSS favoritos y nivel técnico].
2. Añade estos repositorios a DEFAULT_TRACKED_REPOS y a `supabase/schema.sql`: [owner/repo o ninguno].
3. Sustituye los canales sembrados en `youtube_channels` (`supabase/schema.sql`) por los míos: [URLs o channel_id].
4. Ajusta mis horarios a [HH:MM] y [HH:MM] en zona [Europe/Madrid].
5. Verifica que `npx tsc --noEmit` y `npm run build` pasen sin errores.
```
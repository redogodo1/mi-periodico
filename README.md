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
5. **Aprende de cada lectura** gracias a una mini encuesta de valoración (1–5) al final de cada noticia y a un panel de gustos en lenguaje natural.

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
| **Cine & Anime** | Creadores tech/gaming seleccionados, animes (*Haikyuu!!*, *MHA*, *HxH*, *Gachiakuta*, *OPM*, *AoT*, *Vinland Saga*) y cine/series (*Spider-Man*, *MCU*, *Project Hail Mary*, *Interstellar*, *Harry Potter*). |
| **Política (Dosis Breve)** | Máximo 1 noticia breve y contrastada si hay actualidad relevante en España (SALF, VOX, PP). |

### Repositorios bajo vigilancia directa (`TRACKED_REPOS`)

- [`valentderah/totk-pc-recomp`](https://github.com/valentderah/totk-pc-recomp) — Recompilación estática de *Zelda: Tears of the Kingdom* para PC (Vulkan).
- [`boykopovar/AnyPS5`](https://github.com/boykopovar/AnyPS5) — Portado de ejecutables de PS5 a Linux, Windows y macOS.
- [`Revivedx/SavageWindRecomp`](https://github.com/Revivedx/SavageWindRecomp) — Recompilación estática de *Zelda: Breath of the Wild* (Switch v1.9.0).
- [`zortos293/Lichii`](https://github.com/zortos293/Lichii) — Emulador experimental de Nintendo Switch 2.
- [`Marvisak/VIctory`](https://github.com/Marvisak/VIctory) — Capa de compatibilidad experimental para ejecutar GTA VI en PC.
- [`MagicBeanDev/Longshot`](https://git.magicbean.dev/MagicBeanDev/Longshot) *(Forgejo)* — Recompilación nativa sin emulador.

> Filtra automáticamente commits triviales (`chore`, `docs`, `bump`, `update readme`, `typo`, `ci`) y publica siempre actualizaciones relevantes o repos con actividad reciente en las últimas 72 h que aún no hayan salido en la última edición.

---

## Cómo funciona por dentro (arquitectura y por qué es fiable)

```mermaid
flowchart LR
    T["Triggers: GitHub Actions / /api/cron / Auto-Catchup Web"] --> G["news-generator.ts"]
    G --> R["repo-monitor.ts<br/>GitHub + Forgejo + AnyPS5"]
    G --> W["web-search.ts<br/>RSS especializados + Bing + Google News + YouTube"]
    W --> V["link-verifier.ts<br/>HTTP 200 + texto + OG image por fuente"]
    G --> L["learning.ts<br/>Encuestas 1-5 + Mis Gustos"]
    R & V & L --> AI["Gemini 3.5 Flash Lite<br/>Lotes + Limitador <= 11 RPM"]
    AI --> DB[("Supabase PostgreSQL<br/>editions · articles · feedback · logs")]
    DB --> UI["Next.js 16 + Tailwind v4<br/>Claro · Cálido · Oscuro · PIN · Logs"]
```

### Decisiones técnicas clave (lo que se resolvió durante el desarrollo)

1. **Multi-RSS + Verificación HTML real en lugar de Google Search Grounding:**  
   La herramienta de *Google Search Grounding* requiere facturación activa (devuelve `429` en nivel gratuito). Se sustituyó por un pipeline propio que combina Bing News RSS, Google News RSS y feeds especializados rápidos (`Phoronix`, `El Chapuzas Informático`, `Ars Technica`, `Vandal`, `3DJuegos`, `VidaExtra`, `DSOGaming`, `Xataka`, `NASA`, `Motorpasión`, `Espinof`, `Ramen Para Dos`, `FAVB`) + verificación HTTP real de cada URL, fecha y metadatos OpenGraph.

2. **Control estricto del nivel gratuito de Gemini (`<= 11 RPM`):**  
   El plan gratuito de `gemini-3.5-flash-lite` permite **15 peticiones/minuto (RPM)** y **500/día (RPD)**. Se agrupan varias noticias por cada llamada JSON y un limitador de ventana deslizante (`GeminiRpmLimiter`) mantiene la cadencia por debajo de `11 RPM` con reintentos ante picos `429`/`503`.

3. **De 11 noticias a rango dinámico `12–50` con redistribución automática:**  
   Las ediciones completas (GitHub Actions) reparten dinámicamente el cupo hasta **50 noticias**: si una sección como Voleibol tiene 0–1 noticias ese día, su espacio se reasigna automáticamente a las secciones con más actualidad técnica contrastada y mejor puntuación en encuestas.

4. **Modo rápido `< 45s` para no chocar con el timeout de 60s de Vercel:**  
   Al pulsar *«Actualizar edición ahora»* desde la web, se ejecuta un modo optimizado (`maxCandidates: 5`, hasta `7` lotes con concurrencia `4` y límite preventivo a los `43s`), completando una edición en ~19–30s para no sufrir cortes `504` de Vercel.

5. **Triple red de seguridad para publicaciones periódicas (06:30 y 18:40 España):**  
   - **GitHub Actions** ([`.github/workflows/daily-editions.yml`](./.github/workflows/daily-editions.yml)): ventanas amplias (`06–11` mañana y `18–23` tarde en `Europe/Madrid`) + minutos impares para absorber retrasos habituales de la cola gratuita de GitHub, con deduplicación en base de datos para no repetir turno.
   - **Endpoint `/api/cron`:** listo para dispararse a la hora exacta desde un cron externo gratuito (ej. `cron-job.org`).
   - **Auto-catchup en la web:** si entras a la página después de las `06:35` o `18:45` y el turno correspondiente aún no se ha publicado, la web lanza automáticamente la generación pendiente una sola vez.

6. **Aprendizaje real mediante mini encuestas `1–5` y visor de `Logs`:**  
   - Al final de cada artículo puedes puntuar interés, gusto general, necesidad de mayor profundidad técnica y novedad (para detectar temas que ya dominabas). `learning.ts` recalcula pesos por sección e inyecta instrucciones de calibración en los siguientes prompts.
   - Cada edición (correcta, parcial o fallida) registra su traza completa en `edition_logs`, consultable desde el botón **Logs** de la cabecera con la **hora real exacta de publicación**.

---

## Estructura del proyecto

```text
mi-periodico/
├── public/
│   ├── logo.svg                 # Logotipo editorial
│   └── banner.svg               # Cabecera visual del proyecto
├── .github/workflows/
│   └── daily-editions.yml       # Automatización diaria (06:30 y 18:40 CET/CEST)
├── scripts/
│   └── generate-edition.ts      # Script CLI/Actions con deduplicación por turno
├── supabase/
│   └── schema.sql               # Tablas editions, articles, preferences, feedback y logs
└── src/
    ├── app/
    │   ├── api/                 # anyps5, portwatch, article-feedback, auth, cron, edition, generate, logs, preferences
    │   ├── icon.svg             # Favicon automático Next.js
    │   └── page.tsx             # Portada SSR
    ├── components/              # NewspaperApp, ArticleModal (+encuesta), LogsModal, PreferencesPanel, PinGate
    └── lib/                     # profile, repo-monitor, web-search, link-verifier, learning, news-generator, storage, auth
```

---

## Puesta en marcha rápida

1. Instala dependencias y crea `.env.local` a partir de `.env.example`:
   ```bash
   npm install
   cp .env.example .env.local
   ```
2. Ejecuta [`supabase/schema.sql`](./supabase/schema.sql) en el **SQL Editor** de Supabase (botón verde **Run**).
3. Configura en Vercel y GitHub Actions Secrets:
   - `GEMINI_API_KEY`
   - `SUPABASE_URL` *(solo raíz `https://xxxx.supabase.co`, sin `/rest/v1/`)*
   - `SUPABASE_SERVICE_ROLE_KEY`
   - Opcionales en Vercel: `APP_PIN` (candado de acceso) y `CRON_SECRET` (para `/api/cron`).
4. Arranca en local o genera una edición manual:
   ```bash
   npm run dev
   npm run generate -- manual --quick
   ```

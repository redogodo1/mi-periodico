# Guía rápida para publicar tu periódico en Internet (sin saber programar)

## Paso 1: Configurar la base de datos en Supabase (2 minutos)
1. Entra en [supabase.com](https://supabase.com/) y abre tu proyecto (o pulsa **New Project**, ponle nombre `mi-periodico`, elige región **West EU (Ireland)** o **Central EU (Frankfurt)**, y dale a crear).
2. En el menú de la izquierda ve a **SQL Editor** → **New query**.
3. Abre el archivo `supabase/schema.sql` de este proyecto, copia todo su contenido, pégalo en Supabase y pulsa **Run**.
   - Si la base de datos ya existía, no ejecutes nada a mano: con la integración de Supabase con GitHub activada, esta aplica los archivos nuevos de `supabase/migrations/` al fusionar en `main`.
4. Ve a **Project Settings** (rueda abajo a la izquierda) → **API Keys** (o **API**):
   - Copia **Project URL** (`https://xxxx.supabase.co`) → esto es `SUPABASE_URL`.
   - Copia **service_role** (clave secreta) → esto es `SUPABASE_SERVICE_ROLE_KEY`.

## Paso 2: Subir el código a GitHub
1. En [github.com](https://github.com/), crea un repositorio nuevo **privado** llamado `mi-periodico`.
2. Sube el código con `git push`. No arrastres la carpeta a la web de GitHub: podrías publicar `.env.local`, que contiene tus claves.
3. Dentro de tu repositorio en GitHub ve a **Settings** → **Secrets and variables** → **Actions** → **New repository secret** y añade estos 4 secretos:
   - `GEMINI_API_KEY` → tu clave de Google AI Studio (se crea gratis en [aistudio.google.com/apikey](https://aistudio.google.com/apikey))
   - `SUPABASE_URL` → tu Project URL de Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` → tu clave `service_role` de Supabase
   - `YOUTUBE_API_KEY` → clave de YouTube Data API v3 (Google Cloud, gratuita)
4. *(Opcional)* Para probar ya el reloj automático, ve a la pestaña **Actions** → **Ediciones Diarias** → **Run workflow**.

## Paso 3: Publicar la web en Vercel (para leerla en el móvil)
1. Entra en [vercel.com](https://vercel.com/) → **Add New...** → **Project**.
2. Selecciona tu repositorio `mi-periodico` y pulsa **Import**.
3. Antes de pulsar Deploy, abre **Environment Variables** y añade:
   - `GEMINI_API_KEY` = tu clave de IA
   - `SUPABASE_URL` = tu URL de Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = tu clave `service_role` de Supabase
   - `YOUTUBE_API_KEY` = la misma clave de YouTube
   - `APP_PIN` = una frase de acceso de 6 caracteres o más (ej. `k7m2qa`) para que solo tú puedas entrar. Mezcla letras y cifras: 6 cifras solas son 1 millón de combinaciones, y 6 letras y cifras, más de 2000 millones
   - `CRON_SECRET` = una cadena aleatoria de 32 bytes o más (`openssl rand -hex 32`). Protege `/api/generate` y `/api/health/edition`.
   - `SESSION_SECRET` = otra cadena aleatoria distinta, generada igual. Firma la cookie de sesión. Sin ella, la web no deja entrar a nadie.
4. Pulsa **Deploy**. En ~1 minuto tendrás tu enlace `https://mi-periodico-xxx.vercel.app`.
5. En tu móvil, abre ese enlace y dale a **"Añadir a pantalla de inicio"** para usarlo como una app.

## Paso 4: Que salga a su hora
El reloj de GitHub se retrasa a menudo. Para publicar a las 06:30 y 18:40 en punto, sigue el [Paso 5 del README](./README.md#paso-5-publicación-puntual-a-la-hora-exacta-en-modo-completo).

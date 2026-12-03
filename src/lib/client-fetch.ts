export const UNAUTHORIZED_EVENT = "mp:unauthorized";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

/**
 * Fetch for our own /api routes from client components. Parses JSON only for
 * ok responses. A 401 fires UNAUTHORIZED_EVENT so the app returns to the PinGate.
 * Status 0 means the request never reached the server.
 */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { ok: false, status: 0, error: "Error de red. Comprueba tu conexión." };
  }
  if (res.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    return { ok: false, status: 401, error: "La sesión ha caducado. Vuelve a entrar." };
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    const error =
      typeof body?.error === "string"
        ? body.error
        : res.status === 504
          ? "Tiempo agotado: el servidor tardó demasiado (504)."
          : `Error del servidor (${res.status}).`;
    return { ok: false, status: res.status, error };
  }
  try {
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: res.status, error: "Respuesta no válida del servidor." };
  }
}

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-fetch";
import type { Counter } from "@/lib/types";

/** Header counters, read in the background so a slow source never delays the page. */
export function useCounters(initial: Counter[], authenticated: boolean) {
  const [counters, setCounters] = useState(initial);

  // Reading the sources can take seconds, so an older request may answer after a newer one
  const latest = useRef(0);

  const load = useCallback(async (init?: RequestInit) => {
    const request = ++latest.current;
    const res = await apiFetch<{ counters: Counter[] }>("/api/counters", init);
    if (res.ok && request === latest.current) setCounters(res.data.counters);
  }, []);

  useEffect(() => {
    if (authenticated) load();
  }, [authenticated, load]);

  // The browser caches the response, so a change in the list has to skip that copy
  const reload = useCallback(() => load({ cache: "reload" }), [load]);

  return { counters, reload };
}

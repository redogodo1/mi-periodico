import { useEffect, useState } from "react";
import type { Counter } from "@/lib/types";

/** Header counters, read in the background so a slow source never delays the page. */
export function useCounters(initial: Counter[], authenticated: boolean): Counter[] {
  const [counters, setCounters] = useState(initial);

  useEffect(() => {
    if (!authenticated) return;
    const controller = new AbortController();
    fetch("/api/counters", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.counters)) setCounters(data.counters);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authenticated]);

  return counters;
}

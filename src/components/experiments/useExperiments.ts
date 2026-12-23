import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-fetch";
import type { ExperimentId, ExperimentsState } from "@/lib/experiments/catalog";

export interface Experiments extends ExperimentsState {
  /** The edition the data is about. */
  editionId: string | null;
  toggle(id: ExperimentId, on: boolean): Promise<string | null>;
  act(id: ExperimentId, action: unknown): Promise<string | null>;
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const editionQuery = (id: string | null) => (id ? `?editionId=${encodeURIComponent(id)}` : "");

/** The reader's experiments for the edition on screen. The page brings the first state, so nothing flashes. */
export function useExperiments(initial: ExperimentsState, editionId: string | null): Experiments {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [loaded, setLoaded] = useState({ editionId, data: initial.data });
  const shownEdition = useRef(editionId);
  // Bumped by every request, so an answer that an older one overtakes is dropped
  const latest = useRef(0);

  const request = useCallback(async (init?: RequestInit) => {
    const id = shownEdition.current;
    const number = ++latest.current;
    const res = await apiFetch<ExperimentsState>(`/api/experiments${editionQuery(id)}`, init);
    if (!res.ok) return res.error;
    if (number === latest.current) {
      setEnabled(res.data.enabled);
      setLoaded({ editionId: id, data: res.data.data });
    }
    return null;
  }, []);

  useEffect(() => {
    if (shownEdition.current === editionId) return;
    shownEdition.current = editionId;
    // Also while a switch is on its way: its answer would be about the edition that just left
    if (enabled.length || latest.current) request();
  }, [editionId, enabled.length, request]);

  const toggle = useCallback((id: ExperimentId, on: boolean) => request(send("PATCH", { id, on })), [request]);

  const act = useCallback(async (id: ExperimentId, action: unknown) => {
    const about = shownEdition.current;
    const res = await apiFetch<{ data: unknown }>(`/api/experiments/${id}${editionQuery(about)}`, send("POST", action));
    if (!res.ok) return res.error;
    setLoaded((l) => (l.editionId === about ? { ...l, data: { ...l.data, [id]: res.data.data } } : l));
    return null;
  }, []);

  // Never the data of another edition while the new one loads
  const data = loaded.editionId === editionId ? loaded.data : {};
  return { enabled, data, editionId, toggle, act };
}

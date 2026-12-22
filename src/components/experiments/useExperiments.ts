import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-fetch";
import type { ExperimentId, ExperimentsState } from "@/lib/experiments/catalog";

export interface Experiments extends ExperimentsState {
  toggle(id: ExperimentId, on: boolean): Promise<string | null>;
  act(id: ExperimentId, action: unknown): Promise<string | null>;
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** The reader's experiments for the edition on screen. The page brings the first state, so nothing flashes. */
export function useExperiments(initial: ExperimentsState, editionId: string | null): Experiments {
  const [state, setState] = useState(initial);
  const shownEdition = useRef(editionId);
  const query = editionId ? `?editionId=${encodeURIComponent(editionId)}` : "";

  useEffect(() => {
    if (shownEdition.current === editionId) return;
    shownEdition.current = editionId;
    if (!state.enabled.length) return;
    apiFetch<ExperimentsState>(`/api/experiments${query}`).then((res) => {
      if (res.ok && shownEdition.current === editionId) setState(res.data);
    });
  }, [editionId]);

  const toggle = useCallback(async (id: ExperimentId, on: boolean) => {
    const res = await apiFetch<ExperimentsState>(`/api/experiments${query}`, send("PATCH", { id, on }));
    if (!res.ok) return res.error;
    setState(res.data);
    return null;
  }, [query]);

  const act = useCallback(async (id: ExperimentId, action: unknown) => {
    const res = await apiFetch<{ data: unknown }>(`/api/experiments/${id}${query}`, send("POST", action));
    if (!res.ok) return res.error;
    if (shownEdition.current === editionId) setState((s) => ({ ...s, data: { ...s.data, [id]: res.data.data } }));
    return null;
  }, [query, editionId]);

  return { ...state, toggle, act };
}

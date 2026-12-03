import { useCallback, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-fetch";

export function useGenerateNow(
  loadEdition: () => Promise<void>,
  setStatusError: (message: string | null) => void
) {
  const [generating, setGenerating] = useState(false);
  const inFlightRef = useRef(false);

  const handleGenerateNow = useCallback(async (slot: "manual" | "morning" | "evening" = "manual") => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setGenerating(true);
    setStatusError(null);
    try {
      const res = await apiFetch<unknown>("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot }),
      });
      if (!res.ok) {
        if (res.status !== 401) setStatusError(res.error);
        return;
      }
      await loadEdition();
    } finally {
      inFlightRef.current = false;
      setGenerating(false);
    }
  }, [loadEdition]);

  return { generating, handleGenerateNow };
}

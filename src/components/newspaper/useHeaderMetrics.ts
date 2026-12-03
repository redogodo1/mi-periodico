import { useEffect, useState } from "react";
import type { InitialData } from "./types";

export function useHeaderMetrics(
  initial: InitialData,
  authenticated: boolean,
  setAnyps5Percent: (percent: number) => void
) {
  const [portwatchPercent, setPortwatchPercent] = useState<number | null>(
    initial.portwatchPercent ?? null
  );
  const [portwatchLeader, setPortwatchLeader] = useState<string | null>(
    initial.portwatchLeader ?? null
  );

  // Fetch live AnyPS5 and PortWatch VI percentages in background on mount
  useEffect(() => {
    if (!authenticated) return;
    const controller = new AbortController();
    const { signal } = controller;
    fetch("/api/anyps5", { signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.percent === "number") setAnyps5Percent(data.percent);
      })
      .catch(() => {});
    fetch("/api/portwatch", { signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.percent === "number") setPortwatchPercent(data.percent);
        if (typeof data?.leader === "string") setPortwatchLeader(data.leader);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authenticated]);

  return { portwatchPercent, portwatchLeader };
}

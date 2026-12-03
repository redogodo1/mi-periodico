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
    fetch("/api/anyps5")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.percent === "number") setAnyps5Percent(data.percent);
      })
      .catch(() => {});
    fetch("/api/portwatch")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.percent === "number") setPortwatchPercent(data.percent);
        if (typeof data.leader === "string") setPortwatchLeader(data.leader);
      })
      .catch(() => {});
  }, [authenticated]);

  return { portwatchPercent, portwatchLeader };
}

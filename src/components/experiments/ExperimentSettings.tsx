"use client";

import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { EXPERIMENTS, type ExperimentId } from "@/lib/experiments/catalog";
import { CLIENT_EXPERIMENTS } from ".";
import { ExperimentBoundary } from "./ExperimentBoundary";
import type { Experiments } from "./useExperiments";

/** The switches of the ready experiments, for "Preferencias". Nothing while there are none. */
export function ExperimentSettings({ experiments }: { experiments: Experiments }) {
  const [busy, setBusy] = useState<ExperimentId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = EXPERIMENTS.filter((e) => e.ready);
  if (!ready.length) return null;

  async function handleToggle(id: ExperimentId, on: boolean) {
    setBusy(id);
    setError(await experiments.toggle(id, on));
    setBusy(null);
  }

  return (
    <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
        <FlaskConical className="w-3.5 h-3.5" /> Experimentos
      </h3>
      {error && (
        <div role="alert" className="alert-error rounded-xl px-3.5 py-2.5 text-sm">
          {error}
        </div>
      )}
      <ul className="space-y-2">
        {ready.map(({ id, name, description }) => {
          const on = experiments.enabled.includes(id);
          const { Settings } = CLIENT_EXPERIMENTS[id];
          return (
            <li key={id} className="rounded-xl border p-3" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{name}</div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>{description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={name}
                  disabled={busy !== null}
                  onClick={() => handleToggle(id, !on)}
                  className="inline-flex size-11 shrink-0 items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  <span
                    className="flex h-5 w-9 items-center rounded-full p-0.5 transition-colors"
                    style={{ backgroundColor: on ? "var(--accent)" : "var(--border-color)", justifyContent: on ? "flex-end" : "flex-start" }}
                  >
                    <span className="size-4 rounded-full bg-white shadow" />
                  </span>
                </button>
              </div>
              {on && Settings && (
                <div className="mt-3">
                  <ExperimentBoundary>
                    <Settings data={experiments.data[id] ?? null} act={(action) => experiments.act(id, action)} />
                  </ExperimentBoundary>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

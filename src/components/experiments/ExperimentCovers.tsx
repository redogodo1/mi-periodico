import type { CoverProps } from "./types";
import type { Experiments } from "./useExperiments";
import { CLIENT_EXPERIMENTS } from ".";
import { ExperimentBoundary } from "./ExperimentBoundary";

/** Wraps the front page in the cover of each enabled experiment. Later ones in the catalog go outside. */
export function ExperimentCovers({
  experiments,
  children,
  ...page
}: { experiments: Experiments } & Omit<CoverProps, "data" | "act">) {
  return experiments.enabled.reduce((inside, id) => {
    const { Cover } = CLIENT_EXPERIMENTS[id];
    if (!Cover) return inside;
    return (
      <ExperimentBoundary key={`${id}-${experiments.editionId}`} fallback={inside}>
        <Cover {...page} data={experiments.data[id] ?? null} act={(action) => experiments.act(id, action)}>
          {inside}
        </Cover>
      </ExperimentBoundary>
    );
  }, children);
}

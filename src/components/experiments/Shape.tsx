"use client";

import { useEffect, useRef, useState } from "react";
import type { ComponentType } from "react";
import { FileDiff, LayoutGrid, Newspaper, Rocket, Trophy, WandSparkles, Wind } from "lucide-react";
import type { Article } from "@/lib/types";
import { findScore, findTeams, isGrim, lookOnScreen, shapeTopic, type Look, type ShapeData, type ShapeId } from "@/lib/experiments/shape-rules";
import { LaunchCover } from "./shape/LaunchCover";
import { MarketCover } from "./shape/MarketCover";
import { MatchCover } from "./shape/MatchCover";
import { PatchCover } from "./shape/PatchCover";
import { QuietCover } from "./shape/QuietCover";
import type { ShapeProps } from "./shape/parts";
import { SoberStrip } from "./shape/parts";
import css from "./shape/shape.module.css";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";

const SHAPES: Record<ShapeId, { name: string; why: string; icon: typeof Rocket; Cover: ComponentType<ShapeProps> }> = {
  patch: { name: "Notas de parche", why: "Mandan los repositorios", icon: FileDiff, Cover: PatchCover },
  market: { name: "Panel de bolsa", why: "Manda la bolsa", icon: LayoutGrid, Cover: MarketCover },
  match: { name: "Marcador", why: "Hay partido", icon: Trophy, Cover: MatchCover },
  launch: { name: "Control de misión", why: "Hay cohetes", icon: Rocket, Cover: LaunchCover },
  quiet: { name: "Día flojo", why: "No ha pasado gran cosa", icon: Wind, Cover: QuietCover },
};
const LOOK_NAME = (look: Look) => (look === "classic" ? "Clásica" : SHAPES[look].name);

const readData = (data: unknown) =>
  data && typeof data === "object" && "editionId" in data ? (data as ShapeData) : null;

const WAIT_MS = 2500;

// Mounted again for each edition, so its state is about one
function Cover({ data: raw, act, edition, articles, openArticle, marks, children }: CoverProps) {
  const data = readData(raw);
  const [showClassic, setShowClassic] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const settled = useRef(false);

  const ready = data !== null && data.editionId === edition?.id;
  // The articles of another edition arrive before its shape: hold the page instead of flashing the wrong one
  const waiting = !ready && edition !== null && !gaveUp;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setGaveUp(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const unsettled = ready && data.unsettled;
  useEffect(() => {
    if (!unsettled || settled.current) return;
    settled.current = true;
    act({ type: "settle" });
  }, [unsettled, act]);

  if (waiting && articles.length > 0) {
    return (
      <div className={css.waiting} role="status">
        Cambiando la portada de forma…
      </div>
    );
  }
  if (!ready || !edition) return children;
  const look = lookOnScreen(data, articles);
  if (look === "classic") return children;

  const { name, why, icon: Icon, Cover: Shape } = SHAPES[look];
  const playful = articles.filter((a) => !isGrim(a));
  const topic = shapeTopic(look, articles);
  // The scoreboard opens with a story it can put on it
  const hero: Article =
    (look === "match" && (topic.find(findScore) ?? topic.find(findTeams))) || topic[0] || playful[0];

  return (
    <div className="space-y-4">
      <div className={css.bar}>
        <Icon className="size-4 shrink-0" aria-hidden />
        <p className="min-w-0 flex-1">
          <strong>{name}</strong>
          <span className={css.why}>{data.tried ? "Forma de prueba" : why}</span>
        </p>
        <button type="button" onClick={() => setShowClassic((v) => !v)} className={css.toggle}>
          {showClassic ? <WandSparkles className="size-4" aria-hidden /> : <Newspaper className="size-4" aria-hidden />}
          {showClassic ? "Ver la forma del día" : "Ver la clásica"}
        </button>
      </div>
      {showClassic ? (
        children
      ) : (
        <>
          <Shape
            key={`${edition.id}-${look}`}
            edition={edition}
            hero={hero}
            topic={topic}
            rest={playful.filter((a) => a !== hero)}
            open={openArticle}
            marks={marks}
          />
          <SoberStrip articles={articles.filter(isGrim)} open={openArticle} marks={marks} />
        </>
      )}
    </div>
  );
}

function Settings({ data: raw, act }: ExperimentProps) {
  const data = readData(raw);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) {
    return <p className="text-xs" style={{ color: "var(--text-muted)" }}>Cuando haya una edición en pantalla, aquí podrás probarle formas.</p>;
  }

  async function handleTry(look: Look | null) {
    setBusy(true);
    setError(await act({ type: "try", look }));
    setBusy(false);
  }

  const options: { look: Look | null; label: string; icon: typeof Rocket }[] = [
    { look: null, label: `La que toca: ${LOOK_NAME(data.auto)}`, icon: WandSparkles },
    ...(Object.keys(SHAPES) as ShapeId[]).map((id) => ({ look: id, label: SHAPES[id].name, icon: SHAPES[id].icon })),
    { look: "classic", label: "Clásica", icon: Newspaper },
  ];

  return (
    <fieldset disabled={busy} className="min-w-0">
      <legend className="text-xs font-semibold">Probar una forma</legend>
      <p className="mb-2 mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
        Solo cambia la edición que tienes en pantalla. Cierra este panel para verla.
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {options.map(({ look, label, icon: Icon }) => (
          <button
            key={label}
            type="button"
            aria-pressed={data.tried === look}
            onClick={() => handleTry(look)}
            className={`${css.option} ${look === null ? "col-span-2" : ""}`}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-xs" style={{ color: "var(--danger)" }}>{error}</p>}
    </fieldset>
  );
}

export const shape: ClientExperiment = { Cover, Settings };

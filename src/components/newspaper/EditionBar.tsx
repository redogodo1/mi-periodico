import { useState } from "react";
import { Clock, Loader2, RefreshCw } from "lucide-react";
import type { Edition } from "@/lib/types";

const MADRID_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });

// Yesterday's Madrid date, taken as the day before today's date at noon UTC so DST shifts can't skip a day.
function madridDayBefore(today: string): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function relativeSlotLabel(ed: Edition): string | null {
  if (ed.slot === "manual") return null;
  const today = MADRID_DATE.format(new Date());
  const part = ed.slot === "morning" ? "mañana" : "tarde";
  if (ed.editionDate === today) return `Edición de esta ${part}`;
  if (ed.editionDate === madridDayBefore(today)) return `Edición de ayer por la ${part}`;
  return null;
}

function formatEditionDropdownLabel(ed: Edition): string {
  const relative = relativeSlotLabel(ed);
  if (relative) {
    const stamp = formatEditionExactHour(ed);
    return stamp ? `${relative} · ${stamp}` : relative;
  }
  const slotPrefix =
    ed.slot === "morning"
      ? "Edición Mañana"
      : ed.slot === "evening"
      ? "Edición Tarde"
      : "Edición Manual";
  const ts = Date.parse(ed.createdAt);
  if (!Number.isFinite(ts)) return ed.title;
  const formatted = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
  return `${slotPrefix} · ${formatted}`;
}

function formatEditionExactHour(ed: Edition): string {
  const ts = Date.parse(ed.createdAt);
  if (!Number.isFinite(ts)) return "";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

interface EditionBarProps {
  editions: Edition[];
  currentEdition: Edition | null;
  articlesCount: number;
  generating: boolean;
  onSelectEdition: (editionId: string) => Promise<void>;
  onGenerate: () => void;
}

export function EditionBar({
  editions,
  currentEdition,
  articlesCount,
  generating,
  onSelectEdition,
  onGenerate,
}: EditionBarProps) {
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function handleSelect(editionId: string) {
    setPendingId(editionId);
    try {
      await onSelectEdition(editionId);
    } finally {
      // a later choice may already be loading
      setPendingId((current) => (current === editionId ? null : current));
    }
  }

  return (
    <div
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-3.5 sm:px-5"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-color)",
      }}
    >
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {pendingId ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" style={{ color: "var(--accent)" }} />
        ) : (
          <Clock className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
        )}
        {editions.length > 0 ? (
          <select
            value={pendingId ?? currentEdition?.id ?? ""}
            onChange={(e) => handleSelect(e.target.value)}
            aria-busy={pendingId !== null}
            aria-label="Seleccionar edición"
            className="rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--bg-page)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          >
            {editions.map((ed) => (
              <option key={ed.id} value={ed.id}>
                {formatEditionDropdownLabel(ed)}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-sm font-medium">Aún no hay ediciones generadas</span>
        )}
        {currentEdition && (
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            {articlesCount} noticias verificadas
          </span>
        )}
      </div>

      <button
        onClick={() => onGenerate()}
        disabled={generating}
        className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-60 cursor-pointer"
        style={{ backgroundColor: "var(--accent)" }}
      >
        {generating ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Buscando y contrastando...
          </>
        ) : (
          <>
            <RefreshCw className="w-4 h-4" />
            Actualizar edición ahora
          </>
        )}
      </button>
    </div>
  );
}

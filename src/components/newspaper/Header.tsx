import type { Counter, ThemeMode } from "@/lib/types";
import { ExternalLink, Moon, ScrollText, Search, SlidersHorizontal, Sun, Terminal } from "lucide-react";
import { SectionFilterBar } from "./SectionFilterBar";

interface HeaderProps {
  theme: ThemeMode;
  onChangeTheme: (next: ThemeMode) => void;
  counters: Counter[];
  onOpenSearch: () => void;
  onOpenLogs: () => void;
  onOpenPrefs: () => void;
  selectedSection: string;
  onSelectSection: (slug: string) => void;
  totalCount: number;
  sectionCounts: Map<string, number>;
  savedOnly: boolean;
  onToggleSavedOnly: () => void;
}

function CounterBubble({ counter }: { counter: Counter }) {
  return (
    <a
      href={counter.href}
      target="_blank"
      rel="noopener noreferrer"
      title={counter.title}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition hover:opacity-90"
      style={{
        backgroundColor: "var(--bubble-bg)",
        color: "var(--bubble-text)",
      }}
    >
      <span className="w-2 h-2 rounded-full bg-cyan-400 motion-safe:animate-pulse" />
      <span className="max-w-32 truncate">{counter.label}:</span>
      <span key={counter.value} className="value-in font-mono font-bold">
        {counter.value ?? "—"}
      </span>
      <ExternalLink className="w-3 h-3 opacity-70" />
    </a>
  );
}

export function Header({
  theme,
  onChangeTheme,
  counters,
  onOpenSearch,
  onOpenLogs,
  onOpenPrefs,
  selectedSection,
  onSelectSection,
  totalCount,
  sectionCounts,
  savedOnly,
  onToggleSavedOnly,
}: HeaderProps) {
  return (
    <header
      className="sticky top-0 z-30 border-t-[3px] border-b backdrop-blur-md"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-color)",
        borderTopColor: "var(--accent)",
      }}
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.svg"
            alt="Logo El Diario Personal"
            className="w-9 h-9 rounded-xl shrink-0 shadow-sm"
          />
          <div>
            <h1 className="font-editorial text-lg sm:text-2xl font-bold leading-none tracking-tight">
              El Diario Personal
            </h1>
            <p className="text-[11px] sm:text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              06:30 y 18:40 · Fuentes contrastadas
            </p>
          </div>
        </div>

        {/* Right Controls: Counters + Theme Switcher + Search + Logs + Preferences */}
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {counters.map((counter) => (
            <CounterBubble key={counter.id} counter={counter} />
          ))}

          {/* 3-Mode Theme Switcher */}
          <div
            className="inline-flex items-center rounded-full border p-0.5"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-color)",
            }}
            role="group"
            aria-label="Modo de color"
          >
            <button
              onClick={() => onChangeTheme("light")}
              aria-pressed={theme === "light"}
              title="Modo Claro"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 any-pointer-coarse:px-2.5 any-pointer-coarse:py-2 text-xs font-medium transition cursor-pointer"
              style={{
                backgroundColor: theme === "light" ? "var(--bg-surface)" : "transparent",
                color: theme === "light" ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Claro</span>
            </button>
            <button
              onClick={() => onChangeTheme("warm")}
              aria-pressed={theme === "warm"}
              title="Blanco Cálido (Papel)"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 any-pointer-coarse:px-2.5 any-pointer-coarse:py-2 text-xs font-medium transition cursor-pointer"
              style={{
                backgroundColor: theme === "warm" ? "var(--bg-surface)" : "transparent",
                color: theme === "warm" ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Cálido</span>
            </button>
            <button
              onClick={() => onChangeTheme("dark")}
              aria-pressed={theme === "dark"}
              title="Modo Oscuro"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 any-pointer-coarse:px-2.5 any-pointer-coarse:py-2 text-xs font-medium transition cursor-pointer"
              style={{
                backgroundColor: theme === "dark" ? "var(--bg-surface)" : "transparent",
                color: theme === "dark" ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              <Moon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Oscuro</span>
            </button>
          </div>

          {/* Search Button */}
          <button
            onClick={onOpenSearch}
            className="inline-flex items-center rounded-full border p-2 transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-color)",
            }}
            title="Buscar noticias (/)"
            aria-label="Buscar noticias"
          >
            <Search className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
          </button>

          {/* Logs Button */}
          <button
            onClick={() => onOpenLogs()}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-color)",
            }}
            title="Ver logs detallados de cada edición"
          >
            <Terminal className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            <span>Logs</span>
          </button>

          {/* Preferences Button */}
          <button
            onClick={() => onOpenPrefs()}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-color)",
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            <span>Preferencias</span>
          </button>
        </div>
      </div>
      <SectionFilterBar
        selectedSection={selectedSection}
        onSelect={onSelectSection}
        totalCount={totalCount}
        sectionCounts={sectionCounts}
        savedOnly={savedOnly}
        onToggleSavedOnly={onToggleSavedOnly}
      />
    </header>
  );
}

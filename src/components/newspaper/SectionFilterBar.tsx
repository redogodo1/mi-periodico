import { Bookmark } from "lucide-react";
import { SECTIONS } from "@/lib/profile";

interface SectionFilterBarProps {
  selectedSection: string;
  onSelect: (slug: string) => void;
  totalCount: number;
  sectionCounts: Map<string, number>;
  savedOnly: boolean;
  onToggleSavedOnly: () => void;
}

export function SectionFilterBar({
  selectedSection,
  onSelect,
  totalCount,
  sectionCounts,
  savedOnly,
  onToggleSavedOnly,
}: SectionFilterBarProps) {
  return (
      <div
        className="border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            aria-pressed={savedOnly}
            onClick={onToggleSavedOnly}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer"
            style={{
              borderColor: "var(--accent)",
              backgroundColor: savedOnly ? "var(--accent)" : "transparent",
              color: savedOnly ? "var(--on-accent)" : "var(--text-secondary)",
            }}
          >
            <Bookmark className="w-3 h-3" fill={savedOnly ? "currentColor" : "none"} />
            Guardadas
          </button>
          <button
            onClick={() => onSelect("all")}
            className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer"
            style={{
              backgroundColor: selectedSection === "all" ? "var(--accent)" : "var(--bg-subtle)",
              color: selectedSection === "all" ? "var(--on-accent)" : "var(--text-secondary)",
            }}
          >
            Portada ({totalCount})
          </button>
          {SECTIONS.map((sec) => {
            const count = sectionCounts.get(sec.slug) ?? 0;
            const active = selectedSection === sec.slug;
            return (
              <button
                key={sec.slug}
                onClick={() => onSelect(sec.slug)}
                className="shrink-0 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent)" : "var(--bg-subtle)",
                  color: active ? "var(--on-accent)" : "var(--text-secondary)",
                  opacity: count === 0 && !active ? 0.65 : 1,
                }}
              >
                {sec.shortName}
                {count > 0 ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>
      </div>
  );
}

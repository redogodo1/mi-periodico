"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, ChevronLeft, ChevronRight } from "lucide-react";
import { scrollBehavior } from "@/lib/motion";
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;

    const observer = new ResizeObserver(updateScrollState);
    observer.observe(el);
    window.addEventListener("resize", updateScrollState);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, totalCount, savedOnly]);

  const scrollByDirection = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.6));
    el.scrollBy({ left: direction * step, behavior: scrollBehavior() });
  };

  const handleSelect = (slug: string, target: HTMLButtonElement) => {
    onSelect(slug);
    target.scrollIntoView({ behavior: scrollBehavior(), block: "nearest", inline: "nearest" });
    // the new list starts at the top of the page
    window.scrollTo({ top: 0 });
  };

  return (
    <div
      className="border-t relative"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        className="w-fit max-w-full mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
      >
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
          type="button"
          aria-pressed={selectedSection === "all"}
          onClick={(e) => handleSelect("all", e.currentTarget)}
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
              type="button"
              aria-pressed={active}
              onClick={(e) => handleSelect(sec.slug, e.currentTarget)}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent)" : "var(--bg-subtle)",
                color: active ? "var(--on-accent)" : count === 0 ? "var(--text-muted)" : "var(--text-secondary)",
              }}
            >
              {sec.shortName}
              {count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      {canScrollLeft && (
        <div
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-1.5 sm:pl-3 pr-5"
          style={{
            background: "linear-gradient(to right, var(--bg-surface) 55%, transparent)",
          }}
        >
          <button
            type="button"
            onClick={() => scrollByDirection(-1)}
            aria-label="Ver categorías anteriores"
            className="pointer-events-auto inline-flex items-center justify-center w-8 h-8 rounded-full border shadow-sm transition hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {canScrollRight && (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-1.5 sm:pr-3 pl-5"
          style={{
            background: "linear-gradient(to left, var(--bg-surface) 55%, transparent)",
          }}
        >
          <button
            type="button"
            onClick={() => scrollByDirection(1)}
            aria-label="Ver más categorías"
            className="pointer-events-auto inline-flex items-center justify-center w-8 h-8 rounded-full border shadow-sm transition hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

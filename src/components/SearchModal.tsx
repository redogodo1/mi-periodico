"use client";

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Bookmark, Loader2, Search, X } from "lucide-react";
import { apiFetch } from "@/lib/client-fetch";
import { buildSearchIndex, MAX_RESULTS, searchArticles, type Segment, type SearchIndex } from "@/lib/search";
import type { Article } from "@/lib/types";
import { backdropProps, useDialog } from "./useDialog";

const dateFormat = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
});

function Highlighted({ segments }: { segments: Segment[] }) {
  return segments.map((segment, i) =>
    segment.hit ? (
      <mark key={i} className="rounded-sm" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}>
        {segment.text}
      </mark>
    ) : (
      <React.Fragment key={i}>{segment.text}</React.Fragment>
    )
  );
}

/** Mounted only while open, so every opening loads fresh articles and an empty query. */
export function SearchModal({
  onClose,
  onOpenArticle,
}: {
  onClose: () => void;
  onOpenArticle: (article: Article) => void;
}) {
  const [data, setData] = useState<{ index: SearchIndex; savedIds: Set<string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const dialogRef = useDialog<HTMLDivElement>(true, onClose);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ articles: Article[]; savedIds: string[] }>("/api/search").then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setError(`No se pudieron cargar las noticias. ${res.error}`);
        return;
      }
      setData({ index: buildSearchIndex(res.data.articles), savedIds: new Set(res.data.savedIds) });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(
    () => (data ? searchArticles(data.index, deferredQuery, savedOnly ? data.savedIds : undefined) : []),
    [data, deferredQuery, savedOnly]
  );

  const status =
    error ??
    (!data
      ? null
      : results.length === MAX_RESULTS
        ? `Se muestran los primeros ${MAX_RESULTS} resultados.`
        : results.length > 0
          ? `${results.length} ${results.length === 1 ? "resultado" : "resultados"}`
          : deferredQuery.trim()
            ? "Sin resultados."
            : savedOnly
              ? "No tienes noticias guardadas."
              : "Escribe para buscar en títulos y texto.");

  return (
    <div
      className="overlay-in fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-6"
      {...backdropProps(onClose)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Buscar noticias"
        tabIndex={-1}
        className="flex w-full max-w-2xl h-dvh sm:h-auto sm:max-h-[85vh] flex-col sm:rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
      >
        <div className="p-3 sm:p-4 space-y-2.5 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div className="flex items-center gap-2">
            <label
              className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-3 py-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]"
              style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-color)" }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: "var(--text-muted)" }} />
              {/* first focusable element, so useDialog focuses it; 16px stops iOS from zooming */}
              <input
                type="text"
                inputMode="search"
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Texto a buscar"
                placeholder="Buscar noticias..."
                className="w-full min-w-0 bg-transparent text-base outline-none"
              />
            </label>
            <button
              onClick={onClose}
              aria-label="Cerrar búsqueda"
              className="rounded-full p-2 transition hover:opacity-80 cursor-pointer"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => setSavedOnly((v) => !v)}
              aria-pressed={savedOnly}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: savedOnly ? "var(--accent)" : "var(--bg-subtle)",
                borderColor: savedOnly ? "var(--accent)" : "var(--border-color)",
                color: savedOnly ? "var(--on-accent)" : "var(--text-primary)",
              }}
            >
              <Bookmark className="w-3.5 h-3.5" /> Solo guardadas
            </button>
            <p role="status" className="text-xs" style={{ color: error ? "var(--danger)" : "var(--text-muted)" }}>
              {status}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 sm:p-3">
          {!data && !error && <Loader2 className="mx-auto my-6 w-6 h-6 animate-spin" aria-label="Cargando" />}
          <ul className="space-y-1">
            {results.map(({ article, title, snippet }) => (
              <li key={article.id}>
                <button
                  onClick={() => onOpenArticle(article)}
                  className="w-full rounded-xl px-3 py-2.5 text-left break-words transition hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span className="block text-[11px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                    {article.sectionName} · {dateFormat.format(new Date(article.publishedAt))}
                  </span>
                  <span className="block font-editorial text-base font-bold leading-snug">
                    <Highlighted segments={title} />
                  </span>
                  <span className="block text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    <Highlighted segments={snippet} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { apiFetch } from "@/lib/client-fetch";

/** A per-article on/off mark stored by an API route; `field` names its flag in the GET and POST bodies. */
export interface ArticleMark {
  endpoint: string;
  field: string;
  errorMessage: string;
}

export const LIKE_MARK: ArticleMark = {
  endpoint: "/api/article-like",
  field: "liked",
  errorMessage: "No se pudo guardar el me gusta.",
};

export const SAVE_MARK: ArticleMark = {
  endpoint: "/api/article-save",
  field: "saved",
  errorMessage: "No se pudo actualizar las guardadas.",
};

export function useArticleMarks(
  { endpoint, field, errorMessage }: ArticleMark,
  authenticated: boolean,
  articles: Article[],
  setStatusError: (message: string | null) => void
) {
  const [markedIds, setMarkedIds] = useState<Set<string>>(new Set());
  const pendingRef = useRef<Set<string>>(new Set());
  const touchedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!authenticated || articles.length === 0) return;
    let cancelled = false;
    // marks tapped while this GET is in flight keep their on-screen state
    touchedRef.current = new Set();
    const ids = articles.map((a) => a.id).join(",");
    apiFetch<Record<string, string[] | undefined>>(`${endpoint}?ids=${encodeURIComponent(ids)}`).then((res) => {
      if (cancelled || !res.ok) return;
      setMarkedIds((prev) => {
        const next = new Set(res.data[field] ?? []);
        for (const id of touchedRef.current) {
          if (prev.has(id)) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [endpoint, field, authenticated, articles]);

  const toggle = useCallback(
    async (art: Article) => {
      // one request per article at a time, so two quick taps can't reach the server out of order
      if (pendingRef.current.has(art.id)) return;
      pendingRef.current.add(art.id);
      touchedRef.current.add(art.id);
      const marked = !markedIds.has(art.id);
      const apply = (value: boolean) =>
        setMarkedIds((prev) => {
          const next = new Set(prev);
          if (value) next.add(art.id);
          else next.delete(art.id);
          return next;
        });
      apply(marked);
      setStatusError(null);
      const res = await apiFetch<{ ok: boolean }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: art.id,
          sectionSlug: art.sectionSlug,
          articleTitle: art.title,
          [field]: marked,
        }),
      });
      pendingRef.current.delete(art.id);
      if (!res.ok) {
        apply(!marked);
        if (res.status !== 401) setStatusError(`${errorMessage} ${res.error}`);
      }
    },
    [markedIds]
  );

  return { markedIds, toggle };
}

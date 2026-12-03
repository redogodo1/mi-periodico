import { useCallback, useEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { apiFetch } from "@/lib/client-fetch";

export function useArticleLikes(
  authenticated: boolean,
  articles: Article[],
  setStatusError: (message: string | null) => void
) {
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const pendingLikesRef = useRef<Set<string>>(new Set());
  const touchedLikesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!authenticated || articles.length === 0) return;
    let cancelled = false;
    // hearts tapped while this GET is in flight keep their on-screen state
    touchedLikesRef.current = new Set();
    const ids = articles.map((a) => a.id).join(",");
    apiFetch<{ liked?: string[] }>(`/api/article-like?ids=${encodeURIComponent(ids)}`).then((res) => {
      if (cancelled || !res.ok) return;
      setLikedIds((prev) => {
        const next = new Set(res.data.liked ?? []);
        for (const id of touchedLikesRef.current) {
          if (prev.has(id)) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated, articles]);

  const toggleLike = useCallback(
    async (art: Article) => {
      // one request per heart at a time, so two quick taps can't reach the server out of order
      if (pendingLikesRef.current.has(art.id)) return;
      pendingLikesRef.current.add(art.id);
      touchedLikesRef.current.add(art.id);
      const liked = !likedIds.has(art.id);
      const apply = (value: boolean) =>
        setLikedIds((prev) => {
          const next = new Set(prev);
          if (value) next.add(art.id);
          else next.delete(art.id);
          return next;
        });
      apply(liked);
      const res = await apiFetch<{ ok: boolean }>("/api/article-like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: art.id,
          sectionSlug: art.sectionSlug,
          articleTitle: art.title,
          liked,
        }),
      });
      pendingLikesRef.current.delete(art.id);
      if (!res.ok) {
        apply(!liked);
        if (res.status !== 401) setStatusError(`No se pudo guardar el me gusta. ${res.error}`);
      }
    },
    [likedIds]
  );

  return { likedIds, toggleLike };
}

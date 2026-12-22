import { useCallback, useRef, useState } from "react";
import type { Article, Edition } from "@/lib/types";
import { apiFetch } from "@/lib/client-fetch";
import type { InitialData } from "./types";

export function useEditions(
  initial: InitialData,
  setStatusError: (message: string | null) => void
) {
  const [editions, setEditions] = useState<Edition[]>(initial.editions);
  const [currentEdition, setCurrentEdition] = useState<Edition | null>(initial.edition);
  const [articles, setArticles] = useState<Article[]>(initial.articles);

  const latestRequestRef = useRef(0);

  const loadEdition = useCallback(async (editionId?: string) => {
    const requestId = ++latestRequestRef.current;
    const url = editionId ? `/api/edition?editionId=${encodeURIComponent(editionId)}` : "/api/edition";
    const res = await apiFetch<{
      editions?: Edition[];
      edition?: Edition | null;
      articles?: Article[];
    }>(url);
    if (requestId !== latestRequestRef.current) return;
    if (!res.ok) {
      if (res.status !== 401) setStatusError(`No se pudo cargar la edición. ${res.error}`);
      return;
    }
    const data = res.data;
    setEditions(data.editions ?? []);
    setCurrentEdition(data.edition ?? null);
    setArticles(data.articles ?? []);
  }, []);

  return { editions, currentEdition, articles, loadEdition };
}

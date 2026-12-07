import { useState } from "react";
import type { Article } from "@/lib/types";

// Falls back to the inline images when the cover fails to load in this browser.
export function useCoverImage(article: Article) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [article.coverImageUrl, ...article.inlineImages.map((i) => i.url)].find(
    (url) => url && !failed.includes(url)
  );
  const markFailed = () => {
    if (src) setFailed((prev) => (prev.includes(src) ? prev : [...prev, src]));
  };

  return {
    src,
    imgProps: {
      src,
      // React does not replay an error that fired before hydration.
      ref: (img: HTMLImageElement | null) => {
        if (img?.complete && img.naturalWidth === 0) markFailed();
      },
      onError: markFailed,
    },
  };
}

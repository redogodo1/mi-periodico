import { useState } from "react";
import { Play } from "lucide-react";
import type { Article } from "@/lib/types";
import { VerificationBadge } from "../ArticleModal";
import { LikeButton } from "./LikeButton";

interface LeadArticleCardProps {
  article: Article;
  liked: boolean;
  onOpen: () => void;
  onToggleLike: () => void;
}

export function LeadArticleCard({ article, liked, onOpen, onToggleLike }: LeadArticleCardProps) {
  // Keyed by URL: the card is reused when the lead article changes.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(article.coverImageUrl) && article.coverImageUrl !== failedUrl;
  const badge = (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--on-accent)] shadow"
      style={{ backgroundColor: "var(--accent)" }}
    >
      Destacado · {article.sectionName}
    </span>
  );

  return (
    <article
      onClick={onOpen}
      className={`group cursor-pointer overflow-hidden rounded-2xl border shadow-sm transition hover:shadow-md ${
        showImage ? "grid md:grid-cols-12" : ""
      }`}
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-color)",
      }}
    >
      {showImage && (
        <div className="md:col-span-6 relative min-h-[210px] sm:min-h-[280px] overflow-hidden" style={{ backgroundColor: "var(--bg-subtle)" }}>
          <img
            key={article.coverImageUrl}
            // React does not replay an error that fired before hydration.
            ref={(img) => {
              if (img?.complete && img.naturalWidth === 0) setFailedUrl(article.coverImageUrl);
            }}
            src={article.coverImageUrl}
            alt={article.title}
            referrerPolicy="no-referrer"
            className={`w-full h-full transition duration-300 group-hover:scale-[1.02] ${
              article.verificationStatus === "repo_update"
                ? "object-contain p-2 bg-white"
                : "object-cover"
            }`}
            onError={() => setFailedUrl(article.coverImageUrl)}
          />
          <div className="absolute top-3 left-3">{badge}</div>
        </div>
      )}

      <div className={`p-5 sm:p-7 flex flex-col justify-between gap-4 ${showImage ? "md:col-span-6" : ""}`}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {!showImage && badge}
            <VerificationBadge status={article.verificationStatus} />
            {article.youtubeVideos.length > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
              >
                <Play className="w-3 h-3" /> Incluye vídeo
              </span>
            )}
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight group-hover:underline">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
              className="m-0 border-0 bg-transparent p-0 text-left font-[inherit] text-inherit cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {article.title}
            </button>
          </h2>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {article.subtitle}
          </p>
        </div>
        <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
          <span>
            {new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "short" }).format(new Date(article.publishedAt))} · {article.wordCount} pal.
          </span>
          <div className="flex items-center gap-3">
            <span>{article.sourceLinks.length} fuentes verificadas</span>
            <LikeButton liked={liked} onToggle={onToggleLike} />
          </div>
        </div>
      </div>
    </article>
  );
}

import { Bookmark, Heart, Play } from "lucide-react";
import type { Article } from "@/lib/types";
import { VerificationBadge } from "../ArticleModal";
import { MarkButton } from "./MarkButton";
import { useCoverImage } from "./useCoverImage";

interface ArticleCardProps {
  article: Article;
  liked: boolean;
  saved: boolean;
  onOpen: () => void;
  onToggleLike: () => void;
  onToggleSave: () => void;
}

export function ArticleCard({ article, liked, saved, onOpen, onToggleLike, onToggleSave }: ArticleCardProps) {
  const { src, imgProps } = useCoverImage(article);

  return (
    <article
      onClick={onOpen}
      className="card-in group cursor-pointer flex flex-col overflow-hidden rounded-2xl border shadow-sm transition hover:shadow-md"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-color)",
      }}
    >
      {src && (
        <div className="aspect-[16/9] w-full overflow-hidden" style={{ backgroundColor: "var(--bg-subtle)" }}>
          <img
            key={src}
            {...imgProps}
            alt={article.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            className={`w-full h-full transition duration-300 group-hover:scale-[1.03] ${
              article.verificationStatus === "repo_update"
                ? "object-contain p-2 bg-white"
                : "object-cover"
            }`}
          />
        </div>
      )}

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: "var(--accent-text)" }}
            >
              {article.sectionName}
            </span>
            <VerificationBadge status={article.verificationStatus} />
          </div>
          <h3 className="font-editorial text-lg sm:text-xl font-bold leading-snug group-hover:underline">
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
          </h3>
          <p className="text-sm line-clamp-3 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {article.subtitle}
          </p>
        </div>

        <div
          className="flex items-center justify-between text-xs pt-3 border-t"
          style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
        >
          <span>
            {new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "short" }).format(new Date(article.publishedAt))} · {article.wordCount} pal.
          </span>
          <div className="flex items-center gap-2">
            {article.youtubeVideos.length > 0 && <Play className="w-3.5 h-3.5" />}
            <span>{article.sourceLinks.length} fuentes</span>
            <MarkButton icon={Heart} label="Me gusta" active={liked} onToggle={onToggleLike} />
            <MarkButton icon={Bookmark} label="Guardar" active={saved} onToggle={onToggleSave} />
          </div>
        </div>
      </div>
    </article>
  );
}

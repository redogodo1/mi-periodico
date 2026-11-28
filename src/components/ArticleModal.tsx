"use client";

import React, { useEffect } from "react";
import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  HelpCircle,
  Play,
  ShieldCheck,
  X,
} from "lucide-react";
import type { Article, VerificationStatus } from "@/lib/types";
import { ArticleBodyWithImages } from "./MarkdownRenderer";

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const styles: Record<
    VerificationStatus,
    { label: string; bg: string; text: string; icon: React.ReactNode }
  > = {
    official: {
      label: "Oficial / Confirmado",
      bg: "rgba(22, 163, 74, 0.14)",
      text: "#15803d",
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    corroborated: {
      label: "Contrastado",
      bg: "rgba(37, 99, 235, 0.14)",
      text: "#1d4ed8",
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    rumor: {
      label: "Rumor / Comunidad",
      bg: "rgba(217, 119, 6, 0.16)",
      text: "#b45309",
      icon: <HelpCircle className="w-3.5 h-3.5" />,
    },
    repo_update: {
      label: "Actualización Repo",
      bg: "rgba(124, 58, 237, 0.15)",
      text: "#6d28d9",
      icon: <GitBranch className="w-3.5 h-3.5" />,
    },
  };
  const cfg = styles[status] ?? styles.corroborated;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: cfg.bg, color: cfg.text }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function ArticleModal({
  article,
  onClose,
}: {
  article: Article | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!article) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [article, onClose]);

  if (!article) return null;

  const readMins = Math.max(1, Math.round((article.wordCount || 400) / 210));
  const publishedLabel = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(article.publishedAt));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 backdrop-blur-sm p-0 sm:p-6"
      onClick={onClose}
    >
      <article
        className="relative w-full max-w-3xl min-h-screen sm:min-h-0 sm:rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div
          className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-3 border-b backdrop-blur-md"
          style={{
            borderColor: "var(--border-color)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
            >
              {article.sectionName}
            </span>
            <VerificationBadge status={article.verificationStatus} />
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar artículo"
            className="rounded-full p-2 transition hover:opacity-80 cursor-pointer"
            style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-primary)" }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-8 space-y-6">
          {/* Header */}
          <header className="space-y-3">
            <h1 className="font-editorial text-2xl sm:text-4xl font-bold leading-tight tracking-tight">
              {article.title}
            </h1>
            <p
              className="text-base sm:text-lg leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {article.subtitle}
            </p>
            <div
              className="flex flex-wrap items-center gap-3 text-xs pt-1"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{publishedLabel}</span>
              <span>·</span>
              <span>{article.wordCount} palabras</span>
              <span>·</span>
              <span>{readMins} min de lectura</span>
              {article.repoKey && (
                <>
                  <span>·</span>
                  <span className="font-mono font-semibold">{article.repoKey}</span>
                </>
              )}
            </div>
          </header>

          {/* Verification Box */}
          {article.verificationNote && (
            <div
              className="rounded-xl p-3.5 text-sm border"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-color)",
                color: "var(--text-secondary)",
              }}
            >
              <strong style={{ color: "var(--text-primary)" }}>Contraste de fuentes: </strong>
              {article.verificationNote}
            </div>
          )}

          {/* Cover Image */}
          {article.coverImageUrl && (
            <div
              className="overflow-hidden rounded-xl border"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
            >
              <img
                src={article.coverImageUrl}
                alt={article.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[420px] object-cover"
                onError={(e) => {
                  (e.currentTarget.parentElement as HTMLElement | null)?.classList.add("hidden");
                }}
              />
            </div>
          )}

          {/* Body with inline verified images */}
          <ArticleBodyWithImages
            markdown={article.bodyMarkdown}
            inlineImages={article.inlineImages}
          />

          {/* Embedded YouTube Videos */}
          {article.youtubeVideos.length > 0 && (
            <section className="space-y-4 pt-4 border-t" style={{ borderColor: "var(--border-color)" }}>
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                <Play className="w-4 h-4" /> Vídeos relacionados
              </h3>
              <div className="grid gap-4">
                {article.youtubeVideos.map((vid) => (
                  <div
                    key={vid.videoId}
                    className="overflow-hidden rounded-xl border"
                    style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
                  >
                    <div className="aspect-video w-full">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${vid.videoId}`}
                        title={vid.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    </div>
                    <div className="px-3 py-2 text-xs font-medium flex items-center justify-between gap-2">
                      <span className="truncate">{vid.title}</span>
                      <a
                        href={vid.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 shrink-0 underline"
                        style={{ color: "var(--accent-text)" }}
                      >
                        YouTube <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Verified Source Links */}
          {article.sourceLinks.length > 0 && (
            <section className="space-y-3 pt-4 border-t" style={{ borderColor: "var(--border-color)" }}>
              <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Fuentes y enlaces verificados
              </h3>
              <div className="flex flex-col gap-2">
                {article.sourceLinks.map((link, idx) => (
                  <a
                    key={`${link.url}-${idx}`}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition hover:opacity-85"
                    style={{
                      borderColor: "var(--border-color)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{link.title}</div>
                      <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                        {link.url}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {link.isOfficial && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
                        >
                          Oficial
                        </span>
                      )}
                      <ExternalLink className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}

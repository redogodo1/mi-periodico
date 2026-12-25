"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  GitBranch,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/client-fetch";
import { scrollBehavior } from "@/lib/motion";
import type { Article, ArticleSurveyFeedback, VerificationStatus } from "@/lib/types";
import { ArticleBodyWithImages } from "./MarkdownRenderer";
import { CLIENT_EXPERIMENTS } from "./experiments";
import { ExperimentBoundary } from "./experiments/ExperimentBoundary";
import type { Experiments } from "./experiments/useExperiments";
import { backdropProps, useDialog } from "./useDialog";

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const styles: Record<
    VerificationStatus,
    { label: string; color: string; icon: React.ReactNode }
  > = {
    official: {
      label: "Oficial / Confirmado",
      color: "var(--badge-official)",
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    corroborated: {
      label: "Contrastado",
      color: "var(--badge-corroborated)",
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    rumor: {
      label: "Rumor / Comunidad",
      color: "var(--badge-rumor)",
      icon: <HelpCircle className="w-3.5 h-3.5" />,
    },
    repo_update: {
      label: "Actualización Repo",
      color: "var(--badge-repo)",
      icon: <GitBranch className="w-3.5 h-3.5" />,
    },
  };
  const cfg = styles[status] ?? styles.corroborated;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: `color-mix(in srgb, ${cfg.color} 14%, transparent)`, color: cfg.color }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

function drawArticle(article: Article, enabled: Experiments["enabled"], data: Experiments["data"]): Article {
  return enabled.reduce((drawn, id) => {
    try {
      return CLIENT_EXPERIMENTS[id].drawArticle?.(drawn, data[id] ?? null) ?? drawn;
    } catch (err) {
      console.error(`Experiment ${id} failed to draw the article:`, err);
      return drawn;
    }
  }, article);
}

export function ArticleModal({
  article: stored,
  asStored,
  experiments,
  onClose,
}: {
  article: Article | null;
  /** Shows the text in the database, whatever the experiments do with it. */
  asStored: boolean;
  experiments: Experiments;
  onClose: () => void;
}) {
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [interestScore, setInterestScore] = useState(4);
  const [likedScore, setLikedScore] = useState(4);
  const [depthScore, setDepthScore] = useState(3);
  const [noveltyScore, setNoveltyScore] = useState(4);
  const [comment, setComment] = useState("");
  const [savingSurvey, setSavingSurvey] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<ArticleSurveyFeedback | null>(null);
  const [surveyStatusMsg, setSurveyStatusMsg] = useState<string | null>(null);
  const surveyRef = useRef<HTMLDivElement | null>(null);

  const dialogRef = useDialog<HTMLElement>(stored !== null, onClose);

  useEffect(() => {
    if (!stored) return;
    setSurveyOpen(false);
    setSurveyStatusMsg(null);
    setSavedFeedback(null);
    setInterestScore(4);
    setLikedScore(4);
    setDepthScore(3);
    setNoveltyScore(4);
    setComment("");

    let cancelled = false;
    apiFetch<{ feedback?: ArticleSurveyFeedback }>(
      `/api/article-feedback?articleId=${encodeURIComponent(stored.id)}`
    )
      .then((res) => {
        if (cancelled || !res.ok || !res.data.feedback) return;
        const fb = res.data.feedback;
        setSavedFeedback(fb);
        setInterestScore(fb.interestScore);
        setLikedScore(fb.likedScore);
        setDepthScore(fb.depthScore);
        setNoveltyScore(fb.noveltyScore);
        setComment(fb.comment ?? "");
      });

    return () => {
      cancelled = true;
    };
  }, [stored]);

  if (!stored) return null;

  // Their data is about the edition on screen, and the search box opens articles of others
  const active = stored.editionId === experiments.editionId ? experiments.enabled : [];
  const article = asStored ? stored : drawArticle(stored, active, experiments.data);
  const slot = (name: "ArticleTop" | "ArticleExtra") =>
    active.map((id) => {
      const Slot = CLIENT_EXPERIMENTS[id][name];
      return (
        Slot && (
          <ExperimentBoundary key={`${id}-${stored.id}`}>
            <Slot
              article={article}
              asStored={asStored}
              data={experiments.data[id] ?? null}
              act={(action) => experiments.act(id, action)}
            />
          </ExperimentBoundary>
        )
      );
    });

  const openSurvey = () => {
    setSurveyOpen(true);
    setTimeout(() => {
      surveyRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
    }, 60);
  };

  async function handleSubmitSurvey(e: React.FormEvent) {
    e.preventDefault();
    if (!article || savingSurvey) return;
    setSavingSurvey(true);
    setSurveyStatusMsg(null);
    try {
      const res = await apiFetch<{ feedback: ArticleSurveyFeedback }>("/api/article-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: article.id,
          sectionSlug: article.sectionSlug,
          sectionName: article.sectionName,
          articleTitle: article.title,
          interestScore,
          likedScore,
          depthScore,
          noveltyScore,
          comment,
        }),
      });
      if (!res.ok) {
        setSurveyStatusMsg(res.error || "No se pudo guardar la valoración.");
        return;
      }
      setSavedFeedback(res.data.feedback);
      setSurveyStatusMsg(
        "¡Valoración guardada! La IA ajustará el nivel técnico y los temas en las próximas ediciones."
      );
    } finally {
      setSavingSurvey(false);
    }
  }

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
      className="overlay-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 backdrop-blur-sm p-0 sm:p-6"
      {...backdropProps(onClose)}
    >
      <article
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="article-modal-title"
        tabIndex={-1}
        className="relative w-full max-w-3xl min-h-screen sm:min-h-0 sm:rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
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
            <h1 id="article-modal-title" className="font-editorial text-2xl sm:text-4xl font-bold leading-tight tracking-tight">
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

          {slot("ArticleTop")}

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
                        loading="lazy"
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

          {slot("ArticleExtra")}

          {/* Mini Survey CTA & Expandable 1-5 Questionnaire */}
          <section
            ref={surveyRef}
            className="pt-5 border-t space-y-4"
            style={{ borderColor: "var(--border-color)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" style={{ color: "var(--accent)" }} />
                  ¿Te ha resultado útil esta noticia?
                </h3>
                <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Tus respuestas (1-5) entrenan al modelo para acertar más con tu nivel y gustos.
                </p>
              </div>
              <button
                type="button"
                onClick={openSurvey}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: savedFeedback ? "var(--bg-subtle)" : "var(--accent)",
                  color: savedFeedback ? "var(--text-primary)" : "var(--on-accent)",
                  border: savedFeedback ? "1px solid var(--border-color)" : "none",
                }}
              >
                {savedFeedback ? (
                  <>
                    <ClipboardCheck className="w-4 h-4 text-emerald-500" />
                    Valorada ({savedFeedback.interestScore}/5 interés) · Editar encuesta
                  </>
                ) : (
                  <>
                    <MessageSquarePlus className="w-4 h-4" />
                    Valorar noticia (mini encuesta)
                  </>
                )}
              </button>
            </div>

            {surveyOpen && (
              <form
                onSubmit={handleSubmitSurvey}
                className="rounded-2xl border p-4 sm:p-5 space-y-4"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-color)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>
                    Mini encuesta rápida (1 a 5)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSurveyOpen(false)}
                    className="text-xs underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Ocultar
                  </button>
                </div>

                {[
                  {
                    label: "1. ¿Qué tan interesante te ha parecido el tema?",
                    low: "1 · Nada",
                    high: "5 · Muy interesante",
                    value: interestScore,
                    setter: setInterestScore,
                  },
                  {
                    label: "2. ¿Cuánto te ha gustado el artículo en general?",
                    low: "1 · Nada",
                    high: "5 · Me encantó",
                    value: likedScore,
                    setter: setLikedScore,
                  },
                  {
                    label: "3. ¿Debería profundizar y tecnificar más este tema?",
                    low: "1 · Demasiado denso",
                    high: "5 · Mucho más técnico",
                    value: depthScore,
                    setter: setDepthScore,
                  },
                  {
                    label: "4. ¿Aporta datos nuevos que no sabías?",
                    low: "1 · Ya lo sabía todo",
                    high: "5 · Todo nuevo",
                    value: noveltyScore,
                    setter: setNoveltyScore,
                  },
                ].map((q) => (
                  <div key={q.label} role="group" aria-label={q.label} className="space-y-1.5">
                    <div className="text-xs sm:text-sm font-medium">{q.label}</div>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((n) => {
                        const selected = q.value === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => q.setter(n)}
                            className="flex-1 rounded-xl border py-2 text-sm font-bold transition cursor-pointer"
                            style={{
                              backgroundColor: selected ? "var(--accent)" : "var(--bg-surface)",
                              borderColor: selected ? "var(--accent)" : "var(--border-color)",
                              color: selected ? "var(--on-accent)" : "var(--text-primary)",
                            }}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                      <span>{q.low}</span>
                      <span>{q.high}</span>
                    </div>
                  </div>
                ))}

                <div className="space-y-1.5">
                  <label htmlFor="survey-comment" className="block text-xs font-medium">
                    Comentario rápido opcional (ej. &quot;de esto ya sé lo básico&quot;, &quot;quiero más benchmarks&quot;):
                  </label>
                  <input
                    id="survey-comment"
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Escribe una nota breve para el redactor IA..."
                    className="w-full rounded-xl border px-3 py-2 text-xs sm:text-sm"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-color)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                {surveyStatusMsg && (
                  <div
                    className="rounded-xl px-3 py-2 text-xs font-medium border"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                      color: "var(--accent-text)",
                    }}
                  >
                    {surveyStatusMsg}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSurvey}
                    className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: "var(--accent)" }}
                  >
                    {savingSurvey ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      "Guardar valoración"
                    )}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </article>
    </div>
  );
}

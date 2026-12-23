"use client";

import React, { useEffect, useState } from "react";
import { Check, GitBranch, Loader2, LogOut, Plus, Send, SlidersHorizontal, VolumeX, X } from "lucide-react";
import { Collapsible } from "./Collapsible";
import { SECTIONS } from "@/lib/profile";
import { apiFetch } from "@/lib/client-fetch";
import { ACCENTS, type AccentId } from "@/lib/theme";
import { backdropProps, useDialog } from "./useDialog";
import { DeleteButton } from "./DeleteButton";
import { ExperimentSettings } from "./experiments/ExperimentSettings";
import type { Experiments } from "./experiments/useExperiments";
import { CounterSources } from "./CounterSources";
import { YouTubeChannels } from "./YouTubeChannels";
import { NewsletterSources } from "./NewsletterSources";
import type { TopicPreference, TrackedRepoConfig, UserFeedbackEntry } from "@/lib/types";

interface PreferencesResponse {
  topics?: TopicPreference[];
  feedback?: UserFeedbackEntry[];
  replyMessage?: string;
}

interface ReposResponse {
  repos?: TrackedRepoConfig[];
}

interface SurveyProfileResponse {
  profile?: { totalRatings?: number; humanSummaryLines?: string[] };
}

export function PreferencesPanel({
  open,
  onClose,
  accent,
  onChangeAccent,
  onCountersChange,
  experiments,
}: {
  open: boolean;
  onClose: () => void;
  accent: AccentId;
  onChangeAccent: (next: AccentId) => void;
  onCountersChange: () => void;
  experiments: Experiments;
}) {
  const [topics, setTopics] = useState<TopicPreference[]>([]);
  const [feedback, setFeedback] = useState<UserFeedbackEntry[]>([]);
  const [learnedLines, setLearnedLines] = useState<string[]>([]);
  const [learnedTotal, setLearnedTotal] = useState(0);
  const [repos, setRepos] = useState<TrackedRepoConfig[]>([]);
  const [repoUrl, setRepoUrl] = useState("");
  const [addingRepo, setAddingRepo] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replyBanner, setReplyBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [repoError, setRepoError] = useState<string | null>(null);

  const dialogRef = useDialog<HTMLDivElement>(open, onClose);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setErrorBanner(null);
    Promise.all([
      apiFetch<PreferencesResponse>("/api/preferences"),
      apiFetch<SurveyProfileResponse>("/api/article-feedback"),
      apiFetch<ReposResponse>("/api/repos"),
    ])
      .then(([prefs, survey, repoList]) => {
        if (prefs.ok) {
          if (Array.isArray(prefs.data.topics)) setTopics(prefs.data.topics);
          if (Array.isArray(prefs.data.feedback)) setFeedback(prefs.data.feedback);
        } else {
          setErrorBanner(`No se pudieron cargar tus preferencias. ${prefs.error}`);
        }
        if (repoList.ok) {
          if (Array.isArray(repoList.data.repos)) setRepos(repoList.data.repos);
        } else {
          setRepoError(`No se pudieron cargar los repositorios. ${repoList.error}`);
        }
        if (survey.ok && survey.data.profile) {
          setLearnedTotal(survey.data.profile.totalRatings ?? 0);
          setLearnedLines(survey.data.profile.humanSummaryLines ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, [open]);

  async function handleSendInstruction(e: React.FormEvent) {
    e.preventDefault();
    if (!instruction.trim() || submitting) return;
    setSubmitting(true);
    setReplyBanner(null);
    setErrorBanner(null);
    try {
      const res = await apiFetch<PreferencesResponse>("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: instruction }),
      });
      if (!res.ok) {
        setErrorBanner(`No se pudieron aplicar los cambios. ${res.error}`);
        return;
      }
      const data = res.data;
      if (data.topics) setTopics(data.topics);
      if (data.feedback) setFeedback(data.feedback);
      setReplyBanner(data.replyMessage || "Preferencias actualizadas.");
      setInstruction("");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(topic: TopicPreference) {
    const nextStatus = topic.status === "active" ? "muted" : "active";
    setTopics((prev) =>
      prev.map((t) => (t.id === topic.id ? { ...t, status: nextStatus } : t))
    );
    setErrorBanner(null);
    const res = await apiFetch<unknown>("/api/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: topic.id, status: nextStatus }),
    });
    if (!res.ok) {
      setTopics((prev) =>
        prev.map((t) => (t.id === topic.id ? { ...t, status: topic.status } : t))
      );
      setErrorBanner(`No se pudo cambiar "${topic.label}". ${res.error}`);
    }
  }

  async function handleDeleteTopic(topic: TopicPreference) {
    const previous = topics;
    setTopics((prev) => prev.filter((t) => t.id !== topic.id));
    setErrorBanner(null);
    const res = await apiFetch<unknown>("/api/preferences", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: topic.id }),
    });
    if (!res.ok) {
      setTopics(previous);
      setErrorBanner(`No se pudo eliminar "${topic.label}". ${res.error}`);
    }
  }

  async function handleAddRepo(e: React.FormEvent) {
    e.preventDefault();
    if (!repoUrl.trim() || addingRepo) return;
    setAddingRepo(true);
    setRepoError(null);
    try {
      const res = await apiFetch<ReposResponse>("/api/repos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: repoUrl }),
      });
      if (!res.ok) {
        setRepoError(res.error);
        return;
      }
      if (res.data.repos) setRepos(res.data.repos);
      setRepoUrl("");
    } finally {
      setAddingRepo(false);
    }
  }

  async function handleDeleteRepo(repo: TrackedRepoConfig) {
    const previous = repos;
    setRepos((prev) => prev.filter((r) => r.repoKey !== repo.repoKey));
    setRepoError(null);
    const res = await apiFetch<unknown>("/api/repos", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repoKey: repo.repoKey }),
    });
    if (!res.ok) {
      setRepos(previous);
      setRepoError(`No se pudo quitar "${repo.repoKey}". ${res.error}`);
    }
  }

  if (!open) return null;

  const sectionNames = new Map(SECTIONS.map((s) => [s.slug, s.shortName]));

  return (
    <div
      className="overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      {...backdropProps(onClose)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="prefs-panel-title"
        tabIndex={-1}
        className="w-full max-w-2xl h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto scroll-pt-20 sm:rounded-2xl border shadow-2xl p-4 sm:p-6 space-y-6"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
      >
        <div className="sticky -top-4 z-10 -mx-4 -mt-4 px-4 pt-4 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-surface)" }}>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5" style={{ color: "var(--accent)" }} />
            <h2 id="prefs-panel-title" className="font-editorial text-xl font-bold">Preferencias</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-subtle)" }}
            aria-label="Cerrar panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Color secundario
          </h3>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Color secundario">
            {ACCENTS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                data-accent={id}
                onClick={() => onChangeAccent(id)}
                aria-pressed={accent === id}
                aria-label={label}
                title={label}
                className="inline-flex size-11 items-center justify-center rounded-full border-2 p-1 cursor-pointer"
                style={{ borderColor: accent === id ? "var(--text-primary)" : "transparent" }}
              >
                <span
                  className="flex size-full items-center justify-center rounded-full text-[var(--on-accent)]"
                  style={{ backgroundColor: id === "default" ? "var(--accent-default)" : "var(--accent)" }}
                >
                  {accent === id && <Check className="w-4 h-4" />}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Natural language instruction input */}
        <form onSubmit={handleSendInstruction} className="space-y-3">
          <label htmlFor="prefs-instruction" className="block text-sm font-medium">
            Dime qué añadir o dejar de buscar en próximas ediciones:
          </label>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Ejemplos: &quot;Ya no me interesa el voleibol ni la política&quot; o &quot;Empieza a buscar noticias sobre Valorant y Formula 1&quot;
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="prefs-instruction"
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Escribe aquí qué te interesa o qué quieres silenciar..."
              className="flex-1 rounded-xl border px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: "var(--bg-page)",
                borderColor: "var(--border-color)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="submit"
              disabled={submitting || !instruction.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Aplicar
            </button>
          </div>
          {errorBanner && (
            <div
              role="alert"
              className="alert-error rounded-xl px-3.5 py-2.5 text-sm"
            >
              {errorBanner}
            </div>
          )}
          {replyBanner && (
            <div
              className="rounded-xl px-3.5 py-2.5 text-sm border"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent-text)",
              }}
            >
              {replyBanner}
            </div>
          )}
        </form>

        {/* Topics chips */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Temas configurados (pulsa para activar o silenciar)
          </h3>
          {loading ? (
            <div className="flex items-center gap-2 text-sm py-4" style={{ color: "var(--text-muted)" }}>
              <Loader2 className="w-4 h-4 animate-spin" /> Cargando tus preferencias...
            </div>
          ) : (
            <Collapsible>
              <div className="flex flex-wrap gap-2">
                {topics.map((topic) => {
                  const isActive = topic.status === "active";
                  return (
                    <span key={topic.id} className="group relative inline-flex max-w-full">
                    <button
                      onClick={() => handleToggle(topic)}
                      className="inline-flex items-center gap-1.5 rounded-full border text-left pl-3 pr-7 py-1.5 text-xs font-medium transition cursor-pointer any-pointer-coarse:min-h-11 any-pointer-coarse:pr-11"
                      style={{
                        backgroundColor: isActive ? "var(--bg-subtle)" : "transparent",
                        borderColor: isActive ? "var(--accent)" : "var(--border-color)",
                        color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                      }}
                    >
                      {isActive ? (
                        <Check className="w-3.5 h-3.5 shrink-0 text-[var(--badge-official)]" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="min-w-0 wrap-anywhere">{topic.label}</span>
                      <span className="shrink-0 whitespace-nowrap text-[var(--text-muted)]">· {sectionNames.get(topic.sectionSlug) ?? topic.sectionSlug}</span>
                    </button>
                    <DeleteButton
                      label={`Eliminar tema ${topic.label}`}
                      className="right-1.5 top-1/2 -translate-y-1/2 any-pointer-coarse:right-0"
                      onClick={() => handleDeleteTopic(topic)}
                    />
                    </span>
                  );
                })}
              </div>
            </Collapsible>
          )}
        </div>

        {/* Tracked Repos */}
        <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            <GitBranch className="w-3.5 h-3.5" /> Repositorios bajo vigilancia obligatoria ({repos.length})
          </h3>
          <form onSubmit={handleAddRepo} className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/autor/repo"
              aria-label="Enlace del repositorio"
              className="flex-1 rounded-xl border px-3.5 py-2 text-sm"
              style={{
                backgroundColor: "var(--bg-page)",
                borderColor: "var(--border-color)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="submit"
              disabled={addingRepo || !repoUrl.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {addingRepo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Añadir
            </button>
          </form>
          {repoError && (
            <div role="alert" className="alert-error rounded-xl px-3.5 py-2.5 text-sm">
              {repoError}
            </div>
          )}
          <Collapsible>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {repos.map((r) => (
                <div key={r.repoKey} className="group relative">
                  <a
                    href={r.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl border p-2.5 pr-8 text-xs transition hover:opacity-80 any-pointer-coarse:pr-11"
                    style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
                  >
                    <div>
                      <span className="font-mono font-bold">{r.repo}</span>{" "}
                      <span style={{ color: "var(--text-muted)" }}>de {r.owner}</span>
                    </div>
                    <div className="truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {r.description}
                    </div>
                  </a>
                  <DeleteButton
                    label={`Quitar repositorio ${r.repoKey}`}
                    className="right-2 top-2 any-pointer-coarse:right-0 any-pointer-coarse:top-1/2 any-pointer-coarse:-translate-y-1/2"
                    onClick={() => handleDeleteRepo(r)}
                  />
                </div>
              ))}
            </div>
          </Collapsible>
        </div>

        <ExperimentSettings experiments={experiments} />

        <CounterSources onChange={onCountersChange} />

        <YouTubeChannels />

        <NewsletterSources />

        {/* Learned from Article Surveys */}
        {learnedLines.length > 0 && (
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              Aprendido de tus encuestas y me gusta{learnedTotal > 0 ? ` (${learnedTotal} artículos valorados)` : ""}
            </h3>
            <Collapsible>
              <ul className="space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                {learnedLines.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span style={{ color: "var(--accent)" }}>•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </Collapsible>
          </div>
        )}

        {/* Recent Feedback History */}
        {feedback.length > 0 && (
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              Tus últimos ajustes
            </h3>
            <ul className="space-y-1.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {feedback.slice(0, 5).map((f) => (
                <li key={f.id} className="flex items-start gap-2">
                  <Plus className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
                  <span>
                    &quot;{f.userMessage}&quot; →{" "}
                    <strong>{f.appliedChanges.join(", ")}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <LogOutButton />
      </div>
    </div>
  );
}

function LogOutButton() {
  const [error, setError] = useState<string | null>(null);

  async function handleLogOut() {
    setError(null);
    const res = await apiFetch<unknown>("/api/auth", { method: "DELETE" });
    if (res.ok) window.location.reload();
    else setError(res.error);
  }

  return (
    <div className="pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
      <button
        type="button"
        onClick={handleLogOut}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline cursor-pointer"
        style={{ color: "var(--text-secondary)" }}
      >
        <LogOut className="w-4 h-4" /> Cerrar sesión
      </button>
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  ExternalLink,
  Flame,
  Heart,
  Loader2,
  Moon,
  Play,
  RefreshCw,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
} from "lucide-react";
import { SECTIONS } from "@/lib/profile";
import type { Article, Edition, ThemeMode } from "@/lib/types";
import { ArticleModal, VerificationBadge } from "./ArticleModal";
import { LogsModal } from "./LogsModal";
import { PreferencesPanel } from "./PreferencesPanel";
import { PinGate } from "./PinGate";
import { apiFetch, UNAUTHORIZED_EVENT } from "@/lib/client-fetch";

function formatEditionDropdownLabel(ed: Edition): string {
  const slotPrefix =
    ed.slot === "morning"
      ? "Edición Mañana"
      : ed.slot === "evening"
      ? "Edición Tarde"
      : "Edición Manual";
  const ts = Date.parse(ed.createdAt);
  if (!Number.isFinite(ts)) return ed.title;
  const formatted = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
  return `${slotPrefix} · ${formatted}`;
}

function formatEditionExactHour(ed: Edition): string {
  const ts = Date.parse(ed.createdAt);
  if (!Number.isFinite(ts)) return "";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

interface InitialData {
  authenticated: boolean;
  editions: Edition[];
  edition: Edition | null;
  articles: Article[];
  anyps5Percent: number | null;
  portwatchPercent?: number | null;
  portwatchLeader?: string | null;
}

function LikeButton({ liked, onToggle }: { liked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label="Me gusta"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="p-1 -m-1 rounded-full transition hover:scale-110"
      style={{ color: liked ? "var(--accent)" : "var(--text-muted)" }}
    >
      <Heart className="w-4 h-4" fill={liked ? "currentColor" : "none"} />
    </button>
  );
}

export function NewspaperApp({ initial }: { initial: InitialData }) {
  const [authenticated, setAuthenticated] = useState(initial.authenticated);
  const [editions, setEditions] = useState<Edition[]>(initial.editions);
  const [currentEdition, setCurrentEdition] = useState<Edition | null>(initial.edition);
  const [articles, setArticles] = useState<Article[]>(initial.articles);
  const [anyps5Percent, setAnyps5Percent] = useState<number | null>(initial.anyps5Percent);
  const [portwatchPercent, setPortwatchPercent] = useState<number | null>(
    initial.portwatchPercent ?? null
  );
  const [portwatchLeader, setPortwatchLeader] = useState<string | null>(
    initial.portwatchLeader ?? null
  );

  const [theme, setTheme] = useState<ThemeMode>("warm");
  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [activeArticle, setActiveArticle] = useState<Article | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const pendingLikesRef = useRef<Set<string>>(new Set());
  const touchedLikesRef = useRef<Set<string>>(new Set());

  // Restore saved theme on mount
  useEffect(() => {
    const saved = localStorage.getItem("mp_theme") as ThemeMode | null;
    const chosen: ThemeMode =
      saved === "light" || saved === "warm" || saved === "dark" ? saved : "warm";
    setTheme(chosen);
    document.documentElement.dataset.theme = chosen;
  }, []);

  const changeTheme = (next: ThemeMode) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("mp_theme", next);
  };

  const loadEdition = useCallback(async (editionId?: string) => {
    const url = editionId ? `/api/edition?editionId=${encodeURIComponent(editionId)}` : "/api/edition";
    const res = await apiFetch<{
      editions?: Edition[];
      edition?: Edition | null;
      articles?: Article[];
      anyps5?: { percent?: number | null };
    }>(url);
    if (!res.ok) {
      if (res.status !== 401) setStatusError(`No se pudo cargar la edición. ${res.error}`);
      return;
    }
    const data = res.data;
    setEditions(data.editions ?? []);
    setCurrentEdition(data.edition ?? null);
    setArticles(data.articles ?? []);
    if (data.anyps5?.percent !== null && data.anyps5?.percent !== undefined) {
      setAnyps5Percent(data.anyps5.percent);
    }
  }, []);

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

  useEffect(() => {
    const onUnauthorized = () => setAuthenticated(false);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  // Fetch live AnyPS5 and PortWatch VI percentages in background on mount
  useEffect(() => {
    if (!authenticated) return;
    fetch("/api/anyps5")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.percent === "number") setAnyps5Percent(data.percent);
      })
      .catch(() => {});
    fetch("/api/portwatch")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.percent === "number") setPortwatchPercent(data.percent);
        if (typeof data.leader === "string") setPortwatchLeader(data.leader);
      })
      .catch(() => {});
  }, [authenticated]);

  const handleGenerateNow = useCallback(async (slot: "manual" | "morning" | "evening" = "manual") => {
    if (generating) return;
    setGenerating(true);
    setStatusError(null);
    try {
      const res = await apiFetch<unknown>("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot }),
      });
      if (!res.ok) {
        if (res.status !== 401) setStatusError(res.error);
        return;
      }
      await loadEdition();
    } finally {
      setGenerating(false);
    }
  }, [generating, loadEdition]);

  // Auto-catchup: if user opens the app after 06:35 or 18:45 and today's scheduled slot wasn't published yet
  // (e.g. GitHub Actions queue delay), automatically generate it once in ~19s (60-min cooldown, so an empty or failed run doesn't burn Gemini quota on every open tab).
  useEffect(() => {
    if (!authenticated || generating) return;
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    const today = `${get("year")}-${get("month")}-${get("day")}`;
    const mins = Number(get("hour")) * 60 + Number(get("minute"));

    let expectedSlot: "morning" | "evening" | null = null;
    let slotStartMins = 0;
    if (mins >= 6 * 60 + 35 && mins < 18 * 60 + 40) {
      expectedSlot = "morning";
      slotStartMins = 6 * 60 + 30;
    } else if (mins >= 18 * 60 + 45) {
      expectedSlot = "evening";
      slotStartMins = 18 * 60 + 40;
    }
    if (!expectedSlot) return;

    const alreadyHasSlotToday = editions.some((e) => {
      if (e.editionDate !== today) return false;
      if (e.slot === expectedSlot) return true;
      const eParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Madrid",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(new Date(e.createdAt));
      const eh = Number(eParts.find((p) => p.type === "hour")?.value ?? "0");
      const em = Number(eParts.find((p) => p.type === "minute")?.value ?? "0");
      return eh * 60 + em >= slotStartMins;
    });
    if (alreadyHasSlotToday) return;

    const cooldownKey = `mp_autocatchup_${today}_${expectedSlot}`;
    const lastAttempt = Number(localStorage.getItem(cooldownKey) ?? "0");
    if (Date.now() - lastAttempt < 60 * 60 * 1000) return;

    localStorage.setItem(cooldownKey, String(Date.now()));
    void handleGenerateNow(expectedSlot);
  }, [authenticated, editions, generating, handleGenerateNow]);

  const filteredArticles = useMemo(() => {
    if (selectedSection === "all") return articles;
    return articles.filter((a) => a.sectionSlug === selectedSection);
  }, [articles, selectedSection]);

  const sectionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of articles) {
      map.set(a.sectionSlug, (map.get(a.sectionSlug) ?? 0) + 1);
    }
    return map;
  }, [articles]);

  if (!authenticated) {
    return (
      <PinGate
        onUnlocked={async () => {
          try {
            await loadEdition();
          } finally {
            setAuthenticated(true);
          }
        }}
      />
    );
  }

  const leadArticle = filteredArticles[0] ?? null;
  const secondaryArticles = filteredArticles.slice(1);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Masthead */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
        }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.svg"
              alt="Logo El Diario Personal"
              className="w-9 h-9 rounded-xl shrink-0 shadow-sm"
            />
            <div>
              <h1 className="font-editorial text-lg sm:text-2xl font-bold leading-none tracking-tight">
                El Diario Personal
              </h1>
              <p className="text-[11px] sm:text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                06:30 y 18:40 · Fuentes contrastadas
              </p>
            </div>
          </div>

          {/* Right Controls: PortWatch VI + AnyPS5 Bubbles + Theme Switcher + Logs + Preferences */}
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {/* PortWatch VI Live Progress Bubble */}
            <a
              href="https://portwatch-vi.xyz/"
              target="_blank"
              rel="noopener noreferrer"
              title={
                portwatchLeader
                  ? `Progreso general GTA VI PC en PortWatch Lab (Líder: ${portwatchLeader})`
                  : "Progreso general GTA VI en PC (PortWatch VI)"
              }
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition hover:opacity-90"
              style={{
                backgroundColor: "var(--bubble-bg)",
                color: "var(--bubble-text)",
              }}
            >
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span>GTA VI PC:</span>
              <span className="font-mono font-bold">
                {portwatchPercent !== null ? `${portwatchPercent.toFixed(1)}%` : "—"}
              </span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>

            {/* AnyPS5 Live Progress Bubble (top-right) */}
            <a
              href="https://boykopovar.github.io/AnyPS5/progress.html"
              target="_blank"
              rel="noopener noreferrer"
              title="Progreso en directo de librerías del sistema implementadas en AnyPS5"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition hover:opacity-90"
              style={{
                backgroundColor: "var(--bubble-bg)",
                color: "var(--bubble-text)",
              }}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>AnyPS5 Libs:</span>
              <span className="font-mono font-bold">
                {anyps5Percent !== null ? `${anyps5Percent.toFixed(2)}%` : "—"}
              </span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>

            {/* 3-Mode Theme Switcher */}
            <div
              className="inline-flex items-center rounded-full border p-0.5"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-color)",
              }}
              role="group"
              aria-label="Modo de color"
            >
              <button
                onClick={() => changeTheme("light")}
                title="Modo Claro"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition cursor-pointer"
                style={{
                  backgroundColor: theme === "light" ? "var(--bg-surface)" : "transparent",
                  color: theme === "light" ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                <Sun className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Claro</span>
              </button>
              <button
                onClick={() => changeTheme("warm")}
                title="Blanco Cálido (Papel)"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition cursor-pointer"
                style={{
                  backgroundColor: theme === "warm" ? "var(--bg-surface)" : "transparent",
                  color: theme === "warm" ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Cálido</span>
              </button>
              <button
                onClick={() => changeTheme("dark")}
                title="Modo Oscuro"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition cursor-pointer"
                style={{
                  backgroundColor: theme === "dark" ? "var(--bg-surface)" : "transparent",
                  color: theme === "dark" ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                <Moon className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Oscuro</span>
              </button>
            </div>

            {/* Logs Button */}
            <button
              onClick={() => setLogsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-color)",
              }}
              title="Ver logs detallados de cada edición"
            >
              <Terminal className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>Logs</span>
            </button>

            {/* Preferences Button */}
            <button
              onClick={() => setPrefsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-color)",
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>Mis Gustos</span>
            </button>
          </div>
        </div>

        {/* Section Filter Bar (thumb-friendly horizontal scroll on mobile) */}
        <div
          className="border-t"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setSelectedSection("all")}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: selectedSection === "all" ? "var(--accent)" : "var(--bg-subtle)",
                color: selectedSection === "all" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              Portada ({articles.length})
            </button>
            {SECTIONS.map((sec) => {
              const count = sectionCounts.get(sec.slug) ?? 0;
              const active = selectedSection === sec.slug;
              return (
                <button
                  key={sec.slug}
                  onClick={() => setSelectedSection(sec.slug)}
                  className="shrink-0 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--accent)" : "var(--bg-subtle)",
                    color: active ? "#ffffff" : "var(--text-secondary)",
                    opacity: count === 0 && !active ? 0.65 : 1,
                  }}
                >
                  {sec.shortName}
                  {count > 0 ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
        {/* Edition Bar */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-3.5 sm:px-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-color)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Clock className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            {editions.length > 0 ? (
              <select
                value={currentEdition?.id ?? ""}
                onChange={(e) => loadEdition(e.target.value)}
                aria-label="Seleccionar edición"
                className="rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-page)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-primary)",
                }}
              >
                {editions.map((ed) => (
                  <option key={ed.id} value={ed.id}>
                    {formatEditionDropdownLabel(ed)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm font-medium">Aún no hay ediciones generadas</span>
            )}
            {currentEdition && (
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Publicada: <strong style={{ color: "var(--text-secondary)" }}>{formatEditionExactHour(currentEdition)}</strong> · {articles.length} noticias verificadas
              </span>
            )}
          </div>

          <button
            onClick={() => handleGenerateNow("manual")}
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white transition disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: "var(--accent)" }}
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Buscando y contrastando...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                Actualizar edición ahora
              </>
            )}
          </button>
        </div>

        {statusError && (
          <div className="rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-3 text-sm text-red-500">
            {statusError}
          </div>
        )}

        {/* Empty State */}
        {filteredArticles.length === 0 && (
          <div
            className="rounded-2xl border p-8 sm:p-12 text-center space-y-4"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-color)",
            }}
          >
            <Sparkles className="w-10 h-10 mx-auto" style={{ color: "var(--accent)" }} />
            <h2 className="font-editorial text-2xl font-bold">
              {articles.length === 0
                ? "Tu redacción está lista para su primera edición"
                : "No hay artículos en esta sección para esta edición"}
            </h2>
            <p className="max-w-md mx-auto text-sm" style={{ color: "var(--text-secondary)" }}>
              {articles.length === 0
                ? "Pulsa el botón para que la IA busque noticias de hoy en tus temas, revise tus 6 repositorios y verifique los enlaces."
                : "Prueba otra sección o cambia a Portada para ver todas las noticias."}
            </p>
            {articles.length === 0 && (
              <button
                onClick={() => handleGenerateNow("manual")}
                disabled={generating}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generando primera edición (30-50s)...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Generar primera edición ahora
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Lead Story (Hero) */}
        {leadArticle && (
          <article
            onClick={() => setActiveArticle(leadArticle)}
            className="group cursor-pointer overflow-hidden rounded-2xl border shadow-sm transition hover:shadow-md grid md:grid-cols-12"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-color)",
            }}
          >
            <div className="md:col-span-6 relative min-h-[210px] sm:min-h-[280px] overflow-hidden" style={{ backgroundColor: "var(--bg-subtle)" }}>
              {leadArticle.coverImageUrl ? (
                <img
                  src={leadArticle.coverImageUrl}
                  alt={leadArticle.title}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full transition duration-300 group-hover:scale-[1.02] ${
                    leadArticle.verificationStatus === "repo_update"
                      ? "object-contain p-2 bg-white"
                      : "object-cover"
                  }`}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <Flame className="w-10 h-10 mb-2" style={{ color: "var(--accent)" }} />
                  <span className="font-editorial text-lg font-bold">{leadArticle.sectionName}</span>
                </div>
              )}
              <span
                className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow"
                style={{ backgroundColor: "var(--accent)" }}
              >
                Destacado · {leadArticle.sectionName}
              </span>
            </div>

            <div className="md:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <VerificationBadge status={leadArticle.verificationStatus} />
                  {leadArticle.youtubeVideos.length > 0 && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
                      style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
                    >
                      <Play className="w-3 h-3" /> Incluye vídeo
                    </span>
                  )}
                </div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight group-hover:underline">
                  {leadArticle.title}
                </h2>
                <p className="text-sm sm:text-base leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {leadArticle.subtitle}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                <span>
                  {new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "short" }).format(new Date(leadArticle.publishedAt))} · {leadArticle.wordCount} pal.
                </span>
                <div className="flex items-center gap-3">
                  <span>{leadArticle.sourceLinks.length} fuentes verificadas</span>
                  <LikeButton liked={likedIds.has(leadArticle.id)} onToggle={() => toggleLike(leadArticle)} />
                </div>
              </div>
            </div>
          </article>
        )}

        {/* Secondary Grid */}
        {secondaryArticles.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {secondaryArticles.map((art) => (
              <article
                key={art.id}
                onClick={() => setActiveArticle(art)}
                className="group cursor-pointer flex flex-col overflow-hidden rounded-2xl border shadow-sm transition hover:shadow-md"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-color)",
                }}
              >
                {art.coverImageUrl && (
                  <div className="aspect-[16/9] w-full overflow-hidden" style={{ backgroundColor: "var(--bg-subtle)" }}>
                    <img
                      src={art.coverImageUrl}
                      alt={art.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className={`w-full h-full transition duration-300 group-hover:scale-[1.03] ${
                        art.verificationStatus === "repo_update"
                          ? "object-contain p-2 bg-white"
                          : "object-cover"
                      }`}
                      onError={(e) => {
                        (e.currentTarget.parentElement as HTMLElement | null)?.classList.add("hidden");
                      }}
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
                        {art.sectionName}
                      </span>
                      <VerificationBadge status={art.verificationStatus} />
                    </div>
                    <h3 className="font-editorial text-lg sm:text-xl font-bold leading-snug group-hover:underline">
                      {art.title}
                    </h3>
                    <p className="text-sm line-clamp-3 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                      {art.subtitle}
                    </p>
                  </div>

                  <div
                    className="flex items-center justify-between text-xs pt-3 border-t"
                    style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
                  >
                    <span>
                      {new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "short" }).format(new Date(art.publishedAt))} · {art.wordCount} pal.
                    </span>
                    <div className="flex items-center gap-2">
                      {art.youtubeVideos.length > 0 && <Play className="w-3.5 h-3.5" />}
                      <span>{art.sourceLinks.length} fuentes</span>
                      <LikeButton liked={likedIds.has(art.id)} onToggle={() => toggleLike(art)} />
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer
        className="border-t py-5 px-4 text-center text-xs"
        style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
      >
        El Diario Personal · Edición automática a las 06:30 y 18:40 (hora de España) · Enlaces e imágenes verificados antes de publicar
      </footer>

      <ArticleModal article={activeArticle} onClose={() => setActiveArticle(null)} />
      <PreferencesPanel open={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <LogsModal open={logsOpen} onClose={() => setLogsOpen(false)} />
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Bookmark, Heart, X } from "lucide-react";
import type { Article } from "@/lib/types";
import { ArticleModal } from "./ArticleModal";
import { LogsModal } from "./LogsModal";
import { PreferencesPanel } from "./PreferencesPanel";
import { PinGate } from "./PinGate";
import { SearchModal } from "./SearchModal";
import { UNAUTHORIZED_EVENT } from "@/lib/client-fetch";
import type { InitialData } from "./newspaper/types";
import { useTheme } from "./newspaper/useTheme";
import { useEditions } from "./newspaper/useEditions";
import { LIKE_MARK, SAVE_MARK, useArticleMarks } from "./newspaper/useArticleMarks";
import { useCounters } from "./newspaper/useCounters";
import { useGenerateNow } from "./newspaper/useGenerateNow";
import { useAutoCatchUp } from "./newspaper/useAutoCatchUp";
import { Header } from "./newspaper/Header";
import { EditionBar } from "./newspaper/EditionBar";
import { EmptyState } from "./newspaper/EmptyState";
import { LeadArticleCard } from "./newspaper/LeadArticleCard";
import { MarkButton } from "./newspaper/MarkButton";
import { ExperimentCovers } from "./experiments/ExperimentCovers";
import { useExperiments } from "./experiments/useExperiments";
import { ArticleCard } from "./newspaper/ArticleCard";

export function NewspaperApp({ initial }: { initial: InitialData }) {
  const [authenticated, setAuthenticated] = useState(initial.journalId !== null);
  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [activeArticle, setActiveArticle] = useState<Article | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const { theme, changeTheme, accent, changeAccent } = useTheme();
  const { editions, currentEdition, articles, loadEdition } = useEditions(
    initial,
    setStatusError
  );
  const { markedIds: likedIds, toggle: toggleLike } = useArticleMarks(
    LIKE_MARK,
    authenticated,
    articles,
    setStatusError
  );
  const { markedIds: savedIds, toggle: toggleSave } = useArticleMarks(
    SAVE_MARK,
    authenticated,
    articles,
    setStatusError
  );

  useEffect(() => {
    const onUnauthorized = () => setAuthenticated(false);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    const onSlash = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = (e.target as Element).closest("input, textarea, select, [contenteditable]");
      if (typing || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onSlash);
    return () => window.removeEventListener("keydown", onSlash);
  }, [authenticated]);

  const { counters, reload: reloadCounters } = useCounters(initial.counters, authenticated ? initial.journalId : null);
  const { generating, handleGenerateNow } = useGenerateNow(loadEdition, setStatusError);
  useAutoCatchUp(authenticated ? initial.journalId : null, editions, generating, handleGenerateNow);

  const experiments = useExperiments(initial.experiments, currentEdition?.id ?? null);

  const visibleArticles = useMemo(
    () => (savedOnly ? articles.filter((a) => savedIds.has(a.id)) : articles),
    [articles, savedOnly, savedIds]
  );

  const filteredArticles = useMemo(() => {
    if (selectedSection === "all") return visibleArticles;
    return visibleArticles.filter((a) => a.sectionSlug === selectedSection);
  }, [visibleArticles, selectedSection]);

  const sectionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of visibleArticles) {
      map.set(a.sectionSlug, (map.get(a.sectionSlug) ?? 0) + 1);
    }
    return map;
  }, [visibleArticles]);

  if (!authenticated) {
    // The passphrase may open another journal, so start over instead of mixing it with what is loaded
    return <PinGate onUnlocked={() => window.location.reload()} />;
  }

  const leadArticle = filteredArticles[0] ?? null;
  const secondaryArticles = filteredArticles.slice(1);

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        theme={theme}
        onChangeTheme={changeTheme}
        counters={counters}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenLogs={() => setLogsOpen(true)}
        onOpenPrefs={() => setPrefsOpen(true)}
        selectedSection={selectedSection}
        onSelectSection={setSelectedSection}
        totalCount={visibleArticles.length}
        sectionCounts={sectionCounts}
        savedOnly={savedOnly}
        onToggleSavedOnly={() => setSavedOnly((v) => !v)}
      />

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
        <EditionBar
          editions={editions}
          currentEdition={currentEdition}
          articlesCount={articles.length}
          generating={generating}
          onSelectEdition={(id) => {
            setStatusError(null);
            return loadEdition(id);
          }}
          onGenerate={() => handleGenerateNow("manual")}
        />

        {filteredArticles.length === 0 && (
          <EmptyState
            articlesCount={articles.length}
            savedOnly={savedOnly}
            generating={generating}
            onGenerate={() => handleGenerateNow("manual")}
          />
        )}

        <ExperimentCovers
          experiments={experiments}
          edition={currentEdition}
          articles={filteredArticles}
          openArticle={setActiveArticle}
          marks={(a) => (
            <>
              <MarkButton icon={Heart} label="Me gusta" active={likedIds.has(a.id)} onToggle={() => toggleLike(a)} />
              <MarkButton icon={Bookmark} label="Guardar" active={savedIds.has(a.id)} onToggle={() => toggleSave(a)} />
            </>
          )}
          reloadEdition={() => loadEdition(currentEdition?.id)}
        >
          {leadArticle && (
            <LeadArticleCard
              article={leadArticle}
              liked={likedIds.has(leadArticle.id)}
              saved={savedIds.has(leadArticle.id)}
              onOpen={() => setActiveArticle(leadArticle)}
              onToggleLike={() => toggleLike(leadArticle)}
              onToggleSave={() => toggleSave(leadArticle)}
            />
          )}

          {secondaryArticles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {secondaryArticles.map((art) => (
                <ArticleCard
                  key={art.id}
                  article={art}
                  liked={likedIds.has(art.id)}
                  saved={savedIds.has(art.id)}
                  onOpen={() => setActiveArticle(art)}
                  onToggleLike={() => toggleLike(art)}
                  onToggleSave={() => toggleSave(art)}
                />
              ))}
            </div>
          )}
        </ExperimentCovers>
      </main>

      <footer
        className="border-t py-5 px-4 text-center text-xs"
        style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
      >
        El Diario Personal · Edición automática a las 06:30 y 18:40 (hora de España) · Enlaces e imágenes verificados antes de publicar
      </footer>

      {statusError && (
        <div
          role="alert"
          className="alert-error fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-xl py-2 pl-4 pr-2 text-sm shadow-lg"
        >
          <span className="flex-1">{statusError}</span>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            aria-label="Cerrar aviso"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* before ArticleModal, so an article opened from a result is painted on top */}
      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} onOpenArticle={setActiveArticle} />}
      <ArticleModal article={activeArticle} experiments={experiments} onClose={() => setActiveArticle(null)} />
      <PreferencesPanel
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        accent={accent}
        onChangeAccent={changeAccent}
        onCountersChange={reloadCounters}
        experiments={experiments}
      />
      <LogsModal open={logsOpen} onClose={() => setLogsOpen(false)} />
    </div>
  );
}

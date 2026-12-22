"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/client-fetch";
import { backdropProps, useDialog } from "./useDialog";
import type { EditionLogEntry } from "@/lib/types";

function formatSpainStamp(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(ts));
}

function sourceLabel(src: EditionLogEntry["source"]): string {
  if (src === "github_actions") return "Automática (GitHub Actions)";
  if (src === "web_manual") return "Manual (Botón Web)";
  return "CLI Local";
}

function slotLabel(slot: EditionLogEntry["slot"]): string {
  if (slot === "morning") return "Mañana";
  if (slot === "evening") return "Tarde";
  return "Manual";
}

export function LogsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [logs, setLogs] = useState<EditionLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useDialog<HTMLDivElement>(open, onClose);

  const fetchLogs = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ logs?: EditionLogEntry[] }>("/api/logs")
      .then((res) => {
        if (!res.ok) {
          setError(`No se pudieron cargar los registros. ${res.error}`);
          return;
        }
        if (Array.isArray(res.data.logs)) setLogs(res.data.logs);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!open) return;
    fetchLogs();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      {...backdropProps(onClose)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="logs-modal-title"
        tabIndex={-1}
        className="w-full max-w-3xl h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto scroll-pt-20 sm:rounded-2xl border shadow-2xl p-4 sm:p-6 space-y-5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
      >
        <div
          className="sticky -top-4 z-10 -mx-4 -mt-4 px-4 pt-4 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 flex items-center justify-between border-b pb-3"
          style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-surface)" }}
        >
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5" style={{ color: "var(--accent)" }} />
            <div>
              <h2 id="logs-modal-title" className="font-editorial text-xl font-bold">Logs de ediciones</h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Registro real de cada generación (hora exacta de publicación, duración, lotes y errores)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="rounded-full p-2 cursor-pointer transition hover:opacity-80"
              style={{ backgroundColor: "var(--bg-subtle)" }}
              title="Recargar logs"
              aria-label="Recargar logs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 cursor-pointer"
              style={{ backgroundColor: "var(--bg-subtle)" }}
              aria-label="Cerrar logs"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="alert-error rounded-xl px-3.5 py-2.5 text-sm">
            {error}
          </div>
        )}

        {loading && logs.length === 0 ? (
          <div className="flex items-center gap-2 py-8 justify-center text-sm" style={{ color: "var(--text-muted)" }}>
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando logs...
          </div>
        ) : logs.length === 0 ? (
          <div
            className="rounded-xl border p-6 text-center text-sm"
            style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
          >
            Todavía no hay logs registrados. Se creará uno automáticamente en la próxima edición manual o programada.
          </div>
        ) : (
          <div className="space-y-3">
            {logs.map((log) => {
              const isOk = log.status === "success";
              const isPartial = log.status === "partial";
              const secs = (log.durationMs / 1000).toFixed(1);
              return (
                <div
                  key={log.id}
                  className="rounded-xl border p-3.5 sm:p-4 space-y-2.5"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {isOk ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : isPartial ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                      )}
                      <span className="text-sm font-bold">
                        {slotLabel(log.slot)} · {formatSpainStamp(log.finishedAt)}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {sourceLabel(log.source)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                      <Clock className="w-3.5 h-3.5" />
                      <span>{secs}s</span>
                      <span>·</span>
                      <span>{log.articlesCount} noticias ({log.repoUpdates} repos)</span>
                    </div>
                  </div>

                  {log.errorMessage && (
                    <div className="alert-error rounded-lg px-3 py-2 text-xs font-mono">
                      {log.errorMessage}
                    </div>
                  )}

                  {log.steps.length > 0 && (
                    <pre
                      className="rounded-lg border p-2.5 text-[11px] leading-relaxed font-mono overflow-x-auto whitespace-pre-wrap"
                      style={{
                        backgroundColor: "var(--bg-page)",
                        borderColor: "var(--border-color)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {log.steps.join("\n")}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

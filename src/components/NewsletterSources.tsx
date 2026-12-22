"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Mail, Plus, Trash2 } from "lucide-react";
import { Collapsible } from "./Collapsible";
import { apiFetch } from "@/lib/client-fetch";
import type { NewsletterPublishSlot, NewsletterSource } from "@/lib/types";

interface NewslettersResponse {
  sources?: NewsletterSource[];
  slot?: NewsletterPublishSlot;
  pendingCount?: number;
}

export function NewsletterSources() {
  const [sources, setSources] = useState<NewsletterSource[]>([]);
  const [slot, setSlot] = useState<NewsletterPublishSlot>("morning");
  const [pendingCount, setPendingCount] = useState(0);
  const [name, setName] = useState("");
  const [senderHint, setSenderHint] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyData = (data: NewslettersResponse) => {
    if (data.sources) setSources(data.sources);
    if (data.slot) setSlot(data.slot);
    if (typeof data.pendingCount === "number") setPendingCount(data.pendingCount);
  };

  useEffect(() => {
    apiFetch<NewslettersResponse>("/api/newsletters").then((res) => {
      if (!res.ok) setError(`No se pudieron cargar las newsletters. ${res.error}`);
      else applyData(res.data);
    });
  }, []);

  async function send(method: "POST" | "PATCH" | "DELETE", body: object) {
    setError(null);
    const res = await apiFetch<NewslettersResponse>("/api/newsletters", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) setError(res.error);
    else applyData(res.data);
    return res.ok;
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || adding) return;
    setAdding(true);
    try {
      if (await send("POST", { name, senderHint })) {
        setName("");
        setSenderHint("");
      }
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          <Mail className="w-3.5 h-3.5" /> Newsletters ({sources.length})
          {pendingCount > 0 && (
            <span
              className="ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold normal-case"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
            >
              {pendingCount} pendiente{pendingCount === 1 ? "" : "s"}
            </span>
          )}
        </h3>

        <div className="inline-flex items-center gap-1 rounded-full border p-0.5 text-xs" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}>
          {(["morning", "evening"] as const).map((option) => {
            const active = slot === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => send("PATCH", { slot: option })}
                className="rounded-full px-2.5 py-1 text-xs font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent)" : "transparent",
                  color: active ? "var(--on-accent)" : "var(--text-secondary)",
                }}
              >
                {option === "morning" ? "Mañana" : "Tarde"}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        Cualquier correo recibido en tu buzón privado se resumirá en la edición de{" "}
        <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
          {slot === "morning" ? "la mañana" : "la tarde"}
        </span>
        .
      </p>

      <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre (ej. Nate Gentile)"
          aria-label="Nombre de la newsletter"
          className="flex-1 rounded-xl border px-3.5 py-2 text-sm"
          style={{ backgroundColor: "var(--bg-page)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}
        />
        <input
          type="text"
          value={senderHint}
          onChange={(e) => setSenderHint(e.target.value)}
          placeholder="Dominio o correo (opcional)"
          aria-label="Dominio o correo de la newsletter"
          className="flex-1 rounded-xl border px-3.5 py-2 text-sm"
          style={{ backgroundColor: "var(--bg-page)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}
        />
        <button
          type="submit"
          disabled={adding || !name.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: "var(--accent)" }}
        >
          {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Añadir
        </button>
      </form>

      {error && (
        <div role="alert" className="alert-error rounded-xl px-3.5 py-2.5 text-sm">
          {error}
        </div>
      )}

      <Collapsible>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {sources.map((s) => {
            const active = s.status === "active";
            return (
              <li
                key={s.id}
                className="flex min-w-0 items-center gap-2 rounded-xl border p-2 text-xs"
                style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
              >
                <span
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: "var(--bg-page)" }}
                >
                  <Mail className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
                </span>
                <div className="min-w-0 flex-1" style={{ opacity: active ? 1 : 0.55 }}>
                  <p className="font-medium truncate">{s.name}</p>
                  {s.senderHint && (
                    <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                      {s.senderHint}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={`Activar ${s.name}`}
                  title={active ? "Activa" : "Silenciada"}
                  onClick={() => send("PATCH", { id: s.id, status: active ? "muted" : "active" })}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center cursor-pointer"
                >
                  <span
                    className="flex h-5 w-9 items-center rounded-full p-0.5 transition-colors"
                    style={{
                      backgroundColor: active ? "var(--accent)" : "var(--border-color)",
                      justifyContent: active ? "flex-end" : "flex-start",
                    }}
                  >
                    <span className="size-4 rounded-full bg-white shadow" />
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Quitar newsletter ${s.name}`}
                  onClick={() => send("DELETE", { id: s.id })}
                  className="inline-flex h-11 w-9 shrink-0 items-center justify-center cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            );
          })}
        </ul>
      </Collapsible>
    </div>
  );
}

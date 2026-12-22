"use client";

import React, { useEffect, useState } from "react";
import { Gauge, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client-fetch";
import type { CounterList } from "@/lib/types";
import type { NumberCandidate } from "@/lib/web-number";

interface PageNumbers {
  url: string;
  title: string;
  numbers: NumberCandidate[];
}

const MAX_SHOWN = 40;

const inputClass = "min-w-0 flex-1 rounded-xl border px-3.5 py-2 text-sm outline-none";
const inputStyle = { backgroundColor: "var(--bg-page)", borderColor: "var(--border-color)", color: "var(--text-primary)" };
const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-50 cursor-pointer";
const jsonRequest = (method: string, body: object): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Adds header counters in three steps: paste a link, pick one of its numbers, name it. */
export function CounterSources({ onChange }: { onChange: () => void }) {
  const [list, setList] = useState<CounterList>({ counters: [], removed: [] });
  const [url, setUrl] = useState("");
  const [page, setPage] = useState<PageNumbers | null>(null);
  const [picked, setPicked] = useState<NumberCandidate | null>(null);
  const [filter, setFilter] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<CounterList>("/api/counters/custom").then((res) => {
      if (res.ok) setList(res.data);
      else setError(`No se pudieron cargar los contadores. ${res.error}`);
    });
  }, []);

  function reset() {
    setPage(null);
    setPicked(null);
    setFilter("");
    setLabel("");
  }

  const query = filter.trim().toLowerCase();
  const matches = (page?.numbers ?? []).filter((n) =>
    `${n.shownBefore}${n.text}${n.shownAfter}`.toLowerCase().includes(query)
  );

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(null);
    reset();
    const res = await apiFetch<PageNumbers>("/api/counters/custom", jsonRequest("POST", { url }));
    setBusy(false);
    if (res.ok) setPage(res.data);
    else setError(res.error);
  }

  async function save(init: RequestInit): Promise<boolean> {
    setBusy(true);
    setError(null);
    const res = await apiFetch<CounterList>("/api/counters", init);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    setList(res.data);
    onChange();
    return true;
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!page || !picked || !label.trim() || busy) return;
    const { before, after, index } = picked;
    if (await save(jsonRequest("POST", { url: page.url, label, before, after, index }))) {
      reset();
      setUrl("");
    }
  }

  return (
    <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
        <Gauge className="w-3.5 h-3.5" /> Tus contadores ({list.counters.length})
      </h3>
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        Pega el enlace de una página y elige qué número quieres ver en la cabecera.
      </p>

      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          inputMode="url"
          autoCapitalize="none"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
          aria-label="Enlace de la página"
          className={inputClass}
          style={inputStyle}
        />
        <button type="submit" disabled={busy || !url.trim()} className={buttonClass} style={{ backgroundColor: "var(--accent)" }}>
          {busy && !page ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Buscar números
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl px-3.5 py-2.5 text-sm border border-red-500 text-red-600">
          {error}
        </div>
      )}

      {page && (
        <form onSubmit={handleAdd} className="space-y-2 rounded-xl border p-3" style={{ borderColor: "var(--border-color)" }}>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold wrap-anywhere" style={{ color: "var(--text-secondary)" }}>
              Números en «{page.title}»
            </legend>
            {page.numbers.length > 10 && (
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filtra: escribe el número o el texto que tiene al lado"
                aria-label="Filtrar números"
                className={`${inputClass} mb-2 w-full`}
                style={inputStyle}
              />
            )}
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {matches.slice(0, MAX_SHOWN).map((n) => (
                <label
                  key={`${n.before}|${n.after}|${n.index}`}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs"
                  style={{ backgroundColor: picked === n ? "var(--accent-soft)" : "transparent", color: "var(--text-muted)" }}
                >
                  <input type="radio" name="counter-number" checked={picked === n} onChange={() => setPicked(n)} />
                  <span className="min-w-0 wrap-anywhere">
                    {n.shownBefore}
                    <strong className="text-sm" style={{ color: "var(--text-primary)" }}>
                      {n.text}
                    </strong>
                    {n.shownAfter}
                  </span>
                </label>
              ))}
            </div>
            {matches.length > MAX_SHOWN && (
              <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                Hay {matches.length - MAX_SHOWN} más. Usa el filtro para encontrarlos.
              </p>
            )}
            {matches.length === 0 && (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Ningún número coincide.
              </p>
            )}
          </fieldset>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={label}
              maxLength={24}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nombre en la cabecera"
              aria-label="Nombre del contador"
              className={inputClass}
              style={inputStyle}
            />
            <button type="submit" disabled={busy || !picked || !label.trim()} className={buttonClass} style={{ backgroundColor: "var(--accent)" }}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Añadir
            </button>
          </div>
        </form>
      )}

      {list.counters.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {list.counters.map((c) => (
            <li
              key={c.id}
              className="flex min-w-0 items-center gap-2 rounded-xl border p-2 pl-3 text-xs"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
            >
              <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 hover:underline">
                <span className="block truncate font-medium">{c.label}</span>
                <span className="block truncate text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {new URL(c.url).hostname}
                </span>
              </a>
              <button
                type="button"
                disabled={busy}
                aria-label={`Quitar contador ${c.label}`}
                onClick={() => save(jsonRequest("DELETE", { id: c.id }))}
                className="inline-flex size-11 shrink-0 items-center justify-center cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {list.removed.map((c) => (
        <button
          key={c.id}
          type="button"
          disabled={busy}
          onClick={() => save(jsonRequest("PATCH", { id: c.id }))}
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium hover:underline disabled:opacity-50 cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        >
          <Plus className="w-3.5 h-3.5" /> Volver a añadir {c.label}
        </button>
      ))}
    </div>
  );
}

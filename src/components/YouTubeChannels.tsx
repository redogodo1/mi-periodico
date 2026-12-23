"use client";

import React, { useEffect, useState } from "react";
import { Loader2, MonitorPlay, Plus, Trash2 } from "lucide-react";
import { Collapsible } from "./Collapsible";
import { apiFetch } from "@/lib/client-fetch";
import type { YouTubeChannel } from "@/lib/types";

interface ChannelsResponse {
  channels?: YouTubeChannel[];
}

function Avatar({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: "var(--bg-page)" }}>
        <MonitorPlay className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-9 shrink-0 rounded-full object-cover" />
  );
}

export function YouTubeChannels() {
  const [channels, setChannels] = useState<YouTubeChannel[]>([]);
  const [input, setInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ChannelsResponse>("/api/youtube-channels").then((res) => {
      if (!res.ok) setError(`No se pudieron cargar los canales. ${res.error}`);
      else if (res.data.channels) setChannels(res.data.channels);
    });
  }, []);

  async function send(method: "POST" | "PATCH" | "DELETE", body: object) {
    setError(null);
    const res = await apiFetch<ChannelsResponse>("/api/youtube-channels", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) setError(res.error);
    else if (res.data.channels) setChannels(res.data.channels);
    return res.ok;
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || adding) return;
    setAdding(true);
    try {
      if (await send("POST", { input })) setInput("");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
        <MonitorPlay className="w-3.5 h-3.5" /> Canales de YouTube ({channels.length})
      </h3>
      <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="@canal o https://youtube.com/@canal"
          aria-label="Canal de YouTube"
          className="flex-1 rounded-xl border px-3.5 py-2 text-sm"
          style={{ backgroundColor: "var(--bg-page)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}
        />
        <button
          type="submit"
          disabled={adding || !input.trim()}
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
          {channels.map((c) => {
            const active = c.status === "active";
            return (
              <li
                key={c.channelId}
                className="flex min-w-0 items-center gap-2 rounded-xl border p-2 text-xs"
                style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
              >
                <Avatar url={c.avatarUrl} />
                <a
                  href={`https://www.youtube.com/channel/${c.channelId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 font-medium wrap-anywhere hover:underline"
                  style={{ opacity: active ? 1 : 0.55 }}
                >
                  {c.name}
                </a>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={`Seguir ${c.name}`}
                  title={active ? "Activo" : "Silenciado"}
                  onClick={() => send("PATCH", { channelId: c.channelId, status: active ? "muted" : "active" })}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center cursor-pointer"
                >
                  <span
                    className="flex h-5 w-9 items-center rounded-full p-0.5 transition-colors"
                    style={{ backgroundColor: active ? "var(--accent)" : "var(--border-color)", justifyContent: active ? "flex-end" : "flex-start" }}
                  >
                    <span className="size-4 rounded-full bg-white shadow" />
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Quitar canal ${c.name}`}
                  onClick={() => send("DELETE", { channelId: c.channelId })}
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

"use client";

import React, { useEffect, useState } from "react";
import { Lock, Newspaper } from "lucide-react";

export function PinGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setTimeout(() => setLockedUntil(0), Math.max(lockedUntil - Date.now(), 0));
    return () => clearTimeout(timer);
  }, [lockedUntil]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          retryAfterSeconds?: number;
        };
        if (res.status === 429) {
          const seconds = body.retryAfterSeconds ?? (Number(res.headers.get("Retry-After")) || 60);
          setLockedUntil(Date.now() + seconds * 1000);
          setError(`Demasiados intentos. Vuelve a probar en ${Math.ceil(seconds / 60)} min.`);
        } else if (res.status === 503) {
          setError(
            body.error ?? "El servidor no está configurado (APP_PIN o SESSION_SECRET). Revisa Vercel."
          );
        } else {
          setError("Frase incorrecta. Inténtalo de nuevo.");
        }
        return;
      }
      onUnlocked();
    } catch {
      setError("No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border p-6 shadow-xl space-y-5 text-center"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
      >
        <div
          className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
        >
          <Newspaper className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl font-bold">El Diario Personal</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Introduce tu frase de acceso para abrir tu edición.
          </p>
        </div>
        <div className="relative">
          <Lock
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            aria-label="Frase de acceso"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Frase de acceso"
            className="w-full rounded-xl border pl-10 pr-4 py-3 text-sm"
            style={{
              backgroundColor: "var(--bg-page)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
            autoFocus
          />
        </div>
        {error && <p role="alert" className="text-xs text-[var(--danger)] font-medium">{error}</p>}
        <button
          type="submit"
          disabled={loading || !pin.trim() || lockedUntil > 0}
          className="w-full rounded-xl py-3 text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: "var(--accent)" }}
        >
          {loading ? "Comprobando..." : "Entrar al periódico"}
        </button>
      </form>
    </div>
  );
}

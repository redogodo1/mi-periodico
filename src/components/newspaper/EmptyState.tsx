import { Loader2, RefreshCw, Sparkles } from "lucide-react";

interface EmptyStateProps {
  articlesCount: number;
  savedOnly: boolean;
  generating: boolean;
  onGenerate: () => void;
}

export function EmptyState({ articlesCount, savedOnly, generating, onGenerate }: EmptyStateProps) {
  const firstEdition = articlesCount === 0 && !savedOnly;
  const title = savedOnly
    ? "No hay noticias guardadas aquí"
    : firstEdition
    ? "Tu redacción está lista para su primera edición"
    : "No hay artículos en esta sección para esta edición";
  const hint = savedOnly
    ? "Pulsa el marcapáginas de una noticia para guardarla, o quita el filtro «Guardadas»."
    : firstEdition
    ? "Pulsa el botón para que la IA busque noticias de hoy en tus temas, revise tus repositorios y verifique los enlaces."
    : "Prueba otra sección o cambia a Portada para ver todas las noticias.";

  return (
    <div
      className="rounded-2xl border p-8 sm:p-12 text-center space-y-4"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-color)",
      }}
    >
      <Sparkles className="w-10 h-10 mx-auto" style={{ color: "var(--accent)" }} />
      <h2 className="font-editorial text-2xl font-bold">
        {title}
      </h2>
      <p className="max-w-md mx-auto text-sm" style={{ color: "var(--text-secondary)" }}>
        {hint}
      </p>
      {firstEdition && (
        <button
          onClick={onGenerate}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-[var(--on-accent)] transition disabled:opacity-60 cursor-pointer"
          style={{ backgroundColor: "var(--accent)" }}
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generando primera edición (1-2 min)...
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
  );
}

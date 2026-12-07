import type { LucideIcon } from "lucide-react";

interface MarkButtonProps {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onToggle: () => void;
}

export function MarkButton({ icon: Icon, label, active, onToggle }: MarkButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="p-1 -m-1 rounded-full transition hover:scale-110"
      style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}
    >
      <Icon className="w-4 h-4" fill={active ? "currentColor" : "none"} />
    </button>
  );
}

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
      className="inline-flex size-6 -m-1 items-center justify-center rounded-full transition cursor-pointer motion-safe:hover:scale-110 any-pointer-coarse:size-11 any-pointer-coarse:-my-2.5 any-pointer-coarse:-mx-1"
      style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}
    >
      <Icon className="w-4 h-4" fill={active ? "currentColor" : "none"} />
    </button>
  );
}

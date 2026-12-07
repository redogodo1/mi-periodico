import { X } from "lucide-react";

export function DeleteButton({
  label,
  className,
  onClick,
}: {
  label: string;
  className: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`absolute rounded-full p-0.5 cursor-pointer inline-flex items-center justify-center transition-opacity pointer-fine:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 any-pointer-coarse:opacity-100 any-pointer-coarse:size-11 ${className}`}
      style={{ color: "var(--text-muted)" }}
    >
      <X className="w-3.5 h-3.5" />
    </button>
  );
}

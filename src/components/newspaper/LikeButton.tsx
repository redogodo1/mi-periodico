import { Heart } from "lucide-react";

export function LikeButton({ liked, onToggle }: { liked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label="Me gusta"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="p-1 -m-1 rounded-full transition hover:scale-110"
      style={{ color: liked ? "var(--accent)" : "var(--text-muted)" }}
    >
      <Heart className="w-4 h-4" fill={liked ? "currentColor" : "none"} />
    </button>
  );
}

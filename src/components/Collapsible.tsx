"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { scrollBehavior } from "@/lib/motion";

/** Content up to this height shows whole. A longer one is cut lower down, so expanding always reveals something. */
const MAX_WHOLE_HEIGHT = 340;
const COLLAPSED_HEIGHT = 240;

/** Cuts long content with a fade and a button to show it all. Short content is left alone. */
export function Collapsible({ children }: { children: ReactNode }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [isLong, setIsLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Only a click animates the height: content that loads or changes just takes its place
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const content = contentRef.current!;
    const observer = new ResizeObserver(() => setIsLong(content.offsetHeight > MAX_WHOLE_HEIGHT));
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const collapsed = isLong && !expanded;

  function handleToggle() {
    setAnimated(true);
    setExpanded(!expanded);
    const wrapper = wrapperRef.current!;
    // The button is at the end, so collapsing would leave the reader far below what they were looking at
    if (expanded) wrapper.scrollIntoView({ block: "start", behavior: scrollBehavior() });
  }

  function handleFocus(e: React.FocusEvent) {
    // Tab can reach what the fade hides
    const hidden = e.target.getBoundingClientRect().bottom > e.currentTarget.getBoundingClientRect().bottom;
    if (collapsed && hidden) setExpanded(true);
  }

  return (
    <div ref={wrapperRef} className="scroll-mt-16">
      <div
        onFocus={handleFocus}
        className={`${animated ? "collapsible-animated" : ""} ${collapsed ? "collapsible-fade" : ""}`}
        style={{ height: collapsed ? COLLAPSED_HEIGHT : "auto", overflow: isLong ? "clip" : undefined }}
      >
        <div ref={contentRef}>{children}</div>
      </div>
      {isLong && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={handleToggle}
          className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
          style={{ color: "var(--accent-text)" }}
        >
          {expanded ? "Mostrar menos" : "Mostrar todo"}
          <ChevronDown className={`w-4 h-4 motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}
    </div>
  );
}

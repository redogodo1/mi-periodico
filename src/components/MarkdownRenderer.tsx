"use client";

import React from "react";
import type { InlineImage } from "@/lib/types";

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Handle **bold**, *italic*, and `code` cleanly without unsafe HTML injection
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold" style={{ color: "var(--text-primary)" }}>
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded px-1.5 py-0.5 text-[0.88em] font-mono"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*")) {
      return (
        <em key={i} className="italic">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export function ArticleBodyWithImages({
  markdown,
  inlineImages,
}: {
  markdown: string;
  inlineImages: InlineImage[];
}) {
  const safeMarkdown = typeof markdown === "string" ? markdown : String(markdown ?? "");
  const blocks = safeMarkdown
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  // Compute balanced positions for 1-3 inline images across the body
  const imageSlots = new Map<number, InlineImage>();
  if (inlineImages.length > 0 && blocks.length >= 2) {
    inlineImages.forEach((img, idx) => {
      const ratio = (idx + 1) / (inlineImages.length + 1);
      let targetIdx = Math.max(1, Math.min(blocks.length - 1, Math.floor(blocks.length * ratio)));
      while (imageSlots.has(targetIdx) && targetIdx < blocks.length - 1) {
        targetIdx += 1;
      }
      imageSlots.set(targetIdx, img);
    });
  }

  return (
    <div className="space-y-4 text-[16px] sm:text-[17px] leading-[1.75]" style={{ color: "var(--text-primary)" }}>
      {blocks.map((block, index) => {
        const inlineImg = imageSlots.get(index);
        let element: React.ReactNode;

        if (block.startsWith("## ") || block.startsWith("### ")) {
          const level = block.startsWith("### ") ? 3 : 2;
          const headingText = block.replace(/^#{2,3}\s+/, "");
          element = (
            <h3
              key={`b-${index}`}
              className={`font-editorial font-bold tracking-tight pt-3 ${
                level === 2 ? "text-xl sm:text-2xl" : "text-lg sm:text-xl"
              }`}
              style={{ color: "var(--text-primary)" }}
            >
              {renderInlineFormatting(headingText)}
            </h3>
          );
        } else if (block.startsWith("- ") || block.startsWith("* ")) {
          const items = block
            .split("\n")
            .map((line) => line.replace(/^[-*]\s+/, "").trim())
            .filter(Boolean);
          element = (
            <ul key={`b-${index}`} className="list-disc pl-5 space-y-1.5" style={{ color: "var(--text-secondary)" }}>
              {items.map((item, j) => (
                <li key={j}>{renderInlineFormatting(item)}</li>
              ))}
            </ul>
          );
        } else if (block.startsWith("> ")) {
          element = (
            <blockquote
              key={`b-${index}`}
              className="border-l-4 pl-4 py-1 italic rounded-r"
              style={{
                borderColor: "var(--accent)",
                backgroundColor: "var(--bg-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {renderInlineFormatting(block.replace(/^>\s?/gm, ""))}
            </blockquote>
          );
        } else {
          element = (
            <p key={`b-${index}`} style={{ color: "var(--text-primary)" }}>
              {renderInlineFormatting(block)}
            </p>
          );
        }

        return (
          <React.Fragment key={`wrap-${index}`}>
            {element}
            {inlineImg && (
              <figure
                className="my-5 overflow-hidden rounded-xl border"
                style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}
              >
                <img
                  src={inlineImg.url}
                  alt={inlineImg.caption}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full max-h-[380px] object-cover"
                  onError={(e) => {
                    (e.currentTarget.parentElement as HTMLElement | null)?.classList.add("hidden");
                  }}
                />
                {inlineImg.caption && (
                  <figcaption
                    className="px-3 py-2 text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {inlineImg.caption}
                  </figcaption>
                )}
              </figure>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

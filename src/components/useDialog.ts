import type React from "react";
import { useEffect, useRef } from "react";

// open dialogs, oldest first; only the last one reacts to the keyboard
const openDialogs: object[] = [];
let pageOverflow = "";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessibility behaviour shared by every overlay: closes on Escape, traps Tab
 * inside the dialog, locks body scroll and returns focus to the opener on close.
 * Attach the returned ref to the element that has role="dialog".
 */
export function useDialog<T extends HTMLElement>(active: boolean, onClose: () => void) {
  const ref = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!active) return;
    const opener = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    const focusables = () =>
      dialog ? Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

    (focusables()[0] ?? dialog)?.focus();

    const self = {};
    if (openDialogs.length === 0) pageOverflow = document.body.style.overflow;
    openDialogs.push(self);

    const onKey = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== self) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialog) return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || !dialog.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !dialog.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      openDialogs.splice(openDialogs.indexOf(self), 1);
      // Dialogs can unmount in any order, so only the last one restores the page.
      if (openDialogs.length === 0) document.body.style.overflow = pageOverflow;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [active]);

  return ref;
}

let pressedOn: EventTarget | null = null;

/**
 * Props for a dialog's backdrop. A click closes it only if the press started there too, so
 * selecting text and releasing outside the dialog doesn't throw away what was typed.
 */
export function backdropProps(onClose: () => void) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      pressedOn = e.target;
    },
    onClick: (e: React.MouseEvent) => {
      if (e.target === e.currentTarget && pressedOn === e.currentTarget) onClose();
    },
  };
}

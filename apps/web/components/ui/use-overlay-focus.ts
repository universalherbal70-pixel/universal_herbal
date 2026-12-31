"use client";

import { useEffect, useEffectEvent, useRef } from "react";

const panels: HTMLElement[] = [];
let previousOverflow = "";

// Native <dialog> handles these behaviors itself. Only use this for custom overlays.
export function useOverlayFocus<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  const dismiss = useEffectEvent(close);
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const trigger = document.activeElement;
    if (!panels.length) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    panels.push(panel);
    const controls = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'button, a[href], input, textarea, select, [tabindex], [contenteditable="true"]'
    )).filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
    if (!panel.contains(trigger)) (controls()[0] ?? panel).focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      if (panels.at(-1) !== panel || event.defaultPrevented || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest("dialog:modal") && !panel?.contains(event.target)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
      if (event.key !== "Tab") return;
      const items = controls();
      const active = document.activeElement;
      if (items.length && panel?.contains(active) && active !== panel &&
          active !== (event.shiftKey ? items[0] : items.at(-1))) return;
      event.preventDefault();
      ((event.shiftKey ? items.at(-1) : items[0]) ?? panel)?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const top = panels.at(-1) === panel;
      panels.splice(panels.indexOf(panel), 1);
      if (!panels.length) document.body.style.overflow = previousOverflow;
      if (top && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  return ref;
}

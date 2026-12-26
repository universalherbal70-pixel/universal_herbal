"use client";

import { useEffect, useRef, type RefObject } from "react";

// Native popovers live in the top layer with fixed positioning, so they stay put
// while the page scrolls. Re-run the caller's positioning on scroll/resize so the
// panel follows its trigger instead of appearing stuck on screen.
export function usePopoverScroll(
  panel: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLElement | null>,
  position: (panel: HTMLElement) => void,
) {
  const positionRef = useRef(position);
  useEffect(() => { positionRef.current = position; }, [position]);

  useEffect(() => {
    function update(event?: Event) {
      const node = panel.current;
      if (!node?.matches(":popover-open")) return;
      if (event && event.target instanceof Node && node.contains(event.target)) return;
      const box = trigger.current?.getBoundingClientRect();
      if (box && (box.bottom < 0 || box.top > window.innerHeight)) {
        node.hidePopover();
        return;
      }
      positionRef.current(node);
    }
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [panel, trigger]);
}

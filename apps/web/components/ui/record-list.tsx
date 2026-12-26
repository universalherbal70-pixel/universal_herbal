"use client";

import { useLayoutEffect, useRef, type ReactElement } from "react";

export function RecordList({ label, children, className = "" }: {
  label: string;
  children: ReactElement[];
  className?: string;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const scrollable = children.length > 2;
  const firstKey = children[0]?.key;
  const secondKey = children[1]?.key;

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    list.scrollTop = 0;
    if (!scrollable) return;
    const [first, second] = Array.from(list.children);
    // Measure actual rows so long names and responsive layouts still fit two records.
    const resize = () => {
      const height = second.getBoundingClientRect().bottom - first.getBoundingClientRect().top;
      if (height > 0) list.style.maxHeight = Math.ceil(height) + "px";
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(first);
    observer.observe(second);
    return () => {
      observer.disconnect();
      list.style.removeProperty("max-height");
    };
  }, [scrollable, firstKey, secondKey]);

  return <ul ref={ref} aria-label={label} tabIndex={scrollable ? 0 : undefined}
    className={className + (scrollable ? " scroll-thin overflow-y-auto overflow-x-hidden pr-2 focus-visible:outline-emerald" : "")}>
    {children}
  </ul>;
}

"use client";

import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import type { OptionGroup, WorkspaceOptions } from "@herbal/types";
import { getWorkspaceOptions } from "@/lib/api";

const OptionsContext = createContext<WorkspaceOptions | null>(null);

export function OptionsProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<WorkspaceOptions>();

  useEffect(() => {
    const controller = new AbortController();
    let retry: number | undefined;
    async function load(attempt = 0) {
      try {
        const data = await getWorkspaceOptions(controller.signal);
        if (!controller.signal.aborted && Object.keys(data).length) {
          setOptions(data);
          return;
        }
      } catch {
        // Keep the page usable while the API recovers.
      }
      if (!controller.signal.aborted && attempt < 3) {
        retry = window.setTimeout(() => void load(attempt + 1), 1000 * 2 ** attempt);
      }
    }
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(retry);
    };
  }, []);

  return (
    <OptionsContext.Provider value={options ?? null}>
      {children}
    </OptionsContext.Provider>
  );
}

// Mount the native select with its options so React can apply defaultValue.
export function ApiSelect(props: ComponentProps<"select">) {
  const options = useContext(OptionsContext);
  if (!options) return (
    <select id={props.id} aria-label={props["aria-label"] ?? "Waiting for options"} aria-labelledby={props["aria-labelledby"]} className={props.className} aria-busy="true" required defaultValue="" key="loading">
      <option value="" disabled>Waiting for options...</option>
    </select>
  );
  return <select {...props} />;
}

export function useOptions(group: OptionGroup) {
  const options = useContext(OptionsContext);
  return options?.[group] ?? [];
}

export function ApiOptions({ group, current, labels, className, exclude }: {
  group: OptionGroup;
  exclude?: string;
  current?: string | null;
  labels?: Record<string, string>;
  className?: string;
}) {
  const options = useOptions(group);
  return <>
    {current && !options.some(item => item.value === current) && <option value={current}>{current}</option>}
    {options.filter(item => item.value !== exclude).map(({ value, label }) =>
      <option key={value} value={value} className={className}>{labels?.[value] ?? label}</option>)}
  </>;
}

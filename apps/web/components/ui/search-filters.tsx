import { Search } from "lucide-react";
import type { ReactNode } from "react";

export function SearchFilters({ search, onSearch, placeholder, label, maxLength, children }: {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  label: string;
  maxLength?: number;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative w-full sm:max-w-[300px]">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          aria-label={label}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          className="input pl-9 text-[12.5px]"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

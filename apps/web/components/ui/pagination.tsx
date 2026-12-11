"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const pageSize = 20;

export function usePagination<T>(items: T[], scope = "") {
  const [position, setPosition] = useState({ scope, page: 1 });
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = position.scope === scope ? Math.min(position.page, pageCount) : 1;
  if (position.scope !== scope || position.page !== page) {
    setPosition({ scope, page });
  }

  const offset = (page - 1) * pageSize;
  const end = Math.min(offset + pageSize, total);
  return {
    items: items.slice(offset, end),
    start: total ? offset + 1 : 0,
    end,
    total,
    pageSize,
    page,
    pageCount,
    onPageChange: (next: number) => setPosition({ scope, page: next }),
  };
}

type PaginationProps = {
  summary?: ReactNode;
  label: string;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  start: number;
  end: number;
  total: number;
};

export function Pagination({ label, page, pageCount, onPageChange, start, end, total, summary }: PaginationProps) {
  if (pageCount < 2 && !summary) return null;

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t border-line px-4 py-3 text-xs text-muted">
      {summary ? (
        <span aria-live="polite" className="mr-auto tabular">{summary}</span>
      ) : (
        <span aria-live="polite" className="tabular">{start}&ndash;{end} of {total}</span>
      )}
      {pageCount > 1 && <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous page" className="btn-secondary px-2 py-1.5" disabled={page === 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <span className="tabular">Page {page} of {pageCount}</span>
        <button type="button" aria-label="Next page" className="btn-secondary px-2 py-1.5" disabled={page === pageCount} onClick={() => onPageChange(page + 1)}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>}
    </nav>
  );
}

import type { Paginated } from "@herbal/types";

export interface PageQuery {
  search?: string;
  page?: string | number;
  pageSize?: string | number;
  sort?: string;
  direction?: "asc" | "desc";
}

export const pageParams = (query: PageQuery) => {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

export const paginate = <T>(
  data: T[],
  total: number,
  page: number,
  pageSize: number,
): Paginated<T> => ({ data, total, page, pageSize });

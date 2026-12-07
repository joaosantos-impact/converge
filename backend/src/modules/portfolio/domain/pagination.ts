export interface Pagination {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

/** One page; a page past the end is clamped to the last one. */
export function paginate<T>(items: T[], page: number, perPage: number): { items: T[]; pagination: Pagination } {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * perPage;
  return { items: items.slice(offset, offset + perPage), pagination: { page: safePage, perPage, total, totalPages } };
}

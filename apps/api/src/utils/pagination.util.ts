export interface PaginationOptions {
  /** Limit applied when the client does not send one. */
  defaultLimit?: number;
  /** Hard upper bound for `limit`. */
  maxLimit?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

/**
 * Normalizes `page`/`limit` query params (usually strings) into safe values.
 * page >= 1 and 1 <= limit <= maxLimit.
 */
export function parsePagination(
  page?: unknown,
  limit?: unknown,
  options: PaginationOptions = {},
): Pagination {
  const { defaultLimit = 20, maxLimit = 100 } = options;
  const safePage = Math.max(1, Math.floor(Number(page)) || 1);
  const safeLimit = Math.min(
    maxLimit,
    Math.max(1, Math.floor(Number(limit)) || defaultLimit),
  );
  return {
    page: safePage,
    limit: safeLimit,
    skip: (safePage - 1) * safeLimit,
    take: safeLimit,
  };
}

import type {
  ContentFilter,
  ContentType,
  PublicationStatus,
  Visibility,
} from "../../graphql/types";
import { CONTENT_TYPES, STATUSES, VISIBILITIES } from "./labels";

/**
 * Filters live in the URL (?q=&type=&status=&visibility=): shareable, survive reloads and
 * back/forward, and are naturally per-workspace because the workspace is in the path.
 */
export interface ListFilters {
  search: string;
  type: ContentType | null;
  status: PublicationStatus | null;
  visibility: Visibility | null;
}

function pick<T extends string>(
  value: string | null,
  allowed: readonly T[],
): T | null {
  return value && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

export function parseFilters(params: URLSearchParams): ListFilters {
  return {
    search: params.get("q") ?? "",
    type: pick(params.get("type"), CONTENT_TYPES),
    status: pick(params.get("status"), STATUSES),
    visibility: pick(params.get("visibility"), VISIBILITIES),
  };
}

export function filtersToParams(filters: ListFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set("q", filters.search.trim());
  if (filters.type) params.set("type", filters.type);
  if (filters.status) params.set("status", filters.status);
  if (filters.visibility) params.set("visibility", filters.visibility);
  return params;
}

/** Normalised GraphQL variables — equal filters produce identical cache keys. */
export function toGraphQLFilter(filters: ListFilters): ContentFilter {
  const filter: ContentFilter = {};
  if (filters.search.trim()) filter.search = filters.search.trim();
  if (filters.type) filter.type = filters.type;
  if (filters.status) filter.status = filters.status;
  if (filters.visibility) filter.visibility = filters.visibility;
  return filter;
}

export function hasActiveFilters(filters: ListFilters): boolean {
  return !!(
    filters.search.trim() ||
    filters.type ||
    filters.status ||
    filters.visibility
  );
}

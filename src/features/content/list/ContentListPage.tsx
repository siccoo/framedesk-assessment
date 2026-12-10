import { useQuery } from "@apollo/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Banner } from "../../../components/Banner";
import { Button } from "../../../components/Button";
import { ErrorState, StateView } from "../../../components/StateView";
import {
  WORKSPACE_CONTENT_QUERY,
  type WorkspaceContentData,
} from "../../../graphql/operations";
import { classifyError, hasErrorCode } from "../../../lib/errors";
import { useDebouncedValue } from "../../../lib/hooks";
import { useCurrentWorkspace } from "../../workspaces/WorkspaceContext";
import {
  filtersToParams,
  hasActiveFilters,
  parseFilters,
  toGraphQLFilter,
  type ListFilters,
} from "../filters";
import { ContentFilters } from "./ContentFilters";
import { ContentTable, ContentTableSkeleton } from "./ContentTable";
import styles from "./ContentList.module.css";

export function ContentListPage() {
  const workspace = useCurrentWorkspace();
  const workspaceId = workspace.id;
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);

  /* --- search: local draft (instant typing) → debounced → URL (source of truth) --- */
  const [searchDraft, setSearchDraft] = useState(filters.search);
  const debouncedSearch = useDebouncedValue(searchDraft, 250);

  const urlSearch = useRef(filters.search);
  urlSearch.current = filters.search;

  // Runs only when the debounced value changes (not on URL changes), so back/forward
  // navigation can't be overwritten by a stale draft.
  useEffect(() => {
    if (debouncedSearch.trim() === urlSearch.current.trim()) return;
    setSearchParams(
      (prev) =>
        filtersToParams({ ...parseFilters(prev), search: debouncedSearch }),
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  // External URL changes (back/forward, clear) flow back into the input.
  useEffect(() => {
    setSearchDraft((draft) =>
      draft.trim() === filters.search ? draft : filters.search,
    );
  }, [filters.search]);

  const updateFilters = useCallback(
    (patch: Partial<ListFilters>) =>
      setSearchParams((prev) =>
        filtersToParams({ ...parseFilters(prev), ...patch }),
      ),
    [setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchDraft("");
    setSearchParams(new URLSearchParams());
  }, [setSearchParams]);

  /* --- server state --- */
  const variables = useMemo(
    () => ({ workspaceId, filter: toGraphQLFilter(filters) }),
    [workspaceId, filters],
  );
  const { data, previousData, loading, error, refetch } = useQuery(
    WORKSPACE_CONTENT_QUERY,
    {
      variables,
      fetchPolicy: "cache-and-network",
      notifyOnNetworkStatusChange: true,
    },
  );

  // Only accept connections that belong to this workspace (defence in depth: the route is
  // also keyed by workspace, so a late response from another workspace can never land here).
  const forWorkspace = (d: WorkspaceContentData | undefined) =>
    d?.workspaceContent && d.workspaceContent.workspaceId === workspaceId
      ? d.workspaceContent
      : null;

  const current = forWorkspace(data);
  // While a new filter loads, keep showing the previous rows (dimmed) instead of a skeleton flash.
  const connection = current ?? (loading ? forWorkspace(previousData) : null);
  const showingPrevious = !current && !!connection;

  const partialThumbnails =
    !!current && hasErrorCode(error, "UPSTREAM_UNAVAILABLE");
  const refreshFailed = !!current && !!error?.networkError;
  const active = hasActiveFilters(filters);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{workspace.name}</p>
          <h1 className={styles.title}>Content library</h1>
        </div>
        {connection && (
          <p className={styles.count} role="status">
            {loading && (
              <span className="visually-hidden">Updating results. </span>
            )}
            {connection.totalCount}{" "}
            {connection.totalCount === 1 ? "item" : "items"}
            {active ? " match" : ""}
          </p>
        )}
      </header>

      <ContentFilters
        searchDraft={searchDraft}
        onSearchChange={setSearchDraft}
        filters={filters}
        onFilterChange={updateFilters}
        onClear={clearFilters}
        canClear={active || searchDraft.length > 0}
      />

      {partialThumbnails && (
        <Banner tone="warning" title="Some thumbnails couldn’t be loaded">
          The media service is degraded. Content details are up to date;
          affected items show a placeholder.
        </Banner>
      )}
      {refreshFailed && (
        <Banner
          tone="warning"
          title="Showing saved results"
          actions={
            <Button
              size="sm"
              icon="refresh"
              onClick={() => void refetch().catch(() => undefined)}
            >
              Retry
            </Button>
          }
        >
          We couldn’t refresh this list. What you see may be out of date.
        </Banner>
      )}

      <section aria-label="Content items" className={styles.results}>
        {connection ? (
          connection.items.length > 0 ? (
            <ContentTable items={connection.items} stale={showingPrevious} />
          ) : active ? (
            <StateView
              icon="search"
              title="No content matches these filters"
              description="Try a different search term or remove a filter."
              action={<Button onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            <StateView
              icon="inbox"
              title="No content yet"
              description="Uploaded media for this workspace will appear here."
            />
          )
        ) : error && !loading ? (
          <ErrorState
            title="Couldn’t load content"
            message={classifyError(error).message}
            onRetry={() => void refetch().catch(() => undefined)}
          />
        ) : (
          <>
            <span className="visually-hidden" role="status">
              Loading content…
            </span>
            <ContentTableSkeleton />
          </>
        )}
      </section>
    </div>
  );
}

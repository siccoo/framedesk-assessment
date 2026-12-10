import { useQuery } from "@apollo/client";
import { PERMISSIONS_QUERY } from "../../graphql/operations";
import type { Capabilities, Role } from "../../graphql/types";
import { useOnWindowFocus } from "../../lib/hooks";
import { useOptionalMockServer } from "../../mocks/MockServerContext";

/** How often permissions are revalidated in the background. */
export const PERMISSIONS_POLL_MS = 15_000;

export interface PermissionsState extends Capabilities {
  role: Role | null;
  /** False until the server has answered for *this* workspace. */
  resolved: boolean;
  /** Demo only: client-side guards are being ignored (Scenario Lab). */
  bypassed: boolean;
}

const DENY_ALL: Capabilities = {
  canViewContent: false,
  canEditMetadata: false,
  canPublish: false,
  canUnpublish: false,
};

const ALLOW_ALL: Capabilities = {
  canViewContent: true,
  canEditMetadata: true,
  canPublish: true,
  canUnpublish: true,
};

/**
 * Current user's capabilities in a workspace.
 *
 * These drive UX only (what to show/enable). They are NOT security: the server
 * re-checks every mutation and the UI handles FORBIDDEN as a normal outcome.
 *
 * Freshness: cache-and-network on mount, background polling, refetch on window focus,
 * and an explicit refresh whenever the server rejects an action (see useStatusAction).
 */
export function usePermissions(workspaceId: string): PermissionsState {
  const server = useOptionalMockServer();
  const { data, refetch } = useQuery(PERMISSIONS_QUERY, {
    variables: { workspaceId },
    fetchPolicy: "cache-and-network",
    nextFetchPolicy: "cache-first",
    pollInterval: PERMISSIONS_POLL_MS,
  });
  useOnWindowFocus(() => void refetch().catch(() => undefined));

  // Defence in depth: only trust a result that belongs to the workspace being viewed.
  const perms =
    data?.workspacePermissions.workspaceId === workspaceId
      ? data.workspacePermissions
      : null;
  const bypassed = !!server?.settings.bypassClientGuards;

  const capabilities: Capabilities = bypassed
    ? ALLOW_ALL
    : perms
      ? {
          canViewContent: perms.canViewContent,
          canEditMetadata: perms.canEditMetadata,
          canPublish: perms.canPublish,
          canUnpublish: perms.canUnpublish,
        }
      : DENY_ALL; // unknown ⇒ deny until the server answers

  return {
    ...capabilities,
    role: perms?.role ?? null,
    resolved: perms !== null,
    bypassed,
  };
}

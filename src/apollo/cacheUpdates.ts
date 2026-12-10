import type { ApolloCache, ApolloClient } from '@apollo/client';
import { PERMISSIONS_QUERY } from '../graphql/operations';
import type { WorkspacePermissions } from '../graphql/types';

/**
 * After a write, the mutated ContentItem is updated everywhere automatically through
 * normalisation. What normalisation can't fix is *list membership and order*: a published
 * item must leave a "Draft" filtered list, an edited title can change search results, and
 * updatedAt changes ordering.
 *
 * Rather than re-implementing the server's filter/sort logic on the client, we drop every
 * cached list for the affected workspace (and only that workspace). Active lists refetch;
 * inactive ones refetch next time they are shown.
 */
export function invalidateWorkspaceContentLists(cache: ApolloCache<unknown>, workspaceId: string) {
  cache.modify({
    id: 'ROOT_QUERY',
    fields: {
      workspaceContent(existing, { readField, DELETE }) {
        return readField<string>('workspaceId', existing) === workspaceId ? DELETE : existing;
      },
    },
  });
}

/** Forces a network read of permissions; every component using them re-renders from cache. */
export async function refreshPermissions(
  client: ApolloClient<unknown>,
  workspaceId: string,
): Promise<WorkspacePermissions | null> {
  try {
    const { data } = await client.query({
      query: PERMISSIONS_QUERY,
      variables: { workspaceId },
      fetchPolicy: 'network-only',
    });
    return data?.workspacePermissions ?? null;
  } catch {
    return null;
  }
}

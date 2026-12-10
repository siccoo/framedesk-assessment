import { ApolloClient, InMemoryCache, type ApolloLink, type NormalizedCacheObject } from '@apollo/client';

/**
 * Cache design
 * - ContentItem is keyed by (workspaceId, id). IDs are unique today, but a composite key
 *   means two tenants can never collide in the normalised cache even if IDs are only
 *   unique per workspace on the backend.
 * - WorkspacePermissions is keyed by workspaceId, so each workspace's permissions are a
 *   separate entity and a refetch for one never overwrites another.
 * - ContentConnection is not normalised; it is stored under the root field keyed by its
 *   arguments (workspaceId + filter), i.e. every workspace/filter combo is isolated.
 *   Each connection carries workspaceId so invalidation can target one workspace.
 */
export function createCache() {
  return new InMemoryCache({
    typePolicies: {
      Workspace: { keyFields: ['id'] },
      WorkspacePermissions: { keyFields: ['workspaceId'] },
      ContentItem: { keyFields: ['workspaceId', 'id'] },
      ContentConnection: { keyFields: false },
      ProcessingInfo: { keyFields: false, merge: false },
    },
  });
}

export function createApolloClient(link: ApolloLink): ApolloClient<NormalizedCacheObject> {
  return new ApolloClient({
    link,
    cache: createCache(),
    defaultOptions: {
      // Queries keep partial data when some fields error (e.g. degraded thumbnails).
      watchQuery: { errorPolicy: 'all' },
      query: { errorPolicy: 'all' },
      // Mutations throw on any error so callers must handle failure explicitly.
      mutate: { errorPolicy: 'none' },
    },
  });
}

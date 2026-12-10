import {
  ApolloClient,
  InMemoryCache,
  type ApolloLink,
  type NormalizedCacheObject,
} from "@apollo/client";

export function createCache() {
  return new InMemoryCache({
    typePolicies: {
      Workspace: { keyFields: ["id"] },
      WorkspacePermissions: { keyFields: ["workspaceId"] },
      ContentItem: { keyFields: ["workspaceId", "id"] },
      ContentConnection: { keyFields: false },
      ProcessingInfo: { keyFields: false, merge: false },
    },
  });
}

export function createApolloClient(
  link: ApolloLink,
): ApolloClient<NormalizedCacheObject> {
  return new ApolloClient({
    link,
    cache: createCache(),
    defaultOptions: {
      // Queries keep partial data when some fields error (e.g. degraded thumbnails).
      watchQuery: { errorPolicy: "all" },
      query: { errorPolicy: "all" },
      // Mutations throw on any error so callers must handle failure explicitly.
      mutate: { errorPolicy: "none" },
    },
  });
}

import type { ApolloCache, ApolloClient } from "@apollo/client";
import { PERMISSIONS_QUERY } from "../graphql/operations";
import type { WorkspacePermissions } from "../graphql/types";

export function invalidateWorkspaceContentLists(
  cache: ApolloCache<unknown>,
  workspaceId: string,
) {
  cache.modify({
    id: "ROOT_QUERY",
    fields: {
      workspaceContent(existing, { readField, DELETE }) {
        return readField<string>("workspaceId", existing) === workspaceId
          ? DELETE
          : existing;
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
      fetchPolicy: "network-only",
    });
    return data?.workspacePermissions ?? null;
  } catch {
    return null;
  }
}

import { createContext, useContext } from "react";
import type { Workspace } from "../../graphql/types";

/**
 * The workspace currently in scope. Provided by WorkspaceLayout once the workspace ID from
 * the URL has been validated, so pages never deal with "which workspace am I in?".
 */
export const WorkspaceContext = createContext<Workspace | null>(null);

export function useCurrentWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace)
    throw new Error(
      "useCurrentWorkspace must be used inside a workspace route",
    );
  return workspace;
}

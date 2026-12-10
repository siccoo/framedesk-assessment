import { useEffect, useRef } from "react";
import { useToast } from "../../components/toast/ToastProvider";
import { capitalise } from "../../lib/format";
import { usePermissions } from "./usePermissions";

/** Tells the user when their role changes while the app is open (no reload needed). */
export function RoleChangeNotifier({
  workspaceId,
  workspaceName,
}: {
  workspaceId: string;
  workspaceName: string;
}) {
  const { role } = usePermissions(workspaceId);
  const toast = useToast();
  const previous = useRef(role);

  useEffect(() => {
    const before = previous.current;
    previous.current = role;
    if (before && role && before !== role) {
      toast({
        tone: "info",
        title: `Your role changed to ${capitalise(role)}`,
        description: `Available actions in ${workspaceName} have been updated.`,
      });
    }
  }, [role, toast, workspaceName]);

  return null;
}

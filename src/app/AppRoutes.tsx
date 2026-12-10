import { useQuery } from "@apollo/client";
import { Navigate, Route, Routes } from "react-router-dom";
import { ErrorState } from "../components/StateView";
import { ContentDetailPage } from "../features/content/detail/ContentDetailPage";
import { ContentListPage } from "../features/content/list/ContentListPage";
import { WorkspaceLayout } from "../features/workspaces/WorkspaceLayout";
import { WORKSPACES_QUERY } from "../graphql/operations";
import { classifyError } from "../lib/errors";

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/w/:workspaceId" element={<WorkspaceLayout />}>
        <Route index element={<ContentListPage />} />
        <Route path="content/:contentId" element={<ContentDetailPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function RootRedirect() {
  const { data, error, refetch } = useQuery(WORKSPACES_QUERY);
  const first = data?.workspaces[0];
  if (first) return <Navigate to={`/w/${first.id}`} replace />;
  if (error) {
    return (
      <ErrorState
        title="Couldn’t load your workspaces"
        message={classifyError(error).message}
        onRetry={() => void refetch().catch(() => undefined)}
      />
    );
  }
  return (
    <span className="visually-hidden" role="status">
      Loading…
    </span>
  );
}

import { useQuery } from "@apollo/client";
import { Fragment } from "react";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { ErrorState, StateView } from "../../components/StateView";
import { WORKSPACES_QUERY } from "../../graphql/operations";
import type { Workspace } from "../../graphql/types";
import { classifyError } from "../../lib/errors";
import { ROLE_LABEL } from "../content/labels";
import { RoleChangeNotifier } from "../permissions/RoleChangeNotifier";
import { usePermissions } from "../permissions/usePermissions";
import { WorkspaceContext } from "./WorkspaceContext";
import styles from "./WorkspaceLayout.module.css";

/**
 * Shell for every /w/:workspaceId route.
 *
 * Workspace isolation starts here: everything under the workspace is rendered inside a
 * Fragment keyed by workspace ID, so switching workspaces unmounts the old subtree — its
 * component state, pending UI and query subscriptions — instead of re-rendering it with
 * new props. A late response for the old workspace has no subscriber left to update.
 */
export function WorkspaceLayout() {
  const { workspaceId = "" } = useParams();
  const { data, loading, error, refetch } = useQuery(WORKSPACES_QUERY, {
    fetchPolicy: "cache-first",
  });
  const workspaces = data?.workspaces;
  const workspace = workspaces?.find((w) => w.id === workspaceId);

  return (
    <div className={styles.shell}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className={styles.sidebar}>
        <Link to="/" className={styles.brand} aria-label="FrameDesk home">
          <span className={styles.logo} aria-hidden>
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
            >
              <rect x="4" y="5.5" width="16" height="13" rx="2.5" />
            </svg>
          </span>
          FrameDesk
        </Link>

        <nav aria-label="Workspaces" className={styles.nav}>
          <p className={styles.navHeading} id="ws-heading">
            Workspaces
          </p>
          {workspaces ? (
            <ul aria-labelledby="ws-heading" className={styles.wsList}>
              {workspaces.map((ws) => (
                <li key={ws.id}>
                  <NavLink
                    to={`/w/${ws.id}`}
                    className={({ isActive }) =>
                      `${styles.wsLink} ${isActive ? styles.wsActive : ""}`
                    }
                  >
                    <WorkspaceAvatar workspace={ws} />
                    <span className={styles.wsText}>
                      <span className={styles.wsName}>{ws.name}</span>
                      <span className={styles.wsPlan}>{ws.plan}</span>
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.wsSkeleton} aria-hidden />
          )}
        </nav>

        {workspace && <RolePanel workspaceId={workspace.id} />}

        <div className={styles.user}>
          <span className={styles.userAvatar} aria-hidden>
            AM
          </span>
          <span>
            <span className={styles.userName}>Alex Morgan</span>
            <span className={styles.userEmail}>Demo account</span>
          </span>
        </div>
      </aside>

      <main id="main" className={styles.main} tabIndex={-1}>
        {workspace ? (
          <WorkspaceContext.Provider value={workspace}>
            <Fragment key={workspace.id}>
              {/* Inside the keyed subtree: a role is only "changed" within one workspace. */}
              <RoleChangeNotifier
                workspaceId={workspace.id}
                workspaceName={workspace.name}
              />
              <Outlet />
            </Fragment>
          </WorkspaceContext.Provider>
        ) : workspaces ? (
          <StateView
            icon="search"
            title="Workspace not found"
            description="You may not have access to this workspace, or the link is wrong."
          />
        ) : error && !loading ? (
          <ErrorState
            title="Couldn’t load your workspaces"
            message={classifyError(error).message}
            onRetry={() => void refetch().catch(() => undefined)}
          />
        ) : (
          <span className="visually-hidden" role="status">
            Loading workspace…
          </span>
        )}
      </main>
    </div>
  );
}

function WorkspaceAvatar({ workspace }: { workspace: Workspace }) {
  const initials = workspace.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const hue = [...workspace.id].reduce((h, c) => h + c.charCodeAt(0), 0) % 360;
  return (
    <span
      className={styles.wsAvatar}
      style={{ background: `hsl(${hue} 55% 46%)` }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

function RolePanel({ workspaceId }: { workspaceId: string }) {
  const { role } = usePermissions(workspaceId);
  return (
    <div className={styles.rolePanel}>
      <span className={styles.navHeading}>Your role</span>
      <span className={styles.roleValue} data-testid="current-role">
        {role ? ROLE_LABEL[role] : "…"}
      </span>
    </div>
  );
}

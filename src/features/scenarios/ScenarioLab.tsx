import { useApolloClient } from "@apollo/client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useMatch, useNavigate } from "react-router-dom";
import {
  invalidateWorkspaceContentLists,
  refreshPermissions,
} from "../../apollo/cacheUpdates";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import type { Role } from "../../graphql/types";
import { useMockServer } from "../../mocks/MockServerContext";
import { SCENARIO_CONTENT, WORKSPACE_IDS } from "../../mocks/seed";
import type { LogKind, MockServer } from "../../mocks/server";
import { ROLE_LABEL } from "../content/labels";
import {
  PendingActionStore,
  usePendingActionStore,
} from "../content/publishing/pendingActions";
import styles from "./ScenarioLab.module.css";

const NW = WORKSPACE_IDS.northwind;
const LM = WORKSPACE_IDS.lumen;
const ROLES: Role[] = ["OWNER", "EDITOR", "VIEWER"];

/**
 * Demo/QA control panel for the mock backend. It is deliberately separate from product
 * code: it only talks to the MockServer admin API and the Apollo cache, and can be
 * disabled with VITE_SCENARIO_LAB=false.
 */
export function ScenarioLab() {
  const server = useMockServer();
  const client = useApolloClient();
  const pendingStore = usePendingActionStore();
  const navigate = useNavigate();
  const match = useMatch("/w/:workspaceId/*");
  const workspaceId = match?.params.workspaceId ?? NW;
  const [open, setOpen] = useState(false);
  const [pushRoleChanges, setPushRoleChanges] = useState(true);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelId = useId();
  const s = server.settings;

  useEffect(() => {
    if (!open) return;
    headingRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  /* ---------------------------------------------------------------- helpers */

  const setRole = async (wsId: string, role: Role, push: boolean) => {
    server.setRole(wsId, role);
    if (push) await refreshPermissions(client, wsId); // simulates a server push (e.g. subscription)
  };

  /** Restores an item server-side and drops any client knowledge of it, so a preset is repeatable. */
  const resetItem = (wsId: string, id: string) => {
    server.restoreItem(id);
    pendingStore.set(PendingActionStore.key(wsId, id), null);
    client.cache.evict({
      id: client.cache.identify({
        __typename: "ContentItem",
        workspaceId: wsId,
        id,
      }),
    });
    invalidateWorkspaceContentLists(client.cache, wsId);
    client.cache.gc();
  };

  const refetchActive = () =>
    void client.refetchQueries({ include: "active" }).catch(() => undefined);

  const resetEverything = async () => {
    server.reset();
    pendingStore.clear();
    await client.resetStore().catch(() => undefined);
  };

  const presets: Preset[] = [
    {
      id: "A",
      title: "Workspace switch during a slow request",
      setup: () => {
        server.updateSettings({ slowWorkspaceId: NW });
        invalidateWorkspaceContentLists(client.cache, NW);
        navigate(`/w/${LM}`);
      },
      steps: [
        "Click “Northwind News” in the sidebar. Its content now takes 3 s to load.",
        "Before it finishes, click “Lumen Studios”.",
        "Only Lumen content appears. The server log shows the late Northwind response being discarded.",
      ],
    },
    {
      id: "B",
      title: "Permissions change while a page is open",
      setup: async () => {
        resetItem(NW, SCENARIO_CONTENT.publishable);
        await setRole(NW, "OWNER", true);
        navigate(`/w/${NW}/content/${SCENARIO_CONTENT.publishable}`);
      },
      steps: [
        "You are an Owner viewing a draft video.",
        "Click “Downgrade to Editor silently”. The server changes your role without notifying the app.",
        "Click Publish. The server rejects it; the app refreshes permissions, explains why and removes publishing actions. No reload.",
      ],
      extra: (
        <Button size="sm" onClick={() => void setRole(NW, "EDITOR", false)}>
          Downgrade to Editor silently
        </Button>
      ),
    },
    {
      id: "C",
      title: "Publish times out after the server commits",
      setup: async () => {
        resetItem(NW, SCENARIO_CONTENT.publishable);
        await setRole(NW, "OWNER", true);
        server.updateSettings({
          timeoutNextStatusMutation: true,
          offline: false,
        });
        navigate(`/w/${NW}/content/${SCENARIO_CONTENT.publishable}`);
      },
      steps: [
        "Click Publish.",
        "The server commits, but the response is lost (2.5 s timeout). The UI shows “Confirming…” and re-reads the item instead of guessing or retrying.",
        "It confirms the item is published. The log shows exactly one commit.",
        "Variant: turn on “Offline” right after clicking Publish to reach “Status unconfirmed”, then turn it off and click “Check status”.",
      ],
    },
    {
      id: "D",
      title: "Publishing a video that is still processing",
      setup: async () => {
        resetItem(NW, SCENARIO_CONTENT.processing);
        await setRole(NW, "OWNER", true);
        navigate(`/w/${NW}/content/${SCENARIO_CONTENT.processing}`);
      },
      steps: [
        "Publish is disabled with an explanation while the video processes.",
        "Optional: enable “Bypass client-side checks” and click Publish. The server rejects it (CONTENT_NOT_READY).",
        "Click “Finish processing”. The page picks it up via polling and Publish becomes available.",
      ],
      extra: (
        <Button
          size="sm"
          onClick={() => server.completeProcessing(SCENARIO_CONTENT.processing)}
        >
          Finish processing
        </Button>
      ),
    },
  ];

  const processingItems = server.state.content.filter(
    (c) => c.workspaceId === workspaceId && c.processing.state === "PROCESSING",
  );

  return (
    <>
      <button
        ref={triggerRef}
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="flask" size={16} />
        Scenario Lab
      </button>

      {open && (
        <aside
          id={panelId}
          className={styles.panel}
          aria-labelledby={`${panelId}-h`}
        >
          <header className={styles.panelHeader}>
            <div>
              <h2
                id={`${panelId}-h`}
                ref={headingRef}
                tabIndex={-1}
                className={styles.panelTitle}
              >
                Scenario Lab
              </h2>
              <p className={styles.panelSub}>
                Controls the mock backend. Not part of the product UI.
              </p>
            </div>
            <button
              className={styles.iconButton}
              aria-label="Close Scenario Lab"
              onClick={() => setOpen(false)}
            >
              <Icon name="close" size={16} />
            </button>
          </header>

          <div className={styles.panelBody}>
            <Section title="Guided scenarios">
              {presets.map((p) => (
                <details key={p.id} className={styles.preset}>
                  <summary>
                    <span className={styles.presetId}>{p.id}</span>
                    {p.title}
                  </summary>
                  <ol className={styles.steps}>
                    {p.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <div className={styles.presetActions}>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void p.setup()}
                    >
                      Set up scenario {p.id}
                    </Button>
                    {p.extra}
                  </div>
                </details>
              ))}
            </Section>

            <Section title={`Role in ${server.workspaceName(workspaceId)}`}>
              <div
                className={styles.segmented}
                role="radiogroup"
                aria-label="Role"
              >
                {ROLES.map((role) => (
                  <label
                    key={role}
                    className={
                      server.getRole(workspaceId) === role
                        ? styles.segActive
                        : ""
                    }
                  >
                    <input
                      type="radio"
                      name="lab-role"
                      checked={server.getRole(workspaceId) === role}
                      onChange={() =>
                        void setRole(workspaceId, role, pushRoleChanges)
                      }
                    />
                    {ROLE_LABEL[role]}
                  </label>
                ))}
              </div>
              <Toggle
                checked={pushRoleChanges}
                onChange={setPushRoleChanges}
                label="Notify the app immediately"
              >
                When off, only the server changes. The app finds out on its next
                permission check (every 15 s, on window focus) or when an action
                is rejected.
              </Toggle>
            </Section>

            <Section title="Network & faults">
              <label className={styles.selectRow}>
                Latency
                <select
                  value={s.baseLatencyMs}
                  onChange={(e) =>
                    server.updateSettings({
                      baseLatencyMs: Number(e.target.value),
                    })
                  }
                >
                  <option value={100}>Fast (100 ms)</option>
                  <option value={450}>Realistic (450 ms)</option>
                  <option value={1500}>Slow (1.5 s)</option>
                </select>
              </label>
              <Toggle
                checked={s.slowWorkspaceId === NW}
                onChange={(on) =>
                  server.updateSettings({ slowWorkspaceId: on ? NW : null })
                }
                label="Slow Northwind content (3 s)"
              />
              <Toggle
                checked={s.offline}
                onChange={(on) => server.updateSettings({ offline: on })}
                label="Offline"
              >
                Every request fails before reaching the server.
              </Toggle>
              <Toggle
                checked={s.failNextContentQuery}
                onChange={(on) =>
                  server.updateSettings({ failNextContentQuery: on })
                }
                label="Fail next content list request (503)"
              />
              <Toggle
                checked={s.timeoutNextStatusMutation}
                onChange={(on) =>
                  server.updateSettings({ timeoutNextStatusMutation: on })
                }
                label="Next publish/unpublish: commit, then time out"
              />
              <Toggle
                checked={s.degradedThumbnails}
                onChange={(on) => {
                  server.updateSettings({ degradedThumbnails: on });
                  refetchActive();
                }}
                label="Degraded media service (partial responses)"
              />
              <Toggle
                checked={s.bypassClientGuards}
                onChange={(on) =>
                  server.updateSettings({ bypassClientGuards: on })
                }
                label="Bypass client-side checks"
              >
                Shows every action so you can see the server reject it.
              </Toggle>
            </Section>

            <Section title="Processing">
              {processingItems.length ? (
                <ul className={styles.processingList}>
                  {processingItems.map((c) => (
                    <li key={c.id}>
                      <span>
                        {c.title} <small>{c.processing.progress}%</small>
                      </span>
                      <Button
                        size="sm"
                        onClick={() => server.completeProcessing(c.id)}
                      >
                        Finish
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.muted}>
                  Nothing is processing in this workspace.
                </p>
              )}
            </Section>

            <Section title="Server log">
              <ServerLog server={server} />
            </Section>

            <Button
              variant="danger"
              icon="refresh"
              className={styles.reset}
              onClick={() => void resetEverything()}
            >
              Reset data, settings and cache
            </Button>
          </div>
        </aside>
      )}
    </>
  );
}

interface Preset {
  id: string;
  title: string;
  setup: () => void | Promise<void>;
  steps: string[];
  extra?: ReactNode;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {children}
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.toggle}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <label htmlFor={id}>
        {label}
        {children && <small>{children}</small>}
      </label>
    </div>
  );
}

const KIND_CLASS: Record<LogKind, string> = {
  request: styles.kRequest ?? "",
  commit: styles.kCommit ?? "",
  reject: styles.kReject ?? "",
  fault: styles.kFault ?? "",
  dropped: styles.kDropped ?? "",
  admin: styles.kAdmin ?? "",
};

const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function ServerLog({ server }: { server: MockServer }) {
  if (!server.log.length)
    return <p className={styles.muted}>No requests yet.</p>;
  return (
    <ol className={styles.log} aria-label="Server log">
      {server.log.slice(0, 25).map((entry) => (
        <li key={entry.id}>
          <span className={`${styles.kind} ${KIND_CLASS[entry.kind]}`}>
            {entry.kind}
          </span>
          <span className={styles.logMsg}>{entry.message}</span>
          <time className={styles.logTime}>{time.format(entry.at)}</time>
        </li>
      ))}
    </ol>
  );
}

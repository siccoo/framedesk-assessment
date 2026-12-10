import { useId } from "react";
import { Banner } from "../../../components/Banner";
import { Button } from "../../../components/Button";
import { Icon } from "../../../components/Icon";
import type { ContentDetail } from "../../../graphql/types";
import { formatDateTime } from "../../../lib/format";
import type { PermissionsState } from "../../permissions/usePermissions";
import { StatusBadge } from "../components/ContentBadges";
import {
  getStatusActionEligibility,
  statusActionFor,
  type Eligibility,
} from "../eligibility";
import { STATUS_META } from "../labels";
import { useStatusAction } from "../publishing/useStatusAction";
import styles from "./ContentDetail.module.css";

const LABELS = {
  PUBLISH: {
    idle: "Publish",
    busy: "Publishing…",
    retry: "Retry publish",
    noun: "published",
  },
  UNPUBLISH: {
    idle: "Unpublish",
    busy: "Unpublishing…",
    retry: "Retry unpublish",
    noun: "unpublished",
  },
} as const;

export function PublishPanel({
  item,
  permissions,
}: {
  item: ContentDetail;
  permissions: PermissionsState;
}) {
  const reasonId = useId();
  const { pending, lastError, clearError, run, checkAgain, dismiss } =
    useStatusAction(item.workspaceId, item.id, item.title);

  const eligibility: Eligibility = permissions.bypassed
    ? { allowed: true, action: statusActionFor(item) }
    : getStatusActionEligibility(item, permissions);

  // While an action is pending/uncertain, it determines which action we're talking about.
  const action = pending?.action ?? eligibility.action;
  const labels = LABELS[action];

  return (
    <section className={styles.card} aria-labelledby={`${reasonId}-h`}>
      <h2 id={`${reasonId}-h`} className={styles.cardTitle}>
        Publishing
      </h2>

      <div className={styles.statusRow}>
        <StatusBadge status={item.status} pending={pending} />
        {item.publishedAt && item.status === "PUBLISHED" && !pending && (
          <span className={styles.subtle}>
            since {formatDateTime(item.publishedAt)}
          </span>
        )}
      </div>

      {pending?.phase === "submitting" || pending?.phase === "verifying" ? (
        <>
          <Button variant="primary" loading className={styles.fullWidth}>
            {pending.phase === "verifying" ? "Confirming…" : labels.busy}
          </Button>
          {pending.phase === "verifying" && (
            <p className={styles.hint} role="status">
              The connection dropped before the server replied. Checking whether
              the change went through…
            </p>
          )}
        </>
      ) : pending?.phase === "unconfirmed" ? (
        <Banner
          tone="warning"
          title={`We couldn’t confirm whether this was ${labels.noun}`}
          actions={
            <>
              <Button size="sm" icon="refresh" onClick={checkAgain}>
                Check status
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void run(action)}
              >
                {labels.retry}
              </Button>
            </>
          }
        >
          The request may have reached the server. Retrying is safe: it reuses
          the same request ID, so it can’t be applied twice.
        </Banner>
      ) : pending?.phase === "not-applied" ? (
        <Banner
          tone="info"
          title={`The change wasn’t applied`}
          actions={
            <>
              <Button
                size="sm"
                variant="primary"
                onClick={() => void run(action)}
              >
                {labels.retry}
              </Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>
                Dismiss
              </Button>
            </>
          }
        >
          The server confirms this item is still{" "}
          {STATUS_META[item.status].label.toLowerCase()}.
        </Banner>
      ) : (
        <>
          <Button
            variant={action === "PUBLISH" ? "primary" : "danger"}
            icon={action === "PUBLISH" ? "upload" : "download"}
            className={styles.fullWidth}
            disabled={!eligibility.allowed}
            aria-describedby={!eligibility.allowed ? reasonId : undefined}
            onClick={() => void run(action)}
          >
            {labels.idle}
          </Button>
          {!eligibility.allowed && (
            <p
              id={reasonId}
              className={`${styles.hint} ${eligibility.code === "PROCESSING" ? styles.hintInfo : ""}`}
            >
              <Icon
                name={
                  eligibility.code === "NO_PERMISSION"
                    ? "lock"
                    : eligibility.code === "PROCESSING"
                      ? "clock"
                      : "alert"
                }
                size={14}
              />
              <span>{eligibility.reason}</span>
            </p>
          )}
        </>
      )}

      {lastError && (
        <Banner
          tone="error"
          title={
            lastError.kind === "FORBIDDEN"
              ? "Action not allowed"
              : "Action failed"
          }
          actions={
            <Button size="sm" variant="ghost" onClick={clearError}>
              Dismiss
            </Button>
          }
        >
          {lastError.message}
        </Banner>
      )}

      {permissions.bypassed && (
        <p className={styles.bypassNote}>
          <Icon name="flask" size={14} /> Client-side checks are bypassed
          (Scenario Lab). The server still decides.
        </p>
      )}
    </section>
  );
}

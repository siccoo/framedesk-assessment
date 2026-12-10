import { Badge } from "../../../components/Badge";
import { Icon } from "../../../components/Icon";
import { Spinner } from "../../../components/Spinner";
import type {
  ContentType,
  ProcessingInfo,
  PublicationStatus,
  Visibility,
} from "../../../graphql/types";
import {
  PROCESSING_META,
  STATUS_META,
  TYPE_META,
  VISIBILITY_META,
} from "../labels";
import type { PendingStatusChange } from "../publishing/pendingActions";
import styles from "./ContentBadges.module.css";

/**
 * Publication status. While a status change is pending or uncertain we show *that*,
 * never an assumed final state.
 */
export function StatusBadge({
  status,
  pending,
}: {
  status: PublicationStatus;
  pending?: PendingStatusChange;
}) {
  if (pending) {
    const verb = pending.action === "PUBLISH" ? "Publishing" : "Unpublishing";
    switch (pending.phase) {
      case "submitting":
        return (
          <Badge tone="accent">
            <Spinner size={10} />
            {verb}…
          </Badge>
        );
      case "verifying":
        return (
          <Badge tone="accent">
            <Spinner size={10} />
            Confirming…
          </Badge>
        );
      case "unconfirmed":
        return (
          <Badge tone="amber" dot>
            Status unconfirmed
          </Badge>
        );
      case "not-applied":
        break; // the server told us the real status; show it
    }
  }
  const meta = STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function TypeLabel({ type }: { type: ContentType }) {
  const meta = TYPE_META[type];
  return (
    <span className={styles.inline}>
      <Icon name={meta.icon} size={14} />
      {meta.label}
    </span>
  );
}

export function VisibilityLabel({ visibility }: { visibility: Visibility }) {
  const meta = VISIBILITY_META[visibility];
  return (
    <span className={styles.inline} title={meta.hint}>
      <Icon name={meta.icon} size={14} />
      {meta.label}
    </span>
  );
}

export function ProcessingIndicator({
  processing,
  compact = false,
}: {
  processing: ProcessingInfo;
  compact?: boolean;
}) {
  if (processing.state === "PROCESSING") {
    const progress = processing.progress ?? 0;
    return (
      <span className={styles.processing}>
        <span className={styles.processingLabel}>
          Processing <span className={styles.muted}>{progress}%</span>
        </span>
        <span
          className={styles.track}
          role="progressbar"
          aria-label="Processing progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span className={styles.bar} style={{ width: `${progress}%` }} />
        </span>
        {!compact && processing.message && (
          <span className={styles.muted}>{processing.message}</span>
        )}
      </span>
    );
  }
  const meta = PROCESSING_META[processing.state];
  return (
    <span className={styles.stack}>
      <Badge tone={meta.tone}>{meta.label}</Badge>
      {!compact && processing.message && (
        <span className={styles.muted}>{processing.message}</span>
      )}
    </span>
  );
}

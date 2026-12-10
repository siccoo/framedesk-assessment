import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import styles from "./StateView.module.css";

interface StateViewProps {
  icon: IconName;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  tone?: "neutral" | "error";
}

/** Centred empty / error / not-found placeholder. */
export function StateView({
  icon,
  title,
  description,
  action,
  tone = "neutral",
}: StateViewProps) {
  return (
    <div className={styles.state} role={tone === "error" ? "alert" : undefined}>
      <span
        className={`${styles.icon} ${tone === "error" ? styles.error : ""}`}
      >
        <Icon name={icon} size={22} />
      </span>
      <h2 className={styles.title}>{title}</h2>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <StateView
      tone="error"
      icon="alert"
      title={title}
      description={message}
      action={
        onRetry && (
          <Button icon="refresh" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
}

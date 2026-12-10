import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./Banner.module.css";

type BannerTone = "info" | "warning" | "error" | "success";

const ICONS: Record<BannerTone, IconName> = {
  info: "info",
  warning: "alert",
  error: "alert",
  success: "check",
};

interface BannerProps {
  tone?: BannerTone;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Errors interrupt (role=alert); everything else is announced politely. */
  live?: boolean;
}

export function Banner({
  tone = "info",
  title,
  children,
  actions,
  live = true,
}: BannerProps) {
  const role = !live ? undefined : tone === "error" ? "alert" : "status";
  return (
    <div className={`${styles.banner} ${styles[tone]}`} role={role}>
      <Icon name={ICONS[tone]} size={18} className={styles.icon} />
      <div className={styles.body}>
        <p className={styles.title}>{title}</p>
        {children && <div className={styles.text}>{children}</div>}
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </div>
  );
}

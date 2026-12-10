import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "../Icon";
import styles from "./Toast.module.css";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastInput {
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastItem extends ToastInput {
  id: number;
}

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

const ICONS: Record<ToastTone, IconName> = {
  success: "check",
  error: "alert",
  info: "info",
  warning: "alert",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback(
    (id: number) => setToasts((all) => all.filter((t) => t.id !== id)),
    [],
  );

  const push = useCallback(
    (input: ToastInput) => {
      const id = ++seq.current;
      setToasts((all) => [...all.slice(-3), { ...input, id }]);
      setTimeout(
        () => dismiss(id),
        input.tone === "error" || input.tone === "warning" ? 9000 : 5000,
      );
    },
    [dismiss],
  );

  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className={styles.region}
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Notifications"
      >
        {toasts.map((t) => (
          <div key={t.id} className={`${styles.toast} ${styles[t.tone]}`}>
            <Icon name={ICONS[t.tone]} size={18} className={styles.icon} />
            <div className={styles.body}>
              <p className={styles.title}>{t.title}</p>
              {t.description && (
                <p className={styles.description}>{t.description}</p>
              )}
            </div>
            <button
              className={styles.close}
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { StatusAction } from "../eligibility";

/**
 * Local UI state for in-flight / uncertain status changes, keyed by `${workspaceId}:${contentId}`.
 *
 * Why not component state: the outcome of a publish must survive navigation (leave the
 * detail page mid-request and the list should still show "Publishing…" / "Unconfirmed"),
 * and it must not be mixed into server-state in the Apollo cache, because it is not a
 * fact the server has told us.
 */
export type PendingPhase =
  /** Request sent, waiting for the response. */
  | "submitting"
  /** Transport failed; re-reading server state to learn the real outcome. */
  | "verifying"
  /** Couldn't reach the server to verify. True state unknown. */
  | "unconfirmed"
  /** Verified: the server did not apply the change. Safe to retry with the same key. */
  | "not-applied";

export interface PendingStatusChange {
  action: StatusAction;
  /** Reused on retry so the server deduplicates if the first attempt did land. */
  idempotencyKey: string;
  phase: PendingPhase;
}

export class PendingActionStore {
  private entries = new Map<string, PendingStatusChange>();
  private listeners = new Set<() => void>();

  static key(workspaceId: string, contentId: string) {
    return `${workspaceId}:${contentId}`;
  }

  get = (key: string): PendingStatusChange | undefined => this.entries.get(key);

  set(key: string, value: PendingStatusChange | null) {
    if (value) this.entries.set(key, value);
    else this.entries.delete(key);
    this.listeners.forEach((l) => l());
  }

  clear() {
    this.entries.clear();
    this.listeners.forEach((l) => l());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

const PendingActionContext = createContext<PendingActionStore | null>(null);

export function PendingActionProvider({
  store,
  children,
}: {
  store?: PendingActionStore;
  children: ReactNode;
}) {
  const [instance] = useState(() => store ?? new PendingActionStore());
  return (
    <PendingActionContext.Provider value={instance}>
      {children}
    </PendingActionContext.Provider>
  );
}

export function usePendingActionStore(): PendingActionStore {
  const store = useContext(PendingActionContext);
  if (!store)
    throw new Error(
      "usePendingActionStore must be used inside <PendingActionProvider>",
    );
  return store;
}

export function usePendingStatusChange(
  workspaceId: string,
  contentId: string,
): PendingStatusChange | undefined {
  const store = usePendingActionStore();
  const key = PendingActionStore.key(workspaceId, contentId);
  return useSyncExternalStore(store.subscribe, () => store.get(key));
}

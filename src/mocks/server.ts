import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLSchema } from 'graphql';
import { typeDefs } from '../graphql/schema';
import type { Capabilities, Role } from '../graphql/types';
import { createResolvers } from './resolvers';
import { createSeed, type ContentRecord, type WorkspaceRecord } from './seed';

/**
 * In-memory mock backend. It owns:
 *  - data (workspaces, content, roles per workspace),
 *  - authorisation (the role → capability matrix is enforced in resolvers),
 *  - fault injection used to reproduce the production failure scenarios,
 *  - a request log that the Scenario Lab displays during demos.
 *
 * One instance per app/test; nothing here is a module-level singleton.
 */

/** The permission matrix. It is defined on the server only; the client reads capabilities. */
export const ROLE_CAPABILITIES: Record<Role, Capabilities> = {
  OWNER: { canViewContent: true, canEditMetadata: true, canPublish: true, canUnpublish: true },
  EDITOR: { canViewContent: true, canEditMetadata: true, canPublish: false, canUnpublish: false },
  VIEWER: { canViewContent: true, canEditMetadata: false, canPublish: false, canUnpublish: false },
};

export interface ScenarioSettings {
  /** Latency applied to every request. */
  baseLatencyMs: number;
  /** Scenario A: content requests for this workspace are slowed down. */
  slowWorkspaceId: string | null;
  slowLatencyMs: number;
  /** Every request fails with a network error before reaching the server. */
  offline: boolean;
  /** One-shot: the next WorkspaceContent request fails with a 503-style network error. */
  failNextContentQuery: boolean;
  /** Scenario C (one-shot): the next publish/unpublish commits, then the response is lost. */
  timeoutNextStatusMutation: boolean;
  timeoutAfterMs: number;
  /** Partial responses: the media service fails for some thumbnails. */
  degradedThumbnails: boolean;
  /**
   * Client-side demo flag (kept here so the Scenario Lab has one store): ignore client-side
   * permission/eligibility checks so requests reach the server and get rejected there.
   */
  bypassClientGuards: boolean;
}

export const DEFAULT_SETTINGS: ScenarioSettings = {
  baseLatencyMs: 450,
  slowWorkspaceId: null,
  slowLatencyMs: 3000,
  offline: false,
  failNextContentQuery: false,
  timeoutNextStatusMutation: false,
  timeoutAfterMs: 2500,
  degradedThumbnails: false,
  bypassClientGuards: false,
};

export type LogKind = 'request' | 'commit' | 'reject' | 'fault' | 'dropped' | 'admin';

export interface ServerLogEntry {
  id: number;
  at: number;
  kind: LogKind;
  message: string;
}

interface ServerState {
  workspaces: WorkspaceRecord[];
  content: ContentRecord[];
  roles: Record<string, Role>;
  /** idempotencyKey → operation that consumed it */
  idempotency: Map<string, { operation: string; contentId: string }>;
}

export interface MockServerOptions {
  settings?: Partial<ScenarioSettings>;
  /** Injected clock for deterministic timestamps in tests. */
  now?: () => number;
}

export type NetworkFault = 'offline' | 'unavailable';

export class MockServer {
  readonly schema: GraphQLSchema;
  settings: ScenarioSettings;
  state: ServerState;
  log: ServerLogEntry[] = [];
  /** Number of committed writes per mutation name — lets tests assert "exactly once". */
  commits: Record<string, number> = {};

  private readonly initialSettings: ScenarioSettings;
  private readonly now: () => number;
  private listeners = new Set<() => void>();
  private version = 0;
  private logSeq = 0;

  constructor(options: MockServerOptions = {}) {
    this.initialSettings = { ...DEFAULT_SETTINGS, ...options.settings };
    this.settings = { ...this.initialSettings };
    this.now = options.now ?? (() => Date.now());
    this.state = MockServer.freshState();
    this.schema = makeExecutableSchema({ typeDefs, resolvers: createResolvers() });
  }

  private static freshState(): ServerState {
    const seed = createSeed();
    return { ...seed, idempotency: new Map() };
  }

  /* ------------------------------------------------ subscription (for the Lab UI) */

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = (): number => this.version;

  private emitScheduled = false;

  /**
   * Notifies the Lab UI asynchronously (batched per microtask). Apollo may subscribe to the
   * link — and therefore log a request — while React is rendering another component, so
   * synchronous notification would trigger "setState while rendering" warnings.
   */
  private emit() {
    this.version++;
    if (this.emitScheduled) return;
    this.emitScheduled = true;
    queueMicrotask(() => {
      this.emitScheduled = false;
      this.listeners.forEach((l) => l());
    });
  }

  /* ------------------------------------------------------------------- admin API */

  updateSettings(patch: Partial<ScenarioSettings>) {
    this.settings = { ...this.settings, ...patch };
    this.emit();
  }

  getRole(workspaceId: string): Role {
    return this.state.roles[workspaceId] ?? 'VIEWER';
  }

  capabilitiesFor(workspaceId: string): Capabilities {
    return ROLE_CAPABILITIES[this.getRole(workspaceId)];
  }

  /** Changes the user's role server-side. The client is NOT notified by this call. */
  setRole(workspaceId: string, role: Role) {
    this.state.roles[workspaceId] = role;
    this.record('admin', `Role in ${this.workspaceName(workspaceId)} changed to ${role}`);
  }

  completeProcessing(contentId: string) {
    const item = this.state.content.find((c) => c.id === contentId);
    if (!item) return;
    item.processing = { state: 'READY', progress: null, message: null };
    item.updatedAt = this.timestamp();
    this.record('admin', `Processing finished for "${item.title}"`);
  }

  /** Restores one item to its seed state (used to make guided scenarios repeatable). */
  restoreItem(contentId: string) {
    const seedItem = createSeed().content.find((c) => c.id === contentId);
    const index = this.state.content.findIndex((c) => c.id === contentId);
    if (!seedItem || index === -1) return;
    this.state.content[index] = seedItem;
    this.emit();
  }

  reset() {
    this.state = MockServer.freshState();
    this.settings = { ...this.initialSettings };
    this.commits = {};
    this.log = [];
    this.record('admin', 'Server state reset');
  }

  /* ------------------------------------------------------- helpers for resolvers */

  workspaceName(workspaceId: string): string {
    return this.state.workspaces.find((w) => w.id === workspaceId)?.name ?? workspaceId;
  }

  timestamp(): string {
    return new Date(this.now()).toISOString();
  }

  record(kind: LogKind, message: string) {
    this.log = [{ id: ++this.logSeq, at: this.now(), kind, message }, ...this.log].slice(0, 60);
    this.emit();
  }

  countCommit(operation: string) {
    this.commits[operation] = (this.commits[operation] ?? 0) + 1;
  }

  /* --------------------------------------------------------- transport behaviour */

  latencyFor(operationName: string, variables: Record<string, unknown>): number {
    const s = this.settings;
    if (operationName === 'WorkspaceContent' && s.slowWorkspaceId && variables.workspaceId === s.slowWorkspaceId) {
      return s.slowLatencyMs;
    }
    return s.baseLatencyMs;
  }

  /** Decides (and consumes one-shot flags) whether a request fails before reaching the server. */
  takeNetworkFault(operationName: string): NetworkFault | null {
    if (this.settings.offline) return 'offline';
    if (operationName === 'WorkspaceContent' && this.settings.failNextContentQuery) {
      this.settings = { ...this.settings, failNextContentQuery: false };
      this.emit();
      return 'unavailable';
    }
    return null;
  }

  /** Scenario C: consumes the one-shot "commit then lose the response" flag. */
  takeResponseTimeout(operationName: string): boolean {
    const isStatusMutation = operationName === 'PublishContent' || operationName === 'UnpublishContent';
    if (isStatusMutation && this.settings.timeoutNextStatusMutation) {
      this.settings = { ...this.settings, timeoutNextStatusMutation: false };
      this.emit();
      return true;
    }
    return false;
  }
}

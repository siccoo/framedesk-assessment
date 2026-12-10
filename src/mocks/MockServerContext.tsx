import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { MockServer } from './server';

const MockServerContext = createContext<MockServer | null>(null);

export function MockServerProvider({ server, children }: { server: MockServer; children: ReactNode }) {
  return <MockServerContext.Provider value={server}>{children}</MockServerContext.Provider>;
}

/** Access to the mock backend's admin API. Only the Scenario Lab should use this. */
export function useMockServer(): MockServer {
  const server = useContext(MockServerContext);
  if (!server) throw new Error('useMockServer must be used inside <MockServerProvider>');
  // Re-render whenever server state/settings/log change.
  useSyncExternalStore(server.subscribe, server.getVersion);
  return server;
}

/** Non-throwing variant for app code that only needs demo flags (e.g. bypassClientGuards). */
export function useOptionalMockServer(): MockServer | null {
  const server = useContext(MockServerContext);
  useSyncExternalStore(server?.subscribe ?? noopSubscribe, server?.getVersion ?? zero);
  return server;
}

const noopSubscribe = () => () => {};
const zero = () => 0;

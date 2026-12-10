import { ApolloProvider, type ApolloClient } from "@apollo/client";
import type { ReactNode } from "react";
import { ToastProvider } from "../components/toast/ToastProvider";
import { PendingActionProvider } from "../features/content/publishing/pendingActions";
import { MockServerProvider } from "../mocks/MockServerContext";
import type { MockServer } from "../mocks/server";

/**
 * All app-wide providers. The Apollo client and mock server are injected (not imported
 * singletons) so each test gets an isolated cache and backend.
 */
export function AppProviders({
  client,
  server,
  children,
}: {
  client: ApolloClient<unknown>;
  server: MockServer;
  children: ReactNode;
}) {
  return (
    <MockServerProvider server={server}>
      <ApolloProvider client={client}>
        <PendingActionProvider>
          <ToastProvider>{children}</ToastProvider>
        </PendingActionProvider>
      </ApolloProvider>
    </MockServerProvider>
  );
}

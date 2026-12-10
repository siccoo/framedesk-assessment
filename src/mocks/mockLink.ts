import { ApolloLink, Observable, type FetchResult } from '@apollo/client';
import { execute } from 'graphql';
import type { MockServer } from './server';

export type NetworkErrorReason = 'timeout' | 'offline' | 'unavailable';

/** Stands in for the errors fetch() would surface (timeouts, offline, 503s). */
export class MockNetworkError extends Error {
  constructor(
    message: string,
    readonly reason: NetworkErrorReason,
  ) {
    super(message);
    this.name = 'MockNetworkError';
  }
}

/**
 * A terminating Apollo link that executes operations against the in-memory schema
 * with realistic latency and injected transport faults.
 *
 * Like a real server, execution is NOT cancelled when the client unsubscribes: the
 * response is produced anyway and simply has nowhere to go (logged as "dropped").
 * This keeps the stale-response scenario honest — isolation must come from the client.
 */
export function createMockLink(server: MockServer): ApolloLink {
  return new ApolloLink(
    (operation) =>
      new Observable<FetchResult>((observer) => {
        let subscribed = true;
        const { operationName, variables } = operation;
        const scope = typeof variables.workspaceId === 'string' ? ` [${server.workspaceName(variables.workspaceId)}]` : '';
        const fault = server.takeNetworkFault(operationName);
        const loseResponse = !fault && server.takeResponseTimeout(operationName);

        if (!fault) server.record('request', `${operationName}${scope}`);

        const timer = setTimeout(async () => {
          if (fault) {
            server.record('fault', `${operationName}${scope} failed: ${fault === 'offline' ? 'network offline' : '503 Service Unavailable'}`);
            if (subscribed) {
              observer.error(
                new MockNetworkError(
                  fault === 'offline' ? 'Network request failed (offline)' : 'Service temporarily unavailable (503)',
                  fault,
                ),
              );
            }
            return;
          }

          const result = await execute({
            schema: server.schema,
            document: operation.query,
            variableValues: variables,
            operationName,
            contextValue: server,
          });
          // Serialise like a real HTTP response (GraphQLError → plain JSON).
          const wire = JSON.parse(JSON.stringify(result)) as FetchResult;

          if (loseResponse) {
            setTimeout(() => {
              server.record('fault', `${operationName}${scope}: server responded, but the client timed out waiting`);
              if (subscribed) observer.error(new MockNetworkError('Request timed out', 'timeout'));
            }, server.settings.timeoutAfterMs);
            return;
          }

          if (!subscribed) {
            server.record('dropped', `${operationName}${scope} response arrived after the client moved on — discarded`);
            return;
          }
          observer.next(wire);
          observer.complete();
        }, server.latencyFor(operationName, variables));

        return () => {
          subscribed = false;
          void timer; // intentionally not cleared: the server keeps working (see doc comment)
        };
      }),
  );
}

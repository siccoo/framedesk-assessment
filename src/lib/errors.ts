import { ApolloError } from "@apollo/client";
import type { DomainErrorCode } from "../graphql/types";

export type ErrorKind = DomainErrorCode | "NETWORK" | "UNKNOWN";

export interface ClassifiedError {
  kind: ErrorKind;
  message: string;
  /**
   * True when the request may or may not have been processed by the server
   * (transport failure). Callers must reconcile instead of assuming failure.
   */
  outcomeUncertain: boolean;
  /** Extra data from `extensions` (e.g. role, currentVersion). */
  extensions: Record<string, unknown>;
}

const KNOWN_CODES = new Set<string>([
  "FORBIDDEN",
  "CONTENT_NOT_READY",
  "CONFLICT",
  "NOT_FOUND",
  "BAD_USER_INPUT",
  "INVALID_STATE",
  "UPSTREAM_UNAVAILABLE",
]);

/** Maps any thrown value into a small, UI-friendly shape. Single source of truth for error handling. */
export function classifyError(error: unknown): ClassifiedError {
  if (error instanceof ApolloError) {
    if (error.networkError) {
      return {
        kind: "NETWORK",
        message:
          "We couldn’t reach the server. Check your connection and try again.",
        outcomeUncertain: true,
        extensions: {
          reason: (error.networkError as { reason?: string }).reason,
        },
      };
    }
    const first = error.graphQLErrors[0];
    if (first) {
      const code = String(first.extensions?.code ?? "");
      return {
        kind: KNOWN_CODES.has(code) ? (code as DomainErrorCode) : "UNKNOWN",
        message: first.message,
        outcomeUncertain: false,
        extensions: { ...(first.extensions ?? {}) },
      };
    }
  }
  return {
    kind: "UNKNOWN",
    message: error instanceof Error ? error.message : "Something went wrong.",
    outcomeUncertain: false,
    extensions: {},
  };
}

/** Finds a GraphQL error with the given code in a (possibly partial) query result. */
export function hasErrorCode(
  error: ApolloError | undefined,
  code: ErrorKind,
): boolean {
  return !!error?.graphQLErrors.some((e) => e.extensions?.code === code);
}

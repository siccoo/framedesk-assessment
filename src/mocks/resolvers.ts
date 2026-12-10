import { GraphQLError } from 'graphql';
import type {
  Capabilities,
  ContentFilter,
  DomainErrorCode,
  UpdateContentMetadataInput,
} from '../graphql/types';
import type { ContentRecord } from './seed';
import type { MockServer } from './server';
import { thumbnailFor } from './thumbnails';

/**
 * Resolvers for the mock backend. The GraphQL context is the MockServer instance.
 * These are the *real* authorisation checks: the client hiding a button is only UX.
 */

type Ctx = MockServer;

function domainError(code: DomainErrorCode, message: string, extra: Record<string, unknown> = {}) {
  return new GraphQLError(message, { extensions: { code, ...extra } });
}

function requireWorkspace(server: Ctx, workspaceId: string) {
  const ws = server.state.workspaces.find((w) => w.id === workspaceId);
  if (!ws) throw domainError('NOT_FOUND', `Workspace "${workspaceId}" was not found.`);
  return ws;
}

/** Content lookups are always scoped to the workspace: cross-workspace IDs are NOT_FOUND. */
function requireContent(server: Ctx, workspaceId: string, id: string): ContentRecord {
  requireWorkspace(server, workspaceId);
  const item = server.state.content.find((c) => c.id === id && c.workspaceId === workspaceId);
  if (!item) throw domainError('NOT_FOUND', 'This content item does not exist in this workspace.');
  return item;
}

const ACTION_LABEL: Record<keyof Capabilities, string> = {
  canViewContent: 'view content',
  canEditMetadata: 'edit content details',
  canPublish: 'publish content',
  canUnpublish: 'unpublish content',
};

function requireCapability(server: Ctx, workspaceId: string, capability: keyof Capabilities, operation: string) {
  const role = server.getRole(workspaceId);
  if (!server.capabilitiesFor(workspaceId)[capability]) {
    server.record('reject', `${operation} rejected: role ${role} cannot ${ACTION_LABEL[capability]}`);
    throw domainError(
      'FORBIDDEN',
      `Your role in this workspace (${role.toLowerCase()}) doesn’t allow you to ${ACTION_LABEL[capability]}.`,
      { role, requiredCapability: capability },
    );
  }
}

function matchesFilter(item: ContentRecord, filter: ContentFilter | null | undefined): boolean {
  if (!filter) return true;
  if (filter.type && item.type !== filter.type) return false;
  if (filter.status && item.status !== filter.status) return false;
  if (filter.visibility && item.visibility !== filter.visibility) return false;
  const q = filter.search?.trim().toLowerCase();
  if (q) {
    const haystack = [item.title, item.description, ...item.tags].join(' ').toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  return true;
}

/** Shared publish/unpublish flow: auth → idempotency replay → state validation → commit. */
function changeStatus(
  server: Ctx,
  operation: 'publishContent' | 'unpublishContent',
  args: { workspaceId: string; id: string; idempotencyKey: string },
): ContentRecord {
  const publishing = operation === 'publishContent';
  const item = requireContent(server, args.workspaceId, args.id);
  requireCapability(server, args.workspaceId, publishing ? 'canPublish' : 'canUnpublish', operation);

  const replay = server.state.idempotency.get(args.idempotencyKey);
  if (replay) {
    if (replay.operation !== operation || replay.contentId !== args.id) {
      throw domainError('BAD_USER_INPUT', 'Idempotency key was already used for a different operation.');
    }
    server.record('request', `${operation} "${item.title}" — duplicate key, returning original result (no re-execution)`);
    return item;
  }

  if (publishing) {
    if (item.status === 'PUBLISHED') return item; // already in the desired state: idempotent no-op
    if (item.processing.state === 'PROCESSING') {
      server.record('reject', `publishContent rejected: "${item.title}" is still processing`);
      throw domainError(
        'CONTENT_NOT_READY',
        `“${item.title}” is still processing (${item.processing.progress ?? 0}%). It can be published once processing completes.`,
        { processingState: item.processing.state },
      );
    }
    if (item.processing.state === 'FAILED') {
      server.record('reject', `publishContent rejected: processing failed for "${item.title}"`);
      throw domainError('CONTENT_NOT_READY', `“${item.title}” failed processing and can’t be published.`, {
        processingState: item.processing.state,
      });
    }
  } else if (item.status !== 'PUBLISHED') {
    if (item.status === 'UNPUBLISHED') return item;
    throw domainError('INVALID_STATE', 'Only published content can be unpublished.');
  }

  const now = server.timestamp();
  item.status = publishing ? 'PUBLISHED' : 'UNPUBLISHED';
  item.publishedAt = publishing ? now : item.publishedAt;
  item.updatedAt = now;
  item.updatedBy = 'Alex Morgan';
  item.version += 1;
  server.state.idempotency.set(args.idempotencyKey, { operation, contentId: item.id });
  server.countCommit(operation);
  server.record('commit', `${operation} "${item.title}" committed (v${item.version})`);
  return item;
}

export function createResolvers() {
  return {
    Query: {
      workspaces: (_: unknown, __: unknown, server: Ctx) => server.state.workspaces,

      workspacePermissions: (_: unknown, args: { workspaceId: string }, server: Ctx) => {
        requireWorkspace(server, args.workspaceId);
        return {
          workspaceId: args.workspaceId,
          role: server.getRole(args.workspaceId),
          ...server.capabilitiesFor(args.workspaceId),
        };
      },

      workspaceContent: (_: unknown, args: { workspaceId: string; filter?: ContentFilter | null }, server: Ctx) => {
        requireWorkspace(server, args.workspaceId);
        requireCapability(server, args.workspaceId, 'canViewContent', 'workspaceContent');
        const items = server.state.content
          .filter((c) => c.workspaceId === args.workspaceId && matchesFilter(c, args.filter))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return { workspaceId: args.workspaceId, totalCount: items.length, items };
      },

      content: (_: unknown, args: { workspaceId: string; id: string }, server: Ctx) => {
        requireCapability(server, args.workspaceId, 'canViewContent', 'content');
        return requireContent(server, args.workspaceId, args.id);
      },
    },

    ContentItem: {
      // Simulates a separate media service. When degraded, every third item fails, which
      // yields a *partial* response: data for everything else plus an error with a path.
      thumbnailUrl: (item: ContentRecord, _: unknown, server: Ctx) => {
        if (server.settings.degradedThumbnails && Number(item.id.replace(/\D/g, '')) % 3 === 0) {
          throw domainError('UPSTREAM_UNAVAILABLE', 'Media service timed out while resolving the thumbnail.');
        }
        return thumbnailFor(item.id, item.type);
      },
    },

    Mutation: {
      updateContentMetadata: (_: unknown, { input }: { input: UpdateContentMetadataInput }, server: Ctx) => {
        const item = requireContent(server, input.workspaceId, input.id);
        requireCapability(server, input.workspaceId, 'canEditMetadata', 'updateContentMetadata');

        const title = input.title.trim();
        if (!title) throw domainError('BAD_USER_INPUT', 'Title is required.', { field: 'title' });
        if (title.length > 120) throw domainError('BAD_USER_INPUT', 'Title must be 120 characters or fewer.', { field: 'title' });
        if (input.description.length > 1000) {
          throw domainError('BAD_USER_INPUT', 'Description must be 1000 characters or fewer.', { field: 'description' });
        }
        if (input.expectedVersion !== item.version) {
          server.record('reject', `updateContentMetadata rejected: version conflict on "${item.title}"`);
          throw domainError('CONFLICT', 'This item was changed by someone else since you opened it.', {
            currentVersion: item.version,
          });
        }

        item.title = title;
        item.description = input.description.trim();
        item.visibility = input.visibility;
        item.tags = [...new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10);
        item.updatedAt = server.timestamp();
        item.updatedBy = 'Alex Morgan';
        item.version += 1;
        server.countCommit('updateContentMetadata');
        server.record('commit', `updateContentMetadata "${item.title}" committed (v${item.version})`);
        return item;
      },

      publishContent: (_: unknown, args: { workspaceId: string; id: string; idempotencyKey: string }, server: Ctx) =>
        changeStatus(server, 'publishContent', args),

      unpublishContent: (_: unknown, args: { workspaceId: string; id: string; idempotencyKey: string }, server: Ctx) =>
        changeStatus(server, 'unpublishContent', args),
    },
  };
}

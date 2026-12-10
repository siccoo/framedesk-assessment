import { useApolloClient, useMutation } from '@apollo/client';
import { useCallback, useState } from 'react';
import { invalidateWorkspaceContentLists, refreshPermissions } from '../../../apollo/cacheUpdates';
import { useToast } from '../../../components/toast/ToastProvider';
import { CONTENT_DETAIL_QUERY, PUBLISH_CONTENT, UNPUBLISH_CONTENT } from '../../../graphql/operations';
import type { PublicationStatus } from '../../../graphql/types';
import { classifyError, type ClassifiedError } from '../../../lib/errors';
import { createIdempotencyKey } from '../../../lib/format';
import type { StatusAction } from '../eligibility';
import { PendingActionStore, usePendingActionStore, usePendingStatusChange, type PendingStatusChange } from './pendingActions';

const TARGET_STATUS: Record<StatusAction, PublicationStatus> = { PUBLISH: 'PUBLISHED', UNPUBLISH: 'UNPUBLISHED' };
const VERB: Record<StatusAction, { done: string; doing: string }> = {
  PUBLISH: { done: 'Published', doing: 'publish' },
  UNPUBLISH: { done: 'Unpublished', doing: 'unpublish' },
};

/**
 * Publish / unpublish with explicit handling of every outcome:
 *
 *  success          → cache updated from the mutation payload, lists invalidated.
 *  FORBIDDEN        → permissions refetched (UI re-renders without the action), error shown.
 *  CONTENT_NOT_READY→ item refetched so processing state is current, error shown.
 *  network failure  → outcome UNKNOWN. We never assume success or failure, and never
 *                     auto-retry. We re-read the item from the server ("verifying"):
 *                       - in target state  → treat as success.
 *                       - not in target    → "not-applied"; user may retry (same key).
 *                       - can't reach      → "unconfirmed"; user can check again or retry
 *                                            with the same idempotency key (server dedupes).
 */
export function useStatusAction(workspaceId: string, contentId: string, title: string) {
  const client = useApolloClient();
  const toast = useToast();
  const store = usePendingActionStore();
  const key = PendingActionStore.key(workspaceId, contentId);
  const pending = usePendingStatusChange(workspaceId, contentId);
  const [lastError, setLastError] = useState<ClassifiedError | null>(null);

  const update = useCallback(
    (cache: Parameters<typeof invalidateWorkspaceContentLists>[0]) => invalidateWorkspaceContentLists(cache, workspaceId),
    [workspaceId],
  );
  const [publish] = useMutation(PUBLISH_CONTENT, { update });
  const [unpublish] = useMutation(UNPUBLISH_CONTENT, { update });

  const verify = useCallback(
    async (entry: PendingStatusChange) => {
      store.set(key, { ...entry, phase: 'verifying' });
      try {
        const { data } = await client.query({
          query: CONTENT_DETAIL_QUERY,
          variables: { workspaceId, id: contentId },
          fetchPolicy: 'network-only',
        });
        const status = data?.content?.status;
        if (status === TARGET_STATUS[entry.action]) {
          store.set(key, null);
          invalidateWorkspaceContentLists(client.cache, workspaceId);
          toast({
            tone: 'success',
            title: `${VERB[entry.action].done} “${title}”`,
            description: 'Confirmed with the server after a connection problem. No duplicate request was sent.',
          });
        } else if (status) {
          store.set(key, { ...entry, phase: 'not-applied' });
        } else {
          store.set(key, { ...entry, phase: 'unconfirmed' });
        }
      } catch {
        store.set(key, { ...entry, phase: 'unconfirmed' });
      }
    },
    [client, contentId, key, store, title, toast, workspaceId],
  );

  const run = useCallback(
    async (action: StatusAction) => {
      const current = store.get(key);
      if (current?.phase === 'submitting' || current?.phase === 'verifying') return; // no double-submit

      // Retrying the same action after an uncertain outcome reuses its key.
      const idempotencyKey = current && current.action === action ? current.idempotencyKey : createIdempotencyKey();
      const entry: PendingStatusChange = { action, idempotencyKey, phase: 'submitting' };
      store.set(key, entry);
      setLastError(null);

      try {
        const variables = { workspaceId, id: contentId, idempotencyKey };
        await (action === 'PUBLISH' ? publish({ variables }) : unpublish({ variables }));
        store.set(key, null);
        toast({ tone: 'success', title: `${VERB[action].done} “${title}”` });
      } catch (error) {
        const classified = classifyError(error);
        if (classified.outcomeUncertain) {
          await verify(entry);
          return;
        }

        store.set(key, null);
        setLastError(classified);

        if (classified.kind === 'FORBIDDEN') {
          // The inline error explains the rejection; refreshing permissions re-renders the UI
          // and RoleChangeNotifier announces the new role, so no extra toast here.
          await refreshPermissions(client, workspaceId);
        } else if (classified.kind === 'CONTENT_NOT_READY' || classified.kind === 'NOT_FOUND') {
          void client
            .query({ query: CONTENT_DETAIL_QUERY, variables: { workspaceId, id: contentId }, fetchPolicy: 'network-only' })
            .catch(() => undefined);
          toast({ tone: 'warning', title: `Couldn’t ${VERB[action].doing}`, description: classified.message });
        } else {
          toast({ tone: 'error', title: `Couldn’t ${VERB[action].doing}`, description: classified.message });
        }
      }
    },
    [client, contentId, key, publish, store, title, toast, unpublish, verify, workspaceId],
  );

  const checkAgain = useCallback(() => {
    if (pending) void verify(pending);
  }, [pending, verify]);

  const dismiss = useCallback(() => store.set(key, null), [key, store]);

  return { pending, lastError, clearError: () => setLastError(null), run, checkAgain, dismiss };
}

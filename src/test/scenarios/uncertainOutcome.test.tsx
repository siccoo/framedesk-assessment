import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../renderApp';

const ROUTE = '/w/ws_northwind/content/nw-107';

async function clickPublish(user: ReturnType<typeof renderApp>['user']) {
  const publish = await screen.findByRole('button', { name: 'Publish' });
  await waitFor(() => expect(publish).toBeEnabled());
  await user.click(publish);
}

const publishRequests = (server: ReturnType<typeof renderApp>['server']) =>
  server.log.filter((e) => e.kind === 'request' && e.message.startsWith('PublishContent'));

describe('Scenario C — publish succeeds on the server but the client times out', () => {
  it('verifies the real outcome instead of guessing, and does not resend the mutation', async () => {
    const { server, user } = renderApp({
      route: ROUTE,
      settings: { baseLatencyMs: 40, timeoutNextStatusMutation: true, timeoutAfterMs: 120 },
    });
    await clickPublish(user);

    // In-flight: neither the old nor an assumed new state is presented as final.
    expect(await screen.findByRole('button', { name: /Publishing…/ })).toBeDisabled();
    expect(await screen.findByText(/Checking whether the change went through/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unpublish' })).not.toBeInTheDocument();

    // Reconciled from server state.
    expect(await screen.findByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
    expect(screen.getByText(/Confirmed with the server after a connection problem/)).toBeInTheDocument();
    expect(server.commits.publishContent).toBe(1);
    expect(publishRequests(server)).toHaveLength(1);
  });

  it('shows "unconfirmed" when it cannot verify, and a retry is de-duplicated by the server', async () => {
    const { server, user } = renderApp({
      route: ROUTE,
      settings: { baseLatencyMs: 20, timeoutNextStatusMutation: true, timeoutAfterMs: 80 },
    });
    await clickPublish(user);

    // The request reached the server; then the network goes away before we can verify.
    await waitFor(() => expect(publishRequests(server)).toHaveLength(1));
    server.updateSettings({ offline: true });

    expect(await screen.findByText('We couldn’t confirm whether this was published')).toBeInTheDocument();
    expect(screen.getAllByText('Status unconfirmed').length).toBeGreaterThan(0);

    // Back online: retrying reuses the idempotency key, so the server does not publish twice.
    server.updateSettings({ offline: false });
    await user.click(screen.getByRole('button', { name: 'Retry publish' }));

    expect(await screen.findByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
    expect(server.commits.publishContent).toBe(1);
    expect(server.log.some((e) => e.message.includes('duplicate key'))).toBe(true);
  });
});

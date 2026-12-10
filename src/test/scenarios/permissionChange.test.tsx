import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { refreshPermissions } from '../../apollo/cacheUpdates';
import { renderApp } from '../renderApp';

const ROUTE = '/w/ws_northwind/content/nw-107';

async function findEnabledPublishButton() {
  const button = await screen.findByRole('button', { name: 'Publish' });
  await waitFor(() => expect(button).toBeEnabled()); // permissions resolved as Owner
  return button;
}

describe('Scenario B — permissions change while the page is open', () => {
  it('handles a publish the server rejects after a silent downgrade to Editor', async () => {
    const { server, user } = renderApp({ route: ROUTE });
    const publish = await findEnabledPublishButton();

    // Role changes on the server only; the client still believes it is an Owner.
    server.setRole('ws_northwind', 'EDITOR');
    await user.click(publish);

    // The rejection is explained…
    expect(await screen.findByText(/doesn’t allow you to publish content/)).toBeInTheDocument();
    // …permissions are refreshed and the UI adapts without a reload…
    await waitFor(() => expect(screen.getByTestId('current-role')).toHaveTextContent('Editor'));
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Publish' })).toHaveAccessibleDescription('Only workspace owners can publish content.');
    // …and nothing changed server-side, nor is a false "Published" shown.
    expect(server.state.content.find((c) => c.id === 'nw-107')?.status).toBe('DRAFT');
    expect(server.commits.publishContent).toBeUndefined();
    expect(screen.queryByText('Published')).not.toBeInTheDocument();
  });

  it('locks an open edit form when the user is downgraded to Viewer', async () => {
    const { server, client, user } = renderApp({ route: ROUTE });
    await findEnabledPublishButton();
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    await user.type(screen.getByLabelText('Title'), ' (draft edit)');

    server.setRole('ws_northwind', 'VIEWER');
    await act(() => refreshPermissions(client, 'ws_northwind')); // e.g. a poll or push lands

    expect(await screen.findByText('You can no longer edit this item')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    // The user's unsaved text is preserved for reference.
    expect(screen.getByLabelText('Title')).toHaveValue('Interview: The New Transit Chief (draft edit)');
  });
});

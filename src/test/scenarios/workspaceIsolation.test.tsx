import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp, wait } from '../renderApp';

const NORTHWIND_TITLE = 'Election Night Live: Results Desk';
const LUMEN_TITLE = 'Brand Film — Atlas Outdoor';

describe('Scenario A — switching workspace while a request is pending', () => {
  it('never renders the delayed response from the previous workspace', async () => {
    const { server, user } = renderApp({
      route: '/w/ws_lumen',
      settings: { slowWorkspaceId: 'ws_northwind', slowLatencyMs: 1200 },
    });
    await screen.findByText(LUMEN_TITLE);

    // Start loading Northwind (slow), then switch back to Lumen before it resolves.
    await user.click(screen.getByRole('link', { name: /Northwind News/ }));
    expect(await screen.findByText('Loading content…')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Lumen Studios/ }));
    await screen.findByText(LUMEN_TITLE);
    // Precondition: the switch happened while Northwind's request was still in flight.
    expect(server.log.some((e) => e.kind === 'dropped')).toBe(false);

    // Let Northwind's response come back from the server.
    await waitFor(() => expect(server.log.some((e) => e.kind === 'dropped' && e.message.includes('Northwind'))).toBe(true), {
      timeout: 3000,
    });
    await wait(50);

    const results = screen.getByRole('region', { name: 'Content items' });
    expect(within(results).queryByText(NORTHWIND_TITLE)).not.toBeInTheDocument();
    expect(within(results).getAllByRole('row')).toHaveLength(1 + 8); // header + Lumen's 8 items
    expect(screen.getByText('Lumen Studios', { selector: 'p' })).toBeInTheDocument();
  });

  it('keeps each workspace’s permissions separate', async () => {
    const { user } = renderApp({ route: '/w/ws_northwind' });
    await waitFor(() => expect(screen.getByTestId('current-role')).toHaveTextContent('Owner'));

    await user.click(screen.getByRole('link', { name: /Lumen Studios/ }));
    await waitFor(() => expect(screen.getByTestId('current-role')).toHaveTextContent('Editor'));
    // Switch back: Northwind's permissions are now cached, so the role flips instantly.
    await user.click(screen.getByRole('link', { name: /Northwind News/ }));
    await waitFor(() => expect(screen.getByTestId('current-role')).toHaveTextContent('Owner'));
    // Different roles in different workspaces is not a "role change".
    await wait(50);
    expect(screen.queryByText(/Your role changed/)).not.toBeInTheDocument();
  });
});

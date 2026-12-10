import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../renderApp';

describe('Content list — cache consistency, partial responses and failures', () => {
  it('drops a newly published item from a cached "Draft" list', async () => {
    const { user } = renderApp({ route: '/w/ws_northwind?status=DRAFT' });
    await user.click(await screen.findByRole('link', { name: 'Interview: The New Transit Chief' }));

    const publish = await screen.findByRole('button', { name: 'Publish' });
    await waitFor(() => expect(publish).toBeEnabled());
    await user.click(publish);
    await screen.findByRole('button', { name: 'Unpublish' });

    await user.click(screen.getByRole('link', { name: /Content library/ }));
    const results = await screen.findByRole('region', { name: 'Content items' });
    await waitFor(() => expect(within(results).queryByText('Inside the Port Expansion Deal')).toBeInTheDocument());
    expect(within(results).queryByText('Interview: The New Transit Chief')).not.toBeInTheDocument();
  });

  it('renders partial data with a warning when some fields fail', async () => {
    renderApp({ settings: { degradedThumbnails: true } });
    await screen.findByText('Election Night Live: Results Desk');

    expect(await screen.findByText('Some thumbnails couldn’t be loaded')).toBeInTheDocument();
    expect(screen.getAllByTitle('Thumbnail unavailable').length).toBeGreaterThan(0);
    expect(within(screen.getByRole('region', { name: 'Content items' })).getAllByRole('row')).toHaveLength(1 + 9);
  });

  it('shows a retryable error when the list request fails', async () => {
    const { user } = renderApp({ settings: { failNextContentQuery: true } });
    expect(await screen.findByText('Couldn’t load content')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Election Night Live: Results Desk')).toBeInTheDocument();
  });

  it('filters by search text via the server', async () => {
    const { user } = renderApp();
    await screen.findByText('Election Night Live: Results Desk');
    await user.type(screen.getByRole('searchbox', { name: 'Search content' }), 'harbour');

    await waitFor(() => expect(screen.queryByText('Election Night Live: Results Desk')).not.toBeInTheDocument());
    expect(screen.getByText('Photo Essay: Harbour at Dawn')).toBeInTheDocument();
  });
});

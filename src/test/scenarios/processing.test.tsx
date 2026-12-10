import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../renderApp';

const ROUTE = '/w/ws_northwind/content/nw-104';
const PROCESSING_REASON = /still processing \(62%\)\. You can publish it once processing completes/;

describe('Scenario D — publishing content that is still processing', () => {
  it('disables publishing and explains why', async () => {
    renderApp({ route: ROUTE });
    await screen.findByRole('heading', { name: 'Flood Recovery: One Year On' });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toHaveAccessibleDescription(PROCESSING_REASON));
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    expect(screen.getByRole('progressbar', { name: 'Processing progress' })).toHaveAttribute('aria-valuenow', '62');
  });

  it('is rejected by the server even when client-side checks are bypassed', async () => {
    const { server, user } = renderApp({ route: ROUTE, settings: { bypassClientGuards: true } });
    const publish = await screen.findByRole('button', { name: 'Publish' });
    await user.click(publish);

    expect(await screen.findByRole('alert')).toHaveTextContent(/is still processing \(62%\)\. It can be published once processing completes/);
    expect(server.commits.publishContent).toBeUndefined();
    expect(server.state.content.find((c) => c.id === 'nw-104')?.status).toBe('DRAFT');
  });

  it('becomes publishable when processing finishes, without a reload', async () => {
    const { server } = renderApp({ route: ROUTE });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toHaveAccessibleDescription(PROCESSING_REASON));

    server.completeProcessing('nw-104');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled(), { timeout: 4000 });
  });
});

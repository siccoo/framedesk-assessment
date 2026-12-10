import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createApolloClient } from '../apollo/createApolloClient';
import { AppProviders } from '../app/AppProviders';
import { AppRoutes } from '../app/AppRoutes';
import { createMockLink } from '../mocks/mockLink';
import { MockServer, type ScenarioSettings } from '../mocks/server';

export const FIXED_NOW = Date.parse('2026-12-10T10:00:00Z');

/**
 * Renders the real app (routes, Apollo cache, mock link, resolvers) against a fresh,
 * isolated mock backend. Only latency is shortened. Nothing is mocked at module level.
 */
export function renderApp({ route = '/w/ws_northwind', settings = {} }: { route?: string; settings?: Partial<ScenarioSettings> } = {}) {
  const server = new MockServer({ settings: { baseLatencyMs: 10, ...settings }, now: () => FIXED_NOW });
  const client = createApolloClient(createMockLink(server));
  const user = userEvent.setup();
  const utils = render(
    <AppProviders client={client} server={server}>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
  return { server, client, user, ...utils };
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

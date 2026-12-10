import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { createApolloClient } from './apollo/createApolloClient';
import { AppProviders } from './app/AppProviders';
import { AppRoutes } from './app/AppRoutes';
import { ScenarioLab } from './features/scenarios/ScenarioLab';
import { createMockLink } from './mocks/mockLink';
import { MockServer } from './mocks/server';
import './styles/global.css';

const server = new MockServer();
const client = createApolloClient(createMockLink(server));
const showScenarioLab = import.meta.env.VITE_SCENARIO_LAB !== 'false';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders client={client} server={server}>
      <BrowserRouter>
        <AppRoutes />
        {showScenarioLab && <ScenarioLab />}
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);

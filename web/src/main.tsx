// Alkern DDOS front end: hash routes (#/dashboard, #/alerts, …).
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AutoContext } from '@/lib/api';
import { AppShell, NAV } from '@/components/AppShell';
import { AlertDrawerHost } from '@/components/AlertDrawer';
import { Dashboard } from '@/pages/Dashboard';
import { Alerts } from '@/pages/Alerts';
import { Mitigations } from '@/pages/Mitigations';
import { Traffic } from '@/pages/Traffic';
import { Inventory } from '@/pages/Inventory';
import { Reports } from '@/pages/Reports';

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } } });
const PAGES: Record<string, () => React.ReactElement> = { dashboard: Dashboard, alerts: Alerts, mitigations: Mitigations, traffic: Traffic, inventory: Inventory, reports: Reports };
const ROUTES = new Set(NAV.flatMap(([, items]) => items.map(([k]) => k)));

function useRoute() {
  const read = () => { const r = location.hash.replace(/^#\/?/, '').split('?')[0]; return ROUTES.has(r) ? r : 'dashboard'; };
  const [route, setRoute] = React.useState(read);
  React.useEffect(() => { const on = () => setRoute(read()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  return route;
}

function App() {
  const route = useRoute();
  const [auto, setAuto] = React.useState(true);
  const [paused, setPaused] = React.useState(false);
  const Page = PAGES[route];
  return (
    <AutoContext.Provider value={{ auto, setAuto, paused, setPaused }}>
      <AlertDrawerHost>
        <AppShell route={route}><Page /></AppShell>
      </AlertDrawerHost>
    </AutoContext.Provider>
  );
}

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={qc}><App /></QueryClientProvider>);

// App shell: collapsible sidebar (wordmark, grouped nav), top bar, scrolling main.
import * as React from 'react';
import { useQuery, useQueryClient, useIsFetching } from '@tanstack/react-query';
import { LayoutGrid, Bell, ShieldCheck, Activity, Router, FileText, PanelLeftClose, PanelLeftOpen, ChevronRight, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api, refreshAll, useLastUpdate, AutoContext } from '@/lib/api';
import { fmtTime } from '@/lib/format';
import { Button } from '@/components/ui';

export const NAV: [string, [string, string, React.ComponentType<{ className?: string }>][]][] = [
  ['Monitor', [['dashboard', 'Dashboard', LayoutGrid], ['alerts', 'Alerts', Bell], ['mitigations', 'Mitigations', ShieldCheck], ['traffic', 'Traffic', Activity]]],
  ['Configure', [['inventory', 'Inventory', Router], ['reports', 'Reports', FileText]]],
];

const COLLAPSED = 'sidebar-collapsed';
const readCollapsed = () => { try { return localStorage.getItem(COLLAPSED) === '1'; } catch { return false; } };

type Status = { version: string; demo?: boolean; sl: { configured: boolean; console: string | null } };

function Connection() {
  const st = useQuery({ queryKey: ['status'], queryFn: () => api<Status>('/api/status'), staleTime: Infinity });
  const about = useQuery({ queryKey: ['about'], enabled: !!st.data?.sl.configured && !st.data?.demo, queryFn: () => api<unknown>('/api/sl/about'), staleTime: 5 * 60_000 });
  if (st.data?.demo) return (
    <span className="flex items-center gap-2 text-xs text-fg-2" title="Started with DEMO=1: generated data for a fictional network. No Sightline leader is contacted.">
      <span className="inline-flex items-center gap-1.5 rounded border border-brand/40 bg-brand/15 px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wider text-fg">
        <span className="size-1.5 rounded-full bg-brand" />Demo data</span>
      Acme Networks (fictional) · no leader connected</span>
  );
  if (st.data && !st.data.sl.configured) return <span className="text-xs text-critical-text">Not configured: set SL_URL and SL_API_TOKEN in .env</span>;
  if (about.isError) return <span className="text-xs text-critical-text">Key check failed: {(about.error as Error).message}</span>;
  if (about.data) return <span className="flex items-center gap-1.5 text-xs text-fg-2"><span className="size-1.5 rounded-full bg-healthy" />Key OK · {st.data?.sl.console}</span>;
  return <span className="text-xs text-muted">Checking Sightline…</span>;
}

export function AppShell({ route, children }: { route: string; children: React.ReactNode }) {
  const [small, setSmall] = React.useState(readCollapsed);
  const toggle = () => setSmall(v => { try { localStorage.setItem(COLLAPSED, v ? '0' : '1'); } catch { /* optional */ } return !v; });
  const qc = useQueryClient();
  const fetching = useIsFetching() > 0;
  const last = useLastUpdate();
  const { auto, setAuto } = React.useContext(AutoContext);
  const crumb = NAV.flatMap(([g, items]) => items.map(([k, l]) => ({ g, k, l }))).find(x => x.k === route);
  return (
    <div className={cn('grid h-screen grid-rows-[100%] overflow-hidden', small ? 'grid-cols-[60px_1fr]' : 'grid-cols-[224px_1fr]')}>
      <aside className="flex min-h-0 flex-col border-r border-border/60 bg-surface">
        <div className={cn('flex items-center gap-2.5 border-b border-border/60 py-4', small ? 'justify-center px-2' : 'px-4')}>
          <img src="/assets/logo.svg" alt="" className="size-7 object-contain" />
          {!small && <span className="flex items-baseline gap-2" title="Alkern DDOS">
            <span className="bg-gradient-to-r from-fg via-primary-text to-primary bg-clip-text text-[20px] font-bold leading-none tracking-tight text-transparent">Alkern</span>
            <span className="text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-brand">DDOS</span>
          </span>}
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {NAV.map(([group, items]) => (
            <div key={group} className="mb-3">
              {small ? <div className="mx-2 mb-2 h-px bg-border/60" /> : <div className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wider text-muted">{group}</div>}
              {items.map(([key, label, Icon]) => (
                <a key={key} href={`#/${key}`} title={small ? label : undefined} aria-label={label}
                  className={cn('relative flex h-8 items-center gap-2.5 rounded px-2 text-fg-2 hover:bg-elevated hover:text-fg', small && 'justify-center',
                    route === key && 'bg-elevated text-fg before:absolute before:-left-2 before:top-1.5 before:h-5 before:w-0.5 before:rounded before:bg-brand')}>
                  <Icon className="size-4 shrink-0" />{!small && <span className="flex-1">{label}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className={cn('flex items-center gap-2 border-t border-border/60 py-2', small ? 'justify-center px-2' : 'px-4')}>
          {!small && <span className="flex-1 truncate text-2xs text-muted">Read-only · Sightline</span>}
          <button type="button" onClick={toggle} className="rounded p-1.5 text-muted hover:bg-elevated hover:text-fg" aria-label={small ? 'Expand sidebar' : 'Collapse sidebar'} title={small ? 'Expand sidebar' : 'Collapse sidebar'}>
            {small ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}</button>
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-4 border-b border-border/60 bg-bg/80 px-6">
          {crumb && <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 whitespace-nowrap text-xs text-muted lg:flex">
            {crumb.g}<ChevronRight className="size-3" /><a href={`#/${crumb.k}`} className="text-fg-2 hover:text-fg">{crumb.l}</a></nav>}
          <Connection />
          <div className="ml-auto flex items-center gap-3">
            {last && <span className="text-2xs text-muted">Updated {fmtTime(last)} WIB</span>}
            <label className="flex items-center gap-1.5 text-xs text-fg-2"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-primary" />Auto-refresh 1 min</label>
            <Button onClick={() => refreshAll(qc)} disabled={fetching}><RefreshCw className={cn(fetching && 'animate-spin')} />Refresh</Button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-8 py-6">{children}</main>
      </div>
    </div>
  );
}

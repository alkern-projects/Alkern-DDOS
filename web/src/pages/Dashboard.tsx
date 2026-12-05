import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, useInterval } from '@/lib/api';
import { fmtDate, impact, rate } from '@/lib/format';
import type { Dashboard as D } from '@/lib/types';
import { Card, CardTitle, ErrorNote, Skeleton, Table } from '@/components/ui';
import { Bars, HoursChart } from '@/components/charts';
import { AlertLink, useOpenAlert } from '@/components/AlertDrawer';
import { cn, rowKeys } from '@/lib/utils';

function Kpi({ label, num, sub, href, onClick, accent }: { label: string; num: ReactNode; sub: string; href?: string; onClick?: () => void; accent?: boolean }) {
  const cls = 'block rounded-lg border border-border/70 bg-panel px-4 py-3 text-left transition-colors hover:border-border-strong hover:bg-panel-2';
  const body = <><div className="text-2xs font-semibold uppercase tracking-wider text-muted">{label}</div>
    <div className={cn('mt-1 text-[26px] font-semibold leading-tight tabular-nums', accent ? 'text-critical-text' : 'text-fg')}>{num}</div>
    <div className="truncate text-2xs text-fg-2">{sub}</div></>;
  return href ? <a href={href} className={cls}>{body}</a> : <button type="button" onClick={onClick} className={cls}>{body}</button>;
}

export function Dashboard() {
  const interval = useInterval();
  const open = useOpenAlert();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api<D>('/api/sl/dashboard'), refetchInterval: interval });
  if (q.isError) return <Card><ErrorNote error={q.error} /></Card>;
  if (!q.data) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-56" /></div>;
  const d = q.data, k = d.kpi;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold">Dashboard</h1>
        <p className="mt-1 text-xs text-muted">Based on the newest {d.window.alerts} alerts: {fmtDate(d.window.from)} → {fmtDate(d.window.to)}
          {d.window.alerts >= d.window.limit ? ` (limit ${d.window.limit}, raise SL_ALERT_LIMIT for a longer window)` : ''}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Ongoing alerts" num={k.ongoing} sub={`${k.ongoingHigh} high`} href="#/alerts" accent={k.ongoingHigh > 0} />
        <Kpi label="Alerts in window" num={k.alerts} sub={`${k.high} high`} href="#/alerts" />
        <Kpi label="Targets" num={k.targets} sub="distinct IPs / prefixes" href="#/alerts" />
        <Kpi label="Peak impact" num={rate(k.peak?.bps, 'bps') || '-'} sub={k.peak ? `#${k.peak.id} · ${k.peak.target}` : ''} onClick={() => k.peak && open(k.peak.id)} />
        <Kpi label="Mitigations" num={k.mitigationsOngoing} sub={`ongoing · ${k.mitigations} listed`} href="#/mitigations" />
      </div>
      <Card><CardTitle title="Alerts per hour (WIB)" /><HoursChart list={d.perHour} /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardTitle title="Top misuse types" /><Bars list={d.topMisuse} /></Card>
        <Card><CardTitle title="Top targets" /><Bars list={d.topTargets} /></Card>
        <Card><CardTitle title="Routers in alerts" sub="Router with the biggest impact per alert. Router / TMS health is not in the Web Services API." /><Bars list={d.topRouters} /></Card>
        <Card><CardTitle title="Managed objects" /><Bars list={d.topManagedObjects} /></Card>
      </div>
      <Card className="pb-1">
        <CardTitle title="Ongoing high alerts" />
        <Table head={['Alert', 'Target', 'Misuse types', 'Impact', 'Router', 'Start']} empty={!d.ongoingHigh.length && 'No ongoing high alerts.'}>
          {d.ongoingHigh.map(a => (
            <tr key={a.id} {...rowKeys} onClick={() => open(a.id)} className="cursor-pointer hover:bg-panel-2/60">
              <td className="whitespace-nowrap"><AlertLink id={a.id} /> <span className="text-2xs text-muted">{a.direction}</span></td><td className="min-w-[190px] max-w-[260px] break-all font-mono text-xs">{a.target}</td>
              <td className="text-xs">{a.misuse}</td><td className="text-xs">{impact(a)}</td><td className="text-xs">{a.router}</td><td className="whitespace-nowrap text-xs">{fmtDate(a.start)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

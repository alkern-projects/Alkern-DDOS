// Alert detail drawer, opened from any page (Dashboard, Alerts, Mitigations) through AlertContext.
import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { api, AutoContext } from '@/lib/api';
import { fmtDate, rate } from '@/lib/format';
import type { AlertDetail } from '@/lib/types';
import { Sheet, Importance, Skeleton, ErrorNote, LinkButton, Pill } from '@/components/ui';
import { AreaChart } from '@/components/charts';

export const AlertContext = React.createContext<(id: string) => void>(() => {});
export const useOpenAlert = () => React.useContext(AlertContext);

export const AlertLink = ({ id }: { id: string }) => {
  const open = useOpenAlert();
  return <button type="button" onClick={e => { e.stopPropagation(); open(id); }} className="font-medium text-primary-text hover:underline">#{id}</button>;
};

const Stat = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="rounded border border-border/60 bg-surface px-3 py-2"><div className="text-2xs text-muted">{k}</div><div className="mt-0.5 text-[15px] font-semibold text-fg">{v}</div></div>;
const KV = ({ k, v }: { k: string; v?: React.ReactNode }) => (v || v === 0 ? <><dt className="text-muted">{k}</dt><dd className="text-fg">{v}</dd></> : null);
const Section = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="border-t border-border/60 px-5 py-4"><h4 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-muted">{title}</h4>{children}</section>;

function Body({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['alert', id], queryFn: () => api<AlertDetail>(`/api/sl/alerts/${encodeURIComponent(id)}`) });
  if (q.isError) return <ErrorNote error={q.error} />;
  if (!q.data) return <div className="space-y-3 p-5"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40" /></div>;
  const a = q.data, key = a.unit === 'pps' ? 'pps' : 'bps';
  const vals = a.points.map(p => p[key]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="px-5 pb-4 pr-12 pt-4">
        <div className="text-2xs text-muted">{a.type}</div>
        <h2 className="mt-1 flex items-center gap-2 text-[17px] font-semibold">Alert #{a.id} <Importance value={a.importance} /></h2>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-2">
          {a.ongoing ? <Pill tone="bad">Ongoing</Pill> : <span>Ended {fmtDate(a.stop)}</span>}<span>· started {fmtDate(a.start)}</span>
          <LinkButton href={a.link} target="_blank" rel="noopener" className="ml-auto"><ExternalLink />Open in Sightline</LinkButton>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          <Stat k="Max bps" v={rate(a.bps, 'bps') || '-'} /><Stat k="Max pps" v={rate(a.pps, 'pps') || '-'} />
          <Stat k="Severity" v={a.severity != null ? `${a.severity}%` : '-'} /><Stat k="Direction" v={a.direction || '-'} />
        </div>
      </div>
      <Section title="Impact">
        {vals.length < 2 ? <p className="text-xs text-muted">No impact series recorded.</p> : <>
          <AreaChart a={vals} threshold={a.threshold} height="h-32" />
          <div className="mt-1 flex justify-between text-2xs text-muted"><span>{fmtDate(a.start)}</span>
            <span>peak {rate(Math.max(...vals), key)}{a.threshold ? ` · threshold ${rate(a.threshold, a.unit)} (dashed)` : ''}</span><span>{a.stop ? fmtDate(a.stop) : 'now'}</span></div></>}
      </Section>
      <Section title="Details">
        <dl className="grid grid-cols-[160px_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <KV k="Target" v={<span className="font-mono">{a.target}</span>} /><KV k="Managed object" v={a.managedObject} />
          <KV k="Misuse types" v={a.misuse} /><KV k="Router (max impact)" v={a.router} />
          <KV k="Threshold" v={a.threshold ? rate(a.threshold, a.unit) : ''} /><KV k="Fast detected" v={a.fast ? 'Yes' : 'No'} />
        </dl>
      </Section>
      <Section title="Annotations">
        {a.annotations.length ? <div className="space-y-2">{a.annotations.map((n, i) => (
          <div key={i} className="rounded border border-border/60 bg-surface px-3 py-2 text-[13px]"><div className="text-2xs text-muted">{fmtDate(n.at)} · {n.author}</div><div className="mt-1 whitespace-pre-wrap">{n.text}</div></div>
        ))}</div> : <p className="text-xs text-muted">None</p>}
      </Section>
    </div>
  );
}

export function AlertDrawerHost({ children }: { children: React.ReactNode }) {
  const [id, setId] = React.useState<string | null>(null);
  const { setPaused } = React.useContext(AutoContext);
  React.useEffect(() => setPaused(id != null), [id, setPaused]);
  return (
    <AlertContext.Provider value={setId}>
      {children}
      <Sheet open={id != null} onOpenChange={o => !o && setId(null)} title={`Alert #${id ?? ''}`}>{id && <Body id={id} />}</Sheet>
    </AlertContext.Provider>
  );
}

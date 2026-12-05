import * as React from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { api, useInterval } from '@/lib/api';
import { downloadCsv, fmtDate, impact, plural, stamp } from '@/lib/format';
import type { Alerts as A } from '@/lib/types';
import { Button, Card, ErrorNote, Importance, Input, Meta, Pill, Select, Table, Toolbar } from '@/components/ui';
import { AlertLink, useOpenAlert } from '@/components/AlertDrawer';
import { rowKeys } from '@/lib/utils';

const CSV_COLS: [string, string][] = [['id', 'ID'], ['importance', 'Importance'], ['type', 'Type'], ['direction', 'Direction'], ['target', 'Target'], ['managedObject', 'Managed object'],
  ['misuse', 'Misuse types'], ['bps', 'bps'], ['pps', 'pps'], ['severity', 'Severity %'], ['router', 'Router'], ['start', 'Start'], ['stop', 'Stop'], ['ongoing', 'Ongoing']];

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export function Alerts() {
  const [scope, setScope] = React.useState<'1' | '0'>('1');
  const [imp, setImp] = React.useState<'' | 'High' | 'Medium'>('');
  const [dir, setDir] = React.useState<'' | 'Incoming' | 'Outgoing'>('');
  const [text, setText] = React.useState('');
  const q = useDebounced(text.trim());
  const params = new URLSearchParams({ ongoing: scope, importance: imp, direction: dir, q });
  const interval = useInterval();
  const open = useOpenAlert();
  const r = useQuery({ queryKey: ['alerts', params.toString()], queryFn: () => api<A>(`/api/sl/alerts?${params}`), refetchInterval: interval, placeholderData: keepPreviousData });
  const [busy, setBusy] = React.useState(false);
  const csv = async () => {
    setBusy(true);
    try { const all = await api<A>(`/api/sl/alerts?${params}&all=1`); downloadCsv(`xddos-alerts-${stamp()}.csv`, CSV_COLS, all.alerts); }
    catch (e) { window.console.error(e); } finally { setBusy(false); }
  };
  const d = r.data;
  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-semibold">Alerts</h1>
      <Card className="pb-1">
        <Toolbar>
          <label className="relative min-w-[280px] flex-1"><Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
            <Input value={text} onChange={e => setText(e.target.value)} placeholder="Search ID, target, managed object, misuse, router…" className="pl-8" spellCheck={false} /></label>
          <Select label="Status" value={scope} onChange={setScope} options={[['1', 'Ongoing'], ['0', 'All in window']]} />
          <Select label="Importance" value={imp} onChange={setImp} options={[['', 'Any importance'], ['High', 'High'], ['Medium', 'Medium and up']]} />
          <Select label="Direction" value={dir} onChange={setDir} options={[['', 'Both directions'], ['Incoming', 'Incoming'], ['Outgoing', 'Outgoing']]} />
          <Button onClick={csv} disabled={busy} title="Every alert that matches the filters"><Download />CSV</Button>
        </Toolbar>
        {d && <Meta>{plural(d.count, 'alert')}{d.shown < d.count ? ` (first ${d.shown} shown, CSV has all)` : ''} · window: newest {d.window.alerts} alerts since {fmtDate(d.window.from)}</Meta>}
        {r.isError ? <ErrorNote error={r.error} /> : (
          <Table head={['Importance', 'Alert', 'Target', 'Managed object', 'Misuse types', 'Impact', 'Start', 'Status']} empty={d ? !d.alerts.length && 'No alerts match.' : 'Loading…'}>
            {d?.alerts.map(a => (
              <tr key={a.id} {...rowKeys} onClick={() => open(a.id)} className="cursor-pointer hover:bg-panel-2/60">
                <td><Importance value={a.importance} /></td>
                <td className="min-w-[170px]"><span className="whitespace-nowrap"><AlertLink id={a.id} /> <span className="text-2xs text-muted">{a.direction}</span></span><div className="text-2xs text-muted">{a.type}</div></td>
                <td className="min-w-[160px] max-w-[240px] break-all font-mono text-xs">{a.target}</td><td>{a.managedObject}</td><td className="text-xs">{a.misuse}</td>
                <td className="text-xs"><span className="whitespace-nowrap">{impact(a)}</span>{a.severity != null && <div className="min-w-[140px] text-muted">{a.severity}% severity{a.router ? ` · ${a.router}` : ''}</div>}</td>
                <td className="whitespace-nowrap text-xs">{fmtDate(a.start)}</td>
                <td className="whitespace-nowrap text-xs">{a.ongoing ? <Pill tone="bad">Ongoing</Pill> : `Ended ${fmtDate(a.stop)}`}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

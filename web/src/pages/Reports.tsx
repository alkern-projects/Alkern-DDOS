import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDate, saveBlob } from '@/lib/format';
import type { Report } from '@/lib/types';
import { Button, Card, CardTitle, ErrorNote, Table } from '@/components/ui';

// Downloads go through fetch so a Sightline error is shown instead of being saved as a file.
function Download({ name, time, onError }: { name: string; time: string; onError: (m: string) => void }) {
  const [busy, setBusy] = React.useState('');
  const get = async (format: string) => {
    setBusy(format);
    try {
      const r = await fetch(`/api/sl/reports/download?${new URLSearchParams({ name, time, format })}`);
      if (!r.ok) return onError((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
      const file = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'report';
      saveBlob(await r.blob(), file);
    } finally { setBusy(''); }
  };
  return <div className="flex gap-1.5">{['pdf', 'csv', 'xml'].map(f => <Button key={f} onClick={() => get(f)} disabled={!!busy}>{busy === f ? '…' : f.toUpperCase()}</Button>)}</div>;
}

export function Reports() {
  const q = useQuery({ queryKey: ['reports'], queryFn: () => api<{ configured: Report[]; results: Report[] }>('/api/sl/reports') });
  const [err, setErr] = React.useState('');
  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-semibold">Reports</h1>
      {err && <ErrorNote error={new Error(err)} />}
      {q.isError ? <Card><ErrorNote error={q.error} /></Card> : <>
        <Card className="pb-1">
          <CardTitle title="Configured reports" sub="Download the latest result (wizard reports only; Sightline cannot export classic reports here). Alkern DDOS never runs (queues) reports." />
          <Table head={['Name', 'Type', 'Schedule', 'Download latest']} empty={q.data ? !q.data.configured.length && 'No configured reports.' : 'Loading…'}>
            {q.data?.configured.map((r, i) => (
              <tr key={(r.id ?? r.name ?? '') + i} className="hover:bg-panel-2/60">
                <td>{r.name || r.id}{r.description && <div className="text-2xs text-muted">{r.description}</div>}</td>
                <td className="text-xs">{r.type}</td><td className="text-xs">{r.schedule || 'Not scheduled'}</td>
                <td><Download name={r.name || r.id || ''} time="last" onError={setErr} /></td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card className="pb-1">
          <CardTitle title="Report results" />
          <Table head={['Name', 'Type', 'Query', 'Ran', 'By', 'Download']} empty={q.data ? !q.data.results.length && 'No results.' : 'Loading…'}>
            {q.data?.results.map((r, i) => (
              <tr key={(r.id ?? r.name ?? '') + i} className="hover:bg-panel-2/60">
                <td>{r.name || r.id}</td><td className="text-xs">{r.type}</td><td className="text-xs">{r.query}</td>
                <td className="whitespace-nowrap text-xs">{fmtDate(r.at)}</td><td className="text-xs">{r.requested_by}</td>
                <td><Download name={r.name || r.id || ''} time={r.request_time || 'last'} onError={setErr} /></td>
              </tr>
            ))}
          </Table>
        </Card></>}
    </div>
  );
}

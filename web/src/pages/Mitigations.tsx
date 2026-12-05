import { useQuery } from '@tanstack/react-query';
import { api, useInterval } from '@/lib/api';
import { dur, fmtDate, plural } from '@/lib/format';
import type { Mitigation } from '@/lib/types';
import { Card, ErrorNote, Meta, Pill, Table } from '@/components/ui';
import { AlertLink } from '@/components/AlertDrawer';

export function Mitigations() {
  const interval = useInterval();
  const q = useQuery({ queryKey: ['mitigations'], queryFn: () => api<{ count: number; ongoing: number; mitigations: Mitigation[] }>('/api/sl/mitigations'), refetchInterval: interval });
  const rows = [...(q.data?.mitigations ?? [])].sort((a, b) => Number(b.ongoing) - Number(a.ongoing) || String(b.start).localeCompare(a.start));
  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-semibold">Mitigations</h1>
      <Card className="pb-1">
        {q.data && <Meta>{plural(q.data.count, 'mitigation')} listed by Sightline · {q.data.ongoing} ongoing</Meta>}
        {q.isError ? <ErrorNote error={q.error} /> : (
          <Table head={['Type', 'Name', 'Alert', 'Managed object', 'Start', 'Duration', 'Status']} empty={q.data ? !rows.length && 'No mitigations.' : 'Loading…'}>
            {rows.map((m, i) => (
              <tr key={`${m.name}-${m.start}-${i}`} className="hover:bg-panel-2/60">
                <td><Pill>{m.type}</Pill>{m.auto && <div className="text-2xs text-muted">auto</div>}</td>
                <td>{m.name}{m.description && m.description !== m.name && <div className="text-2xs text-muted">{m.description}</div>}{m.user && <div className="text-2xs text-muted">by {m.user}</div>}</td>
                <td>{m.alertId && <AlertLink id={m.alertId} />}</td>
                <td>{m.managedObject}</td>
                <td className="whitespace-nowrap text-xs">{fmtDate(m.start)}</td>
                <td className="text-xs">{m.duration ? dur(m.duration) : ''}</td>
                <td className="whitespace-nowrap text-xs">{m.ongoing ? <Pill tone="good">Running</Pill> : `Stopped ${fmtDate(m.stop)}`}{m.learning && <div className="text-muted">learning</div>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

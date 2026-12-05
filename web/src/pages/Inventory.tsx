import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { downloadCsv } from '@/lib/format';
import { Button, Card, ErrorNote, Input, Meta, Select, Table, Toolbar } from '@/components/ui';
import { cn } from '@/lib/utils';

type Kind = 'routers' | 'tms-ports' | 'managed-objects';
type Row = Record<string, string>;
const COLS: Record<Kind, [string, string][]> = {
  routers: [['name', 'Name'], ['description', 'Description'], ['snmp_ip', 'SNMP IP'], ['flow_export_ip', 'Flow export IP'], ['flow_sample_rate', 'Sample rate'], ['bgp_ip', 'BGP IP'], ['bgp_as', 'BGP AS'], ['collector', 'Collector'], ['tags', 'Tags'], ['flags', 'Capabilities']],
  'tms-ports': [['name', 'Name'], ['device', 'TMS'], ['type', 'Type'], ['description', 'Description'], ['address', 'Address'], ['nexthop', 'Next hop'], ['vlan', 'VLAN'], ['physical_ports', 'Physical ports'], ['action_mitigate', 'Mitigate']],
  'managed-objects': [['name', 'Name'], ['family', 'Family'], ['match_type', 'Match type'], ['match', 'Match'], ['parent_name', 'Parent'], ['num-children', 'Children'], ['tags', 'Tags'], ['description', 'Description']],
};
const value = (r: Row, k: string) => (k === 'flags' ? ['flowspec', 'blackhole', 'v6'].filter(c => /^(1|t|true|on)$/i.test(r[`capability_${c}`] || '')).join(', ') : r[k] ?? '');
const mono = (k: string) => /(^|_)ip$|address|hop|^match$/.test(k);

export function Inventory() {
  const [kind, setKind] = React.useState<Kind>('routers');
  const [text, setText] = React.useState('');
  const q = useQuery({ queryKey: ['inventory', kind], queryFn: () => api<{ rows: Row[] }>(`/api/sl/inventory/${kind}`) });
  const cols = COLS[kind], all = q.data?.rows ?? [];
  const s = text.trim().toLowerCase();
  const rows = s ? all.filter(r => Object.values(r).some(v => String(v).toLowerCase().includes(s))) : all;
  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-semibold">Inventory</h1>
      <Card className="pb-1">
        <Toolbar>
          <Select label="Inventory" value={kind} onChange={k => { setKind(k); setText(''); }} options={[['routers', 'Routers'], ['tms-ports', 'TMS ports'], ['managed-objects', 'Managed objects']]} />
          <label className="relative min-w-[240px] flex-1"><Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
            <Input value={text} onChange={e => setText(e.target.value)} placeholder="Search…" className="pl-8" spellCheck={false} /></label>
          <Button onClick={() => downloadCsv(`xddos-${kind}.csv`, cols, rows.map(r => Object.fromEntries(cols.map(([k]) => [k, value(r, k)]))))} disabled={!rows.length}><Download />CSV</Button>
        </Toolbar>
        {q.data && <Meta>{rows.length} of {all.length} · configuration from Sightline (secrets such as SNMP communities are never sent to the browser)</Meta>}
        {q.isError ? <ErrorNote error={q.error} /> : (
          <Table head={cols.map(c => c[1])} empty={q.data ? !rows.length && 'Nothing here.' : 'Loading…'}>
            {rows.slice(0, 1000).map((r, i) => (
              <tr key={(r.id ?? r.name ?? '') + i} className="hover:bg-panel-2/60">
                {cols.map(([k]) => <td key={k} className={cn(mono(k) ? 'font-mono text-xs' : 'text-xs', k === 'name' && 'whitespace-nowrap')}>{String(value(r, k)).slice(0, 300)}</td>)}
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

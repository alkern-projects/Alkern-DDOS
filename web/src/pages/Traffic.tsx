import * as React from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, useInterval } from '@/lib/api';
import { dur, fmtDate, rate } from '@/lib/format';
import type { Traffic as T } from '@/lib/types';
import { Card, CardTitle, ErrorNote, Meta, Select, Skeleton, Table, Toolbar } from '@/components/ui';
import { AreaChart, Mini } from '@/components/charts';

type Period = '1h' | '6h' | '24h' | '7d' | '30d';
type By = 'router' | 'interface' | 'application' | 'protocol' | 'country' | 'customer' | 'aspath' | 'tos' | 'nexthop';
const SPLIT: [By, string][] = [['router', 'Router'], ['interface', 'Interface'], ['application', 'Application'], ['protocol', 'Protocol'], ['country', 'Country'],
  ['customer', 'Customer'], ['aspath', 'AS path'], ['tos', 'ToS'], ['nexthop', 'Next hop']];
const pct = (a?: number, b?: number | false) => (a && b ? <span className="ml-1 text-2xs text-muted">{((a / b) * 100).toFixed(0)}%</span> : null);

export function Traffic() {
  const [period, setPeriod] = React.useState<Period>('24h');
  const [unit, setUnit] = React.useState<'bps' | 'pps'>('bps');
  const [by, setBy] = React.useState<By>('router');
  const [limit, setLimit] = React.useState<'10' | '25' | '50'>('10');
  const interval = useInterval();
  const base = `/api/sl/traffic?${new URLSearchParams({ period, unit })}`;
  const total = useQuery({ queryKey: ['traffic', period, unit], queryFn: () => api<T>(base), refetchInterval: interval, placeholderData: keepPreviousData });
  const split = useQuery({ queryKey: ['traffic', period, unit, by, limit], queryFn: () => api<T>(`${base}&by=${by}&limit=${limit}`), refetchInterval: interval, placeholderData: keepPreviousData });
  const tot = total.data?.items[0];
  const bins = total.data?.bins;
  const to = bins?.start && bins.step && tot?.in?.samples ? bins.start + bins.step * (tot.in.samples.length - 1) : null;
  const items = split.data?.items ?? [];
  const max = Math.max(1, ...items.flatMap(i => i.in?.samples ?? []));
  const speed = (s?: number) => unit === 'bps' && s;
  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-semibold">Traffic</h1>
      <Card className="pb-3">
        <Toolbar>
          <Select label="Period" value={period} onChange={setPeriod} options={[['1h', 'Last hour'], ['6h', 'Last 6 hours'], ['24h', 'Last 24 hours'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days']]} />
          <Select label="Unit" value={unit} onChange={setUnit} options={[['bps', 'bps'], ['pps', 'pps']]} />
          <Select label="Break down by" value={by} onChange={setBy} options={SPLIT.map(([v, l]) => [v, `By ${l.toLowerCase()}`] as [By, string])} />
          <Select label="Rows" value={limit} onChange={setLimit} options={[['10', 'Top 10'], ['25', 'Top 25'], ['50', 'Top 50']]} />
          <span className="ml-auto text-2xs text-muted">{split.isFetching ? 'Querying Sightline…' : split.data ? `${items.length} rows · bins of ${bins?.step ? dur(bins.step / 1000) : '?'}${by === 'interface' ? ' · % = of interface speed' : ''}` : ''}</span>
        </Toolbar>
        <CardTitle title="Network total" />
        <div className="px-4 pt-2">
          {total.isError ? <ErrorNote error={total.error} /> : !total.data ? <Skeleton className="h-48" /> : !tot?.in?.samples?.length ? <p className="text-xs text-muted">No traffic data.</p> : <>
            <AreaChart a={tot.in.samples} b={tot.out?.samples} />
            <div className="mt-1 flex flex-wrap justify-between gap-2 text-2xs text-muted">
              <span>{fmtDate(bins?.start)}</span>
              <span><b className="text-primary-text">In</b> now {rate(tot.in.current, unit)} · max {rate(tot.in.max, unit)} · 95th {rate(tot.in.pct95, unit)}
                <b className="ml-3 text-brand">Out</b> now {rate(tot.out?.current, unit)} · max {rate(tot.out?.max, unit)}</span>
              <span>{fmtDate(to)}</span>
            </div></>}
        </div>
      </Card>
      <Card className="pb-1">
        {split.isError ? <ErrorNote error={split.error} /> : <>
          <Meta>Breakdown by {SPLIT.find(s => s[0] === by)![1].toLowerCase()}</Meta>
          <Table head={[SPLIT.find(s => s[0] === by)![1], 'In now', 'In avg', 'In max', 'In 95th', 'Out now', 'Out max', 'Trend (in)']}
            empty={split.data ? !items.length && 'No data for this breakdown (the key\'s account group may not cover it).' : 'Loading…'}>
            {items.map(i => (
              <tr key={i.name + (i.router ?? '')} className="hover:bg-panel-2/60">
                <td>{i.name}{i.router && <div className="text-2xs text-muted">{i.router}</div>}{i.description && <div className="text-2xs text-muted" title={i.description}>{i.description.slice(0, 70)}</div>}</td>
                <td className="whitespace-nowrap">{rate(i.in?.current, unit)}{pct(i.in?.current, speed(i.speed))}</td><td className="whitespace-nowrap">{rate(i.in?.avg, unit)}</td>
                <td className="whitespace-nowrap">{rate(i.in?.max, unit)}{pct(i.in?.max, speed(i.speed))}</td><td className="whitespace-nowrap">{rate(i.in?.pct95, unit)}</td>
                <td className="whitespace-nowrap">{rate(i.out?.current, unit)}{pct(i.out?.current, speed(i.speed))}</td><td className="whitespace-nowrap">{rate(i.out?.max, unit)}</td>
                <td>{i.in?.samples?.length ? <Mini vals={i.in.samples} max={max} /> : null}</td>
              </tr>
            ))}
          </Table></>}
      </Card>
    </div>
  );
}

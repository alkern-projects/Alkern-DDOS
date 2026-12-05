// Own SVG charts (no chart library), colors only from tokens via Tailwind fill-/stroke- classes.
import { cn } from '@/lib/utils';

/** Ranked horizontal bars: name, track, value. One series = the --data token. */
export function Bars({ list }: { list: { name: string; count: number }[] }) {
  if (!list.length) return <p className="px-4 pb-4 pt-2 text-xs text-muted">None</p>;
  const max = Math.max(...list.map(x => x.count)) || 1;
  return (
    <div className="space-y-1.5 px-4 pb-4 pt-3">
      {list.map(x => (
        <div key={x.name} className="grid grid-cols-[minmax(0,40%)_1fr_auto] items-center gap-3 text-xs" title={x.name}>
          <span className="truncate text-fg-2">{x.name}</span>
          <span className="h-2 rounded bg-elevated"><span className="block h-2 rounded bg-data" style={{ width: `${(x.count / max) * 100}%` }} /></span>
          <span className="w-10 text-right tabular-nums text-fg">{x.count.toLocaleString('en-US')}</span>
        </div>
      ))}
    </div>
  );
}

type Hour = { hour: string; High: number; Medium: number; Low: number };
const SEG: [keyof Omit<Hour, 'hour'>, string][] = [['Low', 'fill-low'], ['Medium', 'fill-medium'], ['High', 'fill-high']];

/** Alerts per hour, stacked by importance (severity colors). */
export function HoursChart({ list }: { list: Hour[] }) {
  if (!list.length) return <p className="px-4 pb-4 pt-2 text-xs text-muted">No alerts</p>;
  const W = 900, H = 140, max = Math.max(...list.map(h => h.High + h.Medium + h.Low)) || 1;
  const bw = W / list.length;
  return (
    <div className="px-4 pb-3 pt-3">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label="Alerts per hour">
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="stroke-border" />
        {list.map((h, i) => {
          let y = H;
          return (
            <g key={h.hour}>
              <title>{`${h.hour.replace('T', ' ')} WIB: ${h.High} high, ${h.Medium} medium, ${h.Low} low`}</title>
              {SEG.map(([k, cls]) => {
                if (!h[k]) return null;
                const hh = (h[k] / max) * (H - 4);
                y -= hh;
                return <rect key={k} x={i * bw + 1} y={y} width={Math.max(bw - 2, 1)} height={hh} className={cls} />;
              })}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-2xs text-muted"><span>{list[0].hour.replace('T', ' ')}</span><span>{list.at(-1)!.hour.replace('T', ' ')}</span></div>
      <div className="mt-2 flex gap-4 text-2xs text-fg-2">
        {(['High', 'Medium', 'Low'] as const).map(k => <span key={k} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-sm', k === 'High' ? 'bg-high' : k === 'Medium' ? 'bg-medium' : 'bg-low')} />{k}</span>)}
      </div>
    </div>
  );
}

const path = (vals: number[], W: number, H: number, max: number) =>
  vals.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(vals.length - 1, 1)) * W).toFixed(1)},${(H - (v / max) * (H - 4)).toFixed(1)}`).join('');

/** Area + line (in), optional second line (out) and dashed threshold. */
export function AreaChart({ a, b, threshold, height = 'h-48' }: { a: number[]; b?: number[]; threshold?: number; height?: string }) {
  const W = 900, H = 200, max = Math.max(...a, ...(b ?? []), threshold ?? 0) || 1;
  const pa = path(a, W, H, max);
  const ty = threshold ? H - (threshold / max) * (H - 4) : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn('w-full', height)} role="img" aria-label="Traffic">
      <path d={`${pa}L${W},${H}L0,${H}Z`} className="fill-primary/15" />
      <path d={pa} className="fill-none stroke-primary" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      {b?.length ? <path d={path(b, W, H, max)} className="fill-none stroke-brand" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /> : null}
      {threshold ? <line x1="0" x2={W} y1={ty} y2={ty} className="stroke-critical-text" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  );
}

export const Mini = ({ vals, max }: { vals: number[]; max: number }) => (
  <svg viewBox="0 0 120 26" preserveAspectRatio="none" className="h-6 w-28"><path d={path(vals, 120, 26, max)} className="fill-none stroke-primary" strokeWidth="1.25" vectorEffect="non-scaling-stroke" /></svg>
);

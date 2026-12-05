// Base components(shadcn style, tokens from index.css).
import * as React from 'react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const BTN = {
  default: 'bg-primary text-primary-fg hover:bg-primary/90',
  outline: 'border border-border bg-surface text-fg-2 hover:bg-elevated hover:text-fg',
  ghost: 'text-fg-2 hover:bg-elevated hover:text-fg',
};
export const Button = ({ variant = 'outline', size = 'sm', className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BTN; size?: 'sm' | 'default' }) =>
  <button type="button" className={cn('inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
    size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]', BTN[variant], className)} {...p} />;

export const LinkButton = ({ className, ...p }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
  <a className={cn('inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded border border-border bg-surface px-2.5 text-xs font-medium text-fg-2 hover:bg-elevated hover:text-fg [&_svg]:size-4', className)} {...p} />;

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) =>
  <div className={cn('rounded-lg border border-border/70 bg-panel', className)} {...p} />;
export const CardTitle = ({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) => (
  <div className="flex items-start gap-3 px-4 pt-3.5">
    <div className="min-w-0 flex-1"><h3 className="text-[13px] font-semibold text-fg">{title}</h3>{sub && <p className="mt-0.5 text-2xs text-muted">{sub}</p>}</div>{right}
  </div>
);

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) =>
  <input ref={ref} className={cn('h-8 w-full rounded border border-border bg-surface px-2.5 text-[13px] text-fg placeholder:text-muted focus:border-primary focus:outline-none', className)} {...p} />);
Input.displayName = 'Input';

export function Select<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value as T)} aria-label={label}
      className="h-8 rounded border border-border bg-surface px-2 text-[13px] text-fg-2 focus:border-primary focus:outline-none">
      {options.map(([v, l]) => <option key={v} value={v} className="bg-surface text-fg">{l}</option>)}
    </select>
  );
}

export const Toolbar = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5">{children}</div>;
export const Meta = ({ children }: { children: React.ReactNode }) => <p className="px-4 pt-2 text-2xs text-muted">{children}</p>;
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('loading animate-pulse rounded bg-elevated/70', className)} />;
export const ErrorNote = ({ error }: { error: unknown }) =>
  <div className="m-4 rounded border border-critical/40 bg-critical/10 px-3 py-2 text-xs text-critical-text">{error instanceof Error ? error.message : String(error)}</div>;

// Sightline importance High / Medium / Low uses the severity colors (severity only, never decoration).
const SEV: Record<string, string> = { High: 'bg-high/15 text-high', Medium: 'bg-medium/15 text-medium', Low: 'bg-low/15 text-low-text' };
export const Importance = ({ value }: { value?: string }) =>
  <span className={cn('inline-flex rounded px-1.5 py-0.5 text-2xs font-medium', SEV[value ?? ''] ?? 'bg-elevated text-fg-2')}>{value || '-'}</span>;

const TONE = { good: 'bg-healthy/15 text-healthy', bad: 'bg-critical/15 text-critical-text', info: 'bg-primary/20 text-primary-text', neutral: 'bg-elevated text-fg-2' } as const;
export const Pill = ({ tone = 'neutral', children }: { tone?: keyof typeof TONE; children: React.ReactNode }) =>
  <span className={cn('inline-flex rounded px-1.5 py-0.5 text-2xs font-medium', TONE[tone])}>{children}</span>;

/** Table: sticky header, quiet rules, hover rows. */
export function Table({ head, children, empty, cols }: { head: string[]; children: React.ReactNode; empty?: string | false; cols?: number }) {
  return (
    <div className="mt-3 overflow-x-auto border-t border-border/60">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-panel-2/60 text-2xs uppercase tracking-wider text-muted">
          <tr>{head.map(h => <th key={h} className="whitespace-nowrap px-4 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border/50 [&_td]:px-4 [&_td]:py-2 [&_td]:align-top">
          {children}
          {empty && <tr><td colSpan={cols ?? head.length} className="text-muted">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function Sheet({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: React.ReactNode }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/55" />
        <D.Content aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 flex w-[min(760px,100vw)] flex-col border-l border-border bg-panel shadow-2xl outline-none">
          <D.Title className="sr-only">{title}</D.Title>
          <D.Close className="absolute right-3 top-3 z-10 rounded p-1.5 text-fg-2 hover:bg-elevated hover:text-fg" aria-label="Close"><X className="size-4" /></D.Close>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

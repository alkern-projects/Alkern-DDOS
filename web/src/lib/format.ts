// Times in WIB (Asia/Jakarta), one format everywhere.
const TZ = 'Asia/Jakarta';

export function fmtDate(v: string | number | null | undefined) {
  if (!v) return '-';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';
}
export const fmtTime = (d: Date) => d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

/** 1234567 → "1.2 Mbps". Empty for 0 / missing. */
export function rate(n: number | null | undefined, unit: string) {
  if (!n) return '';
  const k = ['', 'K', 'M', 'G', 'T'];
  let i = 0;
  while (n >= 1000 && i < k.length - 1) { n /= 1000; i++; }
  return `${n.toFixed(n < 10 && i ? 1 : 0)} ${k[i]}${unit}`;
}
export const impact = (a: { bps?: number; pps?: number }) => [rate(a.bps, 'bps'), rate(a.pps, 'pps')].filter(Boolean).join(' · ');
export const dur = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);
export const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;

/** CSV with a BOM (Excel), formula-safe cells. */
export function downloadCsv(name: string, cols: [string, string][], rows: Record<string, unknown>[]) {
  const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const csv = [cols.map(c => cell(c[1])).join(','), ...rows.map(r => cols.map(([k]) => cell(r[k])).join(','))].join('\r\n');
  saveBlob(new Blob(['﻿' + csv], { type: 'text/csv' }), name);
}
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[T:]/g, '');

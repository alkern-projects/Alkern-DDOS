import * as React from 'react';
import type { QueryClient } from '@tanstack/react-query';

// While a manual Refresh runs, every query asks the server to skip its one-minute Sightline cache (?fresh=1).
let forceFresh = false;
let lastUpdate: Date | null = null;
const listeners = new Set<() => void>();

export async function api<T>(path: string): Promise<T> {
  const url = forceFresh ? path + (path.includes('?') ? '&' : '?') + 'fresh=1' : path;
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  lastUpdate = new Date();
  listeners.forEach(l => l());
  return j as T;
}

export async function refreshAll(qc: QueryClient) {
  forceFresh = true;
  try { await qc.refetchQueries({ type: 'active' }); } finally { forceFresh = false; }
}

export const useLastUpdate = () => React.useSyncExternalStore(
  cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => lastUpdate);

// Auto-refresh every minute (the server caches Sightline for a minute too), paused while a drawer is open.
export const AutoContext = React.createContext<{ auto: boolean; setAuto: (v: boolean) => void; paused: boolean; setPaused: (v: boolean) => void }>(
  { auto: true, setAuto: () => {}, paused: false, setPaused: () => {} });
export function useInterval() {
  const { auto, paused } = React.useContext(AutoContext);
  return auto && !paused ? 60_000 : false;
}

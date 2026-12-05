// Shapes of the server answers (server.js → sightline.js).
export type AlertRow = {
  id: string; importance: string; type: string; direction: string; target: string; managedObject: string; misuse: string;
  bps?: number; pps?: number; severity?: number | null; router?: string; start: string; stop?: string; ongoing: boolean;
};
export type Window = { alerts: number; limit: number; from: string; to: string };
export type Dashboard = {
  window: Window;
  kpi: { ongoing: number; ongoingHigh: number; alerts: number; high: number; targets: number; peak?: { id: string; target: string; bps: number } | null; mitigationsOngoing: number; mitigations: number };
  perHour: { hour: string; High: number; Medium: number; Low: number }[];
  topMisuse: { name: string; count: number }[]; topTargets: { name: string; count: number }[];
  topRouters: { name: string; count: number }[]; topManagedObjects: { name: string; count: number }[];
  ongoingHigh: AlertRow[];
};
export type Alerts = { count: number; shown: number; window: Window; alerts: AlertRow[] };
export type AlertDetail = AlertRow & {
  link: string; unit: string; threshold?: number; fast?: boolean;
  points: { bps: number; pps: number }[]; annotations: { at: string; author: string; text: string }[];
};
export type Mitigation = {
  type: string; name: string; description?: string; user?: string; auto?: boolean; alertId?: string; managedObject: string;
  start: string; stop?: string; duration?: number; ongoing: boolean; learning?: boolean;
};
export type Series = { current?: number; avg?: number; max?: number; pct95?: number; samples?: number[] };
export type Traffic = { bins: { start?: number; step?: number }; items: { name: string; router?: string; description?: string; speed?: number; in?: Series; out?: Series }[] };
export type Report = { id?: string; name?: string; description?: string; type?: string; schedule?: string; query?: string; at?: string; requested_by?: string; request_time?: string };

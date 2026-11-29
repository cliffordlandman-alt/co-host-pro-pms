/**
 * Activity Log — live audit trail of changes, finance page views and logins.
 * Admin / Super Admin only. Nothing on this page is sample data.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Shield, Download, ChevronDown, ChevronRight, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiFetch } from "@/lib/api-fetch";
import { useAuth } from "@/contexts/auth-context";

const API = import.meta.env.BASE_URL.replace(/\/$/, "");

type AuditRow = {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  entityId: number;
  details: any;
  performedBy: string;
  userId: number | null;
  userEmail: string | null;
  userRole: string | null;
  actorType: string;
  actorLabel: string;
  ipAddress: string | null;
  requestId: string | null;
  route: string | null;
  kind: string;
  href: string | null;
};

const ACTOR_BADGE: Record<string, string> = {
  staff: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  ai_bot: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  system: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  ai_bot_direct_db: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
};

function dubaiTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Dubai",
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }) + " Asia/Dubai";
}

function who(row: AuditRow) {
  return row.userEmail || row.performedBy || "unknown";
}

function changedKeys(details: any): { key: string; before: any; after: any }[] {
  if (!details || typeof details !== "object") return [];
  const before = details.before && typeof details.before === "object" ? details.before : null;
  const after = details.after && typeof details.after === "object" ? details.after : null;
  if (before || after) {
    const keys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})])).sort();
    return keys
      .filter(k => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
      .map(k => ({ key: k, before: before?.[k], after: after?.[k] }));
  }
  return [];
}

function Value({ value }: { value: any }) {
  if (value === undefined) return <span className="text-muted-foreground">—</span>;
  if (value === null) return <span className="text-muted-foreground">null</span>;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return <span className="break-all">{text}</span>;
}

type LogQuery = { person: string; actorType: string; kind: string; action: string; entity: string; from: string; to: string; page: string };
function Filters({ q, setQ, onExport, exporting }: { q: LogQuery; setQ: (p: LogQuery) => void; onExport: () => void; exporting: boolean }) {
  const set = (k: string, v: string) => setQ({ ...q, [k]: v === "all" ? "" : v, page: "1" });
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">Person</span>
        <Input value={q.person} onChange={e => set("person", e.target.value)} placeholder="Email or name" className="h-9 w-44" />
      </label>
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">Actor type</span>
        <Select value={q.actorType || "all"} onValueChange={v => set("actorType", v)}>
          <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="staff">Staff</SelectItem>
            <SelectItem value="ai_bot">AI bot</SelectItem>
            <SelectItem value="system">System</SelectItem>
            <SelectItem value="ai_bot_direct_db">AI bot / direct DB</SelectItem>
          </SelectContent>
        </Select>
      </label>
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">Kind</span>
        <Select value={q.kind || "all"} onValueChange={v => set("kind", v)}>
          <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="change">Change</SelectItem>
            <SelectItem value="view">View</SelectItem>
            <SelectItem value="login">Login</SelectItem>
          </SelectContent>
        </Select>
      </label>
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">Action</span>
        <Input value={q.action} onChange={e => set("action", e.target.value)} placeholder="create, archive…" className="h-9 w-32" />
      </label>
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">Entity</span>
        <Input value={q.entity} onChange={e => set("entity", e.target.value)} placeholder="property, reservation…" className="h-9 w-40" />
      </label>
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">From</span>
        <Input type="date" value={q.from} onChange={e => set("from", e.target.value)} className="h-9" />
      </label>
      <label className="text-xs space-y-1">
        <span className="text-muted-foreground">To</span>
        <Input type="date" value={q.to} onChange={e => set("to", e.target.value)} className="h-9" />
      </label>
      <Button variant="outline" size="sm" className="h-9" onClick={() => setQ({ person: "", actorType: "", kind: "", action: "", entity: "", from: "", to: "", page: "1" })}>
        <Filter className="h-3.5 w-3.5 mr-1" />Clear
      </Button>
      <Button variant="outline" size="sm" className="h-9 ml-auto" onClick={onExport} disabled={exporting}>
        <Download className="h-3.5 w-3.5 mr-1" />{exporting ? "Exporting…" : "Export CSV"}
      </Button>
    </div>
  );
}

function Row({ row }: { row: AuditRow }) {
  const [open, setOpen] = useState(false);
  const diffs = useMemo(() => changedKeys(row.details), [row.details]);
  return (
    <>
      <tr className="border-b last:border-0 hover:bg-muted/30 cursor-pointer" onClick={() => setOpen(o => !o)}>
        <td className="px-3 py-2.5 text-xs tabular-nums whitespace-nowrap align-top">
          <span className="inline-flex items-center gap-1">{open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}{dubaiTime(row.createdAt)}</span>
        </td>
        <td className="px-3 py-2.5 text-sm align-top">
          <div className="font-medium truncate max-w-[16rem]">{who(row)}</div>
          {row.userRole && <div className="text-[11px] text-muted-foreground">{row.userRole}</div>}
        </td>
        <td className="px-3 py-2.5 align-top">
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${ACTOR_BADGE[row.actorType] ?? "bg-muted text-muted-foreground"}`}>{row.actorLabel}</span>
        </td>
        <td className="px-3 py-2.5 text-sm capitalize align-top">{row.action}</td>
        <td className="px-3 py-2.5 text-sm align-top">
          {row.href ? <Link href={row.href} onClick={e => e.stopPropagation()} className="underline underline-offset-2">{row.entity}{row.entityId ? ` #${row.entityId}` : ""}</Link>
            : <span>{row.entity}{row.entityId ? ` #${row.entityId}` : ""}{row.route && row.entity === "page" ? ` · ${row.route}` : ""}</span>}
        </td>
      </tr>
      {open && (
        <tr className="border-b bg-muted/20">
          <td colSpan={5} className="px-4 py-3 text-xs">
            {diffs.length > 0 ? (
              <table className="w-full text-xs">
                <thead><tr className="text-muted-foreground text-left"><th className="py-1 pr-3 font-medium">Field</th><th className="py-1 pr-3 font-medium">Before</th><th className="py-1 font-medium">After</th></tr></thead>
                <tbody>
                  {diffs.map(d => (
                    <tr key={d.key} className="align-top border-t border-border/60">
                      <td className="py-1 pr-3 font-mono">{d.key}</td>
                      <td className="py-1 pr-3 text-rose-700 dark:text-rose-300"><Value value={d.before} /></td>
                      <td className="py-1 text-emerald-700 dark:text-emerald-300"><Value value={d.after} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : row.details ? (
              <pre className="whitespace-pre-wrap break-all font-mono text-[11px]">{JSON.stringify(row.details, null, 2)}</pre>
            ) : (
              <p className="text-muted-foreground">No further details were stored for this entry.</p>
            )}
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
              {row.kind && <span>Kind: {row.kind}</span>}
              {row.route && <span>Route: {row.route}</span>}
              {row.ipAddress && <span>IP: {row.ipAddress}</span>}
              {row.requestId && <span>Request: {row.requestId}</span>}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function AuditLog() {
  const { token } = useAuth();
  const [q, setQ] = useState({ person: "", actorType: "", kind: "", action: "", entity: "", from: "", to: "", page: "1" });
  const [exporting, setExporting] = useState(false);
  const page = Math.max(1, parseInt(q.page || "1", 10) || 1);
  const pageSize = 50;

  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v && k !== "page") params.set(k, v);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["audit-log", params.toString()],
    queryFn: async () => {
      const r = await apiFetch(`${API}/api/audit-log?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.status === 403) throw new Error("Only an administrator can open the activity log.");
      if (!r.ok) throw new Error("Could not load the activity log.");
      return r.json() as Promise<{ total: number; page: number; pageSize: number; rows: AuditRow[] }>;
    },
    enabled: !!token,
  });

  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  async function exportCsv() {
    setExporting(true);
    try {
      const p = new URLSearchParams(params);
      p.set("format", "csv");
      p.set("page", "1");
      p.set("pageSize", "5000");
      const r = await apiFetch(`${API}/api/audit-log?${p}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error("Export failed");
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "activity-log.csv";
      a.click();
      URL.revokeObjectURL(url);
    } finally { setExporting(false); }
  }

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center">
          <Shield className="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Activity Log</h1>
          <p className="text-xs text-muted-foreground">Every recorded change, finance page view and login. Times are Asia/Dubai.</p>
        </div>
      </div>

      <Filters q={q} setQ={setQ} onExport={exportCsv} exporting={exporting} />

      <div className="bg-card border rounded-xl overflow-hidden">
        {isLoading ? (
          <p className="p-8 text-sm text-muted-foreground">Loading activity…</p>
        ) : isError ? (
          <p className="p-8 text-sm text-rose-700">{(error as Error).message} <button className="underline" onClick={() => refetch()}>Try again</button></p>
        ) : !data?.rows.length ? (
          <p className="p-8 text-sm text-muted-foreground">No activity matches these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b text-left text-xs text-muted-foreground uppercase tracking-wide">
                <tr>
                  <th className="px-3 py-2 font-semibold">Time</th>
                  <th className="px-3 py-2 font-semibold">Who</th>
                  <th className="px-3 py-2 font-semibold">Actor</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                  <th className="px-3 py-2 font-semibold">What</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map(row => <Row key={row.id} row={row} />)}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{total} event{total === 1 ? "" : "s"}</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setQ({ ...q, page: String(page - 1) })}>Previous</Button>
          <span>Page {page} of {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setQ({ ...q, page: String(page + 1) })}>Next</Button>
        </div>
      </div>
    </div>
  );
}

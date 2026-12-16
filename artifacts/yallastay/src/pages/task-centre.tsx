import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-fetch';
import { Link } from 'wouter';
import { Badge } from '@/components/ui/badge';

type Item = { id: string; section: string; type: string; title: string; detail: string; owner: string; due: string | null; overdueDays: number; urgency: 'high' | 'medium' | 'low'; href: string; approval: string };
type Board = { today: string; counts: Record<string, number>; assumptions: { payoutDueDay: number; statementDay: number; maintenanceSlaDays: number }; items: Item[] };
type Balance = { ownerId: number; owner: string; properties: string[]; currency: string; statements: number; owed: number; paid: number; outstanding: number; oldestDue: string | null; overdueDays: number };
const SECTIONS: [string, string][] = [['all', 'All'], ['overdue', 'Overdue'], ['today', 'Today'], ['upcoming', 'Next 7 days'], ['finance', 'Owner money'], ['data', 'Missing info']];
const tone = (u: string) => u === 'high' ? 'bg-red-100 text-red-800 border-red-200' : u === 'medium' ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-700 border-slate-200';
const money = (c: string, n: number) => c + ' ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function getJson(url: string) { const r = await apiFetch(url); if (r.status === 403) return null; if (!r.ok) throw new Error('Could not load'); return r.json(); }

export default function TaskCentre() {
  const [tab, setTab] = useState('all');
  const board = useQuery<Board>({ queryKey: ['task-centre-today'], queryFn: () => getJson('/api/task-centre/today'), refetchInterval: 60000 });
  const brief = useQuery<{ text: string; cannotCheck: string[] }>({ queryKey: ['task-centre-brief'], queryFn: () => getJson('/api/task-centre/brief') });
  const balances = useQuery<{ rows: Balance[]; payoutDueDay: number } | null>({ queryKey: ['owner-balances'], queryFn: () => getJson('/api/task-centre/owner-balances') });
  const items = (board.data?.items ?? []).filter(i => tab === 'all' || i.section === tab);
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-bold">Today</h1><p className="text-sm text-muted-foreground">What needs attention, who owns it and when it is due. Built from your live bookings, cleaning, repairs, documents and owner statements. Nothing here sends messages.</p></div>
    {board.isLoading ? <p>Loading…</p> : board.error ? <p role="alert">Could not load the board. Please refresh.</p> : board.data && <>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {[['High priority', board.data.counts.high, 'text-red-700'], ['Overdue', board.data.counts.overdue, 'text-red-700'], ['Today', board.data.counts.today, 'text-slate-900'], ['Next 7 days', board.data.counts.upcoming, 'text-slate-900'], ['Owner money', board.data.counts.finance, 'text-slate-900'], ['Missing info', board.data.counts.data, 'text-slate-900']].map(([l, n, c]) => <div key={String(l)} className="rounded-xl border bg-card p-3 text-center"><div className={'text-xl font-bold ' + c}>{n as number}</div><div className="text-[11px] text-muted-foreground">{l as string}</div></div>)}
      </div>
      {brief.data && <div className="rounded-xl border bg-card p-4 text-sm whitespace-pre-line"><div className="font-semibold mb-1">Daily brief <span className="font-normal text-xs text-muted-foreground">(rules-based, no AI service)</span></div>{brief.data.text}{brief.data.cannotCheck?.length ? <ul className="mt-2 text-xs text-muted-foreground list-disc pl-5">{brief.data.cannotCheck.map(c => <li key={c}>{c}</li>)}</ul> : null}</div>}
      <div className="flex flex-wrap gap-2">{SECTIONS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={'rounded-full border px-3 py-1 text-sm ' + (tab === k ? 'bg-slate-900 text-white' : 'bg-card')}>{l}{k !== 'all' && board.data.counts[k] ? ' · ' + board.data.counts[k] : ''}</button>)}</div>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing here. 👍</p> :
        <div className="space-y-2">{items.map(i => <Link key={i.id} href={i.href} className="block rounded-xl border bg-card p-3 hover:bg-muted/50">
          <div className="flex flex-wrap items-center gap-2"><span className={'rounded-full border px-2 py-0.5 text-[11px] font-medium ' + tone(i.urgency)}>{i.urgency === 'high' ? 'High' : i.urgency === 'medium' ? 'Medium' : 'Low'}</span><Badge variant="outline">{i.type}</Badge>{i.overdueDays > 0 && <span className="text-xs font-semibold text-red-700">{i.overdueDays} day{i.overdueDays === 1 ? '' : 's'} overdue</span>}</div>
          <div className="mt-1 font-medium">{i.title}</div>
          <div className="text-sm text-muted-foreground">{i.detail}</div>
          <div className="mt-1 text-xs text-muted-foreground">Owner: <b>{i.owner}</b>{i.due ? ' · Due ' + i.due : ''}{i.approval === 'automatic' ? ' · can be automated' : ' · needs a person'}</div>
        </Link>)}</div>}
      <p className="text-xs text-muted-foreground">Deadlines used: owners paid by day {board.data.assumptions.payoutDueDay} of the next month, statements by day {board.data.assumptions.statementDay}, repairs within {board.data.assumptions.maintenanceSlaDays} days.</p>
    </>}
    {balances.data && balances.data.rows.length > 0 && <div className="rounded-xl border bg-card p-4">
      <div className="font-semibold">Owner balances</div><p className="text-xs text-muted-foreground mb-2">Only statements sent to owners count. Due by day {balances.data.payoutDueDay} of the month after the statement month.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-3">Owner</th><th className="pr-3">Owed</th><th className="pr-3">Paid</th><th className="pr-3">Outstanding</th><th>Status</th></tr></thead>
        <tbody>{balances.data.rows.map(r => <tr key={r.ownerId + r.currency} className="border-t"><td className="py-1.5 pr-3"><div className="font-medium">{r.owner}</div><div className="text-xs text-muted-foreground">{r.properties.join(', ')}</div></td><td className="pr-3">{money(r.currency, r.owed)}</td><td className="pr-3">{money(r.currency, r.paid)}</td><td className="pr-3 font-semibold">{money(r.currency, r.outstanding)}</td><td className="text-xs">{r.outstanding <= 0 ? 'Paid up' : r.overdueDays > 0 ? <span className="text-red-700 font-semibold">{r.overdueDays} days late</span> : 'Due ' + r.oldestDue}</td></tr>)}</tbody></table></div>
    </div>}
  </div>;
}

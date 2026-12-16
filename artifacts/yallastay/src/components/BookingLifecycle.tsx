import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-fetch";

type Step = { key: string; label: string; state: "done" | "pending" | "overdue" | "not_needed" | "hidden"; detail: string; owner: string };
const ICON: Record<string, string> = { done: "✓", pending: "○", overdue: "!", not_needed: "–", hidden: "·" };
const CLS: Record<string, string> = { done: "bg-emerald-100 text-emerald-800", pending: "bg-slate-100 text-slate-600", overdue: "bg-red-100 text-red-800", not_needed: "bg-slate-50 text-slate-400", hidden: "bg-slate-50 text-slate-400" };

/** Where this booking stands, from confirmation through cleaning to the owner's payout (read-only). */
export function BookingLifecycle({ reservationId }: { reservationId: number }) {
  const { data, isLoading } = useQuery<{ steps: Step[]; next: string | null; complete: boolean }>({
    queryKey: ["lifecycle", reservationId],
    queryFn: async () => { const r = await apiFetch("/api/reservations/" + reservationId + "/lifecycle"); if (!r.ok) throw new Error("load"); return r.json(); },
  });
  if (isLoading || !data) return null;
  return <div className="rounded-xl border bg-card p-4">
    <div className="flex items-center justify-between gap-2"><div className="font-semibold">Booking progress</div><div className="text-xs text-muted-foreground">{data.complete ? "All steps done" : "Next: " + data.next}</div></div>
    <ol className="mt-3 space-y-1.5">{data.steps.map(s => <li key={s.key} className="flex items-start gap-2 text-sm">
      <span className={"mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold " + CLS[s.state]}>{ICON[s.state]}</span>
      <div className="min-w-0"><div className={s.state === "overdue" ? "font-medium text-red-800" : "font-medium"}>{s.label}</div><div className="text-xs text-muted-foreground">{s.detail} · {s.owner}</div></div>
    </li>)}</ol>
  </div>;
}

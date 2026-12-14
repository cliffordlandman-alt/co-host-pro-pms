import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useGetProperties } from "@workspace/api-client-react";
import { apiFetch } from "@/lib/api-fetch";
import { Link } from "wouter";

type Action = { id: string; type: string; title: string; detail: string; href: string; urgency?: string };
const departments = [
  {name:"Finance", href:"/accounting", types:["Payment due","Owner payout due"]},
  {name:"Compliance", href:"/compliance", types:["Permit expired","Renewal due","Tourism Dirham return","DTCM registration pending"]},
  {name:"Property operations", href:"/maintenance", types:["Cleaning unassigned","Cleaning due","Maintenance open"]},
  {name:"Reservations", href:"/reservations", types:["Checkout today","Guest ID missing"]},
];
export default function BusinessProgress() {
  const properties = useGetProperties();
  const actions = useQuery<Action[]>({queryKey:["task-centre"],queryFn:async()=> {
    const response=await apiFetch("/api/task-centre");
    if(!response.ok) throw new Error("Could not load actions");
    return response.json();
  }});
  const [target,setTarget]=useState("");
  const active=Array.isArray(properties.data)? properties.data.filter(p=>p.status==="active").length:null;
  const current=properties.isError||properties.isLoading?null:active;
  const goal=Number(target);
  const percent=current!==null&&Number.isFinite(goal)&&goal>0?Math.round(current/goal*100):null;
  const tasks=actions.data??[];
  const ready=!actions.isError&&!actions.isLoading&&Array.isArray(actions.data);
  const urgent=tasks.filter(t=>t.urgency==="high");
  return <div className="max-w-6xl mx-auto space-y-6 p-2 md:p-4">
    <header><p className="text-xs uppercase tracking-widest text-muted-foreground">Operations / Company</p><h1 className="text-3xl font-bold tracking-tight">Business Progress</h1><p className="text-muted-foreground text-sm mt-1">Live portfolio and outstanding actions from your PMS.</p></header>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[["Active properties",current],["Outstanding actions",ready?tasks.length:null],["High urgency",ready?urgent.length:null],["Growth target",percent===null?null:percent+"%"]].map(([name,value])=><div key={name} className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{name}</p><p className="text-2xl font-semibold mt-2">{value??"—"}</p></div>)}
    </div>
    {(properties.isError||actions.isError)&&<p role="alert" className="text-sm text-red-600">Some live data could not be loaded. Refresh to retry; unavailable figures are not counted as zero.</p>}
    <section className="rounded-xl border bg-card p-5 space-y-3">
      <h2 className="font-semibold">Property growth target</h2>
      <label className="block text-sm">Target active properties<input className="block mt-1 border rounded-md bg-background p-2 w-full max-w-xs" type="number" min="1" step="1" value={target} onChange={e=>setTarget(e.target.value)} placeholder="Enter target"/></label>
      <p className="text-sm text-muted-foreground">Session-only planning target. Shared target storage is not yet connected.</p>
      {percent!==null&&<><div className="flex justify-between text-sm"><span>{current} / {goal} properties</span><strong>{percent}%</strong></div><progress className="w-full h-3 accent-primary" max={100} value={Math.min(100,percent)} aria-label="Property target progress"/><p className="text-sm">{Math.max(0,goal-(current??0))} more properties required.</p></>}
    </section>
    <section className="space-y-3"><h2 className="text-lg font-semibold">Department activity</h2><div className="grid md:grid-cols-2 gap-3">{departments.map(d=>{const count=tasks.filter(t=>d.types.includes(t.type)).length;return <Link key={d.name} href={d.href}><div className="rounded-xl border bg-card p-4 cursor-pointer hover:bg-muted/30"><h3 className="font-medium">{d.name}</h3><p className="text-sm text-muted-foreground mt-1">{ready?count+" outstanding actions":"Data unavailable"}</p><p className="text-xs text-muted-foreground mt-2">Open department →</p></div></Link>})}</div></section>
    <section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="text-lg font-semibold">Action centre</h2><p className="text-sm text-muted-foreground">Priorities from the existing Task Centre, not AI-generated predictions.</p>{actions.isLoading?<p>Loading actions…</p>:actions.isError?<p>Unable to load actions.</p>:tasks.length===0?<p>No outstanding actions reported.</p>:tasks.slice().sort((a,b)=>Number(b.urgency==="high")-Number(a.urgency==="high")).slice(0,10).map(t=><Link key={t.id} href={t.href}><div className="border-t py-3 cursor-pointer"><p className="text-xs text-muted-foreground">{t.type}{t.urgency==="high"?" · High urgency":""}</p><p className="font-medium">{t.title}</p><p className="text-sm text-muted-foreground">{t.detail}</p></div></Link>)}<Link href="/task-centre"><span className="text-sm text-primary underline cursor-pointer">View all actions</span></Link></section>
  </div>;
}

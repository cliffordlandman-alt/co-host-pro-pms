// The Co-Host Business Command Centre front-end (preview). Uses the helpers of app.html: h, $, fmt, api, D.
(function(){
const css=document.createElement('style');css.textContent=`
.tabs{display:flex;gap:4px;overflow-x:auto;margin:6px 0 4px;padding:4px;background:#e2e8f0;border-radius:12px;scrollbar-width:none;position:sticky;top:0;z-index:5}
.tabs a{flex:none;padding:8px 12px;border-radius:9px;font-size:13px;font-weight:600;color:#334155;text-decoration:none;white-space:nowrap}.tabs a.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(15,23,42,.1)}
.tabs a:focus-visible,.ccbtn:focus-visible{outline:2px solid var(--teal);outline-offset:2px}
.viewlbl{font-size:12px;color:var(--mut);margin:2px 0 10px}
.xg{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media(min-width:760px){.xg{grid-template-columns:repeat(5,1fr)}}
.xc{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px;min-width:0}.xc .k{font-size:11px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.04em}.xc .v{font-size:20px;font-weight:700;margin-top:4px;letter-spacing:-.02em;word-break:break-word}.xc .n{font-size:11.5px;color:var(--mut);margin-top:4px;line-height:1.35}
.xc .v.na{font-size:14px;color:var(--mut);font-weight:600}
.flow{display:grid;grid-template-columns:1fr;gap:6px;margin-top:10px}@media(min-width:760px){.flow{grid-template-columns:1fr 1fr 1fr}}
.flow div{border-radius:12px;padding:10px 12px;border:1px solid var(--line);background:#fff}.flow b{display:block;font-size:18px;margin-top:2px}.flow span{font-size:12px;color:var(--mut)}
.flow .g{border-left:4px solid #94a3b8}.flow .c{border-left:4px solid var(--teal)}.flow .o{border-left:4px solid #b45309}
.bar{height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;margin-top:6px}.bar i{display:block;height:100%;background:var(--teal);border-radius:99px}
.pill2{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#f1f5f9;color:#334155;white-space:nowrap}
.st-Blocked,.st-Overdue,.st-Behind{background:#ffe4e6;color:#be123c}.st-Completed,.st-Achieved,.st-On{background:#ccfbf1;color:#0f766e}.st-Awaiting,.st-Waiting,.st-At{background:#fef3c7;color:#b45309}
.list{background:#fff;border:1px solid var(--line);border-radius:12px}.li{display:flex;gap:10px;justify-content:space-between;align-items:flex-start;padding:11px 12px;border-bottom:1px solid var(--line);text-decoration:none;color:inherit}.li:last-child{border-bottom:0}
.li .t{font-weight:600;font-size:14px}.li .d{font-size:12.5px;color:var(--mut);margin-top:2px}.u-high{color:#be123c}.u-medium{color:#b45309}.u-low{color:var(--mut)}
.ccform{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.ccform .full{grid-column:1/-1}.ccform label{font-size:12px;color:var(--mut);font-weight:600;display:block}.ccform label input,.ccform label select,.ccform label textarea{margin-top:3px}
@media(max-width:520px){.ccform{grid-template-columns:1fr}}
.ccbtn{background:var(--ink);color:#fff;border:0;border-radius:9px;padding:8px 12px;font-size:13px;font-weight:600;cursor:pointer}.ccbtn.l{background:#e2e8f0;color:var(--ink)}
.dept{background:#fff;border:1px solid var(--line);border-radius:12px;margin-top:8px;padding:0 12px}.dept summary{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:12px 0}.dept summary::-webkit-details-marker{display:none}
.kv{display:grid;grid-template-columns:150px 1fr;gap:4px 10px;font-size:13px;padding-bottom:12px}.kv dt{color:var(--mut)}.kv dd{margin:0;word-break:break-word}@media(max-width:520px){.kv{grid-template-columns:1fr}.kv dt{margin-top:6px}}
.brief h3{font-size:13px;margin:14px 0 4px}.brief ul{margin:0;padding-left:18px;font-size:13.5px;line-height:1.5}.lbl{font-size:10px;font-weight:800;letter-spacing:.06em;padding:1px 6px;border-radius:5px;margin-left:6px;vertical-align:middle}.lbl.f{background:#e0f2fe;color:#0369a1}.lbl.fc{background:#ede9fe;color:#6d28d9}.lbl.r{background:#fef3c7;color:#b45309}
.qs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.qs button{border:1px solid var(--line);background:#fff;border-radius:99px;padding:6px 10px;font-size:12.5px;cursor:pointer}
.prev{background:#fef3c7;color:#92400e;font-size:12px;text-align:center;padding:6px 10px;font-weight:600}
.opt.prog{background:linear-gradient(135deg,#475569,#334155 50%,#1e293b)}.opt.prog .ic{background:rgba(94,234,212,.18);color:#5eead4;font-size:28px}
@media(min-width:760px){.opt.prog{grid-column:1/-1}}
`;css.textContent+=`.stl-h{font-size:20px;margin:14px 0 10px;letter-spacing:-.01em}
.stl-week{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:13px;display:flex;flex-direction:column;gap:3px;margin-bottom:6px}.stl-week b{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
.stl{list-style:none;margin:0;padding:0 0 0 26px;position:relative}.stl::before{content:"";position:absolute;left:8px;top:10px;bottom:10px;width:2px;background:#e2e8f0}
.stl-i{position:relative;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 10px}
.stl-i::before{content:"";position:absolute;left:-25px;top:16px;width:14px;height:14px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px #e2e8f0;background:#0d9488}
.stl-i.stl-late::before{background:#be123c}.stl-i.stl-done::before{background:#94a3b8}
.stl-top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.stl-name{font-weight:700;font-size:15px;line-height:1.3}
.stl-st{flex:none;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#ccfbf1;color:#0f766e}.stl-st.stl-late{background:#ffe4e6;color:#be123c}.stl-st.stl-done{background:#f1f5f9;color:#64748b}
.stl-next{font-size:13.5px;margin-top:6px;line-height:1.4}.stl-next span{color:var(--mut)}
.stl-due{font-size:12.5px;color:var(--mut);margin-top:4px}
.stl-add{margin-top:14px}.stl-add summary{font-size:14px;color:var(--teal)}
`;css.textContent+=`.pb{margin-top:8px}.pb-row{display:flex;align-items:center;gap:8px}
.pb-track{flex:1;height:10px;background:#e2e8f0;border-radius:99px;overflow:hidden}.pb-track.empty{background:repeating-linear-gradient(90deg,#e2e8f0 0 6px,#f8fafc 6px 10px);border:1px dashed #cbd5e1}
.pb-track i{display:block;height:100%;background:#0d9488;border-radius:99px}.pb-track i.late{background:#be123c}
.pb-pct{font-size:13px;font-weight:700;min-width:38px;text-align:right}.pb-basis{font-size:11.5px;color:var(--mut);margin-top:2px}
.pb-time{height:3px;background:#e2e8f0;border-radius:99px;margin-top:5px;overflow:hidden}.pb-time i{display:block;height:100%;background:#64748b}.pb-time i.late{background:#be123c}
.pb-add{border:1px solid var(--line);background:#fff;border-radius:99px;padding:4px 10px;font-size:12px;font-weight:600;color:var(--teal);cursor:pointer;white-space:nowrap}
.pb-slider{flex:1;padding:0;border:0;accent-color:#0d9488;height:32px}.pb-set{margin-top:6px}
.stl-steps{margin-top:8px;border-top:1px solid var(--line);padding-top:6px}
.stp{display:flex;gap:10px;align-items:flex-start;padding:8px 0;font-size:14px;cursor:pointer}.stp input{width:22px;height:22px;flex:none;margin:0;accent-color:#0d9488}.stp.done span{color:var(--mut);text-decoration:line-through}.stp small{color:var(--mut);text-decoration:none}
.stp-add{display:flex;gap:6px;margin-top:6px}.stp-add input{flex:1}
.stl-more{background:none;border:0;color:var(--teal);font-size:12.5px;font-weight:600;padding:6px 0 0;cursor:pointer}
.wk-list{background:#fff;border:1px solid var(--line);border-radius:12px}.wk-i{border-bottom:1px solid var(--line);padding:8px 12px}.wk-i:last-child{border-bottom:0}
.wk-row{display:flex;gap:10px;align-items:flex-start}.wk-row>input{width:24px;height:24px;flex:none;margin-top:2px;accent-color:#0d9488}
.wk-main{flex:1;min-width:0;background:none;border:0;text-align:left;padding:0;font:inherit;cursor:pointer;display:flex;flex-direction:column;gap:3px}
.wk-meta{font-size:12.5px;color:var(--mut)}.wk-done{text-decoration:line-through;color:var(--mut)}
.stl-st.stl-wait{background:#fef3c7;color:#b45309}.wk-h{font-size:15px;margin:20px 0 8px}.wk-edit{margin:6px 0 4px 34px}
`;css.textContent+=`.wk-wait{display:block;font-size:12px;color:var(--mut);margin-top:2px}.wk-h{margin:16px 0 6px;font-size:14px}.wk-you{color:#b45309}.wk-grp{margin-top:8px}.wk-grp>summary{cursor:pointer;font-size:13.5px;font-weight:600;color:var(--teal);padding:6px 0}.pct-tap{display:flex;align-items:center;gap:8px;margin-top:8px}
.rd{list-style:none;margin:0;padding:0;background:#fff;border:1px solid var(--line);border-radius:12px}.rd li{display:flex;justify-content:space-between;gap:10px;padding:9px 12px;border-bottom:1px solid var(--line);font-size:13.5px}.rd li:last-child{border-bottom:0}
.homes-line{max-width:1100px;margin:22px auto 0;padding:0 16px;text-align:center;font-size:13px;color:var(--mut)}
header .top{gap:8px}.ttl{min-width:0;flex:1}.ttl h1{overflow:hidden;text-overflow:ellipsis}.who{flex:none;white-space:nowrap}
@media(max-width:480px){header h1{font-size:16px}.homebtn{padding:5px 9px;font-size:12px}#who{display:none}.ttl{overflow:hidden}.ttl h1{min-width:0}}
`;document.head.append(css);
const NS='Not Set',NA='Data Unavailable';
const owner=()=>D&&D.me&&D.me.role==='owner';
const m2=(c,n)=>n==null?null:c+' '+fmt(n,0);
const xc=(k,v,n,cls)=>h('div',{class:'xc'},h('div',{class:'k'},k),v==null||v===NS||v===NA?h('div',{class:'v na'},v==null?NA:v):h('div',{class:'v '+(cls||'')},v),n?h('div',{class:'n'},n):null);
const pct=(p)=>p==null?NS:p+'%';
const bar=(p)=>p==null?null:h('div',{class:'bar',role:'progressbar','aria-valuenow':String(Math.min(100,p)),'aria-valuemin':'0','aria-valuemax':'100'},h('i',{style:'width:'+Math.min(100,Math.max(0,p))+'%'}));
const stp=(s)=>h('span',{class:'pill2 st-'+String(s).split(' ')[0]},s);
const sec=(title,sub,...kids)=>h('section',{class:'sec'},h('h2',{},title),sub?h('p',{class:'sub'},sub):null,...kids);
const errBox=()=>h('div',{class:'err',role:'alert'});
async function send(method,path,body){return api(path,{method,body:body?JSON.stringify(body):undefined})}
function field(label,el){return h('label',{},label,el)}
function sel(opts,val){const s=h('select',{});for(const o of opts){const [v,t]=Array.isArray(o)?o:[o,o];const e=h('option',{value:v},t);if(String(v)===String(val??''))e.selected=true;s.append(e)}return s}
const inp=(type,val,attrs={})=>{const e=h('input',{type,...attrs});if(val!=null)e.value=val;return e};

// ===================== FINANCE =====================
const FTABS=[['overview','Overview'],['cashflow','Cash Flow'],['income','Income'],['expenses','Expenses'],['outstanding','Outstanding'],['owners','Owner Statements'],['reports','Reports']];
function finTab(){const hs=location.hash;if(hs==='#bank')return 'cashflow';const m=/^#finances\/(\w+)/.exec(hs);return m&&FTABS.some(t=>t[0]===m[1])?m[1]:'overview'}
let FIN=null;
async function renderFinance(m,cs){
 try{FIN=await api('/cc/finance')}catch(e){FIN=null}
 const tab=finTab();
 const bar1=h('nav',{class:'tabs','aria-label':'Finance sections'},...FTABS.map(([k,t])=>h('a',{href:'#finances/'+k,class:k===tab?'on':'', 'aria-current':k===tab?'page':'false'},t)));
 const lbl=h('p',{class:'viewlbl'},tab==='overview'?'Executive view: your position in 15 seconds. Company money, owners\u2019 money and booking totals are kept apart.':'Detailed accounting view. Nothing removed: every table from the original page is in one of these tabs; Reports has the full single-page view.');
 const body=({overview:finOverview,cashflow:finCash,income:finIncome,expenses:finExpenses,outstanding:finOutstanding,owners:finOwners,reports:finReports})[tab]();
 m.replaceChildren(bar1,lbl,...[].concat(body),cs||h('span'));
}
function finOverview(){const out=[countStrip()];
 if(!FIN||!FIN.overview){out.push(sec('Overview',null,h('p',{class:'note'},NA+': the overview could not be loaded.')));return out}
 const O=FIN.overview;
 for(const [c,f] of Object.entries(O.currencies).sort((x,y)=>(x[0]==='AED'?0:1)-(y[0]==='AED'?0:1))){
  const cash=f.availableCash;
  const s=sec(c==='AED'?'AED \u00b7 Dubai':'ZAR \u00b7 South Africa',O.month+' \u00b7 confirmed figures unless marked forecast');
  s.append(h('div',{class:'xg'},
   xc('Available cash',cash?(cash.estimate?'~':'')+m2(c,cash.amount):NS,cash?(cash.note&&cash.note.length<80?cash.note:'Bank statement '+cash.asOf)+(cash.stale?' \u00b7 OUT OF DATE':''):'No bank balance recorded',cash&&cash.stale?'warn':''),
   xc('Company revenue',m2(c,f.companyRevenueMonth),'Company share of confirmed bookings this month','pos'),
   xc('Company expenses',m2(c,f.companyExpensesMonth),'Rent cheques due this month (only cost tracked)'),
   xc('Net profit',m2(c,f.netProfitMonth),'Revenue minus rent, confirmed'+(f.ownerDrawMonth?' \u00b7 before salary '+m2(c,f.ownerDrawMonth):''),f.netProfitMonth<0?'neg':'pos'),
   xc('Expected incoming',m2(c,f.expectedIncoming),'Company share of confirmed bookings from today on'+(f.expectedForecastWindow?' \u00b7 plus up to '+m2(c,f.expectedForecastWindow)+' forecast':'')),
   xc('Outstanding',f.outstanding.chequesNotMarkedPaid||f.outstanding.bookingsWithoutAmount?(f.outstanding.chequesNotMarkedPaid+' cheque(s) \u00b7 '+f.outstanding.bookingsWithoutAmount+' booking(s)'):'None',(f.outstanding.chequesNotMarkedPaid?'Cheques not marked paid '+m2(c,f.outstanding.chequesNotMarkedPaidAmount)+' \u00b7 ':'')+'bookings with no amount'),
   xc('Upcoming commitments',f.upcoming30.count?m2(c,f.upcoming30.amount):'None','Rent cheques in the next 30 days ('+f.upcoming30.count+')'),
   xc('Owner funds',m2(c,f.ownerShareMonth),'Owners\u2019 share of this month\u2019s bookings. Not company money.'),
   xc('Monthly revenue target',f.revenueTarget?pct(f.revenueTarget.pct):NS,f.revenueTarget?m2(c,f.companyRevenueMonth)+' of '+m2(c,f.revenueTarget.target):'Set it in Business Progress \u203a Targets'),
   xc('Month-end cash (forecast)',f.monthEndCash==null?NA:m2(c,f.monthEndCash),f.monthEndNote)));
  if(f.revenueTarget)s.append(bar(f.revenueTarget.pct));
  s.append(h('div',{class:'flow'},h('div',{class:'g'},h('span',{},'Gross booking revenue'),h('b',{},m2(c,f.grossBookingRevenueMonth)),h('span',{},'What guests paid (net of channel fees)')),h('div',{class:'c'},h('span',{},'Company earnings'),h('b',{},m2(c,f.companyRevenueMonth)),h('span',{},f.companyFixedMonth?'Our share of these bookings '+m2(c,f.companyFromGrossMonth)+' + fixed company amounts with no booking total '+m2(c,f.companyFixedMonth):'Our share: management fee or full lease income')),h('div',{class:'o'},h('span',{},'Belongs to owners'),h('b',{},m2(c,f.ownerShareMonth)),h('span',{},'Owner share, never counted as company income'))));
  out.push(s)}
 return out}
function finCash(){const out=[];for(const c of ['AED','ZAR']){const cur=D.currencies[c];if(!cur)continue;out.push(sec(c==='AED'?'AED cash flow':'ZAR cash flow',c==='AED'?'UAE dirhams.':'South African rand. Never added to AED.',summaryCards(cur),monthTable(cur),h('p',{class:'note'},'Bookings count in the check-in month. "Extra" is a forecast to reach the target occupancy, not booked money.')))}out.push(bankForm());return out}
function splitTable(c){const list=D.bookings.filter(b=>b.counted&&b.currency===c);const rows=D.months.map(m=>{const l=list.filter(b=>b.month===m.key&&b.net!=null&&b.company!=null);const g=l.reduce((a,b)=>a+b.net,0),co=l.reduce((a,b)=>a+b.company,0);return h('tr',{},h('td',{},m.label),h('td',{},fmt(g,2)),h('td',{},fmt(co,2)),h('td',{},fmt(g-co,2)))});
 return h('div',{class:'scroll'},h('table',{},h('thead',{},h('tr',{},h('th',{},c),h('th',{},'Gross bookings'),h('th',{},'Company earnings'),h('th',{},'Owners\u2019 money'))),h('tbody',{},rows)))}
function finIncome(){const out=[];for(const c of ['AED','ZAR']){const cur=D.currencies[c];if(!cur)continue;out.push(sec(c+' income','Gross booking revenue vs company earnings vs money that belongs to owners (bookings with an amount).',splitTable(c),unitTable(cur)))}out.push(sec('Bookings',null,bookingsSection()));return out}
function finExpenses(){const out=[rentSection()];const A=D.currencies.AED;
 if(A&&A.draw){out.push(sec('Salary (owner\u2019s draw)','Below the line: never added to operating costs.',h('div',{class:'scroll'},h('table',{},h('thead',{},h('tr',{},h('th',{},'Month'),h('th',{},'Salary'),h('th',{},'Repaid'),h('th',{},'Net draw'))),h('tbody',{},A.months.map((m,i)=>h('tr',{},h('td',{},D.months[i].label),h('td',{},fmt(m.draw||0)),h('td',{},fmt(m.drawRepayment||0)),h('td',{},fmt(m.netDraw||0)))))))))}
 out.push(h('p',{class:'note'},'Only rent cheques (YallaPMS lease schedules) and the salary schedule are recorded. Other company costs (cleaning, utilities, subscriptions) are not in this system yet.'));return out}
function finOutstanding(){const nm=D.rent.filter(r=>r.state==='issued-not-marked-paid');const na=D.bookings.filter(b=>b.counted&&b.net==null&&b.company==null&&b.rule!=='zero');
 return [sec('Cheques issued, not marked paid','They may already be cashed. Mark them paid in YallaPMS.',nm.length?h('div',{class:'list'},...nm.map(r=>h('div',{class:'li'},h('div',{},h('div',{class:'t'},r.unit),h('div',{class:'d'},'Due '+r.due+(r.landlord?' \u00b7 '+r.landlord:''))),h('b',{},r.currency+' '+fmt(r.amount))))):h('p',{class:'note'},'None.')),
  sec('Bookings with no amount','Their income is missing until the amount is entered in YallaPMS.',na.length?h('div',{class:'list'},...na.map(b=>h('div',{class:'li'},h('div',{},h('div',{class:'t'},(b.guest||'Guest')+' \u00b7 '+b.unit),h('div',{class:'d'},b.checkIn+' \u2192 '+b.checkOut+' \u00b7 '+b.currency))))):h('p',{class:'note'},'None.'))]}
function finOwners(){const os=(FIN&&FIN.ownerStatements)||[];if(!os.length)return [sec('Owner statements',null,h('p',{class:'note'},'No managed-property bookings in the window.'))];
 return [sec('Owner statements','Per managed property and month, from confirmed bookings. Owner share = net booking amount minus the company fee.',...os.map(o=>h('details',{class:'dept'},h('summary',{},h('span',{},h('b',{},o.label),h('div',{style:'font-size:12px;color:var(--mut)'},(o.owner?o.owner+' \u00b7 ':'')+Math.round((o.share||0)*100)+'% company fee'+(o.missing?' \u00b7 '+o.missing+' booking(s) without amount':''))),h('span',{class:'pill2'},o.currency)),
  h('div',{class:'scroll',style:'margin:0 0 12px'},h('table',{},h('thead',{},h('tr',{},h('th',{},'Month'),h('th',{},'Bookings'),h('th',{},'Gross'),h('th',{},'Company fee'),h('th',{},'Owner share'))),h('tbody',{},Object.entries(o.months).sort().map(([k,v])=>h('tr',{},h('td',{},(D.months.find(m=>m.key===k)||{}).label||k),h('td',{},v.bookings),h('td',{},fmt(v.gross,2)),h('td',{},fmt(v.company,2)),h('td',{},h('b',{},fmt(v.owner,2)))))))))))]}
function csv(name,rows){const s=rows.map(r=>r.map(x=>{x=x==null?'':String(x);return /[",\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x}).join(',')).join('\n');const a=h('a',{href:URL.createObjectURL(new Blob([s],{type:'text/csv'})),download:name});document.body.append(a);a.click();a.remove()}
function finReports(){const full=h('details',{},h('summary',{},'Full accounting view (the original single page)'));
 full.addEventListener('toggle',()=>{if(full.open&&full.children.length===1){full.append(countStrip(),...['AED','ZAR'].filter(c=>D.currencies[c]).map(c=>currencySection(D.currencies[c])),rentSection(),bookingsSection())}});
 const btn=(t,f)=>h('button',{class:'ccbtn l',type:'button',onclick:f,style:'margin:0 6px 6px 0'},t);
 return [sec('Reports','Downloads use the same figures as the page.',h('div',{},
  btn('Monthly summary (CSV)',()=>csv('co-host-monthly.csv',[['currency','month','confirmed_in','forecast_in','rent_out','salary','bookings_without_amount'],...Object.values(D.currencies).flatMap(c=>c.months.map((m,i)=>[c.currency,D.months[i]?.key,m.confirmedIn,m.forecastIn,m.rentOut,m.draw||0,m.noAmountBookings]))])),
  btn('Bookings (CSV)',()=>csv('co-host-bookings.csv',[['guest','unit','currency','check_in','check_out','nights','net','share','company'],...D.bookings.filter(b=>b.counted).map(b=>[b.guest,b.unit,b.currency,b.checkIn,b.checkOut,b.nights,b.net,b.share,b.company])])),
  btn('Owner statements (CSV)',()=>csv('co-host-owner-statements.csv',[['property','owner','currency','month','bookings','gross','company_fee','owner_share'],...((FIN&&FIN.ownerStatements)||[]).flatMap(o=>Object.entries(o.months).map(([k,v])=>[o.label,o.owner,o.currency,k,v.bookings,v.gross,v.company,v.owner]))])),
  btn('Print / PDF',()=>window.print())),full),rulesSection()]}


// ===================== SIMPLE TIMELINE (15 Dec 2026, Clifford: "too hectic, I want it simple with timelines") =====================
// The earlier tabs (departments, milestones, targets, briefing, agents, timeline) are hidden, not deleted: #progress/full still opens them.
const fmtDay=(d)=>new Date(d+'T12:00:00+04:00').toLocaleDateString('en-GB',{timeZone:'Asia/Dubai',day:'numeric',month:'short',year:'numeric'});
function sDot(p,today){if(p.status==='Completed')return ['done','Done'];if(p.statusEffective==='Overdue'||p.status==='Blocked')return ['late','Late'];return ['ok','On track']}
function sNext(p){if(p.status==='Completed')return null;
 if(p.next_action&&p.next_action!=='Not Set')return p.next_action;
 const t=p.tasks.filter(x=>x.status!=='Done').sort((a,b)=>(a.due_date||'9').localeCompare(b.due_date||'9'))[0];if(t)return t.title;
 const m=p.milestones.find(x=>!x.done);if(m)return m.title;
 if(p.blockers)return p.blockers;return null}
const dn=(d)=>Math.floor(Date.parse(d+'T00:00:00Z')/864e5);
const TASKST={Open:'Busy',Waiting:'Waiting',Done:'Done'};
// progress only from real ticks: tasks of the project if it has any, else its milestones. Hand-set slider wins. Nothing counted = null.
function projPct(p){const tk=p.tasks||[],ms=p.milestones||[];let auto=null,basis=null;
 if(tk.length){auto=Math.round(tk.filter(t=>t.status==='Done').length/tk.length*100);basis=tk.filter(t=>t.status==='Done').length+' of '+tk.length+' tasks done'}
 else if(ms.length){auto=Math.round(ms.filter(m=>m.done).length/ms.length*100);basis=ms.filter(m=>m.done).length+' of '+ms.length+' steps done'}
 if(p.manual_pct!=null)return {pct:p.manual_pct,basis:'set by hand'+(basis?' · counted: '+basis:''),manual:true};
 return {pct:auto,basis,manual:false}}
function taskPct(t,all){const subs=all.filter(x=>x.parent_id===t.id);
 if(t.manual_pct!=null)return {pct:t.manual_pct,basis:'set by hand',manual:true};
 if(subs.length)return {pct:Math.round(subs.filter(x=>x.status==='Done').length/subs.length*100),basis:subs.filter(x=>x.status==='Done').length+' of '+subs.length+' subtasks done'};
 return {pct:t.status==='Done'?100:0,basis:t.status==='Done'?'done':'not done yet'}}
// time used between start and due date (only when both are real dates)
function timeUsed(start,due,today){if(!start||!due)return null;const s=dn(start.slice(0,10)),e=dn(due),n=dn(today);if(e<=s)return null;return Math.max(0,Math.min(100,Math.round((n-s)/(e-s)*100)))}
function pbar(info,time,late,emptyLabel,onAdd){
 const wrap=h('div',{class:'pb'});
 if(info.pct==null){wrap.append(h('div',{class:'pb-row'},h('div',{class:'pb-track empty'}),owner()&&onAdd?h('button',{class:'pb-add',type:'button',onclick:onAdd},emptyLabel||'add steps'):h('span',{class:'pb-pct'},emptyLabel||'no steps')));}
 else wrap.append(h('div',{class:'pb-row'},h('div',{class:'pb-track',role:'progressbar','aria-valuenow':String(info.pct),'aria-valuemin':'0','aria-valuemax':'100'},h('i',{style:'width:'+Math.min(100,info.pct)+'%',class:late?'late':''})),h('span',{class:'pb-pct'},Math.round(info.pct)+'%')));
 if(info.basis)wrap.append(h('div',{class:'pb-basis'},info.basis));
 if(time!=null)wrap.append(h('div',{class:'pb-time',title:'Time used between start and due date'},h('i',{style:'width:'+time+'%',class:late?'late':''})),h('div',{class:'pb-basis'},'Time used: '+time+'%'+(late?' · late':'')));
 return wrap}
function slider(kind,id,cur,reload){const r=h('input',{type:'range',min:'0',max:'100',step:'5',class:'pb-slider','aria-label':'Set percentage by hand'});r.value=cur==null?0:cur;
 const v=h('span',{class:'pb-pct'},cur==null?'auto':Math.round(cur)+'%');r.addEventListener('input',()=>{v.textContent=r.value+'%'});
 r.addEventListener('change',async()=>{try{await send('PATCH','/cc/'+kind+'/'+id,{manual_pct:r.value});reload()}catch(x){alert(x.message)}});
 const auto=h('button',{class:'pb-add',type:'button',onclick:async()=>{try{await send('PATCH','/cc/'+kind+'/'+id,{manual_pct:null});reload()}catch(x){alert(x.message)}}},'Use counted %');
 return h('div',{class:'pb-row pb-set'},h('span',{class:'pb-basis'},'Set %'),r,v,cur!=null?auto:null)}

async function renderSimple(){return renderMerged();}async function renderSimpleOld(){
 try{B=await api('/cc/board')}catch(e){el.replaceChildren(h('p',{class:'err'},'Could not load projects: '+e.message));return}
 const today=B.today,end=new Date(Date.parse(today+'T00:00:00Z')+7*864e5).toISOString().slice(0,10);
 const ps=B.projects.slice().sort((a,b)=>(a.status==='Completed')-(b.status==='Completed')||(a.deadline||'9999').localeCompare(b.deadline||'9999')||a.id-b.id);
 const week=[];
 for(const p of B.projects){if(p.status==='Completed')continue;
  if(p.deadline&&p.deadline<=end)week.push({d:p.deadline,t:p.name});
  for(const m of p.milestones)if(!m.done&&m.due_date&&m.due_date<=end)week.push({d:m.due_date,t:m.title});
  for(const t of p.tasks)if(t.status!=='Done'&&t.due_date&&t.due_date<=end)week.push({d:t.due_date,t:t.title})}
 week.sort((a,b)=>a.d.localeCompare(b.d));
 const out=[h('h2',{class:'stl-h'},'Projects')];
 if(week.length)out.push(h('div',{class:'stl-week'},h('b',{},'This week'),...week.slice(0,3).map(w=>h('span',{},w.t+' · '+(w.d<today?'late, was due ':'due ')+fmtDay(w.d)))));
 if(!ps.length)out.push(h('p',{class:'note'},'No projects yet. Add a project below.'));
 else out.push(h('ol',{class:'stl'},...ps.map(p=>{const [c,l]=sDot(p,today),n=sNext(p);const info=projPct(p);if(p.status==='Completed'&&info.pct==null){info.pct=100;info.basis='marked done'}
  const time=timeUsed(p.start_date,p.deadline,today);const late=c==='late'||(time!=null&&info.pct!=null&&p.status!=='Completed'&&time>info.pct+10);
  const li=h('li',{class:'stl-i stl-'+c},h('div',{class:'stl-top'},h('span',{class:'stl-name'},p.name),h('span',{class:'stl-st stl-'+c},l)),
   n?h('div',{class:'stl-next'},h('span',{},'Next: '),n):null,
   h('div',{class:'stl-due'},p.deadline?'Due '+fmtDay(p.deadline):'No due date'));
  const steps=h('div',{class:'stl-steps hide'});
  li.append(pbar(info,time,late,'add steps',()=>{steps.classList.remove('hide');const i=steps.querySelector('input[type=text]');if(i)i.focus()}));
  // steps: milestones + tasks, tick in one tap
  const row=(label,done,toggle,sub)=>h('label',{class:'stp'+(done?' done':'')},(()=>{const cb=h('input',{type:'checkbox'});cb.checked=done;cb.disabled=!owner();cb.addEventListener('change',toggle);return cb})(),h('span',{},label,sub?h('small',{},' · '+sub):null));
  for(const m of p.milestones)steps.append(row(m.title,!!m.done,async(e)=>{try{await send('PATCH','/cc/milestones/'+m.id,{done:e.target.checked});renderSimple()}catch(x){alert(x.message);e.target.checked=!e.target.checked}},m.done_at?'done '+fmtDay(m.done_at):null));
  for(const t of p.tasks.filter(t=>!t.parent_id)){steps.append(row(t.title,t.status==='Done',async()=>{try{await send('PATCH','/cc/tasks/'+t.id,{status:t.status==='Done'?'Open':'Done'});renderSimple()}catch(x){alert(x.message)}},TASKST[t.status]||t.status));}
  if(!p.milestones.length&&!p.tasks.length)steps.append(h('p',{class:'note',style:'margin:4px 0'},'No steps yet.'));
  if(owner()){const t=inp('text','',{placeholder:'New step','aria-label':'New step for '+p.name});const e=errBox();
   steps.append(h('form',{class:'stp-add',onsubmit:async ev=>{ev.preventDefault();e.textContent='';if(!t.value.trim())return;try{await send('POST','/cc/projects/'+p.id+'/milestones',{title:t.value,weight:1});renderSimple()}catch(x){e.textContent=x.message}}},t,h('button',{class:'ccbtn',type:'submit'},'Add step')),e);
   steps.append(pctTap(p.id,p.manual_pct,renderMerged))}
  const more=h('button',{class:'stl-more',type:'button','aria-expanded':'false',onclick:()=>{const o=steps.classList.toggle('hide');more.setAttribute('aria-expanded',String(!o));more.textContent=o?'Steps ▾':'Steps ▴'}},'Steps ▾');
  li.append(more,steps);
  return li})));
 if(owner()){const n=inp('text','',{placeholder:'Project name','aria-label':'Project name'});const d=inp('date','',{'aria-label':'Due date'});const nx=inp('text','',{placeholder:'Next step (optional)','aria-label':'Next step'});const e=errBox();
  out.push(h('details',{class:'stl-add'},h('summary',{},'+ Add a project'),h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';if(!n.value.trim()){e.textContent='Enter a project name.';return}try{await send('POST','/cc/projects',{name:n.value,deadline:d.value,next_action:nx.value,status:'In Progress'});renderSimple()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},n),d,nx,h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Add')),e)))}
 return out;
}


// ===================== MERGED: Progress & My Work (15 Dec 2026) =====================
async function renderMerged(){const el=$('#prog');
 try{B=await api('/cc/board')}catch(e){el.replaceChildren(h('p',{class:'err'},'Could not load: '+e.message));return}
 const today=B.today;const tmrw=new Date(Date.parse(today+'T00:00:00Z')+864e5).toISOString().slice(0,10);const all=(B.tasks||[]).filter(t=>!t.parent_id);
 const pname=(id)=>(B.projects.find(p=>p.id===id)||{}).name;
 const open=all.filter(t=>t.status!=='Done').sort((a,b)=>(a.status==='Waiting')-(b.status==='Waiting')||(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.id-b.id);
 const doneT=all.filter(t=>t.status==='Done').map(t=>({d:t.done_at||'',t:t.title}));
 const doneM=[];for(const p of B.projects)for(const m of p.milestones)if(m.done&&m.done_at)doneM.push({d:m.done_at,t:m.title});
 const recent=[...doneT,...doneM].sort((a,b)=>(b.d||"").localeCompare(a.d||""));
 const item=(t)=>{const st=TASKST[t.status]||t.status;const cb=h('input',{type:'checkbox','aria-label':'Done: '+t.title});cb.checked=false;cb.disabled=!owner();
  cb.addEventListener('change',async()=>{try{await send('PATCH','/cc/tasks/'+t.id,{status:'Done'});renderMerged()}catch(x){alert(x.message)}});
  const edit=h('div',{class:'wk-edit hide'});
  if(owner()){const n=inp('text',t.title,{'aria-label':'Task name'});const s=sel([['Open','Busy'],['Waiting','Waiting'],['Done','Done']],t.status);const d=inp('date',t.due_date||'',{'aria-label':'Date'});const pj=sel([['','No project'],...B.projects.map(p=>[p.id,p.name])],t.project_id||'');const e=errBox();
   edit.append(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';try{await send('PATCH','/cc/tasks/'+t.id,{title:n.value,status:s.value,due_date:d.value,project_id:pj.value});renderMerged()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},n),s,d,h('div',{class:'full'},pj),h('div',{class:'full',style:'display:flex;gap:6px'},h('button',{class:'ccbtn',type:'submit'},'Save'),h('button',{class:'ccbtn l',type:'button',onclick:async()=>{if(confirm('Delete this task?')){await send('DELETE','/cc/tasks/'+t.id);renderMerged()}}},'Delete')),e))}
  const late=t.due_date&&t.due_date<today;
  const box=h('div',{class:'wk-i'},h('div',{class:'wk-row'},cb,h('button',{class:'wk-main',type:'button',onclick:()=>edit.classList.toggle('hide'),'aria-label':'Edit '+t.title},h('span',{class:'stl-name'},t.title),h('span',{class:'wk-meta'},h('span',{class:'stl-st '+(t.status==='Waiting'?'stl-wait':late?'stl-late':'stl-ok')},late&&t.status!=='Waiting'?'Late':st),' · '+(t.due_date?(t.due_date===today?'Due today':t.due_date===tmrw?'Due tomorrow':(late?'Was due ':'Due ')+fmtDay(t.due_date)):'No date')+(pname(t.project_id)?' · '+pname(t.project_id):'')),t.assignee?h('span',{class:'wk-wait'},t.assignee):null)));
  const subs=B.tasks.filter(x=>x.parent_id===t.id);
  if(subs.length||t.manual_pct!=null){const info=taskPct(t,B.tasks);box.append(pbar(info,timeUsed(t.created_at,t.due_date,today),late))}
  box.append(edit);return box};
 const tasks=[h('h2',{class:'stl-h'},'My work')];
 const addBox=h('div',{});
 if(owner()){const n=inp('text','',{placeholder:'New task','aria-label':'New task'});const s=sel([['Open','Busy'],['Waiting','Waiting']],'Open');const d=inp('date','',{'aria-label':'Date'});const pj=sel([['','No project'],...B.projects.map(p=>[p.id,p.name])],'');const e=errBox();
  addBox.append(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';if(!n.value.trim()){e.textContent='Enter a task.';return}try{await send('POST','/cc/tasks',{title:n.value,due_date:d.value,status:s.value,project_id:pj.value});renderMerged()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},n),s,d,h('div',{class:'full'},pj),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Add task')),e))}
 if(!open.length){tasks.push(h('p',{class:'note'},'No tasks yet.'));if(owner())tasks.push(addBox)}
 else{const soon=(t)=>t.due_date&&t.due_date<=tmrw?0:1;
  const dueNow=open.filter(t=>t.due_date&&t.due_date<=tmrw);const you=open.filter(t=>!dueNow.includes(t)&&/^Waiting on you/.test(t.assignee||''));const busy=open.filter(t=>!dueNow.includes(t)&&!you.includes(t)&&t.status!=='Waiting');const oth=open.filter(t=>!dueNow.includes(t)&&!you.includes(t)&&t.status==='Waiting');
  for(const L of [you,busy,oth])L.sort((a,b)=>soon(a)-soon(b)||(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.id-b.id);
  if(dueNow.length){dueNow.sort((a,b)=>(a.due_date||'').localeCompare(b.due_date||''));tasks.push(h('h3',{class:'wk-h wk-you'},'Due today or tomorrow · '+dueNow.length),h('div',{class:'wk-list'},...dueNow.map(item)))}
  if(you.length)tasks.push(h('h3',{class:'wk-h wk-you'},'Waiting on you · '+you.length),h('div',{class:'wk-list'},...you.map(item)));
  if(busy.length)tasks.push(h('h3',{class:'wk-h'},'Busy · '+busy.length),h('div',{class:'wk-list'},...busy.map(item)));
  if(oth.length)tasks.push(h('details',{class:'wk-grp'},h('summary',{},'Waiting on others · '+oth.length),h('div',{class:'wk-list'},...oth.map(item))));
  if(owner())tasks.push(h('details',{class:'stl-add'},h('summary',{},'+ Add task'),addBox))}
 const projects=await renderSimpleOld();
 const rl=(arr)=>h('ul',{class:'rd'},...arr.map(r=>h('li',{},h('span',{},r.t),h('span',{class:'pb-basis'},r.d?fmtDay(r.d):''))));
 const rec=[h('h3',{class:'wk-h'},'Recently done')];
 if(!recent.length)rec.push(h('p',{class:'note'},'Nothing done yet.'));else{rec.push(rl(recent.slice(0,5)));if(recent.length>5)rec.push(h('details',{class:'wk-grp'},h('summary',{},'Show '+(recent.length-5)+' more'),rl(recent.slice(5))))}
 el.replaceChildren(...tasks,...projects,...rec);
}

// ===================== OPERATIONS: WHAT I'M WORKING ON =====================
async function renderWork(){const el=$('#prog');
 try{B=await api('/cc/board')}catch(e){el.replaceChildren(h('p',{class:'err'},'Could not load tasks: '+e.message));return}
 const today=B.today;const all=(B.tasks||[]).filter(t=>!t.parent_id);
 const pname=(id)=>(B.projects.find(p=>p.id===id)||{}).name;
 const open=all.filter(t=>t.status!=='Done').sort((a,b)=>(a.status==='Waiting')-(b.status==='Waiting')||(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.id-b.id);
 const done=all.filter(t=>t.status==='Done').sort((a,b)=>(b.done_at||'').localeCompare(a.done_at||'')).slice(0,5);
 const item=(t)=>{const st=TASKST[t.status]||t.status;const cb=h('input',{type:'checkbox','aria-label':(t.status==='Done'?'Reopen: ':'Done: ')+t.title});cb.checked=t.status==='Done';cb.disabled=!owner();
  cb.addEventListener('change',async()=>{try{await send('PATCH','/cc/tasks/'+t.id,{status:cb.checked?'Done':'Open'});renderWork()}catch(x){alert(x.message)}});
  const edit=h('div',{class:'wk-edit hide'});
  if(owner()){const n=inp('text',t.title,{'aria-label':'Task name'});const s=sel([['Open','Busy'],['Waiting','Waiting'],['Done','Done']],t.status);const d=inp('date',t.due_date||'',{'aria-label':'Date'});const pj=sel([['','No project'],...B.projects.map(p=>[p.id,p.name])],t.project_id||'');const e=errBox();
   edit.append(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';try{await send('PATCH','/cc/tasks/'+t.id,{title:n.value,status:s.value,due_date:d.value,project_id:pj.value});renderWork()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},n),s,d,h('div',{class:'full'},pj),h('div',{class:'full',style:'display:flex;gap:6px'},h('button',{class:'ccbtn',type:'submit'},'Save'),h('button',{class:'ccbtn l',type:'button',onclick:async()=>{if(confirm('Delete this task?')){await send('DELETE','/cc/tasks/'+t.id);renderWork()}}},'Delete')),e))}
  const date=t.status==='Done'?(t.done_at?'Done '+fmtDay(t.done_at):'Done'):(t.due_date?'Due '+fmtDay(t.due_date):'No date');
  const late=t.status!=='Done'&&t.due_date&&t.due_date<today;
  const box=h('div',{class:'wk-i'},h('div',{class:'wk-row'},cb,h('button',{class:'wk-main',type:'button',onclick:()=>edit.classList.toggle('hide'),'aria-label':'Edit '+t.title},h('span',{class:'stl-name'+(t.status==='Done'?' wk-done':'')},t.title),h('span',{class:'wk-meta'},h('span',{class:'stl-st '+(t.status==='Done'?'stl-done':t.status==='Waiting'?'stl-wait':late?'stl-late':'stl-ok')},late&&t.status!=='Waiting'?'Late':st),' · '+date+(pname(t.project_id)?' · '+pname(t.project_id):'')))));
  const subs=B.tasks.filter(x=>x.parent_id===t.id);
  if(subs.length||t.manual_pct!=null){const info=taskPct(t,B.tasks);box.append(pbar(info,timeUsed(t.created_at,t.due_date,today),late))}
  box.append(edit);return box};
 const out=[h('h2',{class:'stl-h'},"What I'm working on")];
 const addBox=h('div',{});
 if(owner()){const n=inp('text','',{placeholder:'Task','aria-label':'New task'});const d=inp('date','',{'aria-label':'Date'});const s=sel([['Open','Busy'],['Waiting','Waiting']], 'Open');const pj=sel([['','No project'],...B.projects.map(p=>[p.id,p.name])],'');const e=errBox();
  addBox.append(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';if(!n.value.trim()){e.textContent='Enter a task.';return}try{await send('POST','/cc/tasks',{title:n.value,due_date:d.value,status:s.value,project_id:pj.value});renderWork()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},n),s,d,h('div',{class:'full'},pj),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Add task')),e))}
 if(!open.length)out.push(h('p',{class:'note'},'No tasks yet.'),addBox);else{out.push(h('div',{class:'wk-list'},...open.map(item)));if(owner())out.push(h('details',{class:'stl-add'},h('summary',{},'+ Add task'),addBox))}
 out.push(h('h3',{class:'wk-h'},'Recently done'));
 out.push(done.length?h('div',{class:'wk-list'},...done.map(item)):h('p',{class:'note'},'Nothing ticked off yet.'));
 out.push(h('p',{class:'note'},h('a',{href:'#progress',style:'color:var(--teal);font-weight:600'},'Project timeline ›')));
 el.replaceChildren(...out);
}

// ===================== BUSINESS PROGRESS =====================
const PTABS=[['overview','Overview'],['today','Today'],['briefing','Briefing'],['departments','Departments'],['projects','Projects'],['targets','Targets'],['agents','Agents'],['timeline','Timeline']];
let B=null,ATT=null,BR=null;
function progRoute(){const m=/^#progress(?:\/(\w+)(?:\/(\d+))?)?/.exec(location.hash)||[];return {tab:m[1]||'overview',id:m[2]?+m[2]:null}}
async function renderProgress(){if(!/^#progress\/full/.test(location.hash))return renderSimple();const el=$('#prog');const r=progRoute();
 try{[B,ATT,BR]=await Promise.all([api('/cc/board'),api('/cc/attention'),api('/cc/briefing')])}catch(e){el.replaceChildren(h('p',{class:'err'},'Could not load Business Progress: '+e.message));return}
 const tab=r.tab==='project'?'projects':r.tab;
 const nav=h('nav',{class:'tabs','aria-label':'Business Progress sections'},...PTABS.map(([k,t])=>h('a',{href:'#progress/'+k,class:k===tab?'on':'','aria-current':k===tab?'page':'false'},t+(k==='today'&&ATT.length?' ('+ATT.length+')':''))));
 const view=r.tab==='project'&&r.id?projectDetail(r.id):({overview:pOverview,today:pToday,briefing:pBriefing,departments:pDepts,projects:pProjects,targets:pTargets,agents:pAgents,timeline:pTimeline}[tab]||pOverview)();
 el.replaceChildren(h('p',{class:'viewlbl',style:'margin-top:4px'},'Operations \u203a Business Progress \u00b7 progress is calculated only from recorded milestones, tasks and live finance data.'),nav,...[].concat(await view));
}
const tgtVal=(t)=>t?(t.current==null?NA:fmt(t.current,2))+' / '+fmt(t.target_value,2):null;
function pOverview(){const x=B.exec;
 const tcard=(k,t)=>xc(k,t?pct(t.pct):NS,t?tgtVal(t)+' \u00b7 '+t.state+(t.gap!=null?' \u00b7 gap '+fmt(t.gap,2):''):'No target set');
 return [sec('Where we are',null,h('div',{class:'xg'},
  h('div',{class:'xc'},h('div',{class:'k'},'Overall project completion'),h('div',{class:'v'+(x.overallCompletion==null?' na':'')},pct(x.overallCompletion)),bar(x.overallCompletion),h('div',{class:'n'},x.overallBasis||'No milestones recorded')),
  xc('Monthly target achievement',x.monthlyTargetAchievement==null?NS:x.monthlyTargetAchievement+'%','Average of monthly targets'),
  xc('Active projects',String(x.activeProjects)),xc('Completed milestones',x.completedMilestones+' / '+x.totalMilestones),
  xc('Outstanding tasks',String(x.outstandingTasks)),xc('Overdue tasks',String(x.overdueTasks),null,x.overdueTasks?'neg':''),
  xc('Blocked projects',String(x.blockedProjects),null,x.blockedProjects?'neg':''),xc('Active properties',x.activeProperties==null?NA:String(x.activeProperties),'From the money page property list'),
  tcard('Property growth target',x.propertyTarget),tcard('Revenue target',x.revenueTarget),tcard('Profit target',x.profitTarget),tcard('Cash reserve target',x.cashTarget))),
  sec('What needs my attention today',ATT.length?ATT.length+' item(s), most urgent first':null,attList(ATT.slice(0,6)),ATT.length>6?h('a',{href:'#progress/today',style:'font-size:13px;color:var(--teal);font-weight:600'},'See all '+ATT.length):null),
  sec('Projects',null,projList(B.projects))]}
function attList(a){if(!a.length)return h('p',{class:'note'},'Nothing flagged from the recorded data. YallaPMS operational tasks stay in its own Task Centre.');return h('div',{class:'list'},...a.map(i=>h('a',{class:'li',href:i.href},h('div',{},h('div',{class:'d u-'+i.urgency,style:'font-weight:700'},i.type+(i.urgency==='high'?' \u00b7 urgent':'')),h('div',{class:'t'},i.title),h('div',{class:'d'},i.detail)),h('span',{'aria-hidden':'true'},'\u203a'))))}
function pToday(){return [sec('What needs my attention today','Payments, approvals, deadlines, blocked projects and targets at risk, from live data. Guest operations (cleaning, check-ins, maintenance) stay in the YallaPMS Task Centre to avoid duplicates.',attList(ATT),D&&D.operationsUrl?h('p',{class:'note'},h('a',{href:D.operationsUrl,target:'_blank',rel:'noopener',style:'color:var(--teal);font-weight:600'},'Open YallaPMS Task Centre \u203a')):null)]}
function ulist(title,items,tag){return h('div',{},h('h3',{},title,tag?h('span',{class:'lbl '+tag[0]},tag[1]):null),items&&items.length?h('ul',{},...items.map(i=>h('li',{},i))):h('p',{class:'note',style:'margin:0'},'Nothing recorded.'))}
function pBriefing(){const b=BR.briefing;const out=h('div',{class:'list',style:'padding:4px 14px 14px'});const ansBox=h('div',{class:'brief'});
 const ask=async(q)=>{ansBox.replaceChildren(h('p',{class:'note'},'Working\u2026'));try{const a=await api('/cc/ask?q='+encodeURIComponent(q));ansBox.replaceChildren(h('h3',{},'Q: '+a.question),ulist('Facts',a.facts,['f','FACT']),a.forecasts.length?ulist('Forecasts',a.forecasts,['fc','FORECAST']):h('span'),a.recommendations.length?ulist('Recommendations',a.recommendations,['r','RECOMMENDATION']):h('span'))}catch(e){ansBox.replaceChildren(h('p',{class:'err'},e.message))}};
 const qi=inp('text','',{placeholder:'Ask about the business\u2026','aria-label':'Ask a question'});
 out.append(h('div',{class:'brief'},h('p',{class:'note'},'Daily executive briefing \u00b7 '+b.engine+' \u00b7 generated '+new Date(b.generatedAt).toLocaleString('en-GB',{timeZone:'Asia/Dubai',hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'})+' Dubai'),
  ulist('Current financial position',b.financial,['f','FACT']),ulist('What changed since yesterday',b.changes,['f','FACT']),ulist('Today\u2019s priorities',b.priorities,['f','FACT']),ulist('Projects falling behind',b.behind,['f','FACT']),ulist('Upcoming financial commitments',b.commitments,['f','FACT']),ulist('Revenue opportunities',b.opportunities,['fc','FORECAST']),ulist('Forecasts',b.forecasts,['fc','FORECAST']),ulist('Operational risks',b.risks,['f','FACT']),ulist('Recommended decisions',b.recommendations,['r','RECOMMENDATION'])));
 return [sec('Business manager','Rule-based from your real data. No AI service is connected (no paid keys), so it answers only the question types below.',out),
  sec('Ask',null,h('form',{onsubmit:e=>{e.preventDefault();if(qi.value.trim())ask(qi.value.trim())},style:'display:flex;gap:6px'},qi,h('button',{class:'ccbtn',type:'submit'},'Ask')),h('div',{class:'qs'},...BR.questions.map(q=>h('button',{type:'button',onclick:()=>{qi.value=q;ask(q)}},q))),ansBox)]}
const money2=(ccy,n)=>n==null?NS:(ccy||'AED')+' '+fmt(n,2);
function pDepts(){const out=B.departments.map(d=>{const det=h('details',{class:'dept'},h('summary',{},h('span',{},h('b',{},d.name),h('div',{style:'font-size:12px;color:var(--mut)'},d.projects.length+' project(s) \u00b7 '+d.activeProjects+' active \u00b7 '+d.completedMilestones+' milestone(s) done')),h('span',{style:'min-width:90px;text-align:right'},h('b',{},pct(d.progress)),bar(d.progress))));
  const kv=h('dl',{class:'kv'});const row=(k,v)=>kv.append(h('dt',{},k),h('dd',{},v==null||v===''||(Array.isArray(v)&&!v.length)?NS:Array.isArray(v)?h('div',{},...v.map(x=>h('div',{},x))):v));
  row('Progress',d.progress==null?NS+' (no milestones)':d.progress+'%');row('Projects',B.projects.filter(p=>p.dept_id===d.id).map(p=>h('a',{href:'#progress/project/'+p.id,style:'color:var(--teal)'},p.name+' \u00b7 '+p.statusEffective)));
  row('Outstanding requirements',d.outstandingMilestones);row('Current priorities',d.priorities);row('Responsible',d.responsible);row('Budget',d.budget==null?NS:money2(d.budget_ccy,d.budget));row('Actual expenditure',d.actual==null?NS:money2(d.budget_ccy,d.actual));
  row('Next deadline',d.nextDeadline);row('Dependencies',d.dependencies.map(x=>x.project+': '+x.text));row('Blockers',d.blockers.map(x=>x.project+': '+x.text));row('Next recommended action',d.nextAction);
  det.append(kv);if(owner()){const f={r:inp('text',d.responsible||''),b:inp('number',d.budget,{step:'0.01'}),c:sel(['AED','ZAR'],d.budget_ccy)};const e=errBox();det.append(h('div',{class:'ccform',style:'padding-bottom:12px'},field('Responsible person / agent',f.r),field('Budget',f.b),field('Currency',f.c),h('div',{class:'full'},h('button',{class:'ccbtn l',type:'button',onclick:async()=>{e.textContent='';try{await send('PATCH','/cc/departments/'+d.id,{responsible:f.r.value,budget:f.b.value,budget_ccy:f.c.value});renderProgress()}catch(x){e.textContent=x.message}}},'Save department')),e))}
  return det});
 if(owner()){const n=inp('text','',{placeholder:'Department name'});const e=errBox();out.push(h('div',{class:'ccform'},field('New custom department',n),h('div',{style:'align-self:end'},h('button',{class:'ccbtn',type:'button',onclick:async()=>{e.textContent='';try{await send('POST','/cc/departments',{name:n.value});renderProgress()}catch(x){e.textContent=x.message}}},'Add department')),e))}
 return [sec('Departments','Tap a department for its full details.',...out)]}
function projList(ps){if(!ps.length)return h('p',{class:'note'},'No projects yet.');return h('div',{class:'list'},...ps.map(p=>h('a',{class:'li',href:'#progress/project/'+p.id},h('div',{style:'flex:1;min-width:0'},h('div',{class:'t'},p.name),h('div',{class:'d'},(B.departments.find(d=>d.id===p.dept_id)||{}).name||'No department',p.assignee?' \u00b7 '+p.assignee:'',p.deadline?' \u00b7 due '+p.deadline:''),bar(p.progress)),h('div',{style:'text-align:right'},stp(p.statusEffective),h('div',{style:'font-weight:700;margin-top:4px'},pct(p.progress))))))}
function projForm(p,onSave){const v=p||{};const f={name:inp('text',v.name),dept_id:sel([['', '\u2014'],...B.departments.map(d=>[d.id,d.name])],v.dept_id),status:sel(B.statuses,v.status||'Not Started'),priority:sel(B.priorities,v.priority||'Medium'),assignee:inp('text',v.assignee),start_date:inp('date',v.start_date),deadline:inp('date',v.deadline),budget:inp('number',v.budget,{step:'0.01'}),budget_ccy:sel(['AED','ZAR'],v.budget_ccy),actual_spend:inp('number',v.actual_spend,{step:'0.01'}),description:h('textarea',{rows:2}),blockers:h('textarea',{rows:2}),next_action:inp('text',v.next_action),dependencies:inp('text',v.dependencies),documents:h('textarea',{rows:2,placeholder:'Links, one per line'}),notes:h('textarea',{rows:3})};
 for(const k of ['description','blockers','documents','notes'])f[k].value=v[k]||'';
 const e=errBox();const L={name:'Project name *',dept_id:'Department',status:'Status',priority:'Priority',assignee:'Assigned person or AI agent',start_date:'Start date',deadline:'Deadline',budget:'Estimated budget',budget_ccy:'Currency',actual_spend:'Actual expenditure',description:'Description',blockers:'Blockers',next_action:'Next action',dependencies:'Dependencies',documents:'Documents',notes:'Notes'};
 const full=new Set(['name','description','blockers','documents','notes','next_action','dependencies']);
 return h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';if(!f.name.value.trim()){e.textContent='Project name is required.';f.name.focus();return}const b={};for(const k in f)b[k]=f[k].value;try{await onSave(b)}catch(x){e.textContent=x.message}}},...Object.keys(f).map(k=>h('div',{class:full.has(k)?'full':''},field(L[k],f[k]))),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},p?'Save project':'Create project')),e)}
function pProjects(){const out=[sec('Projects','Progress = completed milestone weight \u00f7 total milestone weight. No milestones = Not Set.',projList(B.projects))];
 if(owner())out.push(sec('New project',null,h('details',{},h('summary',{},'Create a project'),projForm(null,async b=>{const r=await send('POST','/cc/projects',b);location.hash='#progress/project/'+r.id}))));return out}
async function projectDetail(id){const p=B.projects.find(x=>x.id===id);if(!p)return [h('p',{class:'note'},'Project not found. ',h('a',{href:'#progress/projects'},'Back to projects'))];
 const tl=await api('/cc/timeline?project='+id).catch(()=>[]);const dept=(B.departments.find(d=>d.id===p.dept_id)||{}).name;
 const kv=h('dl',{class:'kv'});const row=(k,v)=>kv.append(h('dt',{},k),h('dd',{style:'white-space:pre-wrap'},v==null||v===''?NS:v));
 row('Department',dept);row('Status',p.statusEffective+(p.statusEffective!==p.status?' (recorded: '+p.status+')':''));row('Priority',p.priority);row('Assigned to',p.assignee);row('Start',p.start_date);row('Deadline',p.deadline);row('Budget',p.budget==null?NS:money2(p.budget_ccy,p.budget));row('Actual expenditure',p.actual_spend==null?NS:money2(p.budget_ccy,p.actual_spend));row('Outstanding cost',p.budget!=null&&p.actual_spend!=null?money2(p.budget_ccy,p.budget-p.actual_spend):NS);row('Description',p.description);row('Dependencies',p.dependencies);row('Blockers',p.blockers);row('Next action',p.next_action);row('Documents',p.documents);row('Notes',p.notes);
 const me=errBox();
 const msl=h('div',{class:'list'},...(p.milestones.length?p.milestones.map(m=>{const cb=h('input',{type:'checkbox',style:'width:auto;margin-top:3px','aria-label':'Completed: '+m.title});cb.checked=!!m.done;cb.disabled=!owner();
  cb.addEventListener('change',async()=>{me.textContent='';let ev;if(cb.checked&&!m.evidence){ev=prompt('Evidence for completing "'+m.title+'" (reference, note or link):');if(!ev){cb.checked=false;return}}try{await send('PATCH','/cc/milestones/'+m.id,{done:cb.checked,evidence:ev});renderProgress()}catch(x){me.textContent=x.message;cb.checked=!cb.checked}});
  return h('div',{class:'li'},h('div',{style:'display:flex;gap:10px'},cb,h('div',{},h('div',{class:'t'},m.title),h('div',{class:'d'},'Weight '+m.weight+(m.due_date?' \u00b7 due '+m.due_date:'')+(m.done_at?' \u00b7 done '+m.done_at:'')+(m.evidence?' \u00b7 '+m.evidence:'')))),owner()?h('button',{class:'ccbtn l',type:'button','aria-label':'Delete milestone '+m.title,onclick:async()=>{if(confirm('Delete milestone?')){await send('DELETE','/cc/milestones/'+m.id);renderProgress()}}},'\u00d7'):null)}):[h('p',{class:'note',style:'padding:10px 12px;margin:0'},'No milestones yet, so progress is Not Set.')]));
 const tkl=h('div',{class:'list'},...(p.tasks.length?p.tasks.map(t=>{const cb=h('input',{type:'checkbox',style:'width:auto;margin-top:3px','aria-label':'Done: '+t.title});cb.checked=t.status==='Done';cb.disabled=!owner();cb.addEventListener('change',async()=>{await send('PATCH','/cc/tasks/'+t.id,{status:cb.checked?'Done':'Open'});renderProgress()});
  return h('div',{class:'li',style:t.parent_id?'padding-left:34px':''},h('div',{style:'display:flex;gap:10px'},cb,h('div',{},h('div',{class:'t'},t.title),h('div',{class:'d'},[t.assignee,t.due_date?'due '+t.due_date:null,t.status==='Done'&&t.done_at?'done '+t.done_at:null].filter(Boolean).join(' \u00b7 ')||'\u2014'))),owner()?h('button',{class:'ccbtn l',type:'button','aria-label':'Delete task '+t.title,onclick:async()=>{if(confirm('Delete task?')){await send('DELETE','/cc/tasks/'+t.id);renderProgress()}}},'\u00d7'):null)}):[h('p',{class:'note',style:'padding:10px 12px;margin:0'},'No tasks yet.')]));
 const out=[h('p',{style:'margin:10px 0 0'},h('a',{href:'#progress/projects',style:'color:var(--teal);font-size:13px;font-weight:600'},'\u2039 All projects')),
  sec(p.name,null,h('div',{class:'xg',style:'margin-bottom:10px'},h('div',{class:'xc'},h('div',{class:'k'},'Completion'),h('div',{class:'v'+(p.progress==null?' na':'')},pct(p.progress)),bar(p.progress),h('div',{class:'n'},p.weightTotal?p.weightDone+' of '+p.weightTotal+' milestone weight':'Add milestones')),xc('Status',p.statusEffective),xc('Open tasks',String(p.openTasks)),xc('Overdue tasks',String(p.overdueTasks),null,p.overdueTasks?'neg':''),xc('Deadline',p.deadline||NS)),h('div',{class:'list',style:'padding:12px 12px 0'},kv)),
  sec('Weighted milestones','Tick only with evidence.',msl,me)];
 if(owner()){const f={t:inp('text','',{placeholder:'Milestone'}),w:inp('number','1',{min:'0.1',step:'0.1'}),d:inp('date','')};const e=errBox();out.push(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';try{await send('POST','/cc/projects/'+id+'/milestones',{title:f.t.value,weight:f.w.value,due_date:f.d.value});renderProgress()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},field('New milestone',f.t)),field('Weight',f.w),field('Due date',f.d),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Add milestone')),e))}
 out.push(sec('Tasks and subtasks',null,tkl));
 if(owner()){const f={t:inp('text','',{placeholder:'Task'}),a:inp('text','',{placeholder:'Person or agent'}),d:inp('date',''),p:sel([['','No parent (task)'],...p.tasks.filter(t=>!t.parent_id).map(t=>[t.id,'Subtask of: '+t.title])],'')};const e=errBox();out.push(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';try{await send('POST','/cc/projects/'+id+'/tasks',{title:f.t.value,assignee:f.a.value,due_date:f.d.value,parent_id:f.p.value});renderProgress()}catch(x){e.textContent=x.message}}},h('div',{class:'full'},field('New task',f.t)),field('Assignee',f.a),field('Due',f.d),h('div',{class:'full'},field('Parent',f.p)),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Add task')),e))}
 out.push(sec('Activity history',null,timelineList(tl)));
 if(owner())out.push(sec('Edit project',null,h('details',{},h('summary',{},'Edit details and status'),projForm(p,async b=>{await send('PATCH','/cc/projects/'+id,b);renderProgress()}),h('button',{class:'ccbtn l',type:'button',style:'margin-top:10px',onclick:async()=>{if(confirm('Delete this project and its milestones and tasks?')){await send('DELETE','/cc/projects/'+id);location.hash='#progress/projects'}}},'Delete project'))));
 return out}
function pTargets(){const T=B.targets;const list=T.length?h('div',{class:'list'},...T.map(t=>h('div',{class:'li',style:'display:block'},h('div',{style:'display:flex;justify-content:space-between;gap:8px'},h('div',{class:'t'},t.name),stp(t.state)),
  h('div',{class:'d'},(B.metricDefs[t.metric]||{}).label+' \u00b7 '+t.period+' \u00b7 '+(t.direction==='decrease'?'lower is better':'higher is better')+(t.auto?' \u00b7 auto from live data':' \u00b7 manual value')),bar(t.pct),
  h('dl',{class:'kv',style:'margin-top:8px;padding:0'},...[['Starting position',t.start_value==null?NS:fmt(t.start_value,2)],['Current position',t.current==null?NA:fmt(t.current,2)],['Target',fmt(t.target_value,2)],['Achieved',t.pct==null?NA:t.pct+'%'],['Remaining gap',t.gap==null?NA:fmt(t.gap,2)],['Deadline',t.start_date+' \u2192 '+t.deadline],['Required rate',t.requiredPerDay==null?'\u2014':fmt(t.requiredPerDay,2)+' per day'],['Forecast at deadline',t.forecast==null?'Not enough data':fmt(t.forecast,2)]].flatMap(([k,v])=>[h('dt',{},k),h('dd',{},v)])),
  owner()?h('button',{class:'ccbtn l',type:'button',onclick:async()=>{if(confirm('Delete target?')){await send('DELETE','/cc/targets/'+t.id);renderProgress()}}},'Delete'):null))):h('p',{class:'note'},'No targets yet. Every target shows Not Set until you add it.');
 const out=[sec('Targets & KPIs','Current values come from live data where the system knows them; manual only where there is no data source yet.',list)];
 if(owner()){const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Dubai'});const f={name:inp('text',''),metric:sel(Object.entries(B.metricDefs).map(([k,v])=>[k,v.label+(k in B.metrics&&k!=='manual'?' (now '+fmt(B.metrics[k],2)+')':'')]),'active_properties'),period:sel(B.periods,'monthly'),direction:sel([['increase','Increase (e.g. revenue)'],['decrease','Decrease (e.g. expenses)']],'increase'),target_value:inp('number','',{step:'any'}),start_value:inp('number','',{step:'any',placeholder:'Blank = current live value'}),manual_current:inp('number','',{step:'any',placeholder:'Manual metrics only'}),start_date:inp('date',today),deadline:inp('date','')};const e=errBox();
  const L={name:'Target name *',metric:'Measure',period:'Period',direction:'Direction',target_value:'Target value *',start_value:'Starting position',manual_current:'Current value (manual)',start_date:'Start date *',deadline:'Deadline *'};
  out.push(sec('New target',null,h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';if(!f.name.value.trim()||f.target_value.value===''||!f.deadline.value){e.textContent='Name, target value and deadline are required.';return}const b={};for(const k in f)b[k]=f[k].value;try{await send('POST','/cc/targets',b);renderProgress()}catch(x){e.textContent=x.message}}},...Object.keys(f).map(k=>h('div',{class:k==='name'||k==='metric'?'full':''},field(L[k],f[k]))),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Save target')),e)))}
 return out}
function pAgents(){const A=B.agents;const list=A.length?h('div',{class:'list'},...A.map(a=>{const kv=h('dl',{class:'kv',style:'padding:6px 0 0'});for(const [k,v] of [['Assigned project',(B.projects.find(p=>p.id===a.project_id)||{}).name],['Current task',a.current_task],['Last confirmed activity',a.last_activity_at?new Date(a.last_activity_at).toLocaleString('en-GB',{timeZone:'Asia/Dubai'})+' Dubai \u00b7 '+(a.last_activity||''):null],['Completion',a.completion==null?NS+' (no tasks assigned to this name)':a.completion+'% of '+a.taskCount+' task(s)'],['Completed deliverables',a.deliverables],['Outstanding work',a.outstanding],['Errors',a.errors],['Blockers',a.blockers],['GitHub commits',a.commits||a.repo],['Pull requests',a.pull_requests],['Testing status',a.test_status],['Preview URL',a.preview_url],['Deployment status',a.deploy_status]])kv.append(h('dt',{},k),h('dd',{},v==null||v===''?NS:v));
  return h('div',{class:'li',style:'display:block'},h('div',{style:'display:flex;justify-content:space-between;gap:8px'},h('div',{},h('div',{class:'t'},a.name),h('div',{class:'d'},a.kind)),h('span',{class:'pill2'+(a.activity.startsWith('Active')?' st-On':'')},a.activity)),kv,
   owner()?h('div',{style:'display:flex;gap:6px'},h('button',{class:'ccbtn l',type:'button',onclick:async()=>{if(!confirm('Issue a new API token for '+a.name+'? Old tokens stop working.'))return;const r=await send('POST','/cc/agents/'+a.id+'/token');prompt('Token for '+a.name+' (shown once). Agents POST JSON to /money/api/cc/agent-update with header Authorization: Bearer <token>.',r.token)}},'Issue API token'),h('button',{class:'ccbtn l',type:'button',onclick:async()=>{if(confirm('Remove agent?')){await send('DELETE','/cc/agents/'+a.id);renderProgress()}}},'Remove')):null)})):h('p',{class:'note'},'No agents registered. An agent shows as active only after a confirmed update through its API token.');
 const out=[sec('AI agents & software engineers','Progress comes from tasks assigned to the agent\u2019s name and from authenticated progress updates only.',list)];
 if(owner()){const f={n:inp('text',''),k:sel(['AI agent','Software engineer'],'AI agent'),p:sel([['','\u2014'],...B.projects.map(p=>[p.id,p.name])],''),r:inp('text','',{placeholder:'https://github.com/...'})};const e=errBox();out.push(h('form',{class:'ccform',onsubmit:async ev=>{ev.preventDefault();e.textContent='';try{await send('POST','/cc/agents',{name:f.n.value,kind:f.k.value,project_id:f.p.value,repo:f.r.value});renderProgress()}catch(x){e.textContent=x.message}}},field('Agent name *',f.n),field('Type',f.k),field('Assigned project',f.p),field('Repository',f.r),h('div',{class:'full'},h('button',{class:'ccbtn',type:'submit'},'Add agent')),e))}
 return out}
function timelineList(rows){if(!rows.length)return h('p',{class:'note'},'No activity recorded.');return h('div',{class:'list'},...rows.map(r=>h('div',{class:'li'},h('div',{},h('div',{class:'t'},r.action),h('div',{class:'d'},[r.detail,r.project,r.dept].filter(Boolean).join(' \u00b7 '))),h('div',{class:'d',style:'white-space:nowrap;text-align:right'},(r.event_date||String(r.ts).slice(0,10)),h('div',{},r.user)))))}
async function pTimeline(){const box=h('div',{});const f={d:sel([['','All departments'],...B.departments.map(d=>[d.id,d.name])],''),p:sel([['','All projects'],...B.projects.map(p=>[p.id,p.name])],''),a:inp('date',''),b:inp('date','')};
 const load=async()=>{const q=new URLSearchParams();if(f.d.value)q.set('dept',f.d.value);if(f.p.value)q.set('project',f.p.value);if(f.a.value)q.set('from',f.a.value);if(f.b.value)q.set('to',f.b.value);box.replaceChildren(timelineList(await api('/cc/timeline?'+q)))};
 for(const k in f)f[k].addEventListener('change',load);await load();
 return [sec('Company timeline','Milestones, status changes, tasks, bank balance updates and agent updates. Filter by department, project and date.',h('div',{class:'ccform'},field('Department',f.d),field('Project',f.p),field('From',f.a),field('To',f.b)),box)]}

window.CC={renderFinance,renderProgress,renderWork:renderProgress,hubCards};
function hubCards(){const opts=document.querySelector('.opts');if(!opts||!D)return;const oc=document.getElementById('opsCard');const pc=document.getElementById('progCard');
 if(owner()){if(oc)oc.remove();if(!document.getElementById('progCard'))opts.prepend(h('a',{class:'opt prog',id:'progCard',href:'#progress','aria-label':"Clifford's Tasks / Updates"},h('span',{class:'ic','aria-hidden':'true'},'◎'),h('span',{class:'tx'},h('div',{class:'tt'},"Clifford's Tasks / Updates"),h('div',{class:'st'},'My tasks, updates and project progress'),h('span',{class:'pill',id:'progPill'},'Open')),h('span',{class:'go','aria-hidden':'true'},'›')))}
 else if(pc)pc.remove();
 slowStrips()}
function slowStrips(){for(const [id,sec] of [['phTrack',26],['rvTrack',30]]){const t=document.getElementById(id);if(!t||t.dataset.slow)continue;t.dataset.slow='1';
 const half=t.scrollWidth/2;if(half>0)t.style.animationDuration=Math.round(half/sec)+'s';
 const m=t.parentElement;let held=false;
 const pause=()=>{held=true;t.style.animationPlayState='paused'};const resume=()=>{held=false;t.style.animationPlayState=''};
 m.addEventListener('touchstart',pause,{passive:true});m.addEventListener('touchend',()=>setTimeout(resume,1500),{passive:true});m.addEventListener('touchcancel',resume,{passive:true});
 m.addEventListener('pointerdown',pause);m.addEventListener('pointerup',()=>setTimeout(resume,1500));}}
window.CC=window.CC||{};
api('/me').then(m=>{if(m.preview)document.body.prepend(h('div',{class:'prev'},'PREVIEW \u00b7 Business Command Centre \u00b7 the live money page is unchanged'))}).catch(()=>{});
})();
function pctTap(id,cur,reload){const box=h('div',{class:'pct-tap'});
 const set=async(v)=>{try{await send('PATCH','/cc/projects/'+id,{manual_pct:v});reload()}catch(x){alert(x.message)}};
 if(cur==null){box.append(h('button',{class:'pb-add',type:'button',onclick:()=>{const v=prompt('Set % by hand (0 to 100). Leave empty to keep the counted %.');if(v===null||v.trim()==='')return;const n=Number(v);if(!Number.isFinite(n)||n<0||n>100){alert('Enter a number from 0 to 100.');return}set(Math.round(n))}},'Set % by hand'))}
 else box.append(h('span',{class:'pb-basis'},'Set by hand: '+Math.round(cur)+'%'),h('button',{class:'pb-add',type:'button',onclick:()=>set(null)},'Use counted %'));
 return box}
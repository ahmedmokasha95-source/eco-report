(function(){
const {h,$,t,cfg} = ECO;
const VERSION = '1.1';   // زوّد الرقم ده مع أي تعديل، وبيظهر في الفوتر
const S = {user:null, factories:[], reports:[], tab:'dash',
  f:{factory:'',status:'',sev:'',type:'',location:'',month:'',overdue:false,q:''},
  exp:0, loadedAt:null, timer:null};
const logoutBtn = h('button',{class:'iconbtn hide',onclick:logout},'');
logoutBtn.dataset.i='logout';
document.getElementById('top').replaceWith(ECO.topbar([logoutBtn]));
const root = document.getElementById('root');

// ---------- auth ----------
function saveSes(j){ S.exp=Date.now()+((j.expires_in||3600)*1000); ECO.token=j.access_token; S.refresh=j.refresh_token||S.refresh;
  localStorage.setItem('eco_ses',JSON.stringify({refresh:S.refresh,uid:j.user&&j.user.id||S.uid})); if(j.user)S.uid=j.user.id; }
async function ensureFresh(){
  if(!ECO.token) return false;
  if(S.exp-Date.now()>120000) return true;
  if(!S.refresh) return false;
  const r=await fetch(cfg.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:S.refresh})});
  if(!r.ok) return false; saveSes(await r.json()); return true;
}
async function login(user,pw){
  const r=await fetch(cfg.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify({email:user.trim().toLowerCase()+'@'+cfg.userDomain,password:pw})});
  if(!r.ok) return t('badLogin');
  saveSes(await r.json()); return await loadProfile();
}
async function loadProfile(){
  const r=await ECO.rest(`/rest/v1/profiles?id=eq.${S.uid}&select=username,full_name,role,factory_id`);
  const rows=r.ok?await r.json():[]; const p=rows[0];
  if(!p||p.role!=='admin'){ logout(true); return t('adminsOnly'); }
  S.user=p; return null;
}
function logout(keepMsg){ ECO.token=null; S.user=null; S.refresh=null; localStorage.removeItem('eco_ses'); clearInterval(S.timer); renderLogin(); }
async function restore(){
  try{ const s=JSON.parse(localStorage.getItem('eco_ses')||'null'); if(!s||!s.refresh) return false; S.refresh=s.refresh; S.uid=s.uid; ECO.token='x'; S.exp=0;
    if(!await ensureFresh()){ ECO.token=null; return false; } return (await loadProfile())===null; }catch(_){ return false; }
}

// ---------- data ----------
async function fetchAll(path){
  const out=[]; for(let from=0;;from+=1000){
    const r=await ECO.rest(path,{headers:{Range:`${from}-${from+999}`,'Range-Unit':'items'}});
    if(!r.ok && r.status!==206) throw new Error(path+' '+r.status);
    const rows=await r.json(); out.push(...rows); if(rows.length<1000) break; }
  return out;
}
async function load(){
  await ensureFresh();
  const [fs,rs]=await Promise.all([fetchAll('/rest/v1/factories?select=id,name,logo_url&order=created_at.asc'),fetchAll('/rest/v1/reports?select=*&order=created_at.desc')]);
  S.factories=fs; S.reports=rs; S.loadedAt=new Date();
}
const fname = id => (S.factories.find(f=>f.id===id)||{}).name||'';
const isOverdue = r => r.status!=='Closed' && r.due_date && new Date(r.due_date) < new Date(new Date().toDateString());
const monthKey = d => { if(!d) return ''; const x=new Date(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0'); };
const optLabel = (kind,k) => ECO.optText(kind,k)||k||'';
const monthLabel = k => { if(!k) return ''; const [y,m]=k.split('-'); return m+'/'+y.slice(2); };
const clock = d => { if(!d) return ''; return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); };
const hasFilters = () => Object.keys(S.f).some(k=>k==='q'?!!S.f.q.trim():(typeof S.f[k]==='boolean'?S.f[k]:!!S.f[k]));
function clearFilters(){ S.f={factory:'',status:'',sev:'',type:'',location:'',month:'',overdue:false,q:''}; }
const filtered = () => { const q=S.f.q.trim().toLowerCase(); return S.reports.filter(r=>
  (!S.f.factory||r.factory_id===S.f.factory)&&(!S.f.status||r.status===S.f.status)&&(!S.f.sev||r.severity===S.f.sev)&&
  (!S.f.type||r.type===S.f.type)&&(!S.f.location||r.location===S.f.location)&&
  (!S.f.month||monthKey(r.created_at)===S.f.month)&&(!S.f.overdue||isOverdue(r))&&
  (!q||[r.location,r.type,r.description,r.reporter,r.responsibility,ECO.optText('type',r.type),ECO.optText('location',r.location)].join(' ').toLowerCase().includes(q))); };
const count = (list,key) => { const m={}; for(const r of list){const k=typeof key==='function'?key(r):r[key]; if(k) m[k]=(m[k]||0)+1;} return Object.entries(m).sort((a,b)=>b[1]-a[1]); };

// any tap on a number, a chart row or a legend opens the reports list for that topic
function drill(patch){
  for(const k of Object.keys(patch||{})) S.f[k]=patch[k];
  S.tab='list'; render(); scrollTop();
}
function toggle(k,val){ drill({[k]: S.f[k]===val ? '' : val}); }
function scrollTop(){ try{ window.scrollTo({top:0,behavior:'smooth'}); }catch(_){ window.scrollTo(0,0); } }

// ---------- views ----------
function renderLogin(msg){
  root.innerHTML=''; logoutBtn.classList.add('hide');
  const err=h('div',{class:'msg err'+(msg?'':' hide')},msg||'');
  const u=h('input',{autocomplete:'username',autocapitalize:'none'}), p=h('input',{type:'password',autocomplete:'current-password'});
  const go=h('button',{class:'btn',type:'submit',style:'width:100%'}); go.dataset.i='login';
  const form=h('form',{class:'card login',onsubmit:async e=>{e.preventDefault(); go.disabled=true; const m=await login(u.value,p.value); go.disabled=false; if(m){err.textContent=m;err.classList.remove('hide');} else start();}},
    h('h2',{'data-i':'adminLogin'}),
    h('div',{class:'field'},h('label',{'data-i':'username'}),u),h('div',{class:'field'},h('label',{'data-i':'password'}),p),err,go);
  root.append(form); ECO.applyLang();
}
function skeleton(){
  root.innerHTML='';
  const wrap=h('div',{class:'wrap'});
  wrap.append(h('div',{class:'kpis'},...[0,1,2,3,4].map(()=>h('div',{class:'kpi sk'},h('b',{class:'sk-line w35'}),h('span',{class:'sk-line w65'})))));
  wrap.append(h('div',{class:'grid2'},h('div',{class:'card sk-card'}),h('div',{class:'card sk-card'})));
  wrap.append(h('p',{class:'muted center'},t('loadingData')));
  root.append(wrap); ECO.applyLang();
}
async function start(){
  skeleton(); logoutBtn.classList.remove('hide');
  try{ await load(); }
  catch(e){ console.error(e); root.innerHTML='';
    root.append(h('div',{class:'wrap'},h('div',{class:'msg err'},t('loadFail')),
      h('button',{class:'btn tonal',onclick:start},t('refresh')))); return; }
  clearInterval(S.timer); S.timer=setInterval(async()=>{
    if(document.querySelector('.drawer-bg')) return;              // never redraw under an open report
    if(document.activeElement && document.activeElement.id==='qbox') return; // nor while he is typing
    try{ await load(); render(); }catch(_){}
  },120000);
  render();
}
function countUp(el,val){
  if(!val){ el.textContent='0'; return; }
  let reduce=false; try{ reduce=matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(_){}
  if(reduce){ el.textContent=String(val); return; }
  const t0=performance.now(), dur=420;
  const step=now=>{ const p=Math.min(1,(now-t0)/dur); el.textContent=String(Math.round(val*(1-Math.pow(1-p,3)))); if(p<1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function kpi(label,val,cls,onPress,on){
  const b=h('b');
  const el=h('button',{type:'button',class:'kpi '+(cls||'')+(on?' on':''),onclick:onPress,'aria-pressed':on?'true':'false'},b,h('span',{},label));
  countUp(b,val); return el;
}
function bars(entries,labelOf,onPick,activeKey){
  const box=h('div'); if(!entries.length) box.append(h('p',{class:'muted'},t('noData')));
  const mx=Math.max(1,...entries.map(e=>e[1]));
  for(const [k,n] of entries.slice(0,8)){
    box.append(h('button',{type:'button',class:'bar-row'+(activeKey===k?' on':''),onclick:()=>onPick(k)},
      h('span',{},labelOf(k)||'—'),
      h('div',{class:'bar'},h('i',{style:`width:${n/mx*100}%`})),
      h('b',{},String(n))));
  }
  return box;
}
function donut(entries,colorOf,labelOf,onPick,activeKey){
  const total=entries.reduce((a,e)=>a+e[1],0)||1; let acc=0; const stops=[];
  for(const [k,n] of entries){ const a=acc/total*100; acc+=n; stops.push(`${colorOf(k)} ${a}% ${acc/total*100}%`); }
  const d=h('div',{class:'donut',style:`background:conic-gradient(${stops.join(',')||'var(--surface-2) 0 100%'})`},
    h('div',{class:'donut-hole'},String(entries.reduce((a,e)=>a+e[1],0))));
  const lg=h('div',{class:'legend'});
  for(const [k,n] of entries){
    lg.append(h('button',{type:'button',class:'legend-row'+(activeKey===k?' on':''),onclick:()=>onPick(k)},
      h('i',{style:`background:${colorOf(k)}`}),h('span',{},labelOf(k)),h('b',{},String(n)),
      h('em',{},Math.round(n/total*100)+'%')));
  }
  return h('div',{class:'donut-wrap'},d,lg);
}
function monthly(list,onPick,activeKey){
  const now=new Date(), keys=[]; for(let i=5;i>=0;i--){ const d=new Date(now.getFullYear(),now.getMonth()-i,1); keys.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')); }
  const m=Object.fromEntries(keys.map(k=>[k,0])); for(const r of list){ const k=monthKey(r.created_at); if(k in m) m[k]++; }
  const mx=Math.max(1,...Object.values(m)); const box=h('div',{class:'months'});
  for(const k of keys) box.append(h('button',{type:'button',class:'m-col'+(activeKey===k?' on':''),onclick:()=>onPick(k)},
    h('b',{},String(m[k])),h('i',{style:`height:${Math.max(2,m[k]/mx*90)}px`}),h('span',{class:'muted'},monthLabel(k))));
  return box;
}

function filtersBar(){
  const fs=h('select',{onchange:e=>{S.f.factory=e.target.value;render();}},h('option',{value:'',selected:!S.f.factory},t('allFactories')),...S.factories.map(f=>h('option',{value:f.id,selected:S.f.factory===f.id},f.name)));
  const st=h('select',{onchange:e=>{S.f.status=e.target.value;render();}},h('option',{value:''},t('allStatus')),...ECO.opts.statuses.map(o=>h('option',{value:o.en,selected:S.f.status===o.en},ECO.lang==='en'?o.en:o.ar)));
  const sv=h('select',{onchange:e=>{S.f.sev=e.target.value;render();}},h('option',{value:''},t('allSev')),...ECO.opts.severities.map(o=>h('option',{value:o.en,selected:S.f.sev===o.en},ECO.lang==='en'?o.en:o.ar)));
  const q=h('input',{value:S.f.q,placeholder:t('search'),oninput:e=>{S.f.q=e.target.value; clearTimeout(S.qt); S.qt=setTimeout(()=>{render(); const i=$('#qbox'); if(i){i.focus(); i.setSelectionRange(i.value.length,i.value.length);} },350);},id:'qbox'});
  return h('div',{class:'filters'},fs,st,sv,q);
}

function activeFilters(){
  const items=[];
  const add=(label,fn)=>items.push([label,fn]);
  if(S.f.factory) add(t('factory')+': '+fname(S.f.factory),()=>drill({factory:''}));
  if(S.f.status) add(t('status')+': '+t(S.f.status),()=>drill({status:''}));
  if(S.f.sev) add(t('severity')+': '+t(S.f.sev),()=>drill({sev:''}));
  if(S.f.type) add(t('type')+': '+optLabel('type',S.f.type),()=>drill({type:''}));
  if(S.f.location) add(t('location')+': '+optLabel('location',S.f.location),()=>drill({location:''}));
  if(S.f.month) add(t('month')+': '+monthLabel(S.f.month),()=>drill({month:''}));
  if(S.f.overdue) add(t('overdue'),()=>drill({overdue:false}));
  if(S.f.q.trim()) add(t('search')+' '+S.f.q.trim(),()=>{S.f.q='';render();});
  if(!items.length) return null;
  const box=h('div',{class:'chips active-filters'});
  for(const [label,fn] of items) box.append(h('button',{type:'button',class:'chip on',onclick:fn},label,h('b',{class:'x'},'✕')));
  box.append(h('button',{type:'button',class:'chip clear',onclick:()=>{clearFilters();render();}},t('clearAll')));
  return box;
}
function emptyCard(){
  return h('div',{class:'card empty'},
    h('div',{class:'empty-ico'},'🔍'),
    h('h2',{},t('noMatch')),
    h('p',{class:'muted'},t('noMatchHint')),
    hasFilters()?h('button',{class:'btn tonal',onclick:()=>{clearFilters();render();}},t('clearFilters')):null);
}

function renderDash(list){
  const open=list.filter(r=>r.status==='Open').length, prog=list.filter(r=>r.status==='In progress').length,
        closed=list.filter(r=>r.status==='Closed').length, od=list.filter(isOverdue).length;
  const wrap=h('div');
  wrap.append(h('div',{class:'kpis'},
    kpi(t('total'),list.length,'',()=>{ clearFilters(); S.tab='dash'; render(); }, !hasFilters()),
    kpi(t('open'),open,'red',()=>toggle('status','Open'), S.f.status==='Open'),
    kpi(t('inprog'),prog,'orange',()=>toggle('status','In progress'), S.f.status==='In progress'),
    kpi(t('closed'),closed,'green',()=>toggle('status','Closed'), S.f.status==='Closed'),
    kpi(t('overdue'),od,od?'red':'',()=>drill({overdue:!S.f.overdue}), S.f.overdue)));
  if(!list.length){ wrap.append(emptyCard()); return wrap; }
  wrap.append(h('p',{class:'hint muted'},t('tapToOpen')));
  const topT=count(list,'type')[0], topL=count(list,'location')[0], rate=list.length?Math.round(closed/list.length*100):0;
  const ins=h('div',{class:'card',style:'margin-bottom:14px'},h('h2',{},t('insights')));
  ins.append(h('button',{type:'button',class:'insight'+(S.f.status==='Closed'?' on':''),onclick:()=>toggle('status','Closed')},
    h('span',{},t('closeRate')),h('b',{},rate+'%'),h('em',{},'›')));
  if(topT) ins.append(h('button',{type:'button',class:'insight'+(S.f.type===topT[0]?' on':''),onclick:()=>toggle('type',topT[0])},
    h('span',{},t('topType')),h('b',{},optLabel('type',topT[0])+' ('+topT[1]+')'),h('em',{},'›')));
  if(topL) ins.append(h('button',{type:'button',class:'insight'+(S.f.location===topL[0]?' on':''),onclick:()=>toggle('location',topL[0])},
    h('span',{},t('topLoc')),h('b',{},optLabel('location',topL[0])+' ('+topL[1]+')'),h('em',{},'›')));
  if(od) ins.append(h('button',{type:'button',class:'insight'+(S.f.overdue?' on':''),onclick:()=>drill({overdue:!S.f.overdue})},
    h('span',{},t('overdue')),h('b',{},od+' '+t('overdueN')),h('em',{},'›')));
  wrap.append(ins);
  const g=h('div',{class:'grid2'});
  g.append(h('div',{class:'card'},h('h2',{},t('byStatus')),donut(count(list,'status'),ECO.statusColor,k=>t(k),k=>toggle('status',k),S.f.status)));
  g.append(h('div',{class:'card'},h('h2',{},t('bySeverity')),donut(count(list,'severity'),ECO.sevColor,k=>t(k),k=>toggle('sev',k),S.f.sev)));
  g.append(h('div',{class:'card'},h('h2',{},t('monthly')),monthly(list,k=>toggle('month',k),S.f.month)));
  g.append(h('div',{class:'card'},h('h2',{},t('byFactory')),bars(count(list,r=>r.factory_id),k=>fname(k),k=>toggle('factory',k),S.f.factory)));
  g.append(h('div',{class:'card'},h('h2',{},t('byType')),bars(count(list,'type'),k=>optLabel('type',k),k=>toggle('type',k),S.f.type)));
  g.append(h('div',{class:'card'},h('h2',{},t('byLocation')),bars(count(list,'location'),k=>optLabel('location',k),k=>toggle('location',k),S.f.location)));
  wrap.append(g); return wrap;
}

function badge(txt,color){ return h('span',{class:'badge',style:`background:${color}`},txt); }
function reportCards(list){
  const box=h('div',{class:'rcards'});
  for(const r of list.slice(0,200)){
    box.append(h('button',{type:'button',class:'rcard',onclick:()=>openDrawer(r)},
      r.image_url?h('img',{class:'rthumb',src:r.image_url,loading:'lazy',alt:''}):null,
      h('div',{class:'rbody'},
        h('div',{class:'rtop'},h('b',{},r.factory_no?('#'+r.factory_no):t('newR')),h('span',{class:'muted'},ECO.fmtDate(r.created_at))),
        h('div',{class:'rtitle'},optLabel('type',r.type)),
        h('div',{class:'muted rsub'},fname(r.factory_id)+' · '+optLabel('location',r.location)),
        h('div',{class:'rbadges'},badge(t(r.severity)||r.severity,ECO.sevColor(r.severity)),badge(t(r.status)||r.status,ECO.statusColor(r.status)),
          isOverdue(r)?h('span',{class:'od'},'⚠ '+t('overdue')):null))));
  }
  if(list.length>200) box.append(h('p',{class:'muted center'},t('showingN')));
  return box;
}
function renderTable(list){
  if(!list.length) return emptyCard();
  const tb=h('tbody');
  for(const r of list.slice(0,500)){
    tb.append(h('tr',{onclick:()=>openDrawer(r)},
      h('td',{},r.image_url?h('img',{class:'thumb',src:r.image_url,loading:'lazy',alt:''}):''),
      h('td',{},r.factory_no?('#'+r.factory_no):t('newR')),
      h('td',{},ECO.fmtDate(r.created_at)),h('td',{},fname(r.factory_id)),
      h('td',{},optLabel('location',r.location)),h('td',{},optLabel('type',r.type)),
      h('td',{},badge(t(r.severity)||r.severity,ECO.sevColor(r.severity))),
      h('td',{},badge(t(r.status)||r.status,ECO.statusColor(r.status)),isOverdue(r)?h('span',{style:'color:var(--red);font-weight:700'},' ⚠ '+t('overdue')):null)));
  }
  const head=h('thead',{},h('tr',{},h('th'),...['id','date','factory','location','type','severity','status'].map(k=>h('th',{},t(k)))));
  return h('div',{},reportCards(list),h('div',{class:'card tablewrap'},h('table',{},head,tb)));
}

// ---------- Excel export (same form as the app's export) ----------
function loadExcelJS(){ return window.ExcelJS ? Promise.resolve() : new Promise((res,rej)=>{
  const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js'; s.onload=res; s.onerror=()=>rej(new Error('exceljs')); document.head.append(s); }); }
async function shrinkImg(url){
  try{
    const r=await fetch(url); if(!r.ok) return null; const blob=await r.blob();
    const bmp=await createImageBitmap(blob); const k=Math.min(1,480/bmp.width);
    const c=document.createElement('canvas'); c.width=Math.round(bmp.width*k); c.height=Math.round(bmp.height*k);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const out=await new Promise(res=>c.toBlob(res,'image/jpeg',0.82));
    return {buf:await out.arrayBuffer(),w:c.width,h:c.height};
  }catch(_){ return null; } }
const utcDay = d => { if(!d) return null; const x=new Date(d); return new Date(Date.UTC(x.getFullYear(),x.getMonth(),x.getDate())); };
async function exportXlsx(list,btn){
  if(!list.length) return;
  const old=btn.textContent; btn.disabled=true; btn.textContent='...';
  try{
    await loadExcelJS();
    const multi=new Set(list.map(r=>r.factory_id)).size>1;
    const rows=[...list].sort((a,b)=>(fname(a.factory_id)||'').localeCompare(fname(b.factory_id)||'')||(a.factory_no||0)-(b.factory_no||0));
    const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Sheet1',{views:[{state:'frozen',ySplit:1,zoomScale:90}]});
    const heads=['no.','date','location','description','type','responsibility','pictures','status','severity','due date','closed date','pictures after closing'];
    const widths=[5.1,21.66,21.66,22.73,19.23,20.85,25.83,24.48,14,16,16,25.83];
    if(multi){ heads.push('factory'); widths.push(20); }
    ws.columns=heads.map((h,i)=>({header:h,key:'c'+i,width:widths[i]}));
    const hr=ws.getRow(1); hr.height=18.75;
    hr.eachCell(c=>{ c.font={size:14,color:{argb:'FFFFFFFF'},name:'Calibri'}; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF548235'}}; c.alignment={horizontal:'center',vertical:'middle'}; });
    const mid={horizontal:'center',vertical:'middle',wrapText:true};
    const jobs=[];
    rows.forEach((r,i)=>{
      const rn=i+2;
      const vals=[r.factory_no||'',utcDay(r.created_at),(r.location||'').trim(),(r.description||'').trim(),(r.type||'').trim(),(r.responsibility||'').trim(),'',r.status||'',r.severity||'',utcDay(r.due_date),utcDay(r.closed_at),''];
      if(multi) vals.push(fname(r.factory_id));
      const row=ws.addRow(vals); row.height=150;
      row.eachCell({includeEmpty:true},(c,ci)=>{ c.alignment=mid; if(ci===2||ci===10||ci===11) c.numFmt='m/d/yyyy'; });
      if(r.image_url) jobs.push({rn,col:6,url:r.image_url});
      if(r.closed_image_url) jobs.push({rn,col:11,url:r.closed_image_url});
    });
    for(let i=0;i<jobs.length;i+=6){
      await Promise.all(jobs.slice(i,i+6).map(async j=>{
        const im=await shrinkImg(j.url); if(!im) return;
        const sc=Math.min(175/im.w,186/im.h), w=im.w*sc, hgt=im.h*sc;
        const id=wb.addImage({buffer:im.buf,extension:'jpeg'});
        ws.addImage(id,{tl:{col:j.col+Math.max(0,(175-w)/2/186),row:j.rn-1+3/200},ext:{width:w,height:hgt},editAs:'oneCell'});
      })); }
    const rng='H2:H'+(rows.length+1);
    const cf=(text,bg,fg)=>({type:'containsText',operator:'containsText',text,style:{font:{color:{argb:fg}},fill:{type:'pattern',pattern:'solid',bgColor:{argb:bg}}}});
    ws.addConditionalFormatting({ref:rng,rules:[cf('Closed','FFC6EFCE','FF006100'),cf('Open','FFFFC7CE','FF9C0006'),cf('In progress','FFFFEB9C','FF9C5700')]});
    // summary sheet: responsibility x status
    const s2=wb.addWorksheet('Summary'); s2.columns=[{width:28},{width:16},{width:16},{width:16},{width:16}];
    const hd=s2.addRow(['responsibility','Closed','Open','In progress','Grand Total']);
    hd.eachCell(c=>{ c.font={size:14,color:{argb:'FFFFFFFF'}}; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF548235'}}; c.alignment={horizontal:'center',vertical:'middle'}; });
    const m={}; for(const r of rows){ const k=(r.responsibility||'').trim()||'-'; (m[k]=m[k]||{})[r.status]=((m[k]||{})[r.status]||0)+1; }
    const tot=[0,0,0]; for(const [k,v] of Object.entries(m)){ const a=[v.Closed||0,v.Open||0,v['In progress']||0]; a.forEach((n,i)=>tot[i]+=n); s2.addRow([k,...a.map(n=>n||''),a[0]+a[1]+a[2]]); }
    s2.addRow(['Grand Total',...tot,tot[0]+tot[1]+tot[2]]);
    s2.eachRow(r=>r.eachCell(c=>{ if(!c.fill) c.alignment={horizontal:'center',vertical:'middle'}; }));
    const buf=await wb.xlsx.writeBuffer();
    const a=h('a',{href:URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),download:'environmental_violations.xlsx'}); document.body.append(a); a.click(); a.remove();
  }catch(e){ console.error(e); alert(t('sendFail')); }
  finally{ btn.disabled=false; btn.textContent=old; }
}

function render(){
  const list=filtered(); root.innerHTML='';
  const pub=location.href.replace(/admin\.html.*$/,'');
  const tabs=h('div',{class:'tabs'},
    h('button',{type:'button',class:'btn '+(S.tab==='dash'?'':'tonal'),onclick:()=>{S.tab='dash';render();}} ,t('dashboard')),
    h('button',{type:'button',class:'btn '+(S.tab==='list'?'':'tonal'),onclick:()=>{S.tab='list';render();}},t('reports')+' ('+list.length+')'),
    h('span',{style:'flex:1'}),
    h('button',{type:'button',class:'btn outline',onclick:async e=>{const b=e.currentTarget; b.disabled=true; try{await start();}finally{b.disabled=false;}}},'⟳ '+t('refresh')),
    h('button',{type:'button',class:'btn outline',onclick:e=>exportXlsx(list,e.currentTarget)},t('export')));
  const foot=h('div',{class:'foot muted'},
    h('p',{},h('span',{class:'live-dot'}),' ',t('liveBadge'),' · ',t('lastUpdate')+' '+(clock(S.loadedAt)||'—')),
    h('p',{},t('publicLink')+': ',h('a',{href:pub,target:'_blank',rel:'noopener'},pub),' · v'+VERSION));
  root.append(h('div',{class:'wrap'},tabs,filtersBar(),activeFilters(),h('div',{class:'view'},S.tab==='dash'?renderDash(list):renderTable(list)),foot));
  ECO.applyLang();
}
document.addEventListener('langchange',()=>{ if(S.user) render(); else renderLogin(); });

// ---------- send a report by email ----------
// التطبيق مش بيبعت إيميل بنفسه ولا بيحفظ مستلمين: بيفتح تطبيق الإيميل اللي على
// الجهاز وبيانات البلاغ جاهزة جواه، وصاحب الجهاز هو اللي يختار يبعته لمين.
const MAIL_LIMIT = 3000;   // روابط mailto الطويلة بتتقص في بعض تطبيقات الإيميل
const RLM = '\u200F';      // علامة اتجاه: سطور العربية تبدأ صح في الإيميل
const mailRL = s => String(s==null?'':s).split(/\r?\n/).map(l=>RLM+l).join('\n');
const mailTo = (subject,body) => 'mailto:?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
const mailOutlook = (subject,body) => 'ms-outlook://compose?to=&subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
const mailWhen = d => { if(!d) return ''; const x=new Date(d); return ECO.fmtDate(x)+' '+String(x.getHours()).padStart(2,'0')+':'+String(x.getMinutes()).padStart(2,'0'); };

function reportMail(r){
  const no = r.factory_no ? '#'+r.factory_no : String(r.id||'').slice(0,8);
  const subject = t('mailSubject')+' '+no+' · '+optLabel('type',r.type);
  // cap = أقصى طول للوصف (صفر = من غير قطع)؛ photos = هل نحط روابط الصور
  function build(cap, photos){
    const L=[]; const add=(k,v)=>{ if(v==null||String(v).trim()==='') return; L.push(RLM+k+': '+String(v).trim()); };
    add(t('id'), no);
    add(t('date'), mailWhen(r.created_at));
    add(t('factory'), fname(r.factory_id));
    add(t('type'), optLabel('type',r.type));
    add(t('location'), optLabel('location',r.location));
    add(t('severity'), t(r.severity)||r.severity);
    add(t('status'), t(r.status)||r.status);
    add(t('resp'), ECO.optText('resp',r.responsibility));
    add(t('mailReporter'), r.reporter);
    const desc = String(r.description||'');
    L.push(''); L.push(RLM+t('desc')+':');
    L.push(mailRL(cap && desc.length>cap ? desc.slice(0,cap).replace(/\s+$/,'')+'…' : desc));
    if(r.corrective_action){ L.push(''); L.push(RLM+t('corrective')+': '+String(r.corrective_action).trim()); }
    if(r.due_date) add(t('due'), ECO.fmtDate(r.due_date));
    if(photos && r.image_url){ L.push(''); L.push(RLM+t('before')+' ('+t('photo')+'): '+r.image_url); }
    if(photos && r.closed_image_url){ L.push(RLM+t('after')+' ('+t('photo')+'): '+r.closed_image_url); }
    L.push(''); L.push(RLM+t('mailFooter'));
    return L.join('\n');
  }
  let body = build(0,true);
  if(mailTo(subject,body).length>MAIL_LIMIT) body = build(300,true);
  if(mailTo(subject,body).length>MAIL_LIMIT) body = build(0,false);   // الوصف الكامل أهم من روابط الصور
  if(mailTo(subject,body).length>MAIL_LIMIT) body = build(120,false);
  return {subject:subject, body:body};
}

function legacyCopy(text){
  try{
    const ta=h('textarea',{readonly:true,style:'position:fixed;top:-2000px;opacity:0'},text);
    document.body.append(ta); ta.select(); ta.setSelectionRange(0,text.length);
    const ok=document.execCommand('copy'); ta.remove(); return !!ok;
  }catch(_){ return false; }
}
function copyText(text){
  if(navigator.clipboard && navigator.clipboard.writeText)
    return navigator.clipboard.writeText(text).then(()=>true,()=>legacyCopy(text));
  return Promise.resolve(legacyCopy(text));
}

function showMailFallback(subject, body, copied){
  const bg=h('div',{class:'drawer-bg',onclick:e=>{ if(e.target===bg) bg.remove(); }});
  const copyBtn=h('button',{class:'btn',style:'width:100%',onclick:()=>copyText(body).then(ok=>{
    copyBtn.textContent = ok ? t('mailCopyOk') : t('mailCopyFail');
    setTimeout(()=>{ copyBtn.textContent=t('mailCopy'); },2400);
  })},t('mailCopy'));
  bg.append(h('div',{class:'drawer'},
    h('div',{style:'display:flex;justify-content:space-between;align-items:center'},h('h2',{},t('mailFailTitle')),
      h('button',{type:'button',class:'btn outline',onclick:()=>bg.remove()},t('close'))),
    h('p',{class:'muted'},copied?t('mailFailCopied'):t('mailFailManual')),
    h('div',{class:'field'},h('label',{},t('mailSubjectLbl')),h('input',{readonly:true,value:subject})),
    h('div',{class:'field'},h('label',{},t('mailBodyLbl')),h('textarea',{readonly:true,style:'min-height:150px'},body)),
    h('div',{style:'margin-top:12px'},copyBtn)));
  document.body.append(bg);
}

// بيفتح تطبيق الإيميل، ولو مفيش حاجة فتحت بينسخ النص ويقول له
function openComposer(url, subject, body){
  let left=false;
  const onVis=()=>{ if(document.visibilityState==='hidden') left=true; };
  const onBlur=()=>{ left=true; };
  document.addEventListener('visibilitychange',onVis); window.addEventListener('blur',onBlur);
  try{ const a=h('a',{href:url,style:'display:none'}); document.body.append(a); a.click(); a.remove(); }catch(_){}
  setTimeout(()=>{
    document.removeEventListener('visibilitychange',onVis); window.removeEventListener('blur',onBlur);
    if(left) return;                       // التطبيق ساب الشاشة = الإيميل فتح
    copyText(body).then(ok=>showMailFallback(subject,body,ok));
  },1600);
}

// ---------- drawer ----------
function openDrawer(r){
  const st=h('select',{},...ECO.opts.statuses.map(o=>h('option',{value:o.en,selected:r.status===o.en},ECO.lang==='en'?o.en:o.ar)));
  const ca=h('textarea',{},r.corrective_action||''); const due=h('input',{type:'date',value:r.due_date?String(r.due_date).slice(0,10):''});
  const msg=h('div',{class:'msg ok hide'},t('saved')); const err=h('div',{class:'msg err hide'},t('sendFail'));
  const bg=h('div',{class:'drawer-bg',onclick:e=>{if(e.target===bg)bg.remove();}});
  const kv=(k,v)=>[h('b',{},k),h('span',{},v==null||v===''?'-':v)];
  const jump=h('div',{class:'chips'});
  const jumpTo=(label,patch)=>{ const b=h('button',{type:'button',class:'chip',onclick:()=>{bg.remove();drill(patch);}},label+' ›'); jump.append(b); };
  if(r.factory_id) jumpTo(t('factory')+': '+fname(r.factory_id),{factory:r.factory_id});
  if(r.location) jumpTo(t('location')+': '+optLabel('location',r.location),{location:r.location});
  if(r.type) jumpTo(t('type')+': '+optLabel('type',r.type),{type:r.type});
  const save=h('button',{class:'btn',onclick:async()=>{
    save.disabled=true; err.classList.add('hide'); msg.classList.add('hide');
    const now=new Date().toISOString(); const body={status:st.value,corrective_action:ca.value,due_date:due.value?new Date(due.value+'T00:00:00').toISOString():null,updated_at:now,closed_at:st.value==='Closed'?(r.closed_at||now):null};
    await ensureFresh();
    const res=await ECO.rest('/rest/v1/reports?id=eq.'+encodeURIComponent(r.id),{method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(body)});
    save.disabled=false; if(res.ok){ Object.assign(r,body); msg.classList.remove('hide'); render(); } else err.classList.remove('hide'); }},t('save'));
  const d=h('div',{class:'drawer'},
    h('div',{style:'display:flex;justify-content:space-between;align-items:center'},h('h2',{},(r.factory_no?'#'+r.factory_no+' ':'')+optLabel('type',r.type)),h('button',{type:'button',class:'btn outline',onclick:()=>bg.remove()},t('close'))),
    r.image_url?h('div',{},h('b',{},t('before')),h('img',{class:'big',src:r.image_url,alt:''})):null,
    r.closed_image_url?h('div',{},h('b',{},t('after')),h('img',{class:'big',src:r.closed_image_url,alt:''})):null,
    jump.childNodes.length?h('div',{class:'field'},h('span',{class:'lbl'},t('jumpTo')),jump):null,
    h('div',{class:'kv'},...kv(t('factory'),fname(r.factory_id)),...kv(t('date'),ECO.fmtDate(r.created_at)),...kv(t('location'),optLabel('location',r.location)),
      ...kv(t('resp'),ECO.optText('resp',r.responsibility)),...kv(t('severity'),t(r.severity)),...kv(t('impacts'),(r.impacts||[]).map(i=>ECO.optText('impacts',i)).join('، ')),
      ...kv(t('reporter'),r.reporter),...kv(t('source'),r.submitted_via==='web'?t('srcWeb'):t('srcApp')),...kv(t('desc'),r.description)),
    r.lat!=null&&r.lng!=null?h('p',{},h('a',{href:`https://maps.google.com/?q=${r.lat},${r.lng}`,target:'_blank',rel:'noopener'},'📍 '+t('map'))):null,
    h('div',{style:'margin:12px 0 4px'},
      h('button',{type:'button',class:'btn tonal',style:'width:100%',onclick:()=>{ const m=reportMail(r); openComposer(mailTo(m.subject,m.body),m.subject,m.body); }},t('mailBtn')),
      h('button',{type:'button',class:'btn outline',style:'width:100%;margin-top:8px',onclick:()=>{ const m=reportMail(r); openComposer(mailOutlook(m.subject,m.body),m.subject,m.body); }},t('mailOutlook')),
      h('p',{class:'muted',style:'font-size:.85rem;margin:8px 0 0;text-align:center'},t('mailHint'))),
    h('div',{class:'field'},h('label',{},t('status')),st),h('div',{class:'field'},h('label',{},t('due')),due),h('div',{class:'field'},h('label',{},t('corrective')),ca),msg,err,save);
  bg.append(d); document.body.append(bg); }

(async()=>{ ECO.applyLang(); if(await restore()) start(); else renderLogin(); })();
})();

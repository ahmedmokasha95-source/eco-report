(function(){
const {h,$,t,cfg,opts} = ECO;
document.getElementById('top').replaceWith(ECO.topbar());
let factory=null, sev='Medium', imps=new Set(), lat=null, lng=null, blob=null, factories=[];

function fillSelect(id, kind){
  const s=$('#'+id), cur=s.value; s.innerHTML='';
  s.append(h('option',{value:''},t('select')));
  for(const o of opts[kind]) s.append(h('option',{value:o.en},ECO.lang==='en'?o.en:o.ar));
  s.append(h('option',{value:'__other'},t('other')));
  s.value=cur;
}
function renderStatic(){
  fillSelect('location','location'); fillSelect('type','type'); fillSelect('resp','resp');
  const sc=$('#sev'); sc.innerHTML='';
  for(const o of opts.severities) sc.append(h('span',{class:'chip'+(sev===o.en?' on':''),onclick:()=>{sev=o.en;renderStatic();}},ECO.lang==='en'?o.en:o.ar));
  const ic=$('#imp'); ic.innerHTML='';
  for(const o of opts.impacts) ic.append(h('span',{class:'chip'+(imps.has(o.en)?' on':''),onclick:()=>{imps.has(o.en)?imps.delete(o.en):imps.add(o.en);renderStatic();}},ECO.lang==='en'?o.en:o.ar));
  renderFactories(); ECO.applyLang(); updateProgress();
}
function renderFactories(){
  const g=$('#factories'); g.innerHTML='';
  for(const f of factories){
    g.append(h('div',{class:'factory-tile'+(factory===f.id?' on':''),role:'button',tabindex:'0',
      onclick:()=>{factory=f.id;renderFactories();updateProgress();},
      onkeydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();factory=f.id;renderFactories();updateProgress();}}},
      f.logo_url?h('img',{src:f.logo_url,alt:'',loading:'lazy'}):h('span',{class:'logo-ph'}), f.name));
  }
}
// ---- live progress: what is still missing before the report can go ----
function reqState(){ return {factory:!!factory, location:!!val('location'), type:!!val('type'), photo:!!blob}; }
function updateProgress(){
  const r=reqState(), keys=Object.keys(r), done=keys.filter(k=>r[k]).length, total=keys.length;
  const fill=$('#pfill'), note=$('#pnote');
  if(fill) fill.style.width=Math.round(done/total*100)+'%';
  if(note){
    if(done===total){ note.textContent='✓ '+t('readyToSend'); note.style.color='var(--green)'; }
    else{
      const miss=[]; if(!r.factory) miss.push(t('chooseFactory')); if(!r.location) miss.push(t('location'));
      if(!r.type) miss.push(t('type')); if(!r.photo) miss.push(t('photo'));
      note.textContent=done+' / '+total+' · '+t('missing')+': '+miss.join('، '); note.style.color='';
    }
  }
  document.querySelectorAll('.miss').forEach(n=>n.classList.remove('miss'));
}
function fieldOf(id){ const el=$('#'+id); return el?el.closest('.field'):null; }
function markMissing(){
  const r=reqState();
  if(!r.factory){ const f=$('#factories'); if(f) f.closest('.field').classList.add('miss'); }
  if(!r.location){ const f=fieldOf('location'); if(f) f.classList.add('miss'); }
  if(!r.type){ const f=fieldOf('type'); if(f) f.classList.add('miss'); }
  if(!r.photo){ const f=$('#drop'); if(f) f.closest('.field').classList.add('miss'); }
}
function scrollToFirstMissing(){
  const el=document.querySelector('.miss');
  if(el){ try{ el.scrollIntoView({behavior:'smooth',block:'center'}); }catch(_){ el.scrollIntoView(); } }
}
for(const id of ['location','type','resp']){
  $('#'+id).addEventListener('change',e=>{ $('#'+id+'_o').classList.toggle('hide',e.target.value!=='__other'); updateProgress(); });
  $('#'+id+'_o').addEventListener('input',updateProgress);
}
document.addEventListener('langchange',renderStatic);
renderStatic();
ECO.rest('/rest/v1/factories?select=id,name,logo_url&order=created_at.asc').then(r=>r.json()).then(j=>{factories=Array.isArray(j)?j:[];if(factories.length===1)factory=factories[0].id;renderFactories();updateProgress();}).catch(()=>{$('#factories').textContent=t('loadFail');});

$('#photo').addEventListener('change',async e=>{
  const f=e.target.files[0]; if(!f) return;
  try{ blob=await shrink(f); const url=URL.createObjectURL(blob);
    $('#prev').src=url; $('#prev').classList.remove('hide'); $('#dropTxt').classList.add('hide');
    $('#photoX').classList.remove('hide');
    $('#photoNote').textContent=Math.max(1,Math.round(blob.size/1024))+' KB · '+t('photoReady');
    updateProgress();
  }
  catch(_){ blob=null; showErr(t('sendFail')); }
});
$('#photoX').addEventListener('click',e=>{
  e.preventDefault(); e.stopPropagation();
  blob=null; $('#photo').value=''; $('#prev').classList.add('hide'); $('#prev').removeAttribute('src');
  $('#dropTxt').classList.remove('hide'); $('#photoX').classList.add('hide'); $('#photoNote').textContent='';
  updateProgress();
});
function shrink(file){ return new Promise((res,rej)=>{
  const img=new Image(); img.onload=()=>{
    const max=1600, k=Math.min(1,max/Math.max(img.width,img.height));
    const c=document.createElement('canvas'); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    c.toBlob(b=>b?res(b):rej(new Error('blob')),'image/jpeg',0.82); };
  img.onerror=rej; img.src=URL.createObjectURL(file); }); }
$('#geo').addEventListener('click',()=>{
  if(!navigator.geolocation) return;
  $('#geoMsg').textContent=' ...';
  navigator.geolocation.getCurrentPosition(p=>{lat=p.coords.latitude;lng=p.coords.longitude;$('#geoMsg').textContent=' '+t('locSet');},()=>{$('#geoMsg').textContent='';},{enableHighAccuracy:true,timeout:15000});
});
function showErr(m){const e=$('#err');e.textContent=m;e.classList.remove('hide');}
function val(id){ const v=$('#'+id).value; return v==='__other'?$('#'+id+'_o').value.trim():v; }

$('#f').addEventListener('submit',async ev=>{
  ev.preventDefault(); $('#err').classList.add('hide');
  const location=val('location'), type=val('type'), resp=val('resp');
  if(!factory||!location||!type||!blob){ showErr(t('required')); markMissing(); scrollToFirstMissing(); return; }
  if(blob.size>9*1024*1024){ showErr(t('tooBig')); return; }
  const btn=$('#send'); btn.disabled=true; btn.textContent=t('sending');
  try{
    const id=ECO.uuid(), name=`web_${id}_before_${Date.now()}.jpg`;
    const up=await ECO.rest('/storage/v1/object/report-photos/'+name,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:blob});
    if(!up.ok) throw new Error('upload '+up.status);
    const image_url=`${cfg.url}/storage/v1/object/public/report-photos/${name}`;
    const r=await ECO.rest('/rest/v1/rpc/submit_web_report',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({p:{id,factory_id:factory,location,type,responsibility:resp,severity:sev,description:$('#desc').value.trim(),impacts:[...imps],reporter:$('#reporter').value.trim(),lat,lng,image_url}})});
    if(!r.ok) throw new Error('rpc '+r.status);
    const no=await r.json();
    $('#f').classList.add('hide'); $('#progressCard').classList.add('hide'); $('#done').classList.remove('hide');
    $('#doneMsg').textContent=t('thanks'); $('#doneNo').textContent=no?('#'+no):'';
    try{ window.scrollTo({top:0,behavior:'smooth'}); }catch(_){ window.scrollTo(0,0); }
  }catch(e){ showErr(t('sendFail')); console.error(e); }
  finally{ btn.disabled=false; btn.textContent=t('send'); }
});
$('#again').addEventListener('click',()=>{ location.reload(); });
})();

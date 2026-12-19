(() => {
'use strict';
const mode = new URLSearchParams(location.search).get('mode') || 'settings';
document.body.dataset.mode = mode;
const $ = id => document.getElementById(id);
const factories = new Map(), loading = new Map();
window.Aura = {register(id, factory) { factories.set(id, factory); }};
let bridge = null, payload = null, settings = {}, catalog = [], renderers = [], thumbnails = [], hero, saveTimer, toastTimer;
let collection = 'all', draftSettings = null, editRevision = 0;
let activeId = '', lastRotation = performance.now(), pageVisible = !document.hidden;
const labels = {running:'CODEX IS WORKING', done:'TURN COMPLETE', waiting:'WAITING FOR YOU', paused:'TURN INTERRUPTED', offline:'EXTENSION OFFLINE', ready:'READY WHEN YOU ARE', unknown:'STATUS UNCERTAIN', error:'NEEDS ATTENTION'};
function toast(message) { $('toast').textContent = message; $('toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500); }
function script(entry) {
  if (factories.has(entry.id)) return Promise.resolve();
  if (loading.has(entry.id)) return loading.get(entry.id);
  const promise = new Promise((resolve,reject) => { const el=document.createElement('script'); el.src=entry.script; el.onload=()=>factories.has(entry.id)?resolve():reject(new Error('Animation did not register: '+entry.id)); el.onerror=()=>reject(new Error('Could not load '+entry.name)); document.head.append(el); });
  loading.set(entry.id,promise); return promise;
}
class Renderer {
  constructor(canvas, small=false) { this.canvas=canvas; this.ctx=canvas.getContext('2d',{alpha:false}); this.small=small; this.inView=true; this.disposed=false; this.effect=null; this.time=0; this.last=0; this.id=''; this.generation=0; this.error=false; this.observer=new ResizeObserver(()=>this.resize()); this.observer.observe(canvas); if(small){this.visibility=new IntersectionObserver(entries=>{this.inView=entries[0].isIntersecting;},{rootMargin:'100px'});this.visibility.observe(canvas);} renderers.push(this); this.resize(); }
  resize() { const box=this.canvas.getBoundingClientRect(); this.width=Math.max(1,Math.round(box.width)); this.height=Math.max(1,Math.round(box.height)); const dpr=this.small?1:Math.min(devicePixelRatio,1.5); this.canvas.width=this.width*dpr; this.canvas.height=this.height*dpr; this.ctx.setTransform(dpr,0,0,dpr,0,0); if(this.effect?.resize) this.effect.resize(this.width,this.height); }
  async select(id) { if(id===this.id&&this.effect)return; const entry=catalog.find(x=>x.id===id)||catalog[0]; if(!entry)return; const generation=++this.generation; try { await script(entry); if(this.disposed||generation!==this.generation)return; this.effect?.destroy?.(); this.effect=factories.get(entry.id)({canvas:this.canvas,ctx:this.ctx}); this.id=entry.id; this.time=0; this.last=0; this.error=false; this.resize(); } catch(error){ console.error(error.message); toast(error.message); if(entry.id!=='ribbons') this.select('ribbons'); } }
  frame(now) { if(!pageVisible||!this.inView||!this.effect||this.error)return; const fps=this.small?10:(settings.fps||30); if(now-this.last<1000/fps)return; const delta=this.last?Math.min((now-this.last)/1000,.12):1/fps; this.last=now; this.time+=delta*(settings.speed||1); this.ctx.save(); try{this.effect.draw({width:this.width,height:this.height,time:this.time,delta,status:payload?.status||{},settings,small:this.small});}catch(error){this.error=true;console.error('Animation '+this.id+': '+error.message);toast('This animation stopped. Choose another atmosphere.');} this.ctx.restore(); }
  destroy(){this.disposed=true;this.generation++;this.visibility?.disconnect();this.observer.disconnect();this.effect?.destroy?.();renderers=renderers.filter(x=>x!==this);}
}
function cycle(now) {
  renderers.forEach(r=>r.frame(now));
  if(mode==='saver'&&settings.shuffle&&now-lastRotation>settings.shuffle_seconds*1000&&catalog.length>1) {const i=catalog.findIndex(x=>x.id===activeId);choose(catalog[(i+1)%catalog.length].id,false);lastRotation=now;}
  requestAnimationFrame(cycle);
}
function choose(id, persist=true) { activeId=id; hero.select(id); const i=catalog.findIndex(x=>x.id===id), entry=catalog[i]; $('scene-name').textContent=String(i+1).padStart(2,'0')+' / '+(entry?.name||'AURA').toUpperCase(); document.querySelectorAll('.animation-card').forEach(card=>{const selected=card.dataset.id===id;card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));}); if(persist){settings.animation=id;scheduleSave();} }
function buildCatalog() {
  thumbnails.forEach(r=>r.destroy());thumbnails=[];$('animation-grid').replaceChildren();if(mode==='saver')return;
  const visible = catalog.filter(entry=>collection==='all'||entry.collection===collection);
  $('collection-count').textContent=visible.length+' atmospheres';
  document.querySelectorAll('[data-collection]').forEach(button=>{if(button.tagName!=='BUTTON')return;const active=button.dataset.collection===collection;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
  visible.forEach(entry=>{const card=document.createElement('button');card.className='animation-card';card.dataset.id=entry.id;card.dataset.collection=entry.collection;card.setAttribute('aria-label',entry.name+': '+entry.description);card.setAttribute('aria-pressed','false');const canvas=document.createElement('canvas'), info=document.createElement('div'), name=document.createElement('h3'), tag=document.createElement('p'), check=document.createElement('span');info.className='card-info';name.textContent=entry.name;tag.textContent=entry.tag;check.className='selected-check';check.textContent='✓';info.append(name,tag);card.append(canvas,info,check);card.onclick=()=>choose(entry.id);$('animation-grid').append(card);const renderer=new Renderer(canvas,true);renderer.select(entry.id);thumbnails.push(renderer);});
  document.querySelectorAll('.animation-card').forEach(card=>{const selected=card.dataset.id===activeId;card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));});
}
function renderStatus() {
 const state=payload.status||{},sessions=state.sessions||[];
 $('status-pill').dataset.state=state.state||'ready';$('state-name').textContent=labels[state.state]||'CONNECTING';$('scene-title').textContent=state.label||'Connecting the dots.';$('scene-detail').textContent=state.detail||'Looking for VS Code';$('scene-copy').style.display=settings.show_status?'':'none';$('clock').style.display=settings.show_clock?'':'none';$('scene-projects').replaceChildren();
 if(settings.show_projects){const seen=new Set();sessions.filter(s=>['running','waiting'].includes(s.state)).concat(sessions).forEach(s=>{if(seen.has(s.project)||seen.size>=3)return;seen.add(s.project);const el=document.createElement('span');el.className='project-tag';el.textContent=s.project;$('scene-projects').append(el);});}
 $('connection-label').textContent=state.connected?'VS Code connected · read-only':'VS Code not running';document.querySelector('.scene-live').style.visibility=settings.show_status?'visible':'hidden';
 if(mode==='settings'){$('session-list').replaceChildren();sessions.slice(0,3).forEach(s=>{const row=document.createElement('div'),project=document.createElement('span'),status=document.createElement('span');row.className='session-row';project.className='session-project';project.textContent=settings.show_projects?s.project:'Workspace';status.className='session-state';status.dataset.state=s.state;status.textContent={running:'Working',done:'Done',waiting:'Waiting for you',paused:'Interrupted',unknown:'Uncertain',error:'Error',ready:'Ready'}[s.state]||s.state;row.append(project,status);$('session-list').append(row);});if(!sessions.length){const empty=document.createElement('p');empty.className='empty-state';empty.textContent=state.connected?'Your next conversation will appear here.':'Open Codex in VS Code to see your activity here.';$('session-list').append(empty);}}
 const diagnostic=[payload.diagnostic,state.warning].filter(Boolean).join(' ');$('diagnostic').hidden=!diagnostic;$('diagnostic').textContent=diagnostic;
}
const controls=['enabled','idle_minutes','speed','brightness','shuffle','shuffle_seconds','only_when_running','show_clock','show_projects','show_status','all_screens','fps'];
function updateControls() {controls.forEach(key=>{const el=$(key);if(document.activeElement===el)return;if(el.type==='checkbox')el.checked=!!settings[key];else {if(el.tagName==='SELECT'&&![...el.options].some(o=>Number(o.value)===settings[key])){const option=document.createElement('option');option.value=settings[key];option.textContent=key==='shuffle_seconds'?settings[key]+' seconds':String(settings[key]);el.append(option);}el.value=settings[key];}});updateNumbers();}
function updateNumbers(){ $('speed-value').textContent=Number(settings.speed).toFixed(2).replace(/0$/,'')+'×';$('brightness-value').textContent=Math.round(settings.brightness*100)+'%';$('auto-badge').classList.toggle('paused',!settings.enabled);$('auto-badge').lastChild.textContent=settings.enabled?' AUTO ON':' AUTO PAUSED';$('rotation-row').style.opacity=settings.shuffle?'1':'.4';$('shuffle_seconds').disabled=!settings.shuffle;document.querySelectorAll('[data-minutes]').forEach(el=>el.classList.toggle('selected',Number(el.dataset.minutes)===settings.idle_minutes));}
function scheduleSave() {
 const revision=++editRevision;
 draftSettings={...settings};
 updateNumbers();renderStatus();clearTimeout(saveTimer);$('save-state').textContent='Saving preferences…';
 saveTimer=setTimeout(()=>{
  if(!bridge){$('save-state').textContent='Preview mode';return;}
  const snapshot={...draftSettings};
  bridge.saveSettings(JSON.stringify(snapshot),raw=>{
   if(revision!==editRevision)return;
   const result=JSON.parse(raw);draftSettings=null;
   $('save-state').textContent=result.ok?'All preferences saved':'Could not save';
   if(!result.ok){toast(result.error);bridge.bootstrap(apply);}
  });
 },250);
}
function apply(raw){const next=typeof raw==='string'?JSON.parse(raw):raw;const oldCatalog=catalog.map(x=>x.id+x.script).join('|');payload=next;settings={...(draftSettings||next.settings)};catalog=next.animations||[];if(catalog.map(x=>x.id+x.script).join('|')!==oldCatalog)buildCatalog();if(!activeId||(!settings.shuffle||mode==='settings')&&settings.animation!==activeId)choose(settings.animation,false);updateControls();renderStatus();}
controls.forEach(key=>{const el=$(key);el.addEventListener(el.type==='range'?'input':'change',()=>{const value=el.type==='checkbox'?el.checked:Number(el.value);if(typeof value==='number'&&!Number.isFinite(value))return;settings[key]=value;scheduleSave();});});
document.querySelectorAll('[data-minutes]').forEach(el=>el.onclick=()=>{settings.idle_minutes=Number(el.dataset.minutes);$('idle_minutes').value=settings.idle_minutes;scheduleSave();});
document.querySelectorAll('.collection-filters [data-collection]').forEach(button=>button.onclick=()=>{collection=button.dataset.collection;buildCatalog();});
$('preview-top').onclick=()=>bridge?.action('preview');$('add-animation').onclick=()=>{$('plugin-help').hidden=false;bridge?.action('animations');};$('reload-animations').onclick=()=>bridge?.action('reload');
if(mode==='saver') {
 ['keydown','pointerdown','wheel','touchstart'].forEach(type=>document.addEventListener(type,()=>bridge?.action('hide'),{capture:true,passive:true}));
}
hero=new Renderer($('scene'));
function clock(){const now=new Date();$('time').textContent=now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hour12:false});$('date').textContent=now.toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'});}
clock();setInterval(clock,1000);document.addEventListener('visibilitychange',()=>{pageVisible=!document.hidden;renderers.forEach(r=>r.last=0);});
window.AuraUI={ready:false,apply,setVisible(value){pageVisible=value;},snapshot(){return {mode,collection,frame_time:hero.time,effect:hero.id,page_visible:pageVisible,document_hidden:document.hidden,catalog:catalog.map(x=>({id:x.id,collection:x.collection})),animation:activeId,registered:[...factories.keys()],status:payload?.status?.state,settings,errors:renderers.filter(r=>r.error).length};}};
if(window.qt?.webChannelTransport&&window.QWebChannel){new QWebChannel(qt.webChannelTransport,channel=>{bridge=channel.objects.aura;bridge.changed.connect(apply);bridge.bootstrap(raw=>{apply(raw);window.AuraUI.ready=true;});});}else{console.error('The desktop bridge is unavailable. Open this screen using Codex Aura.');}
requestAnimationFrame(cycle);
})();

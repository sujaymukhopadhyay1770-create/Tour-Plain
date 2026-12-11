/* TOUR App — সব তথ্য ফোনের ভেতরে (IndexedDB) থাকে; AI চলে ব্যবহারকারীর নিজের API key দিয়ে */
(() => {
"use strict";
const CATS=[["travel","যাতায়াত"],["stay","থাকা"],["food","খাবার"],["puja","পূজা ও দান"],["ticket","টিকিট ও প্রবেশ"],["shop","কেনাকাটা"],["other","অন্যান্য"]];
const CM=Object.fromEntries(CATS);
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const str=(v,n=600)=>typeof v==="string"?v.trim().slice(0,n):(typeof v==="number"?String(v):"");
const nf=new Intl.NumberFormat("bn-IN");
const money=n=>"₹"+nf.format(Math.round(n||0));
const bn=n=>nf.format(n);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const ymd=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const todayId=ymd(new Date());
const pd=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||"");return m?new Date(+m[1],m[2]-1,+m[3]):null};
const fD=new Intl.DateTimeFormat("bn-IN",{day:"numeric",month:"long"}),fW=new Intl.DateTimeFormat("bn-IN",{weekday:"long"}),fY=new Intl.DateTimeFormat("bn-IN",{day:"numeric",month:"long",year:"numeric"});
const dLabel=s=>{const d=pd(s);return d?fD.format(d):str(s)};
const dWeek=s=>{const d=pd(s);return d?fW.format(d):""};
const first=s=>{s=String(s||"?");try{return [...new Intl.Segmenter("bn",{granularity:"grapheme"}).segment(s)][0].segment}catch(e){return [...s][0]}};

/* ===== ফোনের ভেতরের ভান্ডার (IndexedDB) ===== */
const SYNCABLE=/^(tour|exp|mark|story|set|doc|photo):/;
const store={db:null,
 open(){return new Promise((res,rej)=>{const r=indexedDB.open("tour-app",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv",{keyPath:"k"});r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
 tx(mode){return this.db.transaction("kv",mode).objectStore("kv")},
 raw(k,v){return new Promise((res,rej)=>{const q=this.tx("readwrite").put({k,v});q.onsuccess=()=>res();q.onerror=()=>rej(q.error)})},
 rawDel(k){return new Promise((res,rej)=>{const q=this.tx("readwrite").delete(k);q.onsuccess=()=>res();q.onerror=()=>rej(q.error)})},
 get(k){return new Promise((res,rej)=>{const q=this.tx("readonly").get(k);q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error)})},
 async put(k,v,o={}){const sy=SYNCABLE.test(k);if(sy&&!o.remote)v={...v,_u:o.u||Date.now()};await this.raw(k,v);if(sy&&!o.remote)SY.queue(k)},
 async del(k,o={}){await this.rawDel(k);if(SYNCABLE.test(k)&&!o.remote)SY.queue(k)},
 prefix(p){return new Promise((res,rej)=>{const q=this.tx("readonly").getAll(IDBKeyRange.bound(p,p+"￿"));q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}};

/* ===== কম্পিউটার ও মোবাইলে সিঙ্ক (Firebase Firestore) ===== */
const FBV="12.10.0",SK="tourapp-sync";
const SY={cfg:null,F:null,fdb:null,ready:false,remote:new Map(),flushing:false,timer:null,err:"",pending:0,last:0,unsub:null,dev:"",touched:new Set(),rt:null,applying:Promise.resolve()};
try{SY.cfg=JSON.parse(localStorage.getItem(SK)||"null")}catch(e){}
try{SY.dev=localStorage.getItem("tourapp-dev")||uid();localStorage.setItem("tourapp-dev",SY.dev)}catch(e){SY.dev=uid()}
const CHUNK=700000;
const b64of=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(",")[1]||"");r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
function blobOf(b64,type){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:type||"application/octet-stream"})}
SY.on=()=>!!(SY.cfg&&SY.cfg.code&&SY.cfg.fb);
SY.ref=(c,id)=>SY.F.doc(SY.fdb,"families",SY.cfg.code,c,id);
SY.queue=k=>{if(!SY.on())return;store.raw("out:"+k,{k,t:Date.now()}).then(SY.kick).catch(()=>{})};
SY.kick=()=>{if(SY.timer)return;SY.timer=setTimeout(()=>{SY.timer=null;SY.flush()},500)};
SY.flush=async()=>{if(!SY.fdb||!SY.ready||SY.flushing)return;SY.flushing=true;
 try{const outs=await store.prefix("out:");SY.pending=outs.length;renderSyncUI();
  for(const r of outs){const k=r.v.k,loc=await store.get(k),rm=SY.remote.get(k);const lu=loc?(loc.v._u||0):r.v.t;
   if(!(rm&&rm.u>=lu)){if(loc)await SY.pushItem(k,loc.v);else await SY.pushDel(k,lu)}
   const now=await store.get("out:"+k);if(now&&now.v.t===r.v.t)await store.rawDel("out:"+k);
   SY.pending=Math.max(0,SY.pending-1);SY.last=Date.now();renderSyncUI()}
  SY.err=""}catch(e){SY.err="পাঠানো যায়নি — নেট এলে আবার চেষ্টা হবে";console.warn(e)}
 finally{SY.flushing=false;renderSyncUI();store.prefix("out:").then(o=>{if(o.length&&!SY.err)SY.kick()}).catch(()=>{})}};
SY.pushItem=async(k,v)=>{const F=SY.F,{blob,...rest}=v;let f=0,ft="";
 if(blob){const b=await b64of(blob);f=Math.max(1,Math.ceil(b.length/CHUNK));ft=blob.type||"";for(let i=0;i<f;i++)await F.setDoc(SY.ref("files",k+"~"+i),{d:b.slice(i*CHUNK,(i+1)*CHUNK)})}
 const old=SY.remote.get(k);if(old&&old.f>f)for(let i=f;i<old.f;i++)await F.deleteDoc(SY.ref("files",k+"~"+i)).catch(()=>{});
 const u=v._u||Date.now();await F.setDoc(SY.ref("items",k),{j:JSON.stringify(rest),u,f,ft,dev:SY.dev,del:false});SY.remote.set(k,{u,f})};
SY.pushDel=async(k,u)=>{const F=SY.F,old=SY.remote.get(k);u=Math.max(u||0,Date.now());
 await F.setDoc(SY.ref("items",k),{j:"",u,f:0,ft:"",dev:SY.dev,del:true});SY.remote.set(k,{u,f:0,del:true});
 if(old&&old.f)for(let i=0;i<old.f;i++)await F.deleteDoc(SY.ref("files",k+"~"+i)).catch(()=>{})};
SY.apply=async(k,d)=>{if(!SYNCABLE.test(k)||typeof d.u!=="number")return;
 const loc=await store.get(k),lu=loc?(loc.v._u||0):0;if(d.u<=lu)return;
 if(!loc){const out=await store.get("out:"+k);if(out&&out.v.t>=d.u)return}
 if(d.del){if(loc){await store.del(k,{remote:true});SY.touch(k)}return}
 let v;try{v=JSON.parse(d.j)}catch(e){return}
 if(d.f>0){let b="";for(let i=0;i<d.f;i++){const s=await SY.F.getDoc(SY.ref("files",k+"~"+i));if(!s.exists())return;b+=s.data().d||""}v.blob=blobOf(b,d.ft)}else if("blob" in v)v.blob=null;
 v._u=d.u;await store.put(k,v,{remote:true});SY.touch(k)};
SY.touch=k=>{const m=/^tour:(.+)$/.exec(k)||/^set:(.+)$/.exec(k)||/^[a-z]+:([^:]+):/.exec(k);if(m)SY.touched.add(m[1]);clearTimeout(SY.rt);SY.rt=setTimeout(refreshFromSync,400)};
SY.start=async()=>{if(!SY.on()||SY.fdb)return;SY.err="সংযোগ হচ্ছে…";renderSyncUI();
 try{const A=await import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-app.js`);const F=await import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-firestore.js`);
  const app=A.initializeApp(SY.cfg.fb,"tour-"+SY.cfg.code.slice(0,6));let fdb;
  try{fdb=F.initializeFirestore(app,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})})}catch(e){fdb=F.getFirestore(app)}
  SY.F=F;SY.fdb=fdb;SY.err="";
  SY.unsub=F.onSnapshot(F.collection(fdb,"families",SY.cfg.code,"items"),{includeMetadataChanges:true},snap=>{
   for(const c of snap.docChanges()){if(c.type==="removed")continue;const d=c.doc.data(),k=c.doc.id;SY.remote.set(k,{u:d.u,f:d.f||0,del:!!d.del});SY.applying=SY.applying.then(()=>SY.apply(k,d)).catch(e=>console.warn(e))}
   if(!snap.metadata.fromCache){SY.last=Date.now();if(!SY.ready){SY.ready=true;SY.applying.then(SY.flush)}}
   SY.err="";renderSyncUI()},e=>{SY.err=/permission/i.test(String(e&&e.code||e))?"Firebase-এর Rules ঠিক নেই — নির্দেশ দেখে Rules বসান":"সিঙ্কে সমস্যা: "+String(e&&e.message||e).slice(0,100);renderSyncUI()});
 }catch(e){SY.err="Firebase চালু করা গেল না — কনফিগ ঠিক আছে কিনা দেখুন, আর প্রথমবার নেট চালু রাখুন";console.warn(e);renderSyncUI()}};
window.addEventListener("online",()=>SY.kick());
async function refreshFromSync(){const ts=await store.prefix("tour:");S.tours=new Map(ts.map(r=>[r.k.slice(5),r.v]));
 const hit=SY.touched.has(S.tid);SY.touched.clear();
 if(S.tid&&!S.tours.has(S.tid)){S.tid=null;await loadTours();return}
 if(!S.tid&&S.tours.size){await loadTours();return}
 if(hit){await loadTourData(S.tid);renderTour();refreshSheet()}else{renderHead();renderTours()}}

const S={tours:new Map(),tid:null,exp:new Map(),photos:new Map(),marks:new Set(),stories:new Map(),docs:new Map(),set:{people:0,budget:0}};
const urls=new Map();
const LK="tourapp-current",KK="tourapp-ai";
const T=()=>S.tid&&S.tours.get(S.tid);
const places=()=>{const t=T();return t&&Array.isArray(t.places)?t.places:[]};
const PM=()=>Object.fromEntries(places().map(p=>[p.id,p]));
const days=()=>{const t=T();return t&&Array.isArray(t.days)?t.days:[]};
const dayOpts=()=>[["pre","যাত্রার আগে (বুকিং)"],...days().map(d=>[d.id,dLabel(d.id)])];
const K=(kind,id)=>kind+":"+S.tid+":"+id;

let tt;function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>t.classList.remove("on"),3000)}
function ask(msg){return new Promise(r=>{$("#dlgMsg").textContent=msg;$("#dlg").classList.add("on");$("#ov").classList.add("on");
 const done=v=>{$("#dlg").classList.remove("on");if(!$("#sheet").classList.contains("on"))$("#ov").classList.remove("on");$("#dlgYes").onclick=$("#dlgNo").onclick=null;r(v)};
 $("#dlgYes").onclick=()=>done(true);$("#dlgNo").onclick=()=>done(false);$("#dlgNo").focus()})}

/* ===== AI ===== */
const AIDEF={gemini:"gemini-flash-latest",claude:"claude-sonnet-5-5"};
let AIC={prov:"gemini",key:"",model:""};
try{AIC={...AIC,...JSON.parse(localStorage.getItem(KK)||"{}")}}catch(e){}
const hasAI=()=>!!AIC.key;
class AIError extends Error{constructor(code,msg){super(msg||code);this.code=code}}
function parseJSON(t){t=String(t||"").trim();try{return JSON.parse(t)}catch(e){}
 const f=/```(?:json)?\s*([\s\S]*?)```/.exec(t);if(f){try{return JSON.parse(f[1])}catch(e){}}
 const a=t.indexOf("{"),b=t.lastIndexOf("}");if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1))}catch(e){}}
 throw new AIError("json")}
async function aiJSON(prompt,signal){
 if(!AIC.key)throw new AIError("nokey");
 const model=AIC.model||AIDEF[AIC.prov];let r;
 try{
  if(AIC.prov==="claude"){
   r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",signal,headers:{"content-type":"application/json","x-api-key":AIC.key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
    body:JSON.stringify({model,max_tokens:16000,messages:[{role:"user",content:prompt}]})});
  }else{
   r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",signal,headers:{"Content-Type":"application/json","x-goog-api-key":AIC.key},
    body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:32768}})});
  }
 }catch(e){if(e&&e.name==="AbortError")throw new AIError("cancelled");throw new AIError("net")}
 let j=null;try{j=await r.json()}catch(e){}
 if(!r.ok){const m=j&&j.error&&(j.error.message||j.error.type)||"";
  if(r.status===401||r.status===403||(r.status===400&&/key/i.test(m)))throw new AIError("badkey",m);
  if(r.status===404||(r.status===400&&/model/i.test(m)))throw new AIError("model",m);
  if(r.status===429)throw new AIError("limit",m);
  if(r.status===529||r.status>=500)throw new AIError("busy",m);
  throw new AIError("other",m)}
 let text="";
 if(AIC.prov==="claude")text=(j.content||[]).filter(c=>c.type==="text").map(c=>c.text).join("");
 else{const c=j.candidates&&j.candidates[0];text=c&&c.content&&(c.content.parts||[]).map(p=>p.text||"").join("")||"";if(!text&&c&&c.finishReason==="SAFETY")throw new AIError("refused")}
 return parseJSON(text)}
function aiErr(e){const c=e&&e.code;return c==="nokey"?"আগে “AI সেটিং”-এ API key বসান (টুর পাতার নিচে)।":c==="badkey"?"API key ঠিক নেই — AI সেটিং-এ key আবার দেখে নিন।":c==="model"?"এই মডেলের নাম কাজ করছে না — AI সেটিং-এ মডেলের ঘর খালি করে সেভ করুন।":c==="limit"?"AI-এর সীমা পেরিয়ে গেছে (বিনামূল্যের key-তে মিনিটে/দিনে সীমা থাকে)। একটু পরে আবার চেষ্টা করুন।":c==="busy"?"AI এখন ব্যস্ত, কিছুক্ষণ পরে আবার চেষ্টা করুন।":c==="net"?"ইন্টারনেট সংযোগ নেই বা AI-এর সার্ভারে পৌঁছানো গেল না।":c==="json"?"AI-এর উত্তর ঠিকমতো পড়া গেল না — আবার চেষ্টা করুন।":c==="cancelled"?"থামানো হয়েছে।":c==="refused"?"AI এই অনুরোধের উত্তর দেয়নি, একটু বদলে লিখে দেখুন।":"AI উত্তর দিতে পারেনি"+(e&&e.message&&e.message!==c?": "+String(e.message).slice(0,120):"")}

function renderAISettings(keepForm){
 if(!keepForm){$("#kProv").value=AIC.prov;$("#kKey").value=AIC.key;$("#kModel").value=AIC.model}$("#kModel").placeholder=AIDEF[$("#kProv").value];
 $("#aiState").innerHTML=hasAI()?'<span class="ok">✓ চালু</span>':"(key বসানো হয়নি)";
 $("#kHelp").innerHTML=$("#kProv").value==="gemini"?`<b>বিনামূল্যে Gemini key কীভাবে পাবেন:</b><ol><li>নিজের Google অ্যাকাউন্টে লগইন করে <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> খুলুন</li><li>“Create API key” চাপুন</li><li>key কপি করে উপরের ঘরে পেস্ট করে “সেভ করুন”</li></ol>`:
 `<b>Claude key কীভাবে পাবেন:</b><ol><li><a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a>-এ অ্যাকাউন্ট খুলুন ও কিছু টাকা রিচার্জ করুন</li><li>“API Keys” থেকে নতুন key বানান</li><li>key কপি করে উপরের ঘরে পেস্ট করে “সেভ করুন”</li></ol>`;
}
$("#kProv").onchange=()=>{$("#kModel").value="";$("#kKey").value=AIC.prov===$("#kProv").value?AIC.key:"";renderAISettings(true)};
$("#kSave").onclick=()=>{AIC={prov:$("#kProv").value,key:$("#kKey").value.trim(),model:$("#kModel").value.trim()};try{localStorage.setItem(KK,JSON.stringify(AIC))}catch(e){}renderAISettings();toast(hasAI()?"AI সেটিং সেভ হয়েছে":"key মুছে ফেলা হয়েছে")};
$("#kTest").onclick=async()=>{$("#kSave").click();if(!hasAI())return;$("#kTest").disabled=true;toast("পরীক্ষা হচ্ছে…");
 try{const r=await aiJSON('Reply with only this JSON: {"ok":true,"msg":"নমস্কার"}');toast(r&&r.ok?"AI ঠিকঠাক কাজ করছে ✓":"AI উত্তর দিয়েছে, কিন্তু অদ্ভুত উত্তর")}catch(e){toast(aiErr(e))}finally{$("#kTest").disabled=false}};

/* ===== header ===== */
function renderHead(){const t=T();
 $("#hTitle").textContent=t?str(t.title,120)||"আমার টুর":"আপনার ভ্রমণসঙ্গী";
 $("#hSub").textContent=t?[t.start&&t.end?dLabel(t.start)+" – "+fY.format(pd(t.end)||new Date()):"",str(t.route,200)].filter(Boolean).join(" · "):"AI দিয়ে টুরের প্ল্যান, জায়গার ইতিহাস, খরচের হিসাব আর ছবি — সব এক জায়গায়";
 document.title=t?"TOUR App · "+str(t.title,60):"TOUR App"}

/* ===== tours ===== */
function tourState(t){if(!t.start||!t.end)return"";if(todayId<t.start)return"আসছে";if(todayId>t.end)return"শেষ";return"চলছে"}
function renderTours(){const list=[...S.tours.entries()].sort((a,b)=>String(b[1].start||"").localeCompare(String(a[1].start||"")));
 $("#tourList").innerHTML=list.length?list.map(([id,t])=>{const s=tourState(t);return `<div class="tcard${id===S.tid?" cur":""}">
  <div><div class="n">${esc(str(t.title,120)||"নাম নেই")}${s?`<span class="pill">${s}</span>`:""}</div>
  <div class="m">${t.start?esc(dLabel(t.start))+" – "+esc(dLabel(t.end)):""}${t.route?" · "+esc(str(t.route,160)):""}</div></div>
  <div class="tacts"><button class="btn small" data-open="${esc(id)}">খুলুন</button><button class="btn ghost small" data-deltour="${esc(id)}">মুছুন</button></div></div>`}).join(""):`<p class="empty">এখনও কোনো টুর নেই। নিচে AI দিয়ে প্রথম টুরের প্ল্যান বানিয়ে ফেলুন।</p>`}
$("#tourList").addEventListener("click",async e=>{const o=e.target.closest("[data-open]");if(o){await selectTour(o.dataset.open);location.hash="program";return}
 const d=e.target.closest("[data-deltour]");if(d)deleteTour(d.dataset.deltour)});

/* ===== program ===== */
function renderProgram(){const t=T();
 if(!t){$("#days").innerHTML=`<p class="empty">কোনো টুর বেছে নেওয়া হয়নি। <a href="#tours">টুর তালিকায় যান</a></p>`;$("#prepCard").hidden=$("#editCard").hidden=true;return}
 $("#editCard").hidden=false;const P=PM();
 $("#days").innerHTML=days().map(d=>`<article class="day${d.id===todayId?" today":""}">
  <h3>${esc(dLabel(d.id))} · ${esc(str(d.ttl,120))}${d.id===todayId?'<span class="tag">আজ</span>':""}</h3>
  <div class="city">${esc(dWeek(d.id))}${d.city?" · "+esc(str(d.city,160)):""}</div>
  ${[...S.docs.values()].filter(x=>x.day===d.id).map(x=>`<a class="dayt" href="#docs">🎫 ${esc(KM[x.kind]||"টিকিট")}: ${esc(x.title)}${x.pnr?" · PNR "+esc(x.pnr):""}</a>`).join("")}
  ${(Array.isArray(d.items)?d.items:[]).map(it=>{const p=it.p&&P[it.p];return `<div class="stop"><div class="t">${esc(str(it.t,30))}</div><div>${p?
   `<button class="plink" data-p="${esc(p.id)}"><span class="n">${esc(str(it.x,120)||str(p.name,120))}</span><span class="seen" data-seen="${esc(p.id)}"></span><br><span class="more">ইতিহাস পড়ুন →</span></button>${it.d?`<div class="d">${esc(str(it.d))}</div>`:""}`:
   `<div class="n">${esc(str(it.n,160))}</div>${it.d?`<div class="d">${esc(str(it.d))}</div>`:""}`}</div></div>`}).join("")}
 </article>`).join("")||`<p class="empty">এই টুরে কোনো দিন নেই।</p>`;
 const ch=Array.isArray(t.checklist)?t.checklist:[];$("#prepCard").hidden=!ch.length;
 $("#checklist").innerHTML=ch.map(([id,x])=>`<label class="chk"><input type="checkbox" data-mark="${esc(id)}"><span>${esc(str(x,240))}</span></label>`).join("");
 renderMarks()}

/* ===== places ===== */
function renderPlaces(){const ps=places();
 if(!T()){$("#placeList").innerHTML=`<p class="empty">আগে একটা টুর বেছে নিন। <a href="#tours">টুর তালিকা</a></p>`;return}
 const cities=[...new Set(ps.map(p=>str(p.city,80)||"অন্যান্য"))];
 $("#placeList").innerHTML=ps.length?cities.map(c=>`<h3 class="city-h">${esc(c)}</h3><div class="plist">${ps.filter(p=>(str(p.city,80)||"অন্যান্য")===c).map(p=>
  `<button class="pcard" data-p="${esc(p.id)}"><span class="pic" data-pic="${esc(p.id)}">${esc(first(p.name))}</span><span><span class="n">${esc(str(p.name,120))}</span><span class="seen" data-seen="${esc(p.id)}"></span><br><span class="c">${esc(str(p.loc,160))}${S.stories.has(p.id)?"":" · ইতিহাস এখনও লেখা হয়নি"}</span></span></button>`).join("")}</div>`).join(""):`<p class="empty">এই টুরে কোনো দর্শনীয় স্থান নেই।</p>`;
 renderMarks();renderPics()}
function renderMarks(){
 document.querySelectorAll("[data-seen]").forEach(e=>e.textContent=S.marks.has("seen-"+e.dataset.seen)?"✓ দেখা হয়েছে":"");
 document.querySelectorAll("[data-mark]").forEach(i=>{i.checked=S.marks.has(i.dataset.mark);i.closest(".chk")?.classList.toggle("done",i.checked)});
 const t=T(),ch=t&&Array.isArray(t.checklist)?t.checklist:[];
 $("#prepCount").textContent=`(${bn(ch.filter(([id])=>S.marks.has(id)).length)}/${bn(ch.length)})`;
 const ps=places();$("#stSeen").textContent=bn(ps.filter(p=>S.marks.has("seen-"+p.id)).length)+"/"+bn(ps.length);
 const tg=$("#seenToggle");if(tg){const on=S.marks.has("seen-"+tg.dataset.id);tg.setAttribute("aria-pressed",on);tg.textContent=on?"✓ দেখা হয়েছে":"দেখা হলে এখানে ট্যাপ করুন"}}

/* ===== place sheet ===== */
let lastFocus=null,openPid=null;const inflight=new Map();
function sheetBody(p){const s=S.stories.get(p.id);
 if(s)return `<h3>ইতিহাস ও কাহিনি</h3><div class="story">${(s.story||[]).map(x=>`<p>${esc(str(x,3000))}</p>`).join("")}</div>
  ${(s.see||[]).length?`<h3>কী দেখবেন</h3><ul>${s.see.map(x=>`<li>${esc(str(x,300))}</li>`).join("")}</ul>`:""}
  ${(s.tips||[]).length?`<h3>দরকারি টিপস</h3><ul>${s.tips.map(x=>`<li>${esc(str(x,400))}</li>`).join("")}</ul>`:""}
  ${s.ai?`<p class="note" style="margin-top:14px">এই লেখা AI-এর তৈরি — গুরুত্বপূর্ণ তথ্য (সময়, টিকিট) যাওয়ার আগে মিলিয়ে নেবেন। <button class="btn ghost small" id="reStory" type="button">আবার লিখুন</button></p>`:""}`;
 if(inflight.has(p.id))return `<div class="prog on" role="status"><span class="ai">AI</span>ইতিহাস লেখা হচ্ছে<span class="dots"></span><br><span class="note">সাধারণত আধ মিনিট থেকে এক মিনিট লাগে।</span></div>`;
 return `<div class="prog on"><p style="margin:0 0 10px">এই জায়গার ইতিহাস এখনও লেখা হয়নি।</p><button class="btn" id="mkStory" type="button">AI দিয়ে ইতিহাস লিখুন</button></div>`}
function openPlace(id){const p=PM()[id];if(!p)return;openPid=id;lastFocus=document.activeElement;
 $("#shIn").innerHTML=`<div class="top"><div><h2 id="shTitle">${esc(str(p.name,120))}</h2><div class="loc">${esc(str(p.city,80))}${p.loc?" · "+esc(str(p.loc,200)):""}</div></div><button class="x" id="shClose" aria-label="বন্ধ করুন">×</button></div>
 <button class="toggle" id="seenToggle" data-id="${esc(p.id)}" type="button"></button>
 <div id="shBody">${sheetBody(p)}</div>
 <h3>এখানকার ছবি</h3><div class="grid" id="shGrid"></div>
 <div class="btns"><button class="btn" id="shPhoto" type="button">এখানকার ছবি যোগ করুন</button><button class="btn ghost" id="shExp" type="button">এখানকার খরচ লিখুন</button></div>`;
 $("#sheet").classList.add("on");$("#ov").classList.add("on");$("#sheet").scrollTop=0;
 renderMarks();renderSheetPhotos();$("#shClose").focus();
 $("#shClose").onclick=closeSheet;$("#seenToggle").onclick=()=>setMark("seen-"+id,!S.marks.has("seen-"+id));
 $("#shExp").onclick=()=>{closeSheet();resetForm();$("#fPlace").value=id;location.hash="expense";setTimeout(()=>$("#fAmt").focus(),80)};
 $("#shPhoto").onclick=()=>{$("#phPlace").value=id;$("#phFile").click()};
 bindSheet();
 if(!S.stories.has(id)&&hasAI()&&!inflight.has(id))genStory(p)}
function bindSheet(){const m=$("#mkStory");if(m)m.onclick=()=>genStory(PM()[openPid]);const r=$("#reStory");if(r)r.onclick=async()=>{if(await ask("AI দিয়ে এই জায়গার ইতিহাস আবার লেখাবেন? আগের লেখাটা বদলে যাবে।"))genStory(PM()[openPid])}}
function refreshSheet(){if(!openPid)return;const p=PM()[openPid];if(!p){closeSheet();return}const b=$("#shBody");if(b){b.innerHTML=sheetBody(p);bindSheet()}}
function closeSheet(){$("#sheet").classList.remove("on");$("#ov").classList.remove("on");openPid=null;lastFocus&&lastFocus.focus&&lastFocus.focus()}
$("#ov").onclick=()=>{if(!$("#dlg").classList.contains("on"))closeSheet()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if($("#lb").classList.contains("on"))closeLb();else if($("#sheet").classList.contains("on"))closeSheet()}
 if($("#lb").classList.contains("on")){if(e.key==="ArrowLeft")stepLb(-1);if(e.key==="ArrowRight")stepLb(1)}});
document.addEventListener("click",e=>{const b=e.target.closest("[data-p]");if(b){openPlace(b.dataset.p);return}
 const ph=e.target.closest("[data-ph]");if(ph)openLb(ph.dataset.ph,ph.dataset.ctx)});
document.addEventListener("change",e=>{const i=e.target.closest("[data-mark]");if(i)setMark(i.dataset.mark,i.checked)});

/* ===== AI: ইতিহাস ===== */
async function genStory(p){if(!p||inflight.has(p.id))return;if(!hasAI()){toast(aiErr({code:"nokey"}));return}
 const tid=S.tid,ctl=new AbortController();inflight.set(p.id,ctl);refreshSheet();
 const prompt=`Write a guide entry about this place for a Bengali-speaking traveller's trip app. Reply with ONLY one JSON object. All text must be in Bengali (বাংলা).
Place: ${str(p.name,120)}
City / area: ${str(p.city,80)}${p.loc?" ("+str(p.loc,200)+")":""}
Trip: ${str((T()||{}).title,120)}

Shape: {"story":["paragraph","..."],"see":["..."],"tips":["..."]}
- story: 4 to 6 paragraphs, each 2 to 4 sentences, in warm simple Bengali: the history, the legends and religious or cultural significance, who built it and when if known, and what makes it special today. Introduce legends with words like "কথিত আছে" or "পুরাণ মতে". Be accurate: if you are not sure of a date or name, leave it out rather than guess.
- see: 3 to 5 things to see there.
- tips: 2 to 4 practical tips for visitors (best time of day, dress, crowds, what to carry). Do not state exact ticket prices or timings as certain; say to check locally.`;
 try{const r=await aiJSON(prompt,ctl.signal);
  const arr=(v,n,m)=>Array.isArray(v)?v.map(x=>str(x,m)).filter(Boolean).slice(0,n):[];
  const o={story:arr(r&&r.story,8,3000),see:arr(r&&r.see,8,300),tips:arr(r&&r.tips,8,400),ai:true,ts:Date.now()};
  if(!o.story.length)throw new AIError("json");
  await store.put("story:"+tid+":"+p.id,o);if(S.tid===tid)S.stories.set(p.id,o);
 }catch(e){toast(aiErr(e))}
 finally{inflight.delete(p.id);if(S.tid===tid){refreshSheet();renderPlaces()}}}

/* ===== AI: প্ল্যান ===== */
function datesBetween(a,b){const out=[];const s=pd(a),e=pd(b);if(!s||!e||e<s)return out;for(let d=new Date(s);d<=e&&out.length<31;d.setDate(d.getDate()+1))out.push(ymd(d));return out}
const SHAPE=`{"title":"short trip name","route":"A → B → C","days":[{"date":"YYYY-MM-DD","title":"day title","city":"where you are / travelling","items":[{"time":"সকাল","place":"place-id or empty string","name":"what you do (for travel / rest items)","desc":"one or two useful lines"}]}],"places":[{"id":"lowercase-ascii-id","name":"place name","city":"city","loc":"one short line: area, distance from town centre"}],"checklist":["things to book or pack before leaving"]}`;
const RULES=`Rules:
- Reply with ONLY one JSON object in exactly this shape: ${SHAPE}
- All human-readable text in Bengali (বাংলা). Only place ids are ascii.
- One entry in "days" for EVERY date from start to end inclusive, in order.
- Each day has 1 to 7 items in time order, with realistic travel times between places. "time" is a short Bengali label such as "ভোর ৫টা", "সকাল", "দুপুর", "বিকেল", "সন্ধ্যা", "রাত".
- Travel legs (train, bus, car, flight), check-in and rest are items with "place":"" and a helpful "desc" (approximate distance and time). Do not invent train numbers or exact timetables; say to check IRCTC or the operator.
- Every sightseeing item must use "place" = the id of an entry in "places". Only real places. Keep the plan relaxed enough for the travellers described.
- "checklist": 5 to 10 short items (tickets, hotels, temple or monument bookings, ID, clothes for the weather).`;
function normPlan(r,dates){if(!r||typeof r!=="object"||!Array.isArray(r.days))throw new AIError("json");
 const idMap={},ps=[];(Array.isArray(r.places)?r.places:[]).forEach((p,i)=>{if(!p||!str(p.name))return;let id=String(p.id||"").toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,40)||"p"+i;while(ps.some(x=>x.id===id))id+="x";idMap[String(p.id)]=id;ps.push({id,name:str(p.name,120),city:str(p.city,80),loc:str(p.loc,200)})});
 const ds=r.days.slice(0,31).map((d,i)=>({id:pd(d&&d.date)?d.date:(dates[i]||"d"+i),ttl:str(d&&d.title,120),city:str(d&&d.city,160),
  items:(Array.isArray(d&&d.items)?d.items:[]).slice(0,10).map(it=>({t:str(it&&it.time,30),p:idMap[String(it&&it.place)]||"",n:str(it&&it.name,160),d:str(it&&it.desc,600)}))}));
 const ch=(Array.isArray(r.checklist)?r.checklist:[]).map(x=>str(x,240)).filter(Boolean).slice(0,12).map((x,i)=>["c"+i+"-"+uid().slice(-4),x]);
 return{title:str(r.title,120),route:str(r.route,200),days:ds,places:ps,checklist:ch}}
async function saveTour(tid,t){await store.put("tour:"+tid,t);S.tours.set(tid,t)}
function ticker(el,msg){const t0=Date.now();const f=()=>{el.innerHTML=`<span class="ai">AI</span>${msg}<span class="dots"></span> ${bn(Math.round((Date.now()-t0)/1000))} সেকেন্ড<br><span class="note">১ থেকে ২ মিনিট লাগতে পারে। অ্যাপ খোলা রাখুন।</span>`};f();return setInterval(f,1000)}
let nCtl=null;
$("#nGo").onclick=async()=>{if(!hasAI()){toast(aiErr({code:"nokey"}));$("#aiDet").open=true;$("#aiCard").scrollIntoView({behavior:"smooth"});return}
 const from=$("#nFrom").value.trim(),to=$("#nTo").value.trim(),st=$("#nStart").value,en=$("#nEnd").value,ppl=Math.max(1,parseInt($("#nPeople").value)||1),note=$("#nNote").value.trim();
 if(!to){toast("কোথায় যাবেন লিখুন");$("#nTo").focus();return}
 const dates=datesBetween(st,en);if(!dates.length){toast("যাত্রার শুরু আর ফেরার তারিখ ঠিকমতো দিন");$("#nStart").focus();return}
 if(dates.length>21){toast("একবারে সর্বোচ্চ ২১ দিনের প্ল্যান বানানো যায়");return}
 const prompt=`You are an expert Indian travel planner. Plan this trip.
Starting from: ${from||"not given"}
Where the traveller wants to go: ${to}
Dates: ${st} to ${en} (${dates.length} days: ${dates.join(", ")})
Travellers: ${ppl}
Notes from the traveller (bookings already made, preferences): ${note||"none"}

${RULES}`;
 nCtl=new AbortController();const prog=$("#nProg");prog.classList.add("on");$("#nGo").disabled=true;$("#nStop").hidden=false;const tk=ticker(prog,"প্ল্যান বানানো হচ্ছে");
 try{const plan=normPlan(await aiJSON(prompt,nCtl.signal),dates);const tid=uid();
  await saveTour(tid,{...plan,title:plan.title||to.slice(0,60),from,start:dates[0],end:dates[dates.length-1],people:ppl,ts:Date.now()});
  await store.put("set:"+tid,{people:ppl,budget:0});
  await selectTour(tid);["#nTo","#nNote"].forEach(s=>$(s).value="");prog.classList.remove("on");
  toast("প্ল্যান তৈরি! জায়গায় ট্যাপ করলে AI ইতিহাস লিখে দেবে।");location.hash="program";
 }catch(e){prog.innerHTML=esc(aiErr(e))}
 finally{clearInterval(tk);$("#nGo").disabled=false;$("#nStop").hidden=true;nCtl=null}};
$("#nStop").onclick=()=>nCtl&&nCtl.abort();

let eCtl=null;
$("#eGo").onclick=async()=>{const t=T(),req=$("#eAsk").value.trim();if(!t)return;if(!hasAI()){toast(aiErr({code:"nokey"}));return}
 if(!req){toast("কী বদলাতে চান লিখুন");$("#eAsk").focus();return}
 const cur={title:t.title,route:t.route,days:days().map(d=>({date:d.id,title:d.ttl,city:d.city,items:(d.items||[]).map(it=>({time:it.t,place:it.p||"",name:it.n||it.x||"",desc:it.d||""}))})),places:places(),checklist:(t.checklist||[]).map(c=>c[1])};
 const dates=days().map(d=>d.id).filter(pd);
 const prompt=`You are an expert Indian travel planner. Here is a traveller's current trip plan as JSON:
${JSON.stringify(cur)}

The traveller asks for this change (in Bengali): ${req}

Return the FULL updated plan. Keep the same dates unless the traveller asks otherwise. Keep the existing id of every place that stays in the plan.
${RULES}`;
 eCtl=new AbortController();const prog=$("#eProg");prog.classList.add("on");$("#eGo").disabled=true;$("#eStop").hidden=false;const tk=ticker(prog,"প্ল্যান বদলানো হচ্ছে");
 try{const plan=normPlan(await aiJSON(prompt,eCtl.signal),dates);const oldCh=new Map((t.checklist||[]).map(([id,x])=>[x,id]));
  plan.checklist=plan.checklist.map(([id,x])=>[oldCh.get(x)||id,x]);
  const f=plan.days[0],l=plan.days[plan.days.length-1];
  await saveTour(S.tid,{...t,...plan,title:plan.title||t.title,start:f&&pd(f.id)?f.id:t.start,end:l&&pd(l.id)?l.id:t.end,ts:Date.now()});
  $("#eAsk").value="";prog.classList.remove("on");renderTour();toast("প্ল্যান বদলানো হয়েছে")}
 catch(e){prog.innerHTML=esc(aiErr(e))}
 finally{clearInterval(tk);$("#eGo").disabled=false;$("#eStop").hidden=true;eCtl=null}};
$("#eStop").onclick=()=>eCtl&&eCtl.abort();

$("#aGo").onclick=async()=>{const t=T();if(!t){toast("আগে একটা টুর বেছে নিন");return}
 const name=$("#aName").value.trim(),city=$("#aCity").value.trim();if(!name){toast("জায়গার নাম লিখুন");$("#aName").focus();return}
 let id=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,30)||"p-"+uid().slice(-6);while(places().some(p=>p.id===id))id+="x";
 await saveTour(S.tid,{...t,places:[...places(),{id,name:name.slice(0,120),city:city.slice(0,80),loc:""}],ts:Date.now()});
 $("#aName").value="";$("#aCity").value="";renderTour();openPlace(id)};

/* ===== লেখা ===== */
async function putExp(o){S.exp.set(o.id,o);renderExp();try{await store.put(K("exp",o.id),o)}catch(e){toast("সেভ হয়নি, আবার চেষ্টা করুন")}}
async function delExp(id){S.exp.delete(id);renderExp();try{await store.del(K("exp",id))}catch(e){toast("মোছা যায়নি")}}
async function setMark(id,on){if(!T())return;on?S.marks.add(id):S.marks.delete(id);renderMarks();try{on?await store.put(K("mark",id),{on:true}):await store.del(K("mark",id))}catch(e){toast("সেভ হয়নি")}}
let setTimer;function putSet(){clearTimeout(setTimer);const tid=S.tid,v={...S.set};renderExp();setTimer=setTimeout(()=>store.put("set:"+tid,v).catch(()=>{}),500)}

/* ===== খরচ ===== */
let editId=null,curCat="food";
function fillSelects(){const P=places();
 $("#fCats").innerHTML=CATS.map(([k,v])=>`<button type="button" data-cat="${k}" aria-pressed="${k===curCat}">${v}</button>`).join("");
 const keepD=$("#fDay").value,keepP=$("#fPlace").value,keepPh=$("#phPlace").value;
 $("#fDay").innerHTML=dayOpts().map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join("");
 $("#fPlace").innerHTML=`<option value="">— কোনো নির্দিষ্ট জায়গা নয় —</option>`+P.map(p=>`<option value="${esc(p.id)}">${esc(str(p.name,80))}</option>`).join("");
 $("#phPlace").innerHTML=`<option value="other">অন্যান্য / পথে</option>`+P.map(p=>`<option value="${esc(p.id)}">${esc(str(p.name,80))}</option>`).join("");
 if(editId){$("#fDay").value=keepD;$("#fPlace").value=keepP}else{$("#fDay").value=defDay()}
 if(keepPh&&[...$("#phPlace").options].some(o=>o.value===keepPh))$("#phPlace").value=keepPh}
const DMap=()=>Object.fromEntries(dayOpts());
function defDay(){return DMap()[todayId]?todayId:"pre"}
function resetForm(){editId=null;$("#fAmt").value="";$("#fNote").value="";$("#fPlace").value="";$("#fDay").value=defDay();pickCat("food");
 $("#formTitle").textContent="নতুন খরচ লিখুন";$("#fSave").textContent="খরচ যোগ করুন";$("#fCancel").hidden=$("#fDel").hidden=true}
function pickCat(k){curCat=k;document.querySelectorAll("[data-cat]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.cat===k))}
$("#fCats").addEventListener("click",e=>{const b=e.target.closest("[data-cat]");if(b)pickCat(b.dataset.cat)});
$("#fSave").onclick=()=>{if(!T()){toast("আগে একটা টুর বেছে নিন");return}const a=parseFloat($("#fAmt").value);if(!(a>0)){toast("টাকার পরিমাণ লিখুন");$("#fAmt").focus();return}
 const old=editId&&S.exp.get(editId);
 const o={id:editId||uid(),amt:Math.round(a*100)/100,cat:curCat,day:$("#fDay").value,place:$("#fPlace").value,note:$("#fNote").value.trim().slice(0,200),ts:old?old.ts:Date.now()};
 putExp(o);toast(editId?"বদল সেভ হয়েছে":"খরচ যোগ হয়েছে: "+money(o.amt));resetForm()};
$("#fCancel").onclick=resetForm;
$("#fDel").onclick=async()=>{if(editId&&await ask("এই খরচটা মুছে ফেলবেন?")){delExp(editId);resetForm();toast("মুছে ফেলা হয়েছে")}};
function editExp(id){const o=S.exp.get(id);if(!o)return;editId=id;const DM=DMap(),P=PM();$("#fAmt").value=o.amt;$("#fNote").value=o.note||"";$("#fDay").value=DM[o.day]?o.day:"pre";$("#fPlace").value=P[o.place]?o.place:"";pickCat(CM[o.cat]?o.cat:"other");
 $("#formTitle").textContent="খরচ বদলান";$("#fSave").textContent="বদল সেভ করুন";$("#fCancel").hidden=$("#fDel").hidden=false;$("#exForm").scrollIntoView({behavior:"smooth",block:"start"});$("#fAmt").focus({preventScroll:true})}
$("#exList").addEventListener("click",e=>{const r=e.target.closest("[data-e]");if(r)editExp(r.dataset.e)});
$("#sPeople").addEventListener("input",e=>{if(!T())return;const n=Math.max(1,parseInt(e.target.value)||1);if(n!==S.set.people){S.set={...S.set,people:n};putSet()}});
$("#sBudget").addEventListener("input",e=>{if(!T())return;const n=Math.max(0,parseFloat(e.target.value)||0);if(n!==S.set.budget){S.set={...S.set,budget:n};putSet()}});
function rows(map,labels){const max=Math.max(1,...map.values());const ent=labels.filter(([k])=>map.get(k)>0);
 return ent.length?ent.map(([k,v])=>`<div class="r"><span>${esc(v)}</span><div class="bar"><i style="width:${(map.get(k)/max*100).toFixed(1)}%"></i></div><b>${money(map.get(k))}</b></div>`).join(""):`<p class="empty">এখনও কোনো খরচ লেখা হয়নি</p>`}
function renderTick(tot,bd){const t=T();let parts=[];
 if(!t)parts=["TOUR App · AI দিয়ে টুরের প্ল্যান বানাতে “টুর” পাতায় যান"];
 else{const today=bd.get(todayId)||0,DM=DMap();
  if(DM[todayId])parts.push(`আজকের খরচ (${dLabel(todayId)}): <b>${money(today)}</b>`);
  parts.push(`মোট খরচ: <b>${money(tot)}</b>`);
  const ppl=Math.max(1,S.set.people||t.people||1);if(ppl>1)parts.push(`জনপ্রতি: <b>${money(tot/ppl)}</b>`);
  const b=S.set.budget||0;if(b>0)parts.push(tot>b?`বাজেটের চেয়ে বেশি: <b>${money(tot-b)}</b>`:`বাজেট বাকি: <b>${money(b-tot)}</b>`);
  dayOpts().forEach(([k,v])=>{if(bd.get(k))parts.push(`${esc(v)}: <b>${money(bd.get(k))}</b>`)});
  if(!tot)parts.push("এখনও কোনো খরচ লেখা হয়নি — “খরচ” পাতায় লিখুন")}
 const h=parts.join("  ✦  ");$("#tickA").innerHTML=h;$("#tickB").innerHTML=h;
 const len=$("#tickA").textContent.length;$("#tickRun").style.setProperty("--dur",Math.max(14,Math.round(len/5))+"s")}
function renderExp(){const DM=DMap(),P=PM(),DO=dayOpts();
 const list=[...S.exp.values()].filter(o=>o&&typeof o.amt==="number");const tot=list.reduce((s,o)=>s+o.amt,0);
 $("#exTotal").textContent=$("#stTotal").textContent=money(tot);
 const ppl=Math.max(1,S.set.people||(T()&&T().people)||1);
 $("#perHead").textContent=ppl>1?`${bn(ppl)} জন · জনপ্রতি ${money(tot/ppl)}`:"";
 if(document.activeElement!==$("#sPeople"))$("#sPeople").value=ppl;
 if(document.activeElement!==$("#sBudget"))$("#sBudget").value=S.set.budget||"";
 const b=S.set.budget||0;
 $("#budgetBox").innerHTML=b>0?`<div class="bar${tot>b?" over":""}"><i style="width:${Math.min(100,tot/b*100).toFixed(1)}%"></i></div><div class="note">${tot>b?`বাজেটের চেয়ে ${money(tot-b)} বেশি খরচ হয়েছে`:`বাজেট ${money(b)} · বাকি ${money(b-tot)}`}</div>`:"";
 const bc=new Map(),bd=new Map();list.forEach(o=>{const c=CM[o.cat]?o.cat:"other",d=DM[o.day]?o.day:"pre";bc.set(c,(bc.get(c)||0)+o.amt);bd.set(d,(bd.get(d)||0)+o.amt)});
 $("#byCat").innerHTML=rows(bc,CATS);$("#byDay").innerHTML=rows(bd,DO);renderTick(tot,bd);
 if(!list.length){$("#exList").innerHTML=`<p class="empty">${T()?"প্রথম খরচটা উপরের ঘরে লিখে ফেলুন — টিকিট দিয়েই শুরু করতে পারেন।":"আগে একটা টুর বেছে নিন।"}</p>`;return}
 const order=DO.map(([k])=>k);
 list.sort((x,y)=>(order.indexOf(DM[x.day]?x.day:"pre")-order.indexOf(DM[y.day]?y.day:"pre"))||(y.ts-x.ts));
 let html="",cur=null;
 for(const o of list){const d=DM[o.day]?o.day:"pre";if(d!==cur){cur=d;html+=`<div class="dayh"><span>${esc(DM[d])}</span><span>${money(bd.get(d))}</span></div>`}
  html+=`<button class="erow" data-e="${esc(o.id)}"><span><span class="n">${esc(o.note||CM[o.cat]||"খরচ")}</span><br><span class="m">${esc(CM[o.cat]||"অন্যান্য")}${P[o.place]?" · "+esc(str(P[o.place].name,80)):""}</span></span><b>${money(o.amt)}</b></button>`}
 $("#exList").innerHTML=html}
function summaryText(){const t=T();const DM=DMap(),list=[...S.exp.values()];const tot=list.reduce((s,o)=>s+(o.amt||0),0);
 const bc=new Map();list.forEach(o=>bc.set(o.cat,(bc.get(o.cat)||0)+o.amt));const ppl=Math.max(1,S.set.people||t.people||1);
 let x=str(t.title,120)+(t.start?" ("+dLabel(t.start)+" – "+dLabel(t.end)+")":"")+"\nমোট খরচ: "+money(tot)+"\n";if(ppl>1)x+="জনপ্রতি ("+bn(ppl)+" জন): "+money(tot/ppl)+"\n";
 x+="\n"+CATS.filter(([k])=>bc.get(k)).map(([k,v])=>v+": "+money(bc.get(k))).join("\n")+"\n\n";
 dayOpts().forEach(([k,v])=>{const l=list.filter(o=>(DM[o.day]?o.day:"pre")===k);if(l.length)x+=v+"\n"+l.map(o=>"  • "+(o.note||CM[o.cat]||"")+" — "+money(o.amt)).join("\n")+"\n"});
 return x}
$("#copySum").onclick=async()=>{if(!T())return;const x=summaryText();
 if(navigator.share){try{await navigator.share({title:"টুরের খরচ",text:x});return}catch(e){if(e&&e.name==="AbortError")return}}
 try{await navigator.clipboard.writeText(x);toast("পুরো হিসাব কপি হয়েছে — WhatsApp-এ পেস্ট করতে পারেন")}catch(e){toast("কপি করা গেল না")}};

/* ===== ছবি ===== */
let phFilter="all",lbList=[],lbIdx=0;
const phList=()=>[...S.photos.values()].filter(x=>x&&x.blob).sort((a,b)=>a.ts-b.ts);
const src=x=>{let u=urls.get(x.id);if(!u){u=URL.createObjectURL(x.blob);urls.set(x.id,u)}return u};
const plName=id=>{const p=PM()[id];return p?str(p.name,80):"অন্যান্য / পথে"};
function renderPics(){const all=phList();document.querySelectorAll("[data-pic]").forEach(el=>{const f=all.filter(x=>x.place===el.dataset.pic).pop();const p=PM()[el.dataset.pic];
 el.innerHTML=f?`<img src="${src(f)}" alt="">`:esc(first(p&&p.name))})}
function renderPhotos(){const all=phList(),P=PM();$("#stPhotos").textContent=bn(all.length);
 const ids=["all",...places().map(p=>p.id).filter(id=>all.some(x=>x.place===id)),...(all.some(x=>!P[x.place])?["other"]:[])];
 if(!ids.includes(phFilter))phFilter="all";
 $("#phFilter").innerHTML=all.length?ids.map(id=>`<button type="button" data-f="${esc(id)}" aria-pressed="${id===phFilter}">${id==="all"?"সব ছবি ("+bn(all.length)+")":esc(plName(id))}</button>`).join(""):"";
 const show=all.filter(x=>phFilter==="all"||(phFilter==="other"?!P[x.place]:x.place===phFilter));
 $("#phGrid").innerHTML=show.length?show.map(x=>`<button data-ph="${esc(x.id)}" data-ctx="grid" aria-label="${esc(plName(x.place))}"><img loading="lazy" src="${src(x)}" alt=""></button>`).join(""):`<p class="empty" style="grid-column:1/-1">${!T()?"আগে একটা টুর বেছে নিন।":all.length?"এই জায়গার কোনো ছবি নেই":"এখনও কোনো ছবি নেই। উপরের বোতাম থেকে, বা কোনো দর্শনীয় স্থানের পাতা থেকে ছবি যোগ করুন।"}</p>`;
 renderPics();renderSheetPhotos()}
function renderSheetPhotos(){const g=$("#shGrid");if(!g||!openPid)return;const l=phList().filter(x=>x.place===openPid);
 g.innerHTML=l.length?l.map(x=>`<button data-ph="${esc(x.id)}" data-ctx="place"><img loading="lazy" src="${src(x)}" alt=""></button>`).join(""):`<p class="note" style="grid-column:1/-1">এখনও এখানকার কোনো ছবি নেই।</p>`}
$("#phFilter").addEventListener("click",e=>{const b=e.target.closest("[data-f]");if(b){phFilter=b.dataset.f;renderPhotos()}});
async function shrink(f){try{const bm=await createImageBitmap(f);const k=Math.min(1,1600/Math.max(bm.width,bm.height));const c=document.createElement("canvas");
 c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);c.getContext("2d").drawImage(bm,0,0,c.width,c.height);
 return await new Promise(r=>c.toBlob(b=>r(b||f),"image/jpeg",.82))}catch(e){return f}}
$("#phFile").addEventListener("click",e=>{if(!T()){e.preventDefault();toast("আগে একটা টুর বেছে নিন")}});
$("#phFile").addEventListener("change",async e=>{const files=[...e.target.files];e.target.value="";if(!files.length||!T())return;
 const tid=S.tid,place=$("#phPlace").value,day=DMap()[todayId]?todayId:"";let ok=0;
 for(let i=0;i<files.length;i++){$("#phMsg").textContent=`ছবি সেভ হচ্ছে… ${bn(i+1)}/${bn(files.length)}`;
  try{const blob=await shrink(files[i]);const id=uid();const o={id,blob,place,day,ts:Date.now()+i};
   await store.put("photo:"+tid+":"+id,o);if(S.tid===tid)S.photos.set(id,o);ok++;renderPhotos()}
  catch(err){toast(err&&err.name==="QuotaExceededError"?"ফোনে জায়গা কম — ছবি সেভ হয়নি":"একটা ছবি সেভ হয়নি")}}
 $("#phMsg").textContent=ok?`${bn(ok)}টি ছবি সেভ হয়েছে।`:"ছবি সেভ হয়নি, আবার চেষ্টা করুন।";if(ok){toast(`${bn(ok)}টি ছবি যোগ হয়েছে`);askPersist()}});
function openLb(id,ctx){const all=phList(),P=PM();lbList=ctx==="place"&&openPid?all.filter(x=>x.place===openPid):all.filter(x=>phFilter==="all"||(phFilter==="other"?!P[x.place]:x.place===phFilter));
 lbIdx=Math.max(0,lbList.findIndex(x=>x.id===id));$("#lb").classList.add("on");showLb();$("#lbClose").focus()}
function showLb(){const x=lbList[lbIdx];if(!x){closeLb();return}$("#lbImg").src=src(x);const DM=DMap();$("#lbCap").textContent=plName(x.place)+(DM[x.day]?" · "+DM[x.day]:"")+`  (${bn(lbIdx+1)}/${bn(lbList.length)})`}
function stepLb(d){if(!lbList.length)return;lbIdx=(lbIdx+d+lbList.length)%lbList.length;showLb()}
function closeLb(){$("#lb").classList.remove("on");$("#lbImg").removeAttribute("src")}
$("#lbPrev").onclick=()=>stepLb(-1);$("#lbNext").onclick=()=>stepLb(1);$("#lbClose").onclick=closeLb;
$("#lbDel").onclick=async()=>{const x=lbList[lbIdx];if(!x)return;$("#lb").style.zIndex=30;const y=await ask("এই ছবিটা মুছে ফেলবেন? আর ফেরত আনা যাবে না।");$("#lb").style.zIndex="";if(!y)return;
 try{await store.del(K("photo",x.id));S.photos.delete(x.id);const u=urls.get(x.id);if(u){URL.revokeObjectURL(u);urls.delete(x.id)}
  lbList.splice(lbIdx,1);if(lbIdx>=lbList.length)lbIdx=0;renderPhotos();lbList.length?showLb():closeLb();toast("ছবি মুছে ফেলা হয়েছে")}catch(e){toast("মোছা যায়নি")}};

/* ===== টিকিট ও কাগজপত্র ===== */
const KINDS=[["train","ট্রেন"],["flight","ফ্লাইট"],["bus","বাস / গাড়ি"],["hotel","হোটেল"],["pass","পূজা / দর্শন পাস"],["id","পরিচয়পত্র"],["other","অন্যান্য"]];
const KM=Object.fromEntries(KINDS);
let dEdit=null,dKind="train",dFile=null;const durls=new Map();
const dsrc=d=>{let u=durls.get(d.id);if(!u&&d.blob){u=URL.createObjectURL(d.blob);durls.set(d.id,u)}return u};
const isImg=d=>d.blob&&/^image\//.test(d.ftype||d.blob.type||"");
function pickKind(k){dKind=k;document.querySelectorAll("[data-kind]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.kind===k))}
function fillDocForm(){$("#dKinds").innerHTML=KINDS.map(([k,v])=>`<button type="button" data-kind="${k}" aria-pressed="${k===dKind}">${v}</button>`).join("");
 const keep=$("#dDay").value;$("#dDay").innerHTML=`<option value="">— নির্দিষ্ট দিন নয় —</option>`+days().map(d=>`<option value="${esc(d.id)}">${esc(dLabel(d.id))}</option>`).join("");if(dEdit)$("#dDay").value=keep}
$("#dKinds").addEventListener("click",e=>{const b=e.target.closest("[data-kind]");if(b)pickKind(b.dataset.kind)});
function resetDoc(){dEdit=null;dFile=null;["#dName","#dPnr","#dNote"].forEach(x=>$(x).value="");$("#dDay").value="";pickKind("train");
 $("#dFname").textContent="কোনো ফাইল বাছা হয়নি (ফাইল ছাড়াও শুধু PNR লিখে রাখতে পারেন)";$("#dTitle").textContent="নতুন টিকিট / কাগজ যোগ করুন";$("#dCancel").hidden=$("#dDel").hidden=true}
$("#dFile").addEventListener("click",e=>{if(!T()){e.preventDefault();toast("আগে একটা টুর বেছে নিন")}});
$("#dFile").addEventListener("change",e=>{const f=e.target.files[0];e.target.value="";if(!f)return;if(f.size>25*1024*1024){toast("ফাইলটা খুব বড় (২৫ MB-এর বেশি)");return}
 dFile=f;$("#dFname").textContent="বাছা হয়েছে: "+f.name;if(!$("#dName").value.trim())$("#dName").value=f.name.replace(/\.[a-z0-9]+$/i,"").slice(0,80)});
$("#dSave").onclick=async()=>{if(!T()){toast("আগে একটা টুর বেছে নিন");return}
 const name=$("#dName").value.trim(),pnr=$("#dPnr").value.trim();if(!name&&!pnr&&!dFile){toast("নাম, PNR বা ফাইল — অন্তত একটা দিন");return}
 const old=dEdit&&S.docs.get(dEdit);const o={id:dEdit||uid(),kind:dKind,title:(name||KM[dKind]).slice(0,120),day:$("#dDay").value,pnr:pnr.slice(0,60),note:$("#dNote").value.trim().slice(0,240),ts:old?old.ts:Date.now(),blob:old?old.blob:null,ftype:old?old.ftype:"",fname:old?old.fname:""};
 $("#dSave").disabled=true;
 try{if(dFile){const img=/^image\//.test(dFile.type);o.blob=img?await shrinkDoc(dFile):dFile;o.ftype=img?(o.blob.type||"image/jpeg"):(dFile.type||"application/pdf");o.fname=dFile.name.slice(0,120);const u=durls.get(o.id);if(u){URL.revokeObjectURL(u);durls.delete(o.id)}}
  await store.put(K("doc",o.id),o);S.docs.set(o.id,o);toast(dEdit?"বদল সেভ হয়েছে":"সেভ হয়েছে");resetDoc();renderDocs();renderProgram();askPersist()}
 catch(e){toast(e&&e.name==="QuotaExceededError"?"ফোনে জায়গা কম — সেভ হয়নি":"সেভ হয়নি, আবার চেষ্টা করুন")}finally{$("#dSave").disabled=false}};
async function shrinkDoc(f){try{const bm=await createImageBitmap(f);const k=Math.min(1,2400/Math.max(bm.width,bm.height));if(k===1&&f.size<1.5e6)return f;const c=document.createElement("canvas");
 c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);c.getContext("2d").drawImage(bm,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(b=>r(b||f),"image/jpeg",.9))}catch(e){return f}}
$("#dCancel").onclick=resetDoc;
$("#dDel").onclick=async()=>{if(!dEdit||!await ask("এই টিকিট / কাগজটা মুছে ফেলবেন?"))return;await store.del(K("doc",dEdit));S.docs.delete(dEdit);resetDoc();renderDocs();renderProgram();toast("মুছে ফেলা হয়েছে")};
function editDoc(id){const d=S.docs.get(id);if(!d)return;dEdit=id;dFile=null;pickKind(KM[d.kind]?d.kind:"other");$("#dName").value=d.title||"";$("#dPnr").value=d.pnr||"";$("#dNote").value=d.note||"";
 fillDocForm();$("#dDay").value=d.day||"";$("#dFname").textContent=d.blob?"আগের ফাইল আছে"+(d.fname?": "+d.fname:"")+" — বদলাতে চাইলে নতুন ফাইল বাছুন":"কোনো ফাইল নেই";
 $("#dTitle").textContent="টিকিট / কাগজ বদলান";$("#dCancel").hidden=$("#dDel").hidden=false;$("#dForm").scrollIntoView({behavior:"smooth",block:"start"})}
function renderDocs(){const t=T();if(!t){$("#docList").innerHTML=`<p class="empty">আগে একটা টুর বেছে নিন। <a href="#tours">টুর তালিকা</a></p>`;return}
 const order=d=>d.day||"9999";const list=[...S.docs.values()].sort((a,b)=>order(a).localeCompare(order(b))||a.ts-b.ts);
 $("#docList").innerHTML=list.length?list.map(d=>`<div class="dcard${d.day===todayId?" today":""}" id="doc-${esc(d.id)}">
  <div><div class="k">${esc(KM[d.kind]||"অন্যান্য")}${d.day?" · "+esc(dLabel(d.day)):""}${d.day===todayId?'<span class="tag">আজ</span>':""}</div>
  <div class="n">${esc(d.title)}</div>${d.note?`<div class="m">${esc(d.note)}</div>`:""}
  ${d.pnr?`<div class="pnr">${esc(d.pnr)}<button type="button" data-copy="${esc(d.pnr)}">কপি</button></div>`:""}</div>
  ${d.blob?`<button class="dthumb" data-dopen="${esc(d.id)}" aria-label="টিকিট খুলুন">${isImg(d)?`<img src="${dsrc(d)}" alt="">`:"PDF<br>খুলুন"}</button>`:"<span></span>"}
  <div class="dacts">${d.blob?`<button class="btn small" data-dopen="${esc(d.id)}" type="button">${isImg(d)?"টিকিট দেখুন":"PDF খুলুন"}</button>`:""}<button class="btn ghost small" data-dedit="${esc(d.id)}" type="button">বদলান</button></div></div>`).join(""):`<p class="empty">এখনও কোনো টিকিট রাখা হয়নি। নিচের ঘর থেকে যোগ করুন।</p>`}
$("#docList").addEventListener("click",async e=>{const c=e.target.closest("[data-copy]");if(c){try{await navigator.clipboard.writeText(c.dataset.copy);toast("PNR কপি হয়েছে")}catch(err){toast("কপি করা গেল না")}return}
 const o=e.target.closest("[data-dopen]");if(o){openDoc(o.dataset.dopen);return}const ed=e.target.closest("[data-dedit]");if(ed)editDoc(ed.dataset.dedit)});
function openDoc(id){const d=S.docs.get(id);if(!d||!d.blob)return;
 if(isImg(d)){$("#dvImg").src=dsrc(d);$("#dvCap").textContent=d.title+(d.pnr?" · PNR "+d.pnr:"");$("#dv").classList.remove("zoom");$("#dvZoom").textContent="বড় করুন";$("#dv").classList.add("on");$("#dvClose").focus();return}
 const a=document.createElement("a");a.href=dsrc(d);a.target="_blank";a.rel="noopener";a.download=d.fname||((d.title||"ticket")+".pdf");document.body.append(a);a.click();a.remove()}
$("#dvClose").onclick=()=>{$("#dv").classList.remove("on");$("#dvImg").removeAttribute("src")};
$("#dvZoom").onclick=()=>{const z=$("#dv").classList.toggle("zoom");$("#dvZoom").textContent=z?"ছোট করুন":"বড় করুন"};

/* ===== টুর বদলানো ===== */
function renderTour(){renderHead();renderTours();renderProgram();renderPlaces();fillSelects();fillDocForm();renderDocs();renderExp();renderPhotos();renderMarks();renderAISettings()}
async function selectTour(tid){if(!S.tours.has(tid))return;
 S.tid=tid;try{localStorage.setItem(LK,tid)}catch(e){}
 await loadTourData(tid);editId=null;phFilter="all";resetForm();resetDoc();renderTour()}
async function loadTourData(tid){
 urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();durls.forEach(u=>URL.revokeObjectURL(u));durls.clear();
 const [ex,ph,mk,stv,dc,st]=await Promise.all(["exp","photo","mark","story","doc"].map(k=>store.prefix(k+":"+tid+":")).concat([store.prefix("set:"+tid)]));
 const id=r=>r.k.slice(r.k.lastIndexOf(":")+1);
 S.exp=new Map(ex.map(r=>[r.v.id,r.v]));S.photos=new Map(ph.map(r=>[r.v.id,r.v]));S.marks=new Set(mk.map(id));
 S.stories=new Map(stv.map(r=>[id(r),r.v]));S.docs=new Map(dc.map(r=>[r.v.id,r.v]));const s=st.find(r=>r.k==="set:"+tid);S.set=s?{people:s.v.people||0,budget:s.v.budget||0}:{people:0,budget:0}}
async function deleteTour(tid){const t=S.tours.get(tid);if(!t)return;
 if(!await ask(`“${str(t.title,80)}” টুরটা মুছে ফেলবেন? এর প্ল্যান, খরচ আর ছবি সব মুছে যাবে।`))return;
 try{for(const k of ["exp","photo","mark","story","doc"])for(const r of await store.prefix(k+":"+tid+":"))await store.del(r.k);await store.del("set:"+tid);await store.del("tour:"+tid);
  S.tours.delete(tid);if(S.tid===tid){S.tid=null;S.exp=new Map();S.photos=new Map();S.marks=new Set();S.stories=new Map();S.docs=new Map();try{localStorage.removeItem(LK)}catch(e){}}
  renderTour();toast("টুর মুছে ফেলা হয়েছে")}catch(e){toast("মোছা যায়নি")}}

/* ===== ব্যাকআপ ===== */
const b2u=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
$("#bExp").onclick=async()=>{const all=[];for(const p of ["tour:","exp:","mark:","story:","set:"])all.push(...await store.prefix(p));
 for(const r of await store.prefix("doc:")){const v={...r.v};if(v.blob){try{v.blob=await b2u(v.blob)}catch(e){v.blob=null}}all.push({k:r.k,v})}
 const blob=new Blob([JSON.stringify({app:"tour-app",v:1,at:new Date().toISOString(),data:all})],{type:"application/json"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="tour-app-backup-"+todayId+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast("ব্যাকআপ ফাইল নামানো হয়েছে");try{localStorage.setItem("tourapp-lastbackup",String(Date.now()))}catch(e){}showSync()};
$("#bImp").addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;
 try{const j=JSON.parse(await f.text());if(!j||j.app!=="tour-app"||!Array.isArray(j.data))throw 0;
  if(!await ask(`ব্যাকআপ থেকে ${bn(j.data.filter(r=>String(r.k).startsWith("tour:")).length)}টি টুর ফেরত আনবেন? একই টুর থাকলে ব্যাকআপের তথ্য দিয়ে বদলে যাবে।`))return;
  for(const r of j.data){if(!r||typeof r.k!=="string")continue;
   if(/^(tour|exp|mark|story|set):/.test(r.k))await store.put(r.k,r.v);
   else if(/^doc:/.test(r.k)&&r.v){const v={...r.v};if(typeof v.blob==="string"&&v.blob.startsWith("data:")){try{v.blob=await (await fetch(v.blob)).blob()}catch(e){v.blob=null}}else v.blob=null;await store.put(r.k,v)}}
  await loadTours();toast("ব্যাকআপ থেকে ফেরত আনা হয়েছে")}catch(err){toast("এই ফাইলটা TOUR App-এর ব্যাকআপ নয়")}});

/* ===== সিঙ্কের সেটিং ===== */
const RULES_TXT=`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /families/{code}/{rest=**} {
      allow read, write: if code.size() >= 20;
    }
  }
}`;
function parseFb(txt){const o={};String(txt||"").replace(/(\w+)\s*:\s*["']([^"']+)["']/g,(m,k,v)=>{o[k]=v});return o.apiKey&&o.projectId?{apiKey:o.apiKey,authDomain:o.authDomain||o.projectId+".firebaseapp.com",projectId:o.projectId,storageBucket:o.storageBucket||"",messagingSenderId:o.messagingSenderId||"",appId:o.appId||""}:null}
const normCode=c=>String(c||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
const showCode=c=>c.replace(/(.{4})(?=.)/g,"$1-");
function newCode(){const A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",r=new Uint32Array(24);crypto.getRandomValues(r);return [...r].map(x=>A[x%A.length]).join("")}
const enc=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const dec=s=>JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/")))));
function renderSyncUI(){const on=SY.on();$("#syOff").hidden=on;$("#syOn").hidden=!on;
 $("#syState").innerHTML=on?(SY.err?'<span style="color:#c62828">সমস্যা</span>':'<span class="ok">✓ চালু</span>'):"(বন্ধ)";
 if(on){$("#syShow").textContent=showCode(SY.cfg.code);$("#syProj").textContent=SY.cfg.fb.projectId;
  $("#syStat").textContent=SY.err||(SY.pending?`${bn(SY.pending)}টি বদল পাঠানো বাকি (নেট এলে চলে যাবে)`:SY.ready?"সব আপডেট আছে"+(SY.last?" · শেষ সিঙ্ক "+new Date(SY.last).toLocaleTimeString("bn-IN",{hour:"numeric",minute:"2-digit"}):""):"অনলাইনের তথ্যের অপেক্ষা…")}
 showSync()}
async function enableSync(fb,code){SY.cfg={fb,code};try{localStorage.setItem(SK,JSON.stringify(SY.cfg))}catch(e){}
 for(const p of ["tour:","exp:","mark:","story:","set:","doc:","photo:"])for(const r of await store.prefix(p))await store.raw("out:"+r.k,{k:r.k,t:r.v._u||1});
 renderSyncUI();SY.start()}
$("#syNew").onclick=async()=>{const fb=parseFb($("#syCfg").value);if(!fb){toast("Firebase কনফিগ ঠিকমতো পেস্ট করুন (apiKey আর projectId থাকতে হবে)");$("#syCfg").focus();return}
 await enableSync(fb,newCode());toast("সিঙ্ক চালু হয়েছে। এবার অন্য ডিভাইসের জন্য লিংক কপি করুন।")};
$("#syJoin").onclick=async()=>{const fb=parseFb($("#syCfg").value),code=normCode($("#syCode").value);
 if(!fb){toast("একই Firebase কনফিগ এখানেও পেস্ট করুন");$("#syCfg").focus();return}if(code.length<20){toast("সিঙ্ক কোড পুরোটা লিখুন");$("#syCode").focus();return}
 await enableSync(fb,code);toast("যুক্ত হয়েছে — অনলাইনের তথ্য চলে আসছে")};
$("#syLink").onclick=async()=>{if(!SY.on())return;const o={fb:SY.cfg.fb,code:SY.cfg.code};if(hasAI()&&$("#syWithAI").checked)o.ai=AIC;
 const url=location.origin+location.pathname+"#join="+enc(o);
 if(navigator.share){try{await navigator.share({title:"TOUR App সিঙ্ক লিংক",text:"এই লিংক অন্য ডিভাইসে খুলুন:",url});return}catch(e){if(e&&e.name==="AbortError")return}}
 try{await navigator.clipboard.writeText(url);toast("লিংক কপি হয়েছে — অন্য ডিভাইসে পাঠিয়ে খুলুন")}catch(e){toast("কপি করা গেল না")}};
$("#syCopyRules").onclick=async()=>{try{await navigator.clipboard.writeText(RULES_TXT);toast("Rules কপি হয়েছে")}catch(e){toast("কপি করা গেল না")}};
$("#syStop").onclick=async()=>{if(!await ask("এই ডিভাইসে সিঙ্ক বন্ধ করবেন? এখানকার তথ্য থেকে যাবে, শুধু আর আপডেট হবে না।"))return;
 try{SY.unsub&&SY.unsub()}catch(e){}SY.cfg=null;SY.fdb=null;SY.ready=false;SY.remote.clear();try{localStorage.removeItem(SK)}catch(e){}
 for(const r of await store.prefix("out:"))await store.rawDel(r.k);renderSyncUI();toast("সিঙ্ক বন্ধ করা হয়েছে")};
async function checkJoin(){const h=location.hash;if(!h.startsWith("#join="))return;history.replaceState(null,"",location.pathname+location.search);
 let o;try{o=dec(h.slice(6))}catch(e){toast("সিঙ্ক লিংকটা ঠিক নেই");return}
 if(!o||!o.fb||normCode(o.code).length<20){toast("সিঙ্ক লিংকটা ঠিক নেই");return}
 if(SY.on()&&SY.cfg.code===normCode(o.code)){toast("এই ডিভাইস আগেই যুক্ত আছে");return}
 if(!await ask("এই ডিভাইসকে TOUR App সিঙ্কে যুক্ত করবেন? এরপর কম্পিউটার আর মোবাইলে একই তথ্য থাকবে।"))return;
 if(o.ai&&o.ai.key&&!hasAI()){AIC={prov:o.ai.prov||"gemini",key:o.ai.key,model:o.ai.model||""};try{localStorage.setItem(KK,JSON.stringify(AIC))}catch(e){}renderAISettings()}
 await enableSync(o.fb,normCode(o.code));toast("যুক্ত হয়েছে — অনলাইনের তথ্য চলে আসছে")}
$("#syCfgHelp").textContent=RULES_TXT;

/* ===== routing ===== */
const VIEWS=["tours","program","places","docs","expense","photos"];
function route(){let v=location.hash.slice(1);if(!VIEWS.includes(v))v=T()?"program":"tours";
 VIEWS.forEach(n=>$("#v-"+n).classList.toggle("on",n===v));
 document.querySelectorAll(".tabs a").forEach(a=>a.setAttribute("aria-current",a.dataset.v===v?"page":"false"));
 if($("#sheet").classList.contains("on"))closeSheet();window.scrollTo(0,0)}
window.addEventListener("hashchange",route);

function showSync(){let lb=0;try{lb=+localStorage.getItem("tourapp-lastbackup")||0}catch(e){}
 const has=S.tours.size>0,dd=lb?Math.floor((Date.now()-lb)/864e5):-1;
 let t=SY.on()?(SY.err?"সিঙ্ক: "+SY.err:SY.pending?`সিঙ্ক চালু · ${bn(SY.pending)}টি বদল পাঠানো বাকি`:SY.ready?"সিঙ্ক চালু ✓ — কম্পিউটার ও মোবাইলে একই তথ্য":"সিঙ্ক চালু · নেট এলে আপডেট হবে"):"সব তথ্য এই ফোনেই রাখা আছে";
 if(has&&!SY.on())t+=dd<0?" · এখনও ব্যাকআপ নেওয়া হয়নি — “টুর” পাতার নিচে “ব্যাকআপ নামান”":dd>=7?` · শেষ ব্যাকআপ ${bn(dd)} দিন আগে — নতুন ব্যাকআপ নিন`:dd===0?" · আজ ব্যাকআপ নেওয়া হয়েছে":` · শেষ ব্যাকআপ ${bn(dd)} দিন আগে`;
 if(!hasAI())t+=" · AI চালাতে AI সেটিং-এ key বসান";$("#sync").textContent=t}
let persisted=false;async function askPersist(){if(persisted)return;persisted=true;try{if(navigator.storage&&navigator.storage.persist)await navigator.storage.persist()}catch(e){}}

async function loadTours(){const ts=await store.prefix("tour:");S.tours=new Map(ts.map(r=>[r.k.slice(5),r.v]));
 let want=null;try{want=localStorage.getItem(LK)}catch(e){}
 if(!(want&&S.tours.has(want))){const l=[...S.tours.entries()];const on=l.find(([,t])=>t.start<=todayId&&t.end>=todayId)||l.filter(([,t])=>t.end>=todayId).sort((a,b)=>String(a[1].start).localeCompare(String(b[1].start)))[0]||l[0];want=on&&on[0]}
 if(want)await selectTour(want);else{S.tid=null;renderTour()}}
async function seedOnce(){try{if(localStorage.getItem("tourapp-seeded"))return}catch(e){}
 try{const r=await fetch("seed.json");if(!r.ok)return;const j=await r.json();const t=j.tour,tid=t.id;
  if(!(await store.prefix("tour:"+tid)).length){const {id,...rest}=t;await store.put("tour:"+tid,{...rest,ts:Date.now()},{u:1});await store.put("set:"+tid,{people:t.people||0,budget:0},{u:1});
   for(const [pid,s] of Object.entries(j.stories||{}))await store.put("story:"+tid+":"+pid,s,{u:1})}
  try{localStorage.setItem("tourapp-seeded","1")}catch(e){}}catch(e){}}

(async()=>{
 const d=new Date();d.setDate(d.getDate()+7);$("#nStart").value=ymd(d);d.setDate(d.getDate()+4);$("#nEnd").value=ymd(d);
 fillSelects();resetForm();fillDocForm();resetDoc();renderAISettings();
 try{await store.open()}catch(e){$("#sync").textContent="এই ব্রাউজারে তথ্য রাখা যাচ্ছে না। Chrome-এ খুলুন, আর Incognito ব্যবহার করবেন না।";renderTour();route();return}
 await seedOnce();await loadTours();await checkJoin();route();renderSyncUI();SY.start();
 showSync();askPersist();
 if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
})();

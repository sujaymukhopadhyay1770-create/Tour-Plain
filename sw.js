/* TOUR App — অফলাইনে চালানোর জন্য service worker */
const CACHE="tour-app-v2";
const SHELL=["./","index.html","app.js","seed.json","manifest.json","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.startsWith("tour-app")).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET")return;
  const u=new URL(r.url);
  // AI-এর অনুরোধ কখনও cache হবে না
  if(u.hostname.endsWith("googleapis.com")&&u.hostname.startsWith("generativelanguage")||u.hostname==="api.anthropic.com")return;
  // বাংলা ফন্ট: একবার নামলে অফলাইনেও থাকবে
  if(u.hostname==="fonts.googleapis.com"||u.hostname==="fonts.gstatic.com"||(u.hostname==="www.gstatic.com"&&u.pathname.startsWith("/firebasejs/"))){
    e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(r);if(hit)return hit;try{const res=await fetch(r);c.put(r,res.clone());return res}catch(err){return hit||Response.error()}}));return}
  if(u.origin!==location.origin)return;
  // নিজের ফাইল: আগে নেট থেকে নতুনটা চেষ্টা, না পেলে cache থেকে (অফলাইন)
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(h=>h||(r.mode==="navigate"?caches.match("index.html"):Response.error()))));
});

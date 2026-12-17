const C='pdiguru-6778d754';const PRE=["/pdi-checklist-for-cars-in-india/","/car-manufacturing-date-check/","/ev-pdi-checklist/","/two-wheeler-pdi-checklist/","/ev-bike-pdi-checklist/","/pdi-report/","/assets/css/site.css?v=6778d754","/assets/js/site.js?v=6778d754","/favicon.svg?v=ad6a93b4"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(PRE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
e.respondWith(fetch(r).then(res=>{if(res.ok&&r.mode==='navigate'){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match(PRE[0]))))});

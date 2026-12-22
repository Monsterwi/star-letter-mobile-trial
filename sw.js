const scope=new URL(self.registration.scope);
const retired=p=>p.startsWith(scope.pathname+'engine/')||p.startsWith(scope.pathname+'light-v2/');
const samples=new Set(['star.mp4','letter.mp4','phone.png','frames.jpg','sync.jpg'].map(n=>scope.pathname+'example/'+n));
const sample=p=>samples.has(p);
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const current='star-letter:'+scope.pathname+'post-v3/';
  for(const name of await caches.keys()){
    if(name===current)continue;
    if(name.startsWith('star-letter:'+scope.pathname)){await caches.delete(name);continue}
    const store=await caches.open(name);
    for(const req of await store.keys()){
      const u=new URL(req.url);
      if(u.origin===scope.origin && (retired(u.pathname)||sample(u.pathname)||u.pathname===scope.pathname||u.pathname===scope.pathname+'index.html'))await store.delete(req);
    }
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==scope.origin||e.request.method!=='GET')return;
  if(u.pathname===scope.pathname+'engine/show.mjs'){
    e.respondWith(new Response("location.replace(new URL('./?edition=3.2',document.baseURI));",{headers:{'Content-Type':'text/javascript','Cache-Control':'no-store'}}));
  }else if(retired(u.pathname)){
    e.respondWith(new Response(null,{status:410,headers:{'Cache-Control':'no-store'}}));
  }else if(sample(u.pathname) && !u.search){
    u.search='?edition=3.2';e.respondWith(Response.redirect(u.href,307));
  }else if(e.request.mode==='navigate' && [scope.pathname,scope.pathname+'index.html'].includes(u.pathname)){
    e.respondWith(fetch(e.request,{cache:'no-cache'}));
  }
});

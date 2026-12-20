// Visitas Mass: funciona sin internet y recibe fotos con "Compartir" (por ejemplo desde WhatsApp).
const VERSION='visitas-mass-v1';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-512.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

function openDB(){
  return new Promise((res,rej)=>{
    const r=indexedDB.open('massVisita',3);
    r.onupgradeneeded=()=>{const d=r.result;['draft','img','inbox'].forEach(n=>{if(!d.objectStoreNames.contains(n))d.createObjectStore(n)})};
    r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>d.close();res(d)};
    r.onerror=()=>rej(r.error);
  });
}
async function receiveShare(request){
  const back=q=>Response.redirect(new URL('./?compartido='+q,self.registration.scope).href,303);
  try{
    const fd=await request.formData();
    const files=fd.getAll('fotos').filter(f=>f&&typeof f!=='string'&&f.size&&(!f.type||f.type.startsWith('image/')));
    if(!files.length)return back('0');
    const d=await openDB();
    const t=d.transaction('inbox','readwrite');const st=t.objectStore('inbox');const now=Date.now();
    files.forEach((f,i)=>st.put({blob:f,name:f.name||'',time:now+i},'w'+now.toString(36)+'_'+i+'_'+Math.random().toString(36).slice(2,6)));
    await new Promise((res,rej)=>{t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)});
    d.close();
    return back(String(files.length));
  }catch(err){return back('error')}
}

self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method==='POST'&&url.pathname.endsWith('/share')){e.respondWith(receiveShare(req));return}
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    // primero internet (para recibir actualizaciones); sin señal, la copia guardada
    e.respondWith(fetch(req).then(r=>{if(r.ok){const c=r.clone();caches.open(VERSION).then(x=>x.put('./index.html',c))}return r})
      .catch(()=>caches.match('./index.html').then(r=>r||caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(r=>r||fetch(req)));
});

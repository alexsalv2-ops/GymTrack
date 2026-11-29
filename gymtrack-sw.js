'use strict';
const root=self.registration.scope,app=new URL('beta.html',root).href,inbox='gymtrack-private-inbox-v1',shell='gymtrack-shell-v0219',share=new URL('receive-report',root).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(shell);await c.addAll([app,new URL('gymtrack.webmanifest',root).href,new URL('gymtrack-192.svg',root).href,new URL('gymtrack-512.svg',root).href]);await self.skipWaiting()})()));
async function cleanInbox(){const c=await caches.open(inbox);for(const k of await c.keys()){let r=await c.match(k);if(!r||Date.now()-Number(r.headers.get('X-GymTrack-Time'))>900000)await c.delete(k)}}
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('gymtrack-shell-')&&k!==shell)await caches.delete(k);await cleanInbox();await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
 if(r.method==='POST'&&u.href===share){e.respondWith((async()=>{try{let length=Number(r.headers.get('Content-Length')||0);if(length>13*1024*1024)throw Error('File troppo grande');let form=await r.formData(),files=form.getAll('report');if(files.length!==1)throw Error('Condividi una sola immagine');
 let f=files[0];if(!(f instanceof Blob)||f.size<1||f.size>12*1024*1024||!/^image\/(jpeg|png|webp)$/.test(f.type))throw Error('Formato non supportato');
 await cleanInbox();let id=crypto.randomUUID(),c=await caches.open(inbox);await c.put(new URL('__share-inbox/'+id,root).href,new Response(f,{headers:{'Content-Type':f.type,'X-GymTrack-Time':String(Date.now()),'Cache-Control':'no-store'}}));return Response.redirect(app+'?shared='+id,303)
 }catch{return Response.redirect(app+'?shareError=1',303)}})());return}
 if(r.method==='GET'&&r.mode==='navigate'&&u.origin===new URL(root).origin&&u.pathname===new URL(app).pathname){e.respondWith((async()=>{try{let response=await fetch(r,{cache:'no-store'});if(response.ok){let c=await caches.open(shell);await c.put(app,response.clone());return response}throw Error('Network')}catch{return await caches.match(app)||new Response('Apri GymTrack online per il primo utilizzo.',{status:503})}})())}
});
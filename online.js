/* Connects the site to its database on Cloudflare. app.js asks for /api/..., and this sends it there.
   Passwords never leave the browser as typed: they are stretched here first (PBKDF2, 600,000 rounds). */
{
const API='https://device-tracker.mazharulpallab1998.workers.dev';
const TOKEN='device-tracker-login',MINE='device-tracker-mine';
/* nobody may show this site inside another page */
if(window.top!==window.self){document.documentElement.style.display='none';throw Error('framed')}
const $=i=>document.getElementById(i),real=window.fetch.bind(window);
const get=k=>{try{return localStorage.getItem(k)}catch{return null}},put=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
let token=get(TOKEN);put('device-tracker-admin',null);
if(location.hash)history.replaceState(null,'',location.pathname);
const stretch=async p=>{const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(String(p).normalize('NFKC')),'PBKDF2',false,['deriveBits']);
 return[...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode('device-tracker-v1'),iterations:600000},k,256))].map(x=>x.toString(16).padStart(2,'0')).join('')};
const weak=p=>{p=String(p);const l=p.toLowerCase();
 if(p.length<8)return'Use at least 8 characters.';
 if(/^\d+$/.test(p)||new Set(l).size<5||/^(password|admin|qwerty|welcome|abcd|iloveyou|bangladesh|device)[\W\d_]*$/.test(l))return'That password is too easy to guess. Use letters and numbers together.'};
const say=(status,o)=>new Response(JSON.stringify(o),{status,headers:{'Content-Type':'application/json'}});
const send=(method,path,body)=>real(API+path,{method,cache:'no-store',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});
/* the login check and the list come together, so the page opens with one request instead of two */
let first=null,early=null;const start=()=>send('GET','/api/start').then(async r=>[r.status,await r.json()]);
early=start();early.catch(()=>{});
window.fetch=async(url,o={})=>{
 url=String(url);if(!url.startsWith('/api/'))return real(url,o);
 const path=url.slice(5).split('?')[0],method=o.method||'GET',b=o.body?JSON.parse(o.body):undefined;
 if(b&&path==='login'){b.key=await stretch(b.password);delete b.password}
 if(b&&path==='password'){const w=weak(b.new);if(w)return say(400,{code:'password',message:w});b.old=await stretch(b.old);b.new=await stretch(b.new)}
 if(b&&path.startsWith('users')&&b.password!==undefined){const w=weak(b.password);if(w)return say(400,{code:'password',message:w});b.key=await stretch(b.password);delete b.password}
 if(path==='me'){
  const p=early||start();early=null;const[st,j]=await p;if(st!==200)return say(st,j);
  first=j.devices||null;if(!j.me.user&&token){token=null;put(TOKEN,null)}offer(j.me.user);return say(200,j.me);
 }
 if(path==='devices'&&first&&url.endsWith('since=-1')){const j=first;first=null;return say(200,j)}
 first=null;
 const r=await send(method,url,b);
 if(path==='login'&&r.ok){token=(await r.json()).token;put(TOKEN,token);return say(200,{ok:true})}
 if(path==='logout'){token=null;put(TOKEN,null)}
 if(r.status===401&&token){token=null;put(TOKEN,null)}
 return r;
};
/* changes the admin made while the site could save only in one browser */
function offer(user){
 let mine;try{mine=JSON.parse(get(MINE))}catch{}
 const ids=Object.keys(mine||{});$('oldBar').hidden=!(ids.length&&user&&!user.must_change&&user.role!=='viewer');if($('oldBar').hidden)return;
 $('oldTxt').textContent=`${ids.length} change${ids.length===1?' was':'s were'} saved only in this browser before. Other people do not see ${ids.length===1?'it':'them'}.`;
 $('oldNo').onclick=()=>{put(MINE,null);$('oldBar').hidden=true};
 $('oldGo').onclick=async()=>{$('oldGo').disabled=true;const now={};let failed=0;
  try{for(const x of(await(await send('GET','/api/devices')).json()).items)now[x.doc.id]=x.v;
   for(const id of ids){const doc=mine[id]?.doc,r=await send(doc?'PUT':'DELETE','/api/devices/'+encodeURIComponent(id),{...(doc?{doc}:{}),base:now[id]||0});if(r.ok)delete mine[id];else failed++}
  }catch{failed=1}
  put(MINE,failed?JSON.stringify(mine):null);if(failed){$('oldGo').disabled=false;$('oldTxt').textContent='Some changes could not be saved for everyone. Add them again by hand.'}else location.reload()};
}
}

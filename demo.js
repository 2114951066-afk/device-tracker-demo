/* Preview without a server. The device list is encrypted (AES-256) in devices.locked.json and opens only with the password.
   Without a server, the admin login only decides which buttons a person sees. It protects no shared data, because every change stays in one browser.
   After that, the devices and any changes are kept only in this browser. */
{
const KEY='device-tracker-preview-4',OLD='device-tracker-preview-3';
const LOCATIONS=['DIP-CTL-Unit-1','DIP-CTL-Unit-2','DIP-CTL-Unit-3','DIP-CTL-Unit-4','DIP-CTL-Unit-5','DIP-CTL-Unit-6','CAL-Unit-1','CAL-Unit-2','CAL-Unit-3','CAL-Unit-4'];
const $=i=>document.getElementById(i),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
try{for(const k of['device-tracker-demo-1','device-tracker-preview-1','device-tracker-preview-1-admin'])localStorage.removeItem(k)}catch{}
let D=null,pass='';try{const s=JSON.parse(localStorage.getItem(KEY));if(s){D=s.devices;pass=s.admin}}catch{}
const AKEY=KEY+'-admin';let admin=false;try{admin=!!D&&localStorage.getItem(AKEY)==='1'}catch{}
const setAdmin=on=>{admin=on;try{on?localStorage.setItem(AKEY,'1'):localStorage.removeItem(AKEY)}catch{}};
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify({devices:D,admin:pass}));return true}catch{return false}};
const real=window.fetch.bind(window);
async function unlock(password){
 const r=await real('devices.locked.json',{cache:'no-cache'});if(!r.ok)throw Error('load');
 const f=await r.json(),raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un(f.salt),iterations:f.n},raw,{name:'AES-GCM',length:256},false,['decrypt']);
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un(f.iv)},k,un(f.data))}catch{throw Error('wrong')}
 return JSON.parse(new TextDecoder().decode(plain));
}
/* a viewing link carries the password after #open= . Browsers never send that part to the web host. */
const key=()=>(location.hash.match(/^#open=([a-z0-9-]+)$/i)||[])[1]||'';
addEventListener('hashchange',()=>location.reload()); /* the link was pasted into a tab that was already on this page */
const open=D?Promise.resolve():new Promise(done=>{
 const g=$('gate');
 const go=async p=>{const s=await unlock(p.trim().toLowerCase());D=s.devices;pass=s.admin;
   /* a newer list was published: keep the devices that were added in this browser */
   try{const mine=JSON.parse(localStorage.getItem(OLD))?.devices||{};for(const id in mine)D[id]??=mine[id]}catch{}if(keep())try{localStorage.removeItem(OLD);localStorage.removeItem(OLD+'-admin')}catch{}
   setAdmin(false);g.innerHTML='<p style="color:#fff">Loading…</p>';done()};
 const ask=()=>{g.innerHTML='<form><h1>Device tracker</h1><p class="soft">Company staff only. Type the viewing password you were given. If you are the admin, click Log in on the next page.</p><label>Viewing password<input type="password" id="pw" autocomplete="current-password" autocapitalize="none" required></label><p id="pwMsg" class="red" role="alert"></p><button class="main">Open</button></form>';
 $('pw').focus();
 g.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=g.querySelector('button'),m=$('pwMsg');b.disabled=true;m.textContent='';
  try{await go($('pw').value)}
  catch(x){m.textContent=x.message==='wrong'?'Wrong password.':'The list could not be loaded. Check the internet connection and try again.';b.disabled=false}};
 };
 key()?go(key()).catch(ask):ask();
});
const say=(status,o)=>new Response(JSON.stringify(o),{status,headers:{'Content-Type':'application/json'}});
window.fetch=async(url,o={})=>{
 if(!String(url).startsWith('/api/'))return real(url,o);
 await open;
 const path=String(url).slice(5).split('?')[0],m=path.match(/^devices\/(.+)$/),body=o.body?JSON.parse(o.body):{};
 if(path==='me'){
  $('demoText').innerHTML=admin?'<b>Admin preview.</b> What you add is saved only in this browser. Management does not see it.':'<b>Preview.</b> You can view, search and download. Only the admin can add or change devices.';
  $('demoReset').textContent=admin?(key()?'Undo my changes':'Undo my changes and lock'):'Lock';$('demoReset').hidden=!admin&&!!key();
  return say(200,{user:admin?{id:1,username:'admin',name:'Admin',role:'editor',active:1,must_change:0}:null,setup:false,company:'Preview',open:true});
 }
 if(path==='login'){
  if(String(body.username).toLowerCase()==='admin'&&String(body.password)===pass){setAdmin(true);return say(200,{ok:true})}
  return say(403,{code:'wrong',message:'Wrong username or password.'});
 }
 if(path==='logout'){setAdmin(false);return say(200,{ok:true})}
 if(m&&!admin)return say(401,{code:'login',message:'Log in as admin first.'});
 if(path==='devices')return say(200,{rev:1,guest:!admin,full:true,items:Object.values(D),gone:[],locations:LOCATIONS,company:'Preview'});
 if(m){
  const id=decodeURIComponent(m[1]),old=D[id];
  if(o.method==='DELETE')delete D[id];
  else{
   const d=body.doc,ids=[d.imei,d.imei2].filter(Boolean),twin=Object.values(D).find(x=>x.doc.id!==id&&ids.some(i=>i===x.doc.imei||i===x.doc.imei2));
   if(twin)return say(409,{code:'twice',message:`IMEI ${ids[0]} is already saved for ${twin.doc.name||'no name'}.`});
   D[id]={v:(old?.v||0)+1,doc:d};
  }
  if(!keep()){if(old)D[id]=old;else delete D[id];return say(500,{code:'full',message:'This browser could not save the change.'})}
  return say(200,D[id]||{ok:true});
 }
 return say(404,{code:'missing',message:'This part works only on the company server.'});
};
$('demoReset').onclick=()=>{try{for(const k of[KEY,AKEY,OLD,OLD+'-admin'])localStorage.removeItem(k)}catch{}location.reload()};
}

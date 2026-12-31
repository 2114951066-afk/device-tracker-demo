/* Preview without a server. The device list is encrypted (AES-256) in devices.locked.json and opens only with the password.
   After that, the devices and any changes are kept only in this browser. */
{
const KEY='device-tracker-preview-1';
const LOCATIONS=['DIP-CTL-Unit-1','DIP-CTL-Unit-2','DIP-CTL-Unit-3','DIP-CTL-Unit-4','DIP-CTL-Unit-5','DIP-CTL-Unit-6','CAL-Unit-1','CAL-Unit-2','CAL-Unit-3','CAL-Unit-4'];
const $=i=>document.getElementById(i),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
try{localStorage.removeItem('device-tracker-demo-1')}catch{}
let D=null;try{D=JSON.parse(localStorage.getItem(KEY))}catch{}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(D));return true}catch{return false}};
const real=window.fetch.bind(window);
async function unlock(password){
 const r=await real('devices.locked.json',{cache:'no-cache'});if(!r.ok)throw Error('load');
 const f=await r.json(),raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un(f.salt),iterations:f.n},raw,{name:'AES-GCM',length:256},false,['decrypt']);
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un(f.iv)},k,un(f.data))}catch{throw Error('wrong')}
 return JSON.parse(new TextDecoder().decode(plain));
}
const open=D?Promise.resolve():new Promise(done=>{
 const g=$('gate');g.innerHTML='<form><h1>Device tracker</h1><p class="soft">Company staff only. Type the password you were given.</p><label>Password<input type="password" id="pw" autocomplete="current-password" autocapitalize="none" required></label><p id="pwMsg" class="red" role="alert"></p><button class="main">Open</button></form>';
 $('pw').focus();
 g.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=g.querySelector('button'),m=$('pwMsg');b.disabled=true;m.textContent='';
  try{D=await unlock($('pw').value.trim().toLowerCase());keep();g.innerHTML='<p style="color:#fff">Loading…</p>';done()}
  catch(x){m.textContent=x.message==='wrong'?'Wrong password.':'The list could not be loaded. Check the internet connection and try again.';b.disabled=false}};
});
const say=(status,o)=>new Response(JSON.stringify(o),{status,headers:{'Content-Type':'application/json'}});
window.fetch=async(url,o={})=>{
 if(!String(url).startsWith('/api/'))return real(url,o);
 await open;
 const path=String(url).slice(5).split('?')[0],m=path.match(/^devices\/(.+)$/),body=o.body?JSON.parse(o.body):{};
 if(path==='me')return say(200,{user:{id:1,username:'preview',name:'Preview',role:'editor',active:1,must_change:0},setup:false,company:'Preview',open:false});
 if(path==='devices')return say(200,{rev:1,guest:false,full:true,items:Object.values(D),gone:[],locations:LOCATIONS,company:'Preview'});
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
$('demoReset').onclick=()=>{try{localStorage.removeItem(KEY)}catch{}location.reload()};
}

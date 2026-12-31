/* The site without a server. Everyone can view the list. The admin login shows the Add and Edit buttons.
   Without a server, what the admin changes is saved only in the admin's own browser. */
{
const OPEN='tzcw-85f2-984m-z9xe'; /* opens devices.locked.json for every visitor, so the list is public */
const MINE='device-tracker-mine',AKEY='device-tracker-admin';
const LOCATIONS=['DIP-CTL-Unit-1','DIP-CTL-Unit-2','DIP-CTL-Unit-3','DIP-CTL-Unit-4','DIP-CTL-Unit-5','DIP-CTL-Unit-6','CAL-Unit-1','CAL-Unit-2','CAL-Unit-3','CAL-Unit-4'];
const $=i=>document.getElementById(i),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const real=window.fetch.bind(window);
let base={},mine=read(MINE)||{},pass='',admin=read(AKEY)===1;
if(location.hash)history.replaceState(null,'',location.pathname);
const keep=()=>{try{localStorage.setItem(MINE,JSON.stringify(mine));return true}catch{return false}};
const setAdmin=on=>{admin=on;try{on?localStorage.setItem(AKEY,'1'):localStorage.removeItem(AKEY)}catch{}};
/* visitors see the published list. The admin also sees their own changes. null means deleted */
const list=()=>{const o={...base};if(admin)for(const id in mine)if(mine[id])o[id]=mine[id];else delete o[id];return o};
async function load(){
 const r=await real('devices.locked.json',{cache:'no-cache'});if(!r.ok)throw Error('load');
 const f=await r.json(),raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(OPEN),'PBKDF2',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un(f.salt),iterations:f.n},raw,{name:'AES-GCM',length:256},false,['decrypt']);
 const s=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un(f.iv)},k,un(f.data))));base=s.devices;pass=s.admin;
 /* devices added in this browser on an earlier version of the site */
 try{for(const k of Object.keys(localStorage))if(k.startsWith('device-tracker-preview-')||k==='device-tracker-demo-1'){const d=k.startsWith('device-tracker-preview-')&&read(k)?.devices;if(d)for(const id in d)if(!(id in base)&&!(id in mine))mine[id]=d[id];keep();localStorage.removeItem(k)}}catch{}
}
let ready=null;
const say=(status,o)=>new Response(JSON.stringify(o),{status,headers:{'Content-Type':'application/json'}});
window.fetch=async(url,o={})=>{
 if(!String(url).startsWith('/api/'))return real(url,o);
 try{await(ready??=load())}catch{ready=null;return say(500,{code:'load',message:'The list could not be loaded. Check the internet connection.'})}
 const path=String(url).slice(5).split('?')[0],m=path.match(/^devices\/(.+)$/),body=o.body?JSON.parse(o.body):{};
 if(path==='me'){
  $('demoBar').hidden=!admin;
  return say(200,{user:admin?{id:1,username:'admin',name:'Admin',role:'editor',active:1,must_change:0}:null,setup:false,company:'',open:true});
 }
 if(path==='login'){
  if(String(body.username).trim().toLowerCase()==='admin'&&String(body.password)===pass){setAdmin(true);return say(200,{ok:true})}
  return say(403,{code:'wrong',message:'Wrong username or password.'});
 }
 if(path==='logout'){setAdmin(false);return say(200,{ok:true})}
 if(m&&!admin)return say(401,{code:'login',message:'Log in as admin first.'});
 if(path==='devices')return say(200,{rev:1,guest:!admin,full:true,items:Object.values(list()),gone:[],locations:LOCATIONS,company:''});
 if(m){
  const id=decodeURIComponent(m[1]),L=list(),had=id in mine,was=mine[id];
  if(o.method==='DELETE'){if(id in base)mine[id]=null;else delete mine[id]}
  else{
   const d=body.doc,ids=[d.imei,d.imei2].filter(Boolean),twin=Object.values(L).find(x=>x.doc.id!==id&&ids.some(i=>i===x.doc.imei||i===x.doc.imei2));
   if(twin)return say(409,{code:'twice',message:`IMEI ${ids[0]} is already saved for ${twin.doc.name||'no name'}.`});
   mine[id]={v:(L[id]?.v||0)+1,doc:d};
  }
  if(!keep()){if(had)mine[id]=was;else delete mine[id];return say(500,{code:'full',message:'This browser could not save the change.'})}
  return say(200,mine[id]||{ok:true});
 }
 return say(404,{code:'missing',message:'This part works only on the company server.'});
};
$('demoReset').onclick=()=>{mine={};keep();location.reload()};
}

/* Device tracker: shared saving for the GitHub site. Same rules as server.py in the company version.
   The browser stretches passwords (PBKDF2, 600,000 rounds) before sending them; here they are salted and hashed again. */
const SITE='https://2114951066-afk.github.io',HOURS=12,DAYS=7,ROLES=['admin','editor','viewer'];
class Stop extends Error{constructor(s,code,m){super(m);this.s=s;this.code=code}}
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const rnd=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const same=(a,b)=>{let x=a.length^b.length;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i%b.length);return!x};
const hashPass=async(k,salt=rnd(16))=>salt+'$'+await sha(salt+k);
const rightPass=async(k,st)=>same(await hashPass(String(k),st.split('$')[0]),st);
const text=(v,n=200)=>String(v??'').replace(/[\x00-\x1f\x7f]+/g,' ').trim().slice(0,n);
const now=()=>new Date().toISOString().slice(0,19)+'Z';
const passKey=k=>{if(typeof k!=='string'||!/^[0-9a-f]{64}$/.test(k))throw new Stop(400,'password','The password could not be read.');return k};
const pub=u=>({id:u.id,username:u.username,name:u.name,role:u.role,active:u.active,must_change:u.must_change,last_login:u.last_login});
const STATES=['In use','In stock','Repair','Lost','Scrapped'];
const PLAIN={name:'Staff Name',staffId:'Staff ID',model:'Device Name',imei:'IMEI No',imei2:'Second IMEI',serial:'Serial no.',line:'Line No',unit:'Location',dept:'Department',condition:'Condition',issued:'Issue date',status:'Status'};

function clean(id,d){
 if(!d||typeof d!=='object'||Array.isArray(d))throw new Stop(400,'bad','The device could not be read.');
 const o={};for(const k in PLAIN)o[k]=text(d[k]);o.id=id;
 o.imei=o.imei.replace(/\D/g,'').slice(0,20);o.imei2=o.imei2.replace(/\D/g,'').slice(0,20);
 if(!STATES.includes(o.status))throw new Stop(400,'bad','Unknown status.');
 if(!o.imei&&!o.serial)throw new Stop(400,'bad','The device needs an IMEI or a serial number.');
 for(const k of['misItems','floorItems'])o[k]=Array.isArray(d[k])?d[k].slice(0,20).map(x=>text(x,60)):null;
 o.seenAt=text(d.seenAt,40);const s=d.sig;o.sig=null;
 if(s&&typeof s==='object'){
  if(typeof s.img!=='string'||s.img.length>150000||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.img))throw new Stop(400,'bad','The signature could not be read.');
  o.sig={name:text(s.name),staffId:text(s.staffId),officer:text(s.officer),img:s.img,at:text(s.at,40),items:Array.isArray(s.items)?s.items.slice(0,20).map(x=>text(x,60)):[]}}
 return o;
}
function differences(a,b){
 const out=[];for(const k in PLAIN)if((a[k]||'')!==(b[k]||''))out.push(`${PLAIN[k]}: ${a[k]||'blank'} → ${b[k]||'blank'}`);
 for(const[k,n]of[['misItems','Given Item'],['floorItems','Floor has']])if(JSON.stringify(a[k]||[])!==JSON.stringify(b[k]||[]))out.push(`${n}: ${(b[k]||[]).join(', ')||'nothing'}`);
 if(a.sig?.img!==b.sig?.img)out.push(b.sig?'New signature':'Signature moved to history');return out;
}
/* a copy of every device, kept in the same database. kind: day (keep 30), hand or restore (keep 20) */
const stamp=()=>new Date(Date.now()+6*36e5).toISOString().slice(0,19).replace('T','_').replace(/:/g,'');/* Dhaka time */
const copy=(db,kind)=>{const id=stamp()+(kind==='restore'?'_before-restore':'');return[
 db.prepare("INSERT OR IGNORE INTO backups SELECT ?,?,?,count(*),coalesce(sum(length(doc)),0),(SELECT value FROM settings WHERE key='locations') FROM devices WHERE deleted=0").bind(id,now(),kind),
 db.prepare('INSERT OR IGNORE INTO backup_rows SELECT ?,id,doc FROM devices WHERE deleted=0').bind(id),
 db.prepare("DELETE FROM backups WHERE kind='day' AND id NOT IN(SELECT id FROM backups WHERE kind='day' ORDER BY at DESC LIMIT 30)"),
 db.prepare("DELETE FROM backups WHERE kind<>'day' AND id NOT IN(SELECT id FROM backups WHERE kind<>'day' ORDER BY at DESC LIMIT 20)"),
 db.prepare('DELETE FROM backup_rows WHERE backup NOT IN(SELECT id FROM backups)')]};
/* reads at most n bytes, whatever the request says about its size */
async function read(req,n){
 if(+req.headers.get('Content-Length')>n)throw new Stop(413,'large','That is too large.');
 if(!req.body)return'';const rd=req.body.getReader(),d=new TextDecoder();let got=0,o='';
 for(;;){const{done,value}=await rd.read();if(done)return o+d.decode();got+=value.length;if(got>n){rd.cancel().catch(()=>{});throw new Stop(413,'large','That is too large.')}o+=d.decode(value,{stream:true})}
}
export default{async scheduled(e,env){
 const t=Math.floor(Date.now()/1000);
 await env.DB.batch([...copy(env.DB,'day'),env.DB.prepare('DELETE FROM fails WHERE at<?').bind(t-3600),env.DB.prepare('DELETE FROM sessions WHERE seen<? OR made<?').bind(t-HOURS*3600,t-DAYS*86400)]);
},async fetch(req,env){
 const db=env.DB,url=new URL(req.url),path=url.pathname,method=req.method,origin=req.headers.get('Origin');
 const H={'Access-Control-Allow-Origin':env.SITE||SITE,'Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Strict-Transport-Security':'max-age=31536000'};
 const say=(s,o)=>new Response(JSON.stringify(o),{status:s,headers:{...H,'Content-Type':'application/json; charset=utf-8'}});
 if(method==='OPTIONS')return new Response(null,{status:204,headers:{...H,'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'86400'}});
 const one=(q,...a)=>db.prepare(q).bind(...a).first(),run=(q,...a)=>db.prepare(q).bind(...a).run(),all=async(q,...a)=>(await db.prepare(q).bind(...a).all()).results;
 const setting=async k=>(await one('SELECT value FROM settings WHERE key=?',k)).value;
 const log=(who,what,t,device=null)=>run('INSERT INTO audit(at,who,what,device,text) VALUES(?,?,?,?,?)',now(),who,what,device,t.slice(0,4000));
 const BUMP="UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='rev'",REV="(SELECT CAST(value AS INTEGER) FROM settings WHERE key='rev')";
 try{
  let body={};
  if(method!=='GET'){
   if(origin!==(env.SITE||SITE))throw new Stop(403,'origin','This request did not come from the site.');
   const raw=await read(req,2e6);
   try{body=JSON.parse(raw||'{}')}catch{body=null}
   if(!body||typeof body!=='object'||Array.isArray(body))throw new Stop(400,'bad','The request could not be read.');
  }
  /* who is asking */
  const tok=(req.headers.get('Authorization')||'').match(/^Bearer ([0-9a-f]{64})$/)?.[1],key=tok&&await sha(tok),t=Math.floor(Date.now()/1000);
  const whoQ=db.prepare('SELECT u.*,s.seen,s.made FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND u.active=1 AND s.seen>=? AND s.made>=?').bind(key||'',t-HOURS*3600,t-DAYS*86400);
  /* the list and the login check go to the database together, in one trip */
  const start=path==='/api/start',list=start||path==='/api/devices';let u=null,S,rows,since=-1;
  if(method==='GET'&&(list||path==='/api/me')){
   if(!start&&/^\d{1,12}$/.test(url.searchParams.get('since')||''))since=+url.searchParams.get('since');
   const q=[whoQ,db.prepare('SELECT * FROM settings')];if(list)q.push(db.prepare('SELECT * FROM devices WHERE rev>?'+(since<0?' AND deleted=0':'')).bind(since));
   const r=await db.batch(q);u=r[0].results[0]||null;S=Object.fromEntries(r[1].results.map(x=>[x.key,x.value]));rows=r[2]?.results;
   if(list&&since>+S.rev){since=-1;rows=await all('SELECT * FROM devices WHERE deleted=0')}
  }else if(key)u=await whoQ.first();
  if(u&&t-u.seen>600)await run('UPDATE sessions SET seen=? WHERE token=?',t,key);
  const need=(...roles)=>{if(!u)throw new Stop(401,'login','Log in first.');if(u.must_change)throw new Stop(403,'must_change','Choose a new password first.');if(roles.length&&!roles.includes(u.role))throw new Stop(403,'role','Your login can only view. Ask an admin if you need to change devices.')};
  /* counts a try before it is checked, so many tries sent together cannot slip through */
  const tries=async(k,max)=>{const no=()=>{throw new Stop(429,'wait','Too many wrong tries. Wait 5 minutes and try again.')},f=await one('SELECT * FROM fails WHERE key=?',k);if(f&&t-f.at<=300&&f.n>=max)no();
   const n=(await one('INSERT INTO fails VALUES(?1,1,?2) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN ?2-at>300 THEN 1 ELSE n+1 END, at=CASE WHEN ?2-at>300 THEN ?2 ELSE at END RETURNING n',k,t)).n;if(n>max)no()};
  const addr=req.headers.get('CF-Connecting-IP')||'',ip=addr.includes(':')?addr.split(':').slice(0,4).join(':'):addr;

  const meOut=()=>({user:u?pub(u):null,setup:false,company:S.company,open:S.open_view==='1'});
  if(path==='/api/me'&&method==='GET')return say(200,meOut());
  if(path==='/api/login'&&method==='POST'){
   const un=text(body.username,40),k='login|'+un.toLowerCase()+'|'+ip;await tries('ip|'+ip,30);await tries(k,5);
   const x=await one('SELECT * FROM users WHERE username=?',un),ok=await rightPass(body.key,x?x.pass:'00$'+'0'.repeat(64));
   if(!x||!ok||!x.active){throw new Stop(403,'wrong','Wrong username or password.')}
   const token=rnd(32);
   await db.batch([db.prepare('DELETE FROM fails WHERE key=? OR at<?').bind(k,t-3600),db.prepare('UPDATE fails SET n=n-1 WHERE key=?').bind('ip|'+ip),db.prepare('DELETE FROM sessions WHERE seen<?').bind(t-HOURS*3600),db.prepare('INSERT INTO sessions(token,user,seen,made) VALUES(?,?,?,?)').bind(await sha(token),x.id,t,t),db.prepare('UPDATE users SET last_login=? WHERE id=?').bind(now(),x.id)]);
   await log(x.name,'Login','Logged in');return say(200,{ok:true,token});
  }
  if(path==='/api/logout'&&method==='POST'){if(key)await run('DELETE FROM sessions WHERE token=?',key);return say(200,{ok:true})}
  if(path==='/api/password'&&method==='POST'){
   if(!u)throw new Stop(401,'login','Log in first.');const k='pass|'+u.id+'|'+ip;await tries(k,5);
   if(!await rightPass(body.old,u.pass)){throw new Stop(403,'wrong','The present password is wrong.')}
   if(passKey(body.new)===body.old)throw new Stop(400,'password','Choose a different password from the present one.');
   await db.batch([db.prepare('UPDATE users SET pass=?,must_change=0 WHERE id=?').bind(await hashPass(body.new),u.id),db.prepare('DELETE FROM sessions WHERE user=? AND token<>?').bind(u.id,key),db.prepare('DELETE FROM fails WHERE key=?').bind(k)]);
   await log(u.name,'Users','Changed own password');return say(200,{ok:true});
  }
  if(list&&method==='GET'){
   const guest=!u&&S.open_view==='1';
   if(start&&!guest&&(!u||u.must_change))return say(200,{me:meOut()});
   if(!guest)need();
   const items=rows.filter(r=>!r.deleted).map(r=>({v:r.v,doc:JSON.parse(r.doc)}));
   /* visitors get the list only: no history, no earlier holders, no signatures */
   if(guest)for(const x of items){x.doc.past=[];x.doc.hist=[];if(x.doc.sig)x.doc.sig.img=''}
   const devices={rev:+S.rev,guest,full:since<0,items,gone:since<0?[]:rows.filter(r=>r.deleted).map(r=>r.id),locations:JSON.parse(S.locations),company:S.company};
   return say(200,start?{me:meOut(),devices}:devices);
  }
  let m=path.match(/^\/api\/devices\/([^/]+)$/);
  if(m&&(method==='PUT'||method==='DELETE')){
   need('admin','editor');let id='';try{id=decodeURIComponent(m[1])}catch{}if(!/^[\w~-]{1,150}$/.test(id))throw new Stop(400,'bad','The device could not be saved.');
   const row=await one('SELECT * FROM devices WHERE id=?',id),there=!!row&&!row.deleted,old=row?JSON.parse(row.doc):{};
   if(method==='DELETE'){
    if(!there)return say(200,{ok:true});if(row.v!==body.base)throw new Stop(409,'changed','Someone else changed this device just now. Open it again.');
    (old.hist??=[]).push({at:now(),by:u.name,text:'Deleted'});
    const r=await db.batch([db.prepare(BUMP),db.prepare(`UPDATE devices SET deleted=1,doc=?,v=v+1,rev=${REV} WHERE id=? AND v=?`).bind(JSON.stringify(old),id,row.v)]);
    if(!r[1].meta.changes)throw new Stop(409,'changed','Someone else changed this device just now. Open it again.');
    await log(u.name,'Deleted',`${old.name||old.status} (${old.staffId||'no ID'}), ${old.unit}`,old.imei||old.serial);return say(200,{ok:true});
   }
   if((there?row.v:0)!==body.base)throw new Stop(409,'changed','Someone else changed this device just now. Open it again and repeat your change.');
   const d=clean(id,body.doc);
   for(const i of[d.imei,d.imei2].filter(Boolean)){const x=await one("SELECT doc FROM devices WHERE deleted=0 AND id<>? AND (json_extract(doc,'$.imei')=? OR json_extract(doc,'$.imei2')=?)",id,i,i);
    if(x){const y=JSON.parse(x.doc);throw new Stop(409,'twice',`IMEI ${i} is already saved for ${y.name||'no name'} (${y.staffId||'no ID'}).`)}}
   if(d.serial&&await one("SELECT 1 AS x FROM devices WHERE deleted=0 AND id<>? AND lower(json_extract(doc,'$.serial'))=lower(?)",id,d.serial))throw new Stop(409,'twice',`Serial number ${d.serial} is already saved.`);
   /* history and old signatures are kept here. A browser can add to them, never rewrite them */
   const hist=old.hist||[],sent=body.doc.hist,ch=differences(there?old:{},d);
   let extra=Array.isArray(sent)?sent.slice(hist.length).filter(h=>h&&typeof h==='object').map(h=>text(h.text,1500)):[];
   if(!there){extra=extra.length?extra.slice(-1):['Added'];if(row)extra=['Put back after it was deleted']}else if(ch.length&&!extra.length)extra=['Change undone: '+ch.join('; ')];
   d.hist=[...hist,...extra.filter(Boolean).slice(0,5).map(x=>({at:now(),by:u.name,text:x}))];
   d.past=[...(old.past||[]),...(old.sig&&(!d.sig||d.sig.img!==old.sig.img)?[old.sig]:[])];
   if(d.sig){const known=[...d.past,...(old.sig?[old.sig]:[])].reverse().find(p=>p.img===d.sig.img);if(known)d.sig=known;else{d.sig.at=now();d.sig.by=u.name}}
   const doc=JSON.stringify(d);if(doc.length>1.5e6)throw new Stop(413,'large','This device has too many signatures saved.');
   const v=(row?.v||0)+1,r=await db.batch([db.prepare(BUMP),db.prepare(`INSERT INTO devices VALUES(?,?,?,${REV},0) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc,v=excluded.v,rev=excluded.rev,deleted=0 WHERE devices.v=?`).bind(id,doc,v,row?.v||0)]);
   if(!r[1].meta.changes)throw new Stop(409,'changed','Someone else changed this device just now. Open it again and repeat your change.');
   if(ch.length||!there)await log(u.name,there?'Changed':'Added',`${d.name||d.status} (${d.staffId||'no ID'}). `+(there?ch.join('; '):[d.model,d.unit,d.line,...(d.misItems||d.floorItems||[])].filter(Boolean).join(', ')),d.imei||d.serial);
   return say(200,{doc:d,v});
  }

  /* everything below is for admins */
  need('admin');
  if(path==='/api/audit'&&method==='GET'){
   const f='%'+(url.searchParams.get('q')||'').slice(0,40).replace(/[%_\\]/g,'\\$&')+'%',b=/^\d{1,12}$/.test(url.searchParams.get('before')||'')?+url.searchParams.get('before'):1e15;
   return say(200,{rows:await all("SELECT * FROM audit WHERE id<?1 AND (who LIKE ?2 ESCAPE '\\' OR text LIKE ?2 ESCAPE '\\' OR device LIKE ?2 ESCAPE '\\' OR what LIKE ?2 ESCAPE '\\') ORDER BY id DESC LIMIT 100",b,f)});
  }
  if(path==='/api/users'&&method==='GET')return say(200,{users:(await all('SELECT * FROM users ORDER BY active DESC,name')).map(pub)});
  if(path==='/api/users'&&method==='POST'){
   const un=text(body.username,40),name=text(body.name,80);
   if(!/^[\w.@-]{3,40}$/.test(un)||!name||!ROLES.includes(body.role))throw new Stop(400,'bad','Write the name, and a username of at least 3 letters with no spaces.');
   if(await one('SELECT 1 AS x FROM users WHERE username=?',un))throw new Stop(409,'twice','That username is already used.');
   await run('INSERT INTO users(username,name,role,pass,must_change) VALUES(?,?,?,?,1)',un,name,body.role,await hashPass(passKey(body.key)));await log(u.name,'Users',`Added ${name} (${un}) as ${body.role}`);return say(200,{ok:true});
  }
  m=path.match(/^\/api\/users\/(\d{1,9})$/);
  if(m&&method==='PUT'){
   const x=await one('SELECT * FROM users WHERE id=?',+m[1]);if(!x)throw new Stop(404,'missing','That user was not found.');
   const role=body.role??x.role,active=(body.active??x.active)?1:0,did=[];if(!ROLES.includes(role))throw new Stop(400,'bad','Unknown role.');
   if(x.role==='admin'&&x.active&&(role!=='admin'||!active)&&!await one("SELECT 1 AS x FROM users WHERE role='admin' AND active=1 AND id<>?",x.id))throw new Stop(409,'last','This is the only admin. Make another person admin first.');
   if(role!==x.role)did.push(`role ${x.role} → ${role}`);if(active!==x.active)did.push(`login turned ${active?'on':'off'}`);
   const q=[db.prepare('UPDATE users SET role=?,active=? WHERE id=?').bind(role,active,x.id)];
   if(body.key){q.push(db.prepare('UPDATE users SET pass=?,must_change=1 WHERE id=?').bind(await hashPass(passKey(body.key)),x.id));did.push('password reset')}
   if(body.key||!active)q.push(db.prepare('DELETE FROM sessions WHERE user=? AND token<>?').bind(x.id,active?key:''));
   await db.batch(q);if(did.length)await log(u.name,'Users',`${x.name} (${x.username}): ${did.join(', ')}`);return say(200,{ok:true});
  }
  if(path==='/api/settings'&&method==='PUT'){
   if('company'in body)await run("UPDATE settings SET value=? WHERE key='company'",text(body.company,80));
   if('open'in body){await run("UPDATE settings SET value=? WHERE key='open_view'",body.open===true?'1':'0');await log(u.name,'Settings',`Viewing without a login turned ${body.open===true?'on':'off'}`)}
   const L=JSON.parse(await setting('locations')),put=l=>run("UPDATE settings SET value=? WHERE key='locations'",JSON.stringify(l)),nm=s=>s.replace(/[\W_]/g,'').toLowerCase();
   if('add'in body){const n=text(body.add,60);if(/[<>"'`&]/.test(n))throw new Stop(400,'bad','Use only letters, numbers, spaces and dashes in the location name.');if(n.length<2)throw new Stop(400,'bad','Write the location name.');if(L.length>=200)throw new Stop(400,'bad','There are too many locations.');if(L.some(x=>nm(x)===nm(n)))throw new Stop(409,'twice','That location is already in the list.');await put([...L,n]);await log(u.name,'Locations','Added '+n)}
   if('remove'in body){const n=String(body.remove),k=(await one("SELECT COUNT(*) AS n FROM devices WHERE deleted=0 AND json_extract(doc,'$.unit')=?",n)).n;if(k)throw new Stop(409,'used',`${k} device${k===1?' is':'s are'} in ${n}. Move them to another location first.`);await put(L.filter(x=>x!==n));await log(u.name,'Locations','Removed '+n)}
   await run(BUMP);return say(200,{ok:true});
  }
  if(path==='/api/backups'&&method==='GET')return say(200,{files:(await all('SELECT id AS name,size,n FROM backups ORDER BY at DESC'))});
  if(path==='/api/backups'&&method==='POST'){await db.batch(copy(db,'hand'));await log(u.name,'Backup','Saved a backup');return say(200,{ok:true})}
  if(path==='/api/restore'&&method==='POST'){
   const b=await one('SELECT * FROM backups WHERE id=?',text(body.name,60));if(!b)throw new Stop(404,'missing','That backup was not found.');
   /* one transaction: either all of it happens or none of it */
   const c=copy(db,'restore');await db.batch([c[0],c[1],db.prepare(BUMP),db.prepare(`UPDATE devices SET deleted=1,v=v+1,rev=${REV} WHERE deleted=0`),
    db.prepare(`INSERT INTO devices SELECT id,doc,1,${REV},0 FROM backup_rows WHERE backup=? ON CONFLICT(id) DO UPDATE SET doc=excluded.doc,v=devices.v+1,rev=excluded.rev,deleted=0`).bind(b.id),
    db.prepare("UPDATE settings SET value=? WHERE key='locations'").bind(b.locations),...c.slice(2)]);
   await log(u.name,'Backup',`Put back the list from ${b.id.replace('_',' ')} (${b.n} devices)`);return say(200,{ok:true});
  }
  throw new Stop(404,'missing','Not found.');
 }catch(e){if(e instanceof Stop)return say(e.s,{code:e.code,message:e.message});console.error(e.stack);return say(500,{code:'server',message:'The server had a problem. Try again.'})}
}};

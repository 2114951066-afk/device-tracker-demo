{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const now=()=>new Date().toISOString();
const day=t=>t?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const PARTS=['Tab','Charger','Cable','Cover','SIM'];
let devs=new Map(),ready=false,chip='all',shown=50,job=null,busy=false;

/* ---------- reading Excel: organizes messy files ---------- */
const FIELDS=[
 ['imei','IMEI No',/^(device|tab)?im[ei]{2}(1|no1?|number1?|num)?$|^(device|tab)?ime(no|number|num)?$/],
 ['imei2','Second IMEI',/^(device|tab)?ime?i(no|number)?2$/],
 ['serial','Device serial no.',/^(device|tab)?(serial(no|number)?|sn)$/],
 ['model','Device Name',/^(device|tab)?(model|modelno|modelname|modelnumber|devicename|tabname)$/],
 ['name','Staff Name',/^(name|(staff|stuff|employee|emp|user|holder)name|assign(ed)?(to|for|person|name)?|whoisassign(ed)?(for|to)?)$/],
 ['staffId','Staff ID',/^((staff|stuff|staf|employee|emp|office|card)(id|no|idno|idnumber|number)|id|idno)$/],
 ['dept','Department',/^(department|dept|departmentname|section)$/],
 ['line','Line No',/^(line|lineno|linenumber|linename|sewingline)$/],
 ['unit','Location',/^(location|unit|unitno|unitname|floor|floorno|floorname|factory|building)$/],
 ['items','Given Item',/^(giv(en|e|ing)items?|items?(provided?|provide|given)?|provide(d)?items?|accessor(y|ies)|itemslist)$/],
 ['charger','Charger (yes/no)',/^(charger|cherger|chargar|charger(given|provided|yesno|status))$/],
 ['condition','Condition',/^((device|tab)?condition|(device|tab)status)$/],
 ['issued','Issue date',/^((issue|issued|given|handover|provide|provided|assign)?date)$/]];
/* looser rules, used only when the exact ones above find nothing */
const LOOSE=[['imei2',/imei.*(second|two)|second.*imei/],['imei',/imei|আইএমইআই/],['charger',/^(?!.*serial).*(charg|cherg|চার্জার)/],['issued',/(issue|given|hand|provid).*date|তারিখ/],
 ['staffId',/(staff|stuff|emp|employee|office|card|user|holder|operator).*(id|no|code|number)$|idcard|আইডি/],['serial',/(device|tab).*serial/],['model',/model|brand|মডেল/],['condition',/condit|অবস্থা/],
 ['items',/accessor|provid|itemsgiven/],['unit',/locat|factory|ইউনিট|ফ্লোর/],['dept',/depart|section|বিভাগ|সেকশন/],['line',/^line|লাইন/],['name',/^(?!.*(father|mother|supervis|manager|charge|company|mis|item)).*(name|assign|holder|responsib|receiv|নাম)/]];
const ALIAS={imei:['imeinumber','deviceimei'],model:['model','devicemodel'],name:['staffname','employeename','assignedto'],staffId:['staffid','employeeid'],dept:['department','section'],unit:['location','factory','building'],items:['itemsprovided','accessories'],charger:['charger'],condition:['condition'],issued:['issuedate']};
/* the locations come from the server. An admin changes them in the menu */
let LOCS=[];
const loc=v=>{const n=norm(bn(v)),e=LOCS.find(l=>norm(l)===n);if(e||!n)return e||'';const m=n.match(/^(dipctl|dip|ctl|cal)(?:unit|u)?(?:no)?0*(\d+)$/);return m&&(LOCS.find(l=>norm(l)===m[1]+'unit'+m[2])||LOCS.find(l=>norm(l)===(m[1]==='cal'?'cal':'dipctl')+'unit'+m[2]))||String(v).trim()};
const locOpts=(v,first)=>`<option value="">${first}</option>`+LOCS.map(l=>`<option value="${esc(l)}" ${l===v?"selected":""}>${esc(l)}</option>`).join('')+(v&&!LOCS.includes(v)?`<option value="${esc(v)}" selected>${esc(v)} (not in list)</option>`:'');
const norm=h=>String(h).toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g,'');
const lev=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return p[b.length]};
const exact=h=>{const n=norm(h);return n&&n.length<=32?FIELDS.find(f=>f[2].test(n))?.[0]:undefined};
const loose=h=>{const n=norm(h);if(!n||n.length>32||/\d/.test(n))return;const r=LOOSE.find(f=>f[1].test(n));if(r)return r[0];
 let b,bd=9;for(const k in ALIAS)for(const a of ALIAS[k]){const d=lev(n,a);if(d<bd){bd=d;b=k}}return bd<=(n.length>=8?2:n.length>=5?1:0)?b:undefined};
const headOf=h=>exact(h)||loose(h);
const guess=hs=>{const m={},used=new Set();for(const fn of[exact,loose])hs.forEach((h,i)=>{if(used.has(i))return;const k=fn(h);if(k&&!(k in m)){m[k]=i;used.add(i)}});return m};
const bn=v=>typeof v==='string'?v.replace(/[০-৯]/g,c=>c.charCodeAt(0)-0x9e6):v;
const luhn=s=>{let t=0;[...s].reverse().forEach((c,i)=>{let n=+c;if(i%2){n*=2;if(n>9)n-=9}t+=n});return t%10===0};
const imeiIn=v=>{const m=String(v).match(/(?<!\d)\d(?:[ \-]?\d){14}(?!\d)/);return m?m[0].replace(/\D/g,''):''};
const DEPT=/\b(sewing|cutting|finishing|quality|store|packing|sample|washing|embroidery|printing|maintenance|merchandising|mis|ie|hr|admin|planning|production|knitting|dyeing)\b/i;
const UNIT=/\b(unit|floor|building)[\s-]*(no\.?\s*)?[\da-z]{1,3}\b|\b\d+(st|nd|rd|th)\s*floor|\bground floor/i,LINE=/\b(?:line|table)[\s.#-]*(?:no\.?\s*)?\d+[a-z]?\b/i;
/* place, department and line written in a title, section heading or sheet name */
function place(t){const o={};t=String(t);const l=t.match(LINE);if(l)o.line=l[0];const d=t.match(DEPT);if(d)o.dept=d[0];
 const u=t.split(/\s[-–|]\s|[,|:;/()]/).map(s=>s.trim()).find(s=>UNIT.test(s));if(u)o.unit=u.replace(LINE,'').replace(/[\s-]*\b(tab|device|tablet)?s?\s*(list|check|details|data|report)\b.*$/i,'').replace(/^(location|name of (unit|floor))\s*/i,'').trim();return o}
/* "Name : Rohim, stuff ID; 605977 ..." inside one cell */
function pairs(v){const t=String(v),re=/([a-z]+(?:[ .]+[a-z]+){0,2})\s*[:;=–-]\s*/gi,hit=[];let m;
 while(m=re.exec(t)){if(t[m.index-1]==='-')continue;const w=m[1].split(/[ .]+/);for(let i=0;i<w.length;i++){const k=headOf(w.slice(i).join(' '));if(k&&!hit.some(h=>h.k===k)){hit.push({k,s:m.index+m[1].length-w.slice(i).join(' ').length,e:re.lastIndex});break}}}
 return hit.map((h,i)=>[h.k,t.slice(h.e,hit[i+1]?.s).replace(/^[\s,;|]+|[\s,;|]+$/g,'')])}
function cards(rows){
 const out=[];let cur=null,count=0;
 for(const r of rows){if(!r.c.some(c=>String(c).trim())){if(cur?.o.imei||cur?.o.serial)cur=null;continue}
  let sk=-1;r.c.forEach((c,i)=>{if(!String(c).trim()||i===sk)return;let p=pairs(c);
   if(!p.length||p.length===1&&!p[0][1]){const k=headOf(String(c).replace(/[:\-=]\s*$/,'')),j=r.c.findIndex((x,q)=>q>i&&String(x).trim()),v=r.c[j];if(!k||v===undefined||headOf(v))return;p=[[k,v]];sk=j}
   for(const[k,v]of p){if(!cur||k in cur.o){cur={o:{},n:r.n};out.push(cur)}cur.o[k]=v;count++}})}
 return{out,count};
}
function byContent(heads,body,m){
 const found=[],W=Math.max(0,heads.length,...body.map(r=>r.c.length)),used=()=>new Set(Object.values(m));
 const cols=[...Array(W).keys()].map(i=>body.map(r=>r.c[i]).filter(v=>v!==undefined&&String(v).trim()!=='').slice(0,300));
 const pick=(k,min,test,ok=()=>true,over)=>{if(k in m)return;const u=used();let b=-1,bs=min;cols.forEach((c,i)=>{if((u.has(i)&&m[over]!==i)||c.length<Math.max(1,body.length*.25)||!ok(c,i))return;const s=c.filter(test).length/c.length;if(s>=bs&&(b<0||s>bs)){b=i;bs=s}});
  if(b>=0){if(over&&m[over]===b)delete m[over];m[k]=b;found.push(k)}};
 const S=v=>String(v).trim(),no=/remark|comment|note|phone|mobile|contact|^sl|sim|sign|email/;const plain=(c,i)=>!no.test(norm(heads[i]||''));
 pick('imei',.5,v=>/^\d{14,16}$/.test(S(v).replace(/[\s-]/g,'')),undefined,'serial');
 pick('imei2',.5,v=>/^\d{15}$/.test(S(v).replace(/[\s-]/g,'')),plain);
 pick('model',.5,v=>/samsung|lenovo|huawei|walton|symphony|xiaomi|redmi|galaxy|ipad|nokia|realme|oppo|vivo|\btab\s?[a-z]?\d|sm-/i.test(S(v)),plain);
 pick('items',.5,v=>/ch[ae]r?g[ea]r|cable|cover/i.test(S(v)),plain);
 pick('condition',.6,v=>/^(good|ok|okay|new|old|fair|bad|damaged?|broken|crack|screen|not work|display)/i.test(S(v)),plain);
 pick('line',.6,v=>/^(line|table|l)[\s.#-]*\d+/i.test(S(v)),plain);pick('unit',.6,v=>UNIT.test(S(v)),plain);pick('dept',.6,v=>DEPT.test(S(v)),plain);
 pick('staffId',.7,v=>/^(id[\s:-]*)?\d{4,8}$/i.test(S(v)),(c,i)=>plain(c,i)&&!c.every(v=>typeof v==='number'&&v>40000&&v<60000)&&new Set(c.map(S)).size>c.length*.6);
 pick('name',.8,v=>/^[a-z\u0980-\u09ff][a-z\u0980-\u09ff .'()\-\d]{2,40}$/i.test(S(v))&&S(v).split(/\s+/).length<=5,(c,i)=>plain(c,i)&&new Set(c.map(S)).size>c.length*.6);
 return found;
}
function readSheet(ws,sheet){
 const keys=()=>Object.keys(ws).filter(k=>k[0]!=='!');
 for(const m of ws['!merges']||[]){const a=ws[XLSX.utils.encode_cell(m.s)];if(a&&m.e.r>m.s.r&&m.e.r-m.s.r<1000)for(let r=m.s.r+1;r<=m.e.r;r++)ws[XLSX.utils.encode_cell({r,c:m.s.c})]={...a}}
 let R=0,C=0;for(const k of keys()){if(ws[k].v===undefined||ws[k].v==='')continue;const a=XLSX.utils.decode_cell(k);if(a.r>R)R=a.r;if(a.c>C)C=a.c}
 ws['!ref']=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:R,c:C}});
 const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:'',blankrows:true}).map((c,i)=>({c:c.map(bn),n:i+1}));
 let best=-1,score=1;rows.slice(0,40).forEach((r,i)=>{if(r.c.some(imeiIn))return;const n=Object.keys(guess(r.c)).length;if(n>score){score=n;best=i}});
 const base={n:sheet,def:place(sheet),how:'',found:[]},H=best>=0?rows[best]:null;
 const hk=H?H.c.map((h,i)=>headOf(h)?(v=>v!==undefined&&String(v).trim()!==''&&!headOf(v))(H.c[i+1]):null).filter(x=>x!==null):[];
 if(score<3||hk.every(Boolean)){const k=cards(rows);if(k.count>=3&&k.out.some(x=>x.o.imei||x.o.serial)){
  const F=FIELDS.map(f=>f[0]),map={};F.forEach((f,i)=>{if(k.out.some(x=>f in x.o))map[f]=i});
  return{...base,heads:FIELDS.map((f,i)=>f[0]in map?f[1]:''),rows:k.out.map(x=>({c:F.map(f=>x.o[f]??''),n:x.n})),map,how:'text',size:k.out.length}}}
 let T={};for(const r of rows.slice(0,Math.max(0,best)))for(const c of r.c)if(String(c).trim())T={...place(c),...T};base.def={...base.def,...T};
 const heads=H?H.c.map(h=>String(h).trim()):[...Array(C+1).keys()].map(i=>'Column '+XLSX.utils.encode_col(i)),map=H?guess(H.c):{},body=rows.slice(best+1);
 const data=body.filter(r=>r.c.filter(c=>String(c).trim()).length>1);
 base.found=byContent(H?heads:[],data,map);
 return{...base,heads,rows:body,map,how:H?'head':'none',headRow:best+1,size:data.length};
}
function readItems(items,charger){
 const c=String(charger??'').trim(),t=String(items??'').trim();let odd='';
 const yes=/^(y|yes|ok|okay|1|true|given|provided|good|has|✓|✔|√|ha|হ্যাঁ|হ্যা|আছে)\b|^(✓|✔|√|হ্যাঁ|হ্যা|আছে)/i.test(c),no=/^(n|no|not|0|x|false|missing|lost|nai|nil|none|without)\b|^(✗|✘|×|-+$|না|নেই|নাই)/i.test(c);
 if(c&&!yes&&!no)odd=c;if(!t&&(!c||odd))return{items:null,odd};
 const out=new Set(['Tab']);
 for(let p of t.split(/[,+&;/\n]|\b(?:and|with|plus)\b/i)){p=p.trim();if(!p)continue;let l=p.toLowerCase();
  if(/^(no|without|not)\b|\b(missing|lost|not given|not provided|nai|no|nei)\b/.test(l))continue;
  l=l.replace(/^\d+\s*(x|pcs?|nos?)?\.?\s+|\s*x?\s*\d+\s*(pcs?)?$/g,'').replace(/\b(only|given|provided|ok|yes)\b/g,'').trim();
  if(!l||/^(tab|tablet|device|tab ?com)s?$/.test(l))continue;
  out.add(l.length>4&&lev(l,'charger')<=2?'Charger':/^(usb |data )?cable$/.test(l)?'Cable':/^(cover|case|back ?cover)$/.test(l)?'Cover':/^sim( ?card)?$/.test(l)?'SIM':p.slice(0,40))}
 if(yes)out.add('Charger');if(no)out.delete('Charger');
 return{items:[...out],odd};
}
function dateText(v){if(typeof v==='number'&&v>20000&&v<80000){const d=XLSX.SSF.parse_date_code(v);return new Date(d.y,d.m-1,d.d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}return String(v).trim()}
const title=s=>s.toLowerCase().replace(/(^|[\s.\-(])([a-z])/g,(m,a,b)=>a+b.toUpperCase());
const calm=s=>s.length>3&&/[a-z]/i.test(s)&&(s===s.toUpperCase()||s===s.toLowerCase())?title(s):s;
function readRow(r,map,heads,N){
 const g=k=>map[k]===undefined?'':r[map[k]]??'',o={},err=[],warn=[];
 for(const k of['model','name','staffId','dept','line','unit','condition'])o[k]=String(g(k)).trim().replace(/\s+/g,' ').replace(/^(-+|n\/?a|nil)$/i,'');
 o.issued=dateText(g('issued'));
 for(const k of['imei','imei2']){let v=String(g(k)).trim();
  if(/^\d(\.\d+)?e\+?\d+$/i.test(v)){err.push(`The IMEI was changed to ${v}. Set the column to plain text and type it again`);v=''}
  const two=v.match(/\d{15}/g);if(k==='imei'&&two?.length>1&&!g('imei2')){o.imei=two[0];o.imei2=two[1];continue}
  if(k==='imei2'&&o.imei2&&!v)continue;
  o[k]=v.replace(/\D/g,'')}
 if(!o.imei&&!err.length)for(let i=0;i<r.length;i++){const v=imeiIn(r[i]);if(v){o.imei=v;N.moved++;if(i===map.model)o.model=o.model.replace(/[\s,/(-]*(imei\W*)?\d(?:[ \-]?\d){14}[\s)]*/i,'').trim();break}}
 if(o.imei.length===14&&luhn('0'+o.imei)){o.imei='0'+o.imei;warn.push('Added a first 0 that Excel removed from the IMEI')}
 const s=String(g('serial')).trim();o.serial=s.length>=5&&s.replace(/\D/g,'')!==o.imei?s:'';
 o.staffId=o.staffId.replace(/^(staff|emp)?\s*id\s*(no)?[\s.:#-]*/i,'').replace(/\.0+$/,'');
 const inName=o.name.match(/\b\d{4,8}\b/);if(inName){if(!o.staffId)o.staffId=inName[0];if(o.staffId===inName[0]){o.name=o.name.replace(inName[0],'').replace(/\b(id|no)\b\W*/ig,'').replace(/\(\s*\)|[\s,;:/()\-]+$|^[\s,;:/()\-]+/g,'').trim();N.split++}}
 const lu=!o.line&&o.unit.match(LINE);if(lu){o.line=lu[0];o.unit=o.unit.replace(lu[0],'').replace(/^[\s,/-]+|[\s,/-]+$/g,'');N.split++}
 if(/^\d+$/.test(o.unit)&&/^(unit|floor)/i.test(heads[map.unit]))o.unit=(/^unit/i.test(heads[map.unit])?'Unit ':'Floor ')+o.unit;
 const it=readItems(g('items'),g('charger'));o.items=it.items;if(it.odd)warn.push(`Charger says "${it.odd.slice(0,30)}", not clear if yes or no`);
 return{o,err,warn};
}
/* same thing, same spelling */
function tidy(o){
 o.unit=loc(o.unit);
 o.name=calm(o.name);o.dept=calm(o.dept);
 const l=o.line.match(/^(?:line|l)?[\s.#-]*(?:no\.?\s*)?0*(\d+)\s*([a-z]?)$/i);o.line=l?'Line '+l[1]+l[2].toUpperCase():calm(o.line);
 const c=o.condition;o.condition=/^(ok|okay|good|fine|valo|running|active|ভালো|ভাল)( condition)?$/i.test(c)?'Good':c&&c[0].toUpperCase()+c.slice(1);
}

/* ---------- device rules ---------- */
const broken=d=>/broken|damag|crack|dead|bad|not work|fault/i.test(d.condition||'');
const STATUS=s=>s==='In use'?'Running':s;
const holder=d=>(d.staffId||d.name||'').toLowerCase();
const missing=d=>d.misItems&&d.floorItems?d.misItems.filter(x=>!d.floorItems.includes(x)):[];
const has=(a,x)=>!!a&&a.includes(x);
/* a device in the MIS list is already signed for on paper and is on its floor */
const isSigned=d=>!!d.sig||!!d.misItems;
let anyMis=false;
function flags(d){
 const f=[],use=d.status==='In use';
 if(use&&missing(d).length)f.push(['missing',missing(d).join(', ')+' missing'+(d.sig&&missing(d).some(x=>d.sig.items.includes(x))?', signed for':'')]);
 else if(use&&d.floorItems&&!d.misItems&&!has(d.floorItems,'Charger'))f.push(['missing','No charger on floor']);
 if(anyMis&&!d.misItems)f.push(['extra','Not in MIS list']);
 if(broken(d))f.push(['damaged','Damaged']);
 if(use&&!holder(d))f.push(['noone','No holder']);
 if(use&&holder(d)&&!isSigned(d))f.push(['unsigned','Not signed']);
 if(d.status==='Lost')f.push(['lost','Lost']);
 if(d.unit&&!LOCS.includes(d.unit))f.push(['place','Location not in list']);
 return f;
}
const CHIPS=[['all','All'],['missing','Item missing'],['unsigned','Not signed'],['damaged','Damaged'],['noone','No holder'],['extra','Not in MIS list'],['lost','Lost'],['place','Location not in list']];
const LABEL={model:'Device Name',dept:'Department',line:'Line No',unit:'Location',condition:'Condition',issued:'Issue date',imei2:'Second IMEI',serial:'Serial no.',imei:'IMEI No'};
function merge(old,o,kind,at,src){
 let id=o.imei||'s-'+(o.serial||'').replace(/[^A-Za-z0-9_-]/g,c=>'~'+c.charCodeAt(0));if(!old)while(devs.has(id))id+='~2';
 const d=old?structuredClone(old):{id,status:'In use',hist:[],past:[]},ch=[];
 for(const k in LABEL)if(o[k]&&o[k]!==d[k]){if(old&&d[k])ch.push(`${LABEL[k]}: ${d[k]} → ${o[k]}`);else if(old)ch.push(`${LABEL[k]}: ${o[k]}`);d[k]=o[k]}
 const same=o.staffId&&d.staffId?o.staffId.toLowerCase()===d.staffId.toLowerCase():!o.name||(o.name.toLowerCase()===(d.name||'').toLowerCase());
 let moved=false;
 if((o.staffId||o.name)&&!same){if(old&&holder(d)){moved=true;ch.push(`Holder: ${d.name||'?'} (${d.staffId||'no ID'}) → ${o.name||'?'} (${o.staffId||'no ID'})`)}else if(old)ch.push(`Given to ${o.name||'?'} (${o.staffId||'no ID'})`);
  if(d.sig){d.past.push(d.sig);d.sig=null}d.name=o.name;d.staffId=o.staffId;if(d.status==='In stock')d.status='In use'}
 else{if(o.name&&norm(o.name)!==norm(d.name||'')){if(old)ch.push(`Name: ${d.name||'blank'} → ${o.name}`);d.name=o.name}if(o.staffId&&!d.staffId){d.staffId=o.staffId;if(old)ch.push('Staff ID: '+o.staffId)}}
 const key=kind==='mis'?'misItems':'floorItems',items=o.items||(kind==='mis'&&!d.misItems?['Tab']:null);
 if(items&&String(items)!==String(d[key]||'')){if(old)ch.push(`${kind==='mis'?'MIS gave':'Floor has'}: ${items.join(', ')}`);d[key]=items}
 if(kind==='floor')d.seenAt=at;
 for(const k of['name','staffId','model','dept','line','unit','condition','issued','imei','imei2','serial'])d[k]??='';
 if(!old&&!holder(d))d.status='In stock';
 d.sig??=null;d.misItems??=null;d.floorItems??=null;d.seenAt??='';
 d.hist.push({at,text:(old?(ch.length?ch.join('; '):(kind==='floor'?'Seen on floor, no change':'In MIS list, no change')):`Added with ${(items||['Tab']).join(', ')}, holder ${d.name||'none'} ${d.staffId}`)+` (${src})`});
 return{d,ch,moved};
}

/* the Excel reader is large, so it loads only when it is needed */
let xl=null;
const excel=()=>self.XLSX?Promise.resolve():xl??=new Promise((ok,no)=>{const x=document.createElement('script');x.src='xlsx.js?v=56e27b47';x.integrity='sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT';x.onload=ok;x.onerror=()=>{xl=null;x.remove();no(Error('The Excel reader did not load. Check the internet connection and try again.'))};document.head.append(x)});

/* ---------- talking to the server ---------- */
let me=null,vers=new Map(),rev=-1,last=0;
let guest=false;
const can=()=>me&&me.role!=='viewer',boss=()=>me?.role==='admin';
async function call(method,url,body){
 let r;try{r=await fetch('/api/'+url,{method,headers:{'X-Device-Tracker':'1',...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)})}catch{throw{code:'offline',message:'The server cannot be reached.'}}
 const j=await r.json().catch(()=>({code:'server',message:'The server had a problem.'}));
 if(!r.ok){if(j.code==='login'&&me){me=null;gate('Your login has ended. Log in again.')}else if(j.code==='must_change'&&me){me.must_change=1;gate()}throw j}
 return j;
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function save(d){const r=await call('PUT','devices/'+encodeURIComponent(d.id),{doc:d,base:devs.has(d.id)?vers.get(d.id):0});devs.set(d.id,r.doc);vers.set(d.id,r.v)}
async function drop(id){await call('DELETE','devices/'+encodeURIComponent(id),{base:vers.get(id)});devs.delete(id);vers.delete(id)}
/* one step of undo, for uploads, edits and deletes */
let back=null;
function undoable(text,prev){back=prev;$('uTxt').textContent=text;$('undo').hidden=false}
async function undo(){const b=back;if(!b||busy)return;back=null;busy=true;$('uGo').disabled=true;$('uTxt').textContent='Undoing…';
 const bad=await many([...b],([id,d])=>d?save(d):drop(id),()=>{});busy=false;$('uGo').disabled=false;$('undo').hidden=true;
 note(bad.length?`${bad.length} devices could not be put back because ${why(bad[0].e)}.`:'');paint()}
async function many(list,fn,tick){let i=0,bad=[],n=0;await Promise.all([0,1,2,3].map(async()=>{while(i<list.length){const x=list[i++];try{await fn(x)}catch(e){bad.push({x,e})}tick(++n)}}));return bad}
const why=e=>{const t=String(e?.message||'something went wrong').replace(/\.$/,'');return/^[A-Z][a-z ]/.test(t)?t[0].toLowerCase()+t.slice(1):t};
const clock=()=>new Date(last).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
const state=(t,bad)=>{$('live').textContent=t;$('live').className=bad?'bad':''};
/* gets what others changed. Runs every 30 seconds while the page is open */
let loading=false;
async function load(){
 if(!(me||guest)||loading||busy)return;loading=true;
 try{const r=await call('GET','devices?since='+rev);if(!(me||guest)||busy)return;if(me&&r.guest){me=null;return gate('Your login has ended. Log in again.')}
  const fresh=x=>!(vers.get(x.doc.id)>x.v);
  if(r.full){const keep=new Map(r.items.map(x=>[x.doc.id,x]));for(const id of[...devs.keys()])if(!keep.has(id)){devs.delete(id);vers.delete(id)}}
  for(const x of r.items)if(fresh(x)){devs.set(x.doc.id,x.doc);vers.set(x.doc.id,x.v)}
  for(const id of r.gone){devs.delete(id);vers.delete(id)}
  const changed=r.full||r.items.length||r.gone.length||String(LOCS)!==String(r.locations)||!ready;
  LOCS=r.locations;rev=r.rev;$('co').textContent=r.company;last=Date.now();ready=true;state(`Up to date, ${clock()}`);if(changed)paint();
 }catch(e){if(guest&&e.code==='login'){guest=false;start()}else if(me||guest)state(last?`${e.message} Showing data from ${clock()}`:e.message,true)}finally{loading=false}
}

/* ---------- screen ---------- */
let queued=false;const draw=()=>{if(!queued){queued=true;setTimeout(()=>{queued=false;paint()},120)}};
/* the three sections. Stock and Damage are devices in our own hands, so they have no staff */
let sec='all';const own=()=>sec==='stock'||sec==='damage';
const SECS=[['all','Running devices',d=>d.status==='In use'&&!(broken(d)&&!holder(d))],['stock','Stock',d=>d.status==='In stock'&&!broken(d)],['damage','Damage',d=>broken(d)&&!holder(d)&&d.status!=='Lost'&&d.status!=='Scrapped']];
/* lost, scrapped and other devices. This button shows only when there are some */
SECS.push(['other','Lost and other',d=>!SECS.slice(0,3).some(x=>x[2](d))]);
function paint(){
 const every=[...devs.values()],all=every.filter(SECS.find(x=>x[0]===sec)[2]);anyMis=every.some(d=>d.misItems);
 if(sec==='other'&&!every.some(SECS[3][2]))return sec='all',paint();
 $('secs').innerHTML=SECS.filter(x=>x[0]!=='other'||every.some(x[2])).map(([k,t,f])=>`<button data-s="${k}" aria-pressed="${k===sec}"><span>${t}</span><span class="n">${ready?every.filter(f).length:'–'}</span></button>`).join('');
 const units=[...LOCS,...[...new Set(every.map(d=>d.unit).filter(x=>x&&!LOCS.includes(x)))].sort()],u=$('unit').value||want.unit||'';want.unit='';
 const cn=x=>all.filter(d=>d.unit===x).length;
 $('unit').innerHTML=`<option value="">All locations (${all.length})</option>`+units.map(x=>`<option value="${esc(x)}">${esc(x)} (${cn(x)})</option>`).join('');$('unit').value=units.includes(u)?u:'';
 /* everything below follows the selected location */
 const un=$('unit').value,here=un?all.filter(d=>d.unit===un):all;
 $('head').textContent=(sec==='all'?un||'Running devices':SECS.find(x=>x[0]===sec)[1]+(un?', '+un:''));
 $('locs').innerHTML=[['','All locations',all.length],...units.map(x=>[x,x,cn(x)])].map(([v,t,c])=>`<button data-u="${esc(v)}" aria-pressed="${v===un}"><span>${esc(t)}</span><span class="n" aria-label="${c} devices">${c}</span></button>`).join('');
 const F=new Map(all.map(d=>[d.id,flags(d)])),n=k=>here.filter(d=>F.get(d.id).some(f=>f[0]===k)).length;
 const kinds={};if(own())for(const d of here){const k=(d.model||'No device name').trim();kinds[k]=(kinds[k]||0)+1}
 const top=Object.entries(kinds).sort((a,b)=>b[1]-a[1]);$('kinds').textContent=top.length>3?'Others: '+top.slice(3).map(([k,c])=>`${k} ${c}`).join(', '):'';
 $('q').placeholder=!own()?'Search staff name, staff ID, IMEI or device':'Search IMEI or device';
 document.querySelector('#list thead tr').innerHTML=(!own()?['SL','Staff ID','Staff Name','Device Name','IMEI No','Given Item','Line No','Condition','Location']:['SL','Device Name','IMEI No','Items','Location']).map(x=>`<th>${x}</th>`).join('')+'<th><span class="vh">Edit</span></th>';
 $('figs').innerHTML=(own()?[[here.length,sec==='stock'?'in stock':'damaged',sec==='damage'],...top.slice(0,3).map(([k,c])=>[c,esc(k),0])]:[[here.length,sec==='all'?'running':'lost and other',0],[n('missing'),'item missing',1],[n('damaged'),'damaged',1]]).map(([v,t,b])=>`<div class="${b&&v?'bad':''}"><b>${ready?v:'–'}</b>${t}</div>`).join('');
 const cs=CHIPS.map(([k,t])=>[k,t,k==='all'?here.length:n(k)]).filter(c=>c[0]==='all'||c[2]||c[0]===chip);$('chips').hidden=own()||cs.length<2;
 $('chips').innerHTML=cs.map(([k,t,c])=>`<button data-c="${k}" aria-pressed="${k===chip}"><span>${t}</span><span class="n" aria-label="${c} devices">${c}</span></button>`).join('');
 const q=$('q').value.trim().toLowerCase(),bad=d=>F.get(d.id).some(f=>f[0]==='missing');
 const hit=here.filter(d=>(chip==='all'||F.get(d.id).some(f=>f[0]===chip))&&(!q||[d.name,d.staffId,d.imei,d.imei2,d.serial,d.model,d.line,d.dept].join(' ').toLowerCase().includes(q)))
  .sort((a,b)=>bad(b)-bad(a)||String(a.unit).localeCompare(b.unit)||String(a.line).localeCompare(b.line,undefined,{numeric:true})||String(a.name).localeCompare(b.name));
 document.querySelector('#list tbody').innerHTML=hit.slice(0,shown).map((d,i)=>{const f=F.get(d.id),it=d.misItems||d.floorItems||[],m=missing(d),ex=f.filter(x=>!['missing','damaged'].includes(x[0])).map(x=>x[1]).join(', ');if(own())return`<tr>
 <td data-l="SL">${i+1}</td>
 <td data-l="Device Name"><button data-id="${esc(d.id)}">${esc(d.model||'No device name')}</button>${d.status==='Repair'?'<div class="soft flag">In repair</div>':''}</td>
 <td data-l="IMEI No" class="num">${esc(d.imei||d.serial)}</td>
 <td data-l="Items">${esc(it.join(', ')||'–')}</td>
 <td data-l="Location">${esc(d.unit||'–')}</td>
 <td data-l="">${can()?`${sec==='stock'?`<button class="ed" data-give="${esc(d.id)}">Give to staff</button> `:''}<button class="ed" data-ed="${esc(d.id)}" aria-label="Edit ${esc(d.model||d.imei||d.serial)}">Edit</button>`:''}</td></tr>`;return`<tr>
 <td data-l="SL">${i+1}</td>
 <td data-l="Staff ID">${esc(d.staffId||'–')}</td>
 <td data-l="Staff Name"><button data-id="${esc(d.id)}">${esc(d.name||(d.status==='In stock'?'In stock':'No name'))}</button>${ex||d.status!=='In use'?`<div class="soft flag">${esc([d.status==='In use'||(!d.name&&d.status==='In stock')||d.status==='Lost'?'':d.status,ex].filter(Boolean).join(', '))}</div>`:''}</td>
 <td data-l="Device Name">${esc(d.model||'–')}</td>
 <td data-l="IMEI No" class="num">${esc(d.imei||d.serial)}</td>
 <td data-l="Given Item">${it.map(x=>m.includes(x)?`<span class="red">${esc(x)} (missing)</span>`:esc(x)).join(', ')||'–'}</td>
 <td data-l="Line No">${esc(d.line||'–')}</td>
 <td data-l="Condition"><span class="${f.some(x=>x[0]==='damaged')?'red':''}">${esc(d.condition||'–')}</span></td>
 <td data-l="Location">${esc(d.unit||'–')}</td>
 <td data-l="">${can()?`<button class="ed" data-ed="${esc(d.id)}" aria-label="Edit ${esc(d.name||d.imei||d.serial)}">Edit</button>`:''}</td></tr>`}).join('')||`<tr><td colspan="10">${!ready?'Loading…':own()&&!all.length?(sec==='stock'?'No devices in stock yet.'+(can()?' Click Add device to start.':''):'No damaged devices.'+(can()?' Click Add device to add one.':'')):un&&!here.length?'No devices in '+esc(un)+' here.':every.length?'No device matches. Clear the search or filters.':can()?'No devices yet. Click Add device to start.':'No devices yet.'}</td></tr>`;
 $('more').hidden=hit.length<=shown;$('cnt').textContent=ready?`${Math.min(shown,hit.length)} of ${hit.length} shown`:'';
 $('add').disabled=!ready||busy;
}
let want={};
function note(t){$('note').textContent=t}
const says=()=>note('');

/* ---------- import ---------- */
async function open(file){
 if(!ready||busy)return;const box=$('imp');box.hidden=false;box.innerHTML='<p>Reading the file…</p>';
 try{
  await excel();
  const wb=XLSX.read(await file.arrayBuffer(),{type:'array',raw:true,codepage:65001});
  const sheets=wb.SheetNames.map(n=>readSheet(wb.Sheets[n],n));
  const at=sheets.length>1?-1:0;
  if(/(^|[^a-z])mis([^a-z]|$)/i.test(file.name))$('kind').value='mis';else if(/floor/i.test(file.name))$('kind').value='floor';
  job={file:file.name,sheets,at,unit:'',kind:$('kind').value};check();
 }catch(e){job=null;box.innerHTML=`<p class="red">Could not read this file. ${esc(e.message)}</p><div class="row"><button id="iNo">Close</button></div>`;$('iNo').onclick=shut}
 box.scrollIntoView({block:'start'});
}
function shut(){job=null;$('imp').hidden=true;$('imp').innerHTML=''}
const live=()=>job.sheets.filter((s,i)=>job.at<0?s.size&&('imei'in s.map||'serial'in s.map||s.rows.some(r=>r.c.some(imeiIn))):i===job.at);
function plan(){
 const N=job.N={skip:[],sect:0,split:0,moved:0,same:0,dup:0,fill:0},base=devs,idx=new Map(),SH=live(),many=SH.length>1;
 for(const d of base.values())for(const k of[d.imei,d.imei2,d.serial&&'s'+d.serial.toLowerCase()])if(k)idx.set(k,d);
 let all=[];const at=now();
 for(const s of SH){let ctx={...s.def},last={};const lab=n=>many?`${s.n}, row ${n}`:n,vals=k=>s.map[k]===undefined?[]:s.rows.filter(r=>r.c.filter(c=>String(c).trim()).length>1).map(r=>String(r.c[s.map[k]]??'').trim());
  const sparse={};for(const k of['unit','dept']){const v=vals(k);sparse[k]=v.length>2&&v[0]&&v.filter(x=>!x).length>v.length*.4}
  for(const r of s.rows){const full=r.c.filter(c=>String(c).trim());if(!full.length)continue;
   if(s.how!=='text'&&!r.c.some(imeiIn)){
    if(full.length===1||/^(grand |sub ?)?total\b/i.test(String(full[0]).trim())){const p=full.length===1?place(full[0]):{};if(Object.keys(p).length){ctx=p.unit?{...s.def,...p}:{...ctx,...p};last={}}N.skip.push(lab(r.n));continue}
    if(Object.keys(guess(r.c)).length>=Math.max(2,Object.keys(s.map).length*.6)){N.skip.push(lab(r.n));continue}}
   const x={...readRow(r.c,s.map,s.heads,N),line:lab(r.n)},o=x.o;
   if(!x.err.length&&!o.imei&&!o.serial&&(!o.staffId||!o.name)){N.skip.push(lab(r.n));continue}
   let put=0;for(const k of['unit','dept','line']){if(!o[k]&&sparse[k]&&last[k]){o[k]=last[k];N.fill++}else if(!o[k]&&ctx[k]){o[k]=ctx[k];put=1}if(o[k])last[k]=o[k]}N.sect+=put;
   if(!o.unit&&job.unit)o.unit=job.unit;tidy(o);all.push(x)}}
 for(const k of['unit','dept','line','model']){const key=v=>norm(v).replace(/(\D)0+(\d)/g,'$1$2'),V={};
  for(const d of base.values())if(d[k])(V[key(d[k])]??={})[d[k]]=1e6;
  for(const{o}of all)if(o[k]){const m=V[key(o[k])]??={};m[o[k]]=(m[o[k]]||0)+1}
  const nice=v=>/[a-z]/.test(v)&&/[A-Z]/.test(v)?1:0,B={};for(const q in V)B[q]=Object.entries(V[q]).sort((a,b)=>(b[1]>=1e6)-(a[1]>=1e6)||nice(b[0])-nice(a[0])||b[1]-a[1])[0][0];
  for(const{o}of all)if(o[k]&&!(k==='unit'&&LOCS.includes(o[k]))&&B[key(o[k])]!==o[k]){o[k]=B[key(o[k])];N.same++}}
 const seen=new Map(),out=[];
 for(const x of all){const o=x.o,sk=o.serial&&'s'+o.serial.toLowerCase();
  if(!o.imei&&!o.serial&&!x.err.length)x.err.push('No IMEI or device serial number');
  if(o.imei&&o.imei.length!==15)x.warn.push(`IMEI has ${o.imei.length} digits, should be 15`);else if(o.imei&&!luhn(o.imei))x.warn.push('IMEI may have a typing mistake');
  if(!o.staffId)x.warn.push('No staff ID');if(o.unit&&!LOCS.includes(o.unit))x.warn.push(`Location "${o.unit.slice(0,40)}" is not in the list`);
  const old=x.old=idx.get(o.imei)||idx.get(o.imei2)||idx.get(sk),ids=[...new Set([old?.id,o.imei,o.imei2,sk].filter(Boolean))];
  if(!x.err.length){const dup=ids.map(k=>seen.get(k)).find(Boolean);
   if(dup){const a=dup.o;if(!dup.err.length&&norm(a.staffId||a.name)===norm(o.staffId||o.name)&&['unit','line','dept','condition','model','issued'].every(k=>a[k]===o[k])&&String(a.items)===String(o.items)){N.dup++;continue}
    x.err.push(`Same device as row ${dup.line}`);if(!dup.err.length)dup.err.push(`Same device as row ${x.line}`)}
   ids.forEach(k=>seen.has(k)||seen.set(k,x))}
  out.push(x)}
 for(const x of out)if(!x.err.length)Object.assign(x,merge(x.old,x.o,job.kind,at,job.file));
 return out;
}
function check(){
 const P=job.plan=plan(),SH=live(),ok=P.filter(x=>!x.err.length),bad=P.filter(x=>x.err.length),neu=ok.filter(x=>!x.old),chg=ok.filter(x=>x.old&&x.ch.length),wn=ok.filter(x=>x.warn.length);
 const need=SH.some(s=>!('imei'in s.map)&&!('serial'in s.map))||!P.length,order=[...bad,...ok.filter(x=>x.moved),...wn.filter(x=>!x.moved),...ok.filter(x=>!x.warn.length&&!x.moved)],noU=P.filter(x=>!x.o.unit).length;
 const shown=SH.length?SH:[job.sheets[0]];
 $('imp').innerHTML=`<div><h2>Check before saving</h2><p>${esc(job.file)}, ${job.kind==='mis'?'MIS list':'floor check'}: <b>${neu.length}</b> new, <b>${chg.length}</b> changed, <b>${ok.length-neu.length-chg.length}</b> no change, <b class="${bad.length?'red':''}">${bad.length}</b> with an error${bad.length?' (these will not be saved)':''}.</p></div>
 <label ${job.file==='Pasted list'?'hidden':''}>This file is<select id="iKind"><option value="mis">MIS list: what MIS gave out</option><option value="floor">Floor check: what the floor has now</option></select></label>
 <div id="fix" ${need||job.fix?'':'hidden'}>${job.sheets.length>1?`<label>Sheet <select id="iSh"><option value="-1">All sheets with devices</option>${job.sheets.map((x,i)=>`<option value="${i}" ${i===job.at?'selected':''}>${esc(x.n)}</option>`).join('')}</select></label>`:''}
 <h3 style="margin-top:14px">${need?'Choose which column has the IMEI':'Choose the right column'}</h3>${shown.map(s=>`${shown.length>1?`<h3 style="margin-top:16px">${esc(s.n)}</h3>`:''}<div class="map">${FIELDS.map(([k,t])=>`<label>${t}<select data-s="${job.sheets.indexOf(s)}" data-f="${k}"><option value="">Not in file</option>${s.heads.map((h,i)=>h?`<option value="${i}" ${s.map[k]===i?'selected':''}>${esc(h)}</option>`:'').join('')}</select></label>`).join('')}</div>`).join('')}</div>
 ${noU||job.unit?`<label>${noU||'Some'} rows have no location. Which location are they from?<select id="iUnit">${locOpts(job.unit,'Choose location')}</select></label>`:''}
 <div id="prev"><table class="stack"><thead><tr><th>Row</th><th>Staff ID</th><th>Staff Name</th><th>Device Name</th><th>IMEI No</th><th>Given Item</th><th>Line No</th><th>Condition</th><th>Location</th><th>Result</th></tr></thead><tbody>${order.slice(0,100).map(x=>`<tr><td data-l="Row">${esc(x.line)}</td><td data-l="Staff ID">${esc(x.o.staffId||'–')}</td><td data-l="Staff Name">${esc(x.o.name||'–')}</td><td data-l="Device Name">${esc(x.o.model||'–')}</td><td data-l="IMEI No" class="num">${esc(x.o.imei||x.o.serial||'–')}</td><td data-l="Given Item">${esc((x.o.items||[]).join(', ')||'–')}</td><td data-l="Line No">${esc(x.o.line||'–')}</td><td data-l="Condition">${esc(x.o.condition||'–')}</td><td data-l="Location">${esc(x.o.unit||'–')}</td><td data-l="Result">${x.err.length?`<span class="red">${esc(x.err.join('. '))}</span>`:esc(!x.old?'New':x.ch.join('; ')||'No change')+(x.warn.length?`<div class="red">${esc(x.warn.join('. '))}</div>`:'')}</td></tr>`).join('')||'<tr><td colspan="10">No device rows found. Choose the columns above, or another sheet.</td></tr>'}</tbody></table></div>
 ${order.length>100?`<p class="soft">First 100 of ${order.length} rows shown, problems first.</p>`:''}
 <div class="row"><button class="main" id="iGo" ${ok.length?'':'disabled'}>Save ${ok.length} device${ok.length===1?'':'s'}</button><button id="iX" ${P.length&&true?'':'hidden'}>Download organized Excel</button><button id="iFix" aria-expanded="${!!(need||job.fix)}" ${need?'hidden':''}>Fix columns</button><button id="iNo">Cancel</button><span id="iMsg" role="status"></span></div>`;
 $('iNo').onclick=shut;$('iGo').onclick=commit;$('iKind').value=job.kind;$('iKind').onchange=e=>{job.kind=$('kind').value=e.target.value;check()};$('iFix').onclick=()=>{job.fix=!job.fix;$('fix').hidden=!job.fix;$('iFix').setAttribute('aria-expanded',job.fix);if(job.fix)$('imp').scrollIntoView()};
 $('iX').onclick=()=>give(()=>book([[...HEAD,'Problem'],...[...job.plan].sort((a,b)=>['unit','dept','line','name'].reduce((c,k)=>c||a.o[k].localeCompare(b.o[k],undefined,{numeric:true}),0)).map(({o,err,warn},i)=>[...cells(o,i,o.items),[...err,...warn].join('. ')])],'Devices'),'organized-devices.xlsx');
 if($('iSh'))$('iSh').onchange=e=>{job.at=+e.target.value;check()};
 if($('iUnit'))$('iUnit').onchange=e=>{job.unit=e.target.value.trim();check()};
 $('imp').querySelectorAll('[data-f]').forEach(e=>e.onchange=()=>{const m=job.sheets[+e.dataset.s].map;if(e.value==='')delete m[e.dataset.f];else m[e.dataset.f]=+e.value;job.fix=true;check()});
}
async function commit(){
 if($('iUnit')&&$('iUnit').value.trim()!==job.unit){job.unit=$('iUnit').value.trim();check()}
 const ok=plan().filter(x=>!x.err.length);busy=true;$('imp').querySelectorAll('button,select,input').forEach(b=>b.disabled=true);
 const prev=new Map(ok.map(x=>[x.d.id,devs.get(x.d.id)||null]));
 const bad=await many(ok,x=>save(x.d),n=>{$('iMsg').textContent=`Saving ${n} of ${ok.length}`});
 busy=false;shown=50;chip='all';$('q').value='';$('unit').value='';
 if(bad.length){$('iMsg').textContent=`${bad.length} device(s) were not saved because ${why(bad[0].e)}. Upload the file again to retry.`;$('iNo').disabled=false;$('iNo').textContent='Close'}
 else{pasted='';undoable(`${ok.length} device${ok.length===1?'':'s'} saved.`,prev);shut();scrollTo(0,0)}
 says();paint();
}

/* ---------- one device ---------- */
function show(id){
 const d=devs.get(id);if(!d)return;const g=$('dlg'),f=flags(d),given=d.misItems||d.floorItems||['Tab'],opts=[...new Set([...PARTS,...given])];
 const off=me?.name||'';
 g.innerHTML=`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2>${esc(d.name||(holder(d)||d.status==='In use'?d.status:(d.model||'Device')+(broken(d)?', damaged':', '+d.status.toLowerCase())))}</h2><div class="row" style="justify-content:flex-end">${can()?'<button class="main" id="dEd">Edit</button><button id="dDel">Delete</button>':''}<button id="dX">Close</button></div></div>
 ${f.length?`<p class="red">${esc(f.map(x=>x[1]).join('. '))}</p>`:''}
 <dl>${[['Staff ID',d.staffId],['Staff Name',d.name],['Device Name',d.model],['IMEI No',d.imei],['Second IMEI',d.imei2],['Serial no.',d.serial],['Line No',d.line],['Location',d.unit],['Department',d.dept],['MIS gave',(d.misItems||[]).join(', ')],['Floor has',(d.floorItems||[]).join(', ')],['Condition',d.status==='In stock'?'':d.condition],['Issue date',d.issued],['Last seen on floor',day(d.seenAt)],['Status',STATUS(d.status)]].filter(x=>x[1]).map(([a,b])=>`<div><dt>${a}</dt><dd class="num">${esc(b)}</dd></div>`).join('')}</dl>
 ${d.sig?`<div class="box"><h3>Proof of receipt</h3>${d.sig.img?`<img class="sig" alt="Signature of ${esc(d.sig.name)}" src="${/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.sig.img)?d.sig.img:''}">`:''}<p>${esc(d.sig.name)} (${esc(d.sig.staffId)}) signed for <b>${esc(d.sig.items.join(', '))}</b> on ${day(d.sig.at)}. MIS officer: ${esc(d.sig.officer)}.</p></div>`:''}
 ${!d.sig&&d.misItems&&holder(d)?`<div class="box"><h3>Proof of receipt</h3><p>Signed on paper for <b>${esc(d.misItems.join(', '))}</b>. Keep the paper slip, because no signature is saved on this site.</p></div>`:''}
 ${can()&&d.status==='In use'&&holder(d)?`<details class="box" ${isSigned(d)?'':'open'}><summary>${d.sig?'Sign again':isSigned(d)?'Take signature on screen (optional)':'Take signature'}</summary><p>I, ${esc(d.name)}, have these items with me now:</p><div class="row ticks">${opts.map(x=>`<label><input type="checkbox" value="${esc(x)}" ${given.includes(x)&&!missing(d).includes(x)?'checked':''}>${esc(x)}</label>`).join('')}</div>
 <canvas id="pad" aria-label="Sign here"></canvas><p class="soft" style="margin:8px 0">Sign in the white box with a finger or mouse.</p><label>MIS officer name<input type="text" id="dOff" value="${esc(off)}"></label>
 <div class="row" style="margin-top:12px"><button class="main" id="dSign">Save signature</button><button id="dClr">Clear</button></div></details>`:''}
 <div class="box" ${can()?'':'hidden'}><label>Change status<select id="dSt">${['In use','In stock','Repair','Lost','Scrapped'].map(x=>`<option value="${x}" ${x===d.status?'selected':''}>${STATUS(x)}</option>`).join('')}</select></label><p class="soft">"In stock" means the device came back, so the holder is removed but stays in the history.</p><div><button id="dSave">Save status</button></div><p id="dMsg" role="status" class="red"></p></div>
 <div class="box" ${d.hist.length?'':'hidden'}><h3>History</h3><ol>${[...d.hist].reverse().map(h=>`<li><div class="soft">${day(h.at)}${h.by?', '+esc(h.by):''}</div>${esc(h.text)}</li>`).join('')}</ol></div>`;
 if(!g.open)g.showModal();g.scrollTop=0;$('dX').onclick=()=>g.close();
 const put=async(btn,n)=>{btn.disabled=true;try{await save(n);paint();show(id)}catch(e){$('dMsg').textContent=`Not saved because ${why(e)}.`;btn.disabled=false}};
 const fresh=()=>structuredClone(devs.get(id)||d);
 if(can())$('dEd').onclick=()=>form(id);let sure=0;
 if(can())$('dDel').onclick=async e=>{const b=e.target;if(!sure){sure=1;b.textContent='Press again to delete';setTimeout(()=>{sure=0;b.textContent='Delete'},4000);return}
  b.disabled=true;const p=devs.get(id)||d;try{await drop(id);g.close();says();undoable(`${p.name||p.imei||p.serial} deleted.`,new Map([[id,p]]));paint()}catch(x){b.disabled=false;$('dMsg').textContent=`Not deleted because ${why(x)}.`;$('dMsg').scrollIntoView({block:'center'})}};
 $('dSave').onclick=e=>{const n=fresh(),s=$('dSt').value;if(s===n.status)return;n.hist.push({at:now(),text:`Status: ${n.status} → ${s}`+(s==='In stock'&&holder(n)?`, returned by ${n.name} (${n.staffId})`:'')});n.status=s;if(s==='In stock'){if(n.sig)n.past.push(n.sig);n.sig=null;n.name='';n.staffId='';n.dept='';n.line=''}put(e.target,n)};
 const c=$('pad');if(!c)return;let ink=0,p=null;const x=c.getContext('2d');
 const size=()=>{if(c.clientWidth&&c.width!==c.clientWidth){c.width=c.clientWidth;c.height=150;x.lineWidth=2.5;x.lineCap='round';x.strokeStyle='#10211f';ink=0}};
 size();c.closest('details').ontoggle=size;const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};
 c.onpointerdown=e=>{size();p=pt(e);try{c.setPointerCapture(e.pointerId)}catch{}};
 c.onpointermove=e=>{if(!p)return;const q=pt(e);x.beginPath();x.moveTo(...p);x.lineTo(...q);x.stroke();ink+=Math.hypot(q[0]-p[0],q[1]-p[1]);p=q};c.onpointerup=c.onpointercancel=()=>p=null;
 $('dClr').onclick=()=>{x.clearRect(0,0,c.width,c.height);ink=0};
 $('dSign').onclick=e=>{const m=$('dMsg'),items=[...g.querySelectorAll('.ticks input:checked')].map(i=>i.value),o=$('dOff').value.trim();
  const t=ink<30?'Please sign in the white box first.':!o?'Please type the MIS officer name.':!items.length?'Tick at least one item.':'';
  if(t){m.textContent=t;m.scrollIntoView({block:'center'});return}
  const s=document.createElement('canvas');s.width=320;s.height=Math.round(320*c.height/c.width);s.getContext('2d').drawImage(c,0,0,s.width,s.height);
  const n=fresh(),at=now();if(holder(n)!==holder(d)){m.textContent='The holder changed while this was open. Close it and open it again.';return}
  const lost=(n.misItems||[]).filter(y=>!items.includes(y));if(n.sig)n.past.push(n.sig);
  n.sig={name:n.name,staffId:n.staffId,items,at,officer:o,img:s.toDataURL('image/png')};n.floorItems=items;n.misItems=[...new Set([...(n.misItems||[]),...items])];n.seenAt=at;
  n.hist.push({at,text:`${n.name} signed for ${items.join(', ')}. MIS officer: ${o}`+(lost.length?`. Not with the holder: ${lost.join(', ')}`:'')});put(e.target,n)};
}

/* ---------- add or edit by hand ---------- */
const EDIT=[['staffId','Staff ID'],['name','Staff Name'],['model','Device Name'],['imei','IMEI No'],['line','Line No'],['condition','Condition'],['unit','Location'],['dept','Department'],['imei2','Second IMEI'],['serial','Serial no. (if no IMEI)'],['issued','Issue date']];
const HIDE=/^(staffId|name|line|condition|dept|issued)$/;
function form(id,row,give){
 const d=id?devs.get(id):null,short=!give&&own()&&!(d&&holder(d)),g=$('dlg'),v=d||{condition:sec==='damage'?'Damaged':'Good',unit:$('unit').value},gave=d?d.misItems||d.floorItems||['Tab']:['Tab','Charger'];
 const ticks=(k,a)=>`<div class="row ticks" data-k="${k}">${[...new Set([...PARTS,...a])].map(x=>`<label><input type="checkbox" value="${esc(x)}" ${a.includes(x)?'checked':''}>${esc(x)}</label>`).join('')}</div>`;
 const list=k=>`<datalist id="l-${k}">${[...new Set([...devs.values()].map(x=>x[k]).filter(Boolean))].sort().slice(0,200).map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
 g.innerHTML=`<h2>${give?'Give to staff':d?'Edit device':sec==='stock'?'Add to Stock':sec==='damage'?'Add to Damage':'Add device'}</h2>${d?'':modes(false)}<form id="fm" autocomplete="off"><div class="map">${EDIT.map(([k,t])=>short&&HIDE.test(k)?`<input type="hidden" id="e-${k}" value="${esc(v[k]||'')}">`:k==='unit'?`<label>${t}${short?' (if you know it)':''}<select id="e-unit">${locOpts(v.unit||'','Choose location')}</select></label>`:`<label>${t}<input type="text" id="e-${k}" value="${esc(v[k]||'')}" ${/^(model|dept|line|condition)$/.test(k)?`list="l-${k}"`:''} ${/imei/.test(k)?'inputmode="numeric"':''}></label>`).join('')}${short?`<label>Section<select id="e-sec"><option value="stock">Stock</option><option value="damage" ${broken(v)?'selected':''}>Damage</option></select></label>`:''}</div>${['model','dept','line'].map(list).join('')}<datalist id="l-condition"><option value="Good"><option value="New"><option value="Damaged"></datalist>
 <p class="soft" style="margin-top:12px" ${short?'hidden':''}>No staff name and ID means the device is in stock. For a broken device, write Damaged in Condition.</p>
 <h3 style="margin-top:20px">${short?'Items with the device':'Given Item'}</h3>${ticks('misItems',gave)}<label>Another item<input type="text" id="e-other" placeholder="Power bank"></label>
 ${d?.floorItems?`<h3 style="margin-top:20px">Items the holder has now</h3>${ticks('floorItems',d.floorItems)}`:''}
 <p id="eMsg" class="red" role="status" style="margin:14px 0"></p><div class="row"><button class="main" id="eGo">Save</button><button type="button" id="eNo">Cancel</button></div></form>`;
 if(!g.open)g.showModal();g.scrollTop=0;$('eNo').onclick=()=>d&&!row?show(id):g.close();if(!d){$('mMany').onclick=bulk;$('mFile').onclick=pickFile;$('mOne').onclick=()=>{}}let okd='';
 $('fm').onsubmit=async e=>{e.preventDefault();const o={},m=$('eMsg'),say=t=>{m.textContent=t;m.scrollIntoView({block:'center'})};
  for(const[k]of EDIT)o[k]=bn($('e-'+k).value).trim().replace(/\s+/g,' ');if(short){const dm=$('e-sec').value==='damage';if(dm!==broken(o))o.condition=dm?'Damaged':'Good'}if(give&&!o.name&&!o.staffId)return say('Type the staff name or ID.');
  o.imei=o.imei.replace(/\D/g,'');o.imei2=o.imei2.replace(/\D/g,'');
  const l=o.line.match(/^(?:line)?[\s.#-]*0*(\d+)([a-z]?)$/i);if(l)o.line='Line '+l[1]+l[2].toUpperCase();
  const get=k=>[...g.querySelectorAll(`[data-k=${k}] input:checked`)].map(i=>i.value),mis=get('misItems'),ot=$('e-other').value.trim().slice(0,40);if(ot&&!mis.includes(ot))mis.push(ot);
  if(!o.imei&&!o.serial)return say('Type the IMEI or the serial number.');
  if(!o.unit&&(o.name||o.staffId))return say('Choose the location.');
  if(!mis.length)return say('Tick at least one item.');
  const mine=[o.imei,o.imei2].filter(Boolean),tw=[...devs.values()].find(x=>x.id!==id&&(mine.some(i=>i===x.imei||i===x.imei2)||o.serial&&(x.serial||'').toLowerCase()===o.serial.toLowerCase()));
  if(tw)return say(`This device is already saved for ${tw.name||'no name'} (${tw.staffId||'no ID'}). Open that record and edit it.`);
  if(o.imei&&okd!==o.imei&&o.imei!==d?.imei&&(o.imei.length!==15||!luhn(o.imei))){okd=o.imei;return say((o.imei.length!==15?`This IMEI has ${o.imei.length} digits, it should be 15.`:'This IMEI may have a typing mistake.')+' Check it, or press Save again to keep it.')}
  const at=now();let n;
  if(d){n=structuredClone(devs.get(id)||d);const ch=[],moved=holder(n)&&(o.staffId||o.name).toLowerCase()!==holder(n)&&(o.staffId!==n.staffId&&!!n.staffId||norm(o.name)!==norm(n.name));
   if(moved){ch.push(`Holder: ${n.name||'?'} (${n.staffId||'no ID'}) → ${o.name||'nobody'} (${o.staffId||'no ID'})`);if(n.sig){n.past.push(n.sig);n.sig=null}}
   for(const[k,t]of EDIT)if(o[k]!==(n[k]||'')){if(!(moved&&/^(name|staffId)$/.test(k)))ch.push(`${t.replace(/ \(.*/,'')}: ${n[k]||'blank'} → ${o[k]||'blank'}`);n[k]=o[k]}
   if(String(mis)!==String(gave)){ch.push(`MIS gave: ${mis.join(', ')}`);n.misItems=mis}
   if(n.floorItems&&g.querySelector('[data-k=floorItems]')){const f=get('floorItems');if(String(f)!==String(n.floorItems)){ch.push(`Holder has now: ${f.join(', ')||'nothing'}`);n.floorItems=f}}
   if(!ch.length)return row?g.close():show(id);if(holder(n)&&n.status==='In stock')n.status='In use';else if(!holder(n)&&n.status==='In use')n.status='In stock';n.hist.push({at,text:ch.join('; ')+' (edited by hand)'})}
  else{n=merge(null,{...o,items:mis},'mis',at,'added by hand').d;if(!holder(n))n.status='In stock'}
  $('eGo').disabled=true;const p=devs.get(n.id)||null;
  try{await save(n);says();undoable(d?'Change saved.':'Device added.',new Map([[n.id,p]]));paint();if(row||short)g.close();else show(n.id)}catch(x){$('eGo').disabled=false;say(`Not saved because ${why(x)}.`);paint()}};
}

/* ---------- add many devices at once ---------- */
let pasted='';
const modes=many=>`<div class="row chips" style="margin-top:16px"><button type="button" id="mOne" aria-pressed="${!many}" style="padding:8px 14px">One device</button><button type="button" id="mMany" aria-pressed="${many}" style="padding:8px 14px">Paste many</button><button type="button" id="mFile" style="padding:8px 14px">Upload Excel</button></div>`;
/* rows copied from Excel or Google Sheets: tabs between cells, quotes around cells that hold a line break */
function cutUp(t){
 const sep=t.includes('\t')?'\t':',',out=[];let row=[],c='',q=false;t=t.replace(/\r\n?/g,'\n');
 for(let i=0;i<t.length;i++){const x=t[i];
  if(q){if(x==='"'){if(t[i+1]==='"'){c+=x;i++}else q=false}else c+=x}
  else if(x==='"'&&!c)q=true;else if(x===sep){row.push(c.trim());c=''}else if(x==='\n'){row.push(c.trim());out.push(row);row=[];c=''}else c+=x}
 row.push(c.trim());out.push(row);const rows=out.filter(r=>r.some(Boolean));
 /* no heading row: use the company's column order, found by where the IMEI is */
 if(rows.length&&!rows.slice(0,5).some(r=>Object.keys(guess(r)).length>=3)){const n={};for(const r of rows){const i=r.findIndex(imeiIn);if(i>=0)n[i]=(n[i]||0)+1}
  const at=+Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0];if(at===4)rows.unshift(FORMAT);else if(at===3)rows.unshift(FORMAT.slice(1))}
 return rows;
}
const pickFile=()=>{$('kind').value='mis';$('dlg').close();$('file').click()};
function bulk(){
 const g=$('dlg'),u=$('unit').value;
 g.innerHTML=`<h2>Add devices</h2>${modes(true)}<div><p>Copy the rows in Excel or Google Sheets, then paste them here. You can paste hundreds at once.</p><p class="soft" style="margin-top:6px">Column order: ${FORMAT.join(', ')}. SL and the heading row are optional.${u?` Rows with no location go to ${esc(u)}.`:''}</p></div>
 <textarea id="bTxt" aria-label="Paste device rows" spellcheck="false" wrap="off" placeholder="Paste here">${esc(pasted)}</textarea>
 <p id="bMsg" role="status"></p><div class="row"><button class="main" id="bGo">Check devices</button><button id="bNo">Cancel</button></div>`;
 if(!g.open)g.showModal();g.scrollTop=0;const t=$('bTxt'),m=$('bMsg');
 const tell=()=>{pasted=t.value;const n=cutUp(t.value).filter(r=>r.some(imeiIn)).length;m.className='';m.textContent=n?`${n} device${n===1?'':'s'} found`:''};tell();t.oninput=tell;t.focus();
 $('mOne').onclick=()=>form(null);$('bNo').onclick=()=>g.close();
 $('mFile').onclick=pickFile;
 $('bGo').onclick=async()=>{const rows=cutUp(t.value),bad=x=>{m.className='red';m.textContent=x};
  if(!rows.length)return bad('Paste the rows first.');try{await excel()}catch(e){return bad(e.message)}
  try{$('kind').value='mis';job={file:'Pasted list',sheets:[readSheet(XLSX.utils.aoa_to_sheet(rows),'Pasted')],at:0,unit:u,kind:'mis'};$('imp').hidden=false;check()}catch(e){shut();return bad('These rows could not be read. Copy them again from Excel.')}
  g.close();$('imp').scrollIntoView({block:'start'})};
}

/* ---------- files out ---------- */
async function give(make,name){
 try{await excel()}catch(e){return note(e.message)}const wb=make();
 const data=XLSX.write(wb,{type:'array',bookType:'xlsx'});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)
}
function book(rows,name,blank=0){const ws=XLSX.utils.aoa_to_sheet(rows);const w=rows[0].length;ws['!cols']=rows[0].map(h=>({wch:Math.max(16,h.length+3)}));
 for(let r=1;r<rows.length+blank;r++)for(let c=0;c<w;c++){const a=XLSX.utils.encode_cell({r,c});ws[a]??={t:'s',v:''};ws[a].z='@'}
 ws['!ref']=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:rows.length+blank-1,c:w-1}});const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,name);return wb}
const FORMAT=['SL','Staff ID','Staff Name','Device Name','IMEI No','Given Item','Line No','Condition','Location'];
const HEAD=[...FORMAT,'Department','Second IMEI','Device Serial No','Issue Date'];
const cells=(d,i,items)=>[String(i+1),d.staffId,d.name,d.model,d.imei,(items||[]).join(', '),d.line,d.condition,d.unit,d.dept,d.imei2,d.serial,d.issued];
$('exp').onclick=()=>{menu(false);give(()=>book([[...HEAD,'Floor Has','Status','Check','Signed On','Last Seen'],...[...devs.values()].map((d,i)=>[...cells(d,i,d.misItems||d.floorItems),(d.floorItems||[]).join(', '),d.status,flags(d).map(f=>f[1]).join(', '),d.sig?day(d.sig.at):isSigned(d)&&holder(d)?'On paper':'',day(d.seenAt)])],'Devices'),'all-devices.xlsx')};

/* ---------- events ---------- */
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)open(f)};
const menu=o=>{$('mBox').hidden=!o;$('mBtn').setAttribute('aria-expanded',o)};$('mBtn').onclick=()=>menu($('mBox').hidden);
addEventListener('click',e=>{if(!e.target.closest('.menu'))menu(false)});addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('mBox').hidden){menu(false);$('mBtn').focus()}});
$('q').oninput=$('unit').onchange=()=>{shown=50;paint()};$('more').onclick=()=>{shown+=50;paint()};
$('secs').onclick=e=>{const b=e.target.closest('[data-s]');if(b){sec=b.dataset.s;chip='all';shown=50;paint();$('secs').querySelector('[aria-pressed=true]').focus()}};
$('chips').onclick=e=>{const b=e.target.closest('[data-c]');if(b){chip=b.dataset.c;shown=50;paint()}};
$('locs').onclick=e=>{const b=e.target.closest('[data-u]');if(b){$('unit').value=b.dataset.u;chip='all';shown=50;paint();$('locs').querySelector('[aria-pressed=true]')?.focus()}};
$('list').onclick=e=>{const b=e.target.closest('[data-id]'),x=e.target.closest('[data-ed]'),gv=e.target.closest('[data-give]');if(gv)form(gv.dataset.give,true,true);else if(x)form(x.dataset.ed,true);else if(b)show(b.dataset.id)};
$('uGo').onclick=undo;$('uNo').onclick=()=>{back=null;$('undo').hidden=true};$('add').onclick=()=>form(null);

/* ---------- login ---------- */
const field=(id,t,type='text',more='')=>`<label>${t}<input type="${type}" id="${id}" ${more}></label>`;
function gate(msg=''){
 $('app').hidden=true;guest=false;const g=$('gate');g.hidden=false;if($('dlg').open)$('dlg').close();$('undo').hidden=true;
 const must=me?.must_change;
 g.innerHTML=must?`<form><h1>Choose your password</h1><p class="soft">Your admin gave you a first password. Choose your own now.</p>${field('gOld','Password you just used','password','autocomplete="current-password" required')}${field('gNew','New password, at least 8 characters','password','autocomplete="new-password" minlength="8" required')}<p id="gMsg" class="red" role="alert"></p><button class="main">Save password</button></form>`
 :setup?`<form><h1>Set up the site</h1><p class="soft">Do this once. You become the first admin. The setup code is shown in the server window, and in the file data/setup-code.txt on the server.</p>${field('gCode','Setup code','text','autocomplete="off" required')}${field('gCo','Company name')}${field('gName','Your name','text','autocomplete="name" required')}${field('gUser','Username','text','autocomplete="username" autocapitalize="none" required')}${field('gPass','Password, at least 8 characters','password','autocomplete="new-password" minlength="8" required')}<p id="gMsg" class="red" role="alert"></p><button class="main">Start using the site</button></form>`
 :`<form><h1>Device tracker</h1>${company?`<p class="soft">${esc(company)}</p>`:''}${field('gUser','Username','text','autocomplete="username" autocapitalize="none" required')}${field('gPass','Password','password','autocomplete="current-password" required')}<p id="gMsg" class="red" role="alert">${esc(msg)}</p><button class="main">Log in</button>${open_view?'<button type="button" id="gView">View without login</button>':''}</form>`;
 if($('gView'))$('gView').onclick=()=>start();
 g.querySelector('input').focus();
 g.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=g.querySelector('button'),v=i=>$(i).value;b.disabled=true;$('gMsg').textContent='';
  try{if(must)await call('POST','password',{old:v('gOld'),new:v('gNew')});
   else if(setup)await call('POST','setup',{code:v('gCode'),company:v('gCo'),name:v('gName'),username:v('gUser').trim(),password:v('gPass')});
   else await call('POST','login',{username:v('gUser').trim(),password:v('gPass')});
   await start()}
  catch(x){b.disabled=false;if($('gMsg'))$('gMsg').textContent=x.message||'Something went wrong. Reload the page.'}};
}
let setup=false,company='',open_view=false;
async function start(){
 let r;try{r=await call('GET','me')}catch(e){$('gate').innerHTML=`<p style="color:#fff">${esc(e.message)} Trying again…</p>`;setTimeout(start,5000);return}
 me=r.user;setup=r.setup;company=r.company;open_view=r.open;guest=!me&&!setup&&open_view;devs=new Map();vers=new Map();rev=-1;ready=false;last=0;
 if(!guest&&(!me||me.must_change))return gate();
 $('gate').hidden=true;$('gate').innerHTML='';$('app').hidden=false;$('add').hidden=!can();$('adm').hidden=!boss();
 $('me').textContent=me?`${me.name}, ${ROLE[me.role].toLowerCase()}`:'Viewing only';$('in').hidden=!guest;$('aPass').hidden=$('aOut').hidden=guest;state('Loading…');paint();load();if(can())setTimeout(()=>excel().catch(()=>{}),2500);
}

/* ---------- admin ---------- */
const ROLE={admin:'Admin',editor:'Can add and edit',viewer:'View only'};
const roles=v=>Object.entries(ROLE).map(([k,t])=>`<option value="${k}" ${k===v?'selected':''}>${t}</option>`).join('');
const top_=t=>`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2>${t}</h2><button id="dX">Close</button></div>`;
function box(html){const g=$('dlg');g.innerHTML=html;if(!g.open)g.showModal();g.scrollTop=0;if($('dX'))$('dX').onclick=()=>g.close();return g}
const tell=(t,ok)=>{const m=$('aMsg');if(m){m.className=ok?'':'red';m.textContent=t}};
const safely=fn=>async e=>{e?.preventDefault?.();const b=e?.submitter||e?.target;if(b?.tagName==='BUTTON')b.disabled=true;try{await fn(e)}catch(x){tell(x.message||'Something went wrong.')}finally{if(b?.tagName==='BUTTON')b.disabled=false}};
const twice=(b,t,fn)=>{let s=0;const o=b.textContent;b.onclick=e=>{if(!s){s=setTimeout(()=>{s=0;b.textContent=o},5000);b.textContent=t;return}clearTimeout(s);s=0;b.textContent=o;safely(fn)(e)}};
async function users(msg){
 const {users:L}=await call('GET','users');
 const g=box(`${top_('Users')}<p id="aMsg" role="status">${esc(msg||'')}</p><div class="list">${L.map(u=>`<div data-u="${u.id}" class="${u.active?'':'off'}"><div><b>${esc(u.name)}</b><div class="soft">${esc(u.username)}${u.active?'':', login is off'}${u.last_login?', last login '+day(u.last_login):', never logged in'}</div></div><div class="row"><select aria-label="Role of ${esc(u.name)}">${roles(u.role)}</select><button data-p>New password</button><button data-a>${u.active?'Turn off':'Turn on'}</button></div></div>`).join('')}</div>
 <form id="uf" class="box" autocomplete="off"><h3>Add a user</h3><div class="fields">${field('uName','Name','text','required')}${field('uUser','Username','text','autocapitalize="none" required')}${field('uPass','First password','text','minlength="8" autocomplete="off" required')}<label>Role<select id="uRole">${roles('viewer')}</select></label></div><p class="soft">Give the person the username and first password. The site makes them choose their own password at the first login.</p><div><button class="main">Add user</button></div></form>`);
 $('uf').onsubmit=safely(async()=>{const n=$('uName').value;await call('POST','users',{name:n,username:$('uUser').value.trim(),password:$('uPass').value,role:$('uRole').value});await users(`${n} was added.`)});
 g.querySelectorAll('[data-u]').forEach(x=>{const u=L.find(y=>y.id===+x.dataset.u),put=async b=>{await call('PUT','users/'+u.id,b)};
  x.querySelector('select').onchange=e=>safely(async()=>{try{await put({role:e.target.value});await users(`${u.name} is now: ${ROLE[e.target.value]}.`)}catch(y){e.target.value=u.role;throw y}})();
  const a=()=>put({active:!u.active}).then(()=>users(`The login of ${u.name} is ${u.active?'off':'on'}.`));if(u.active)twice(x.querySelector('[data-a]'),'Press again to turn off',a);else x.querySelector('[data-a]').onclick=safely(a);
  x.querySelector('[data-p]').onclick=()=>{box(`${top_('New password for '+esc(u.name))}<form id="pf" class="fields" autocomplete="off">${field('nP','First password, at least 8 characters','text','minlength="8" autocomplete="off" required')}<div style="align-self:end"><button class="main">Save</button></div></form><p class="soft">${esc(u.name)} must choose a new one at the next login.</p><p id="aMsg" role="status"></p>`);$('pf').onsubmit=safely(async()=>{await put({password:$('nP').value});await users(`${u.name} has a new first password.`)})}});
}
function places(msg){
 const g=box(`${top_('Settings')}<p id="aMsg" role="status">${esc(msg||'')}</p><h3>Add a location</h3>
 <form id="lf" class="fields">${field('lN','New location','text','required placeholder="CAL-Unit-5"')}<div style="align-self:end"><button class="main">Add location</button></div></form>
 <h3>Locations now</h3><div class="list">${LOCS.map((l,i)=>{const n=[...devs.values()].filter(d=>d.unit===l).length;return`<div><span>${esc(l)} <span class="soft">${n} device${n===1?'':'s'}</span></span><button data-r="${i}" ${n?'disabled':''}>Remove</button></div>`}).join('')}</div><p class="soft">A location with devices can't be removed.</p>
 <div class="box ticks"><h3>Who can see the devices</h3><label><input type="checkbox" id="oV" ${open_view?'checked':''}>Anyone with the link can view without a login</label><p class="soft">They can't change anything, and they don't see signatures. Adding and editing always needs a login.</p></div>
 <form id="cf" class="box"><h3>Company name</h3><div class="fields"><label>Shown under the site name<input type="text" id="cN" value="${esc($('co').textContent)}"></label><div style="align-self:end"><button>Save name</button></div></div></form>`);
 const go=async(b,t)=>{await call('PUT','settings',b);await load();places(t)};
 $('oV').onchange=e=>safely(async()=>{const on=e.target.checked;try{await call('PUT','settings',{open:on});open_view=on;tell(on?'Anyone with the link can view now.':'Everyone needs a login now.',1)}catch(x){e.target.checked=!on;throw x}})();
 $('lf').onsubmit=safely(()=>go({add:$('lN').value},`${$('lN').value} was added.`));$('cf').onsubmit=safely(()=>go({company:$('cN').value},'The name was saved.'));
 g.querySelectorAll('[data-r]').forEach(b=>{const l=LOCS[+b.dataset.r];twice(b,'Press again to remove',()=>go({remove:l},`${l} was removed.`))});
}
async function record(){
 box(`${top_('Change record')}<p class="soft">Who changed what, newest first. Nobody can edit this list on the site.</p><input type="search" id="rQ" aria-label="Search the change record" placeholder="Search a person, staff name or IMEI"><p id="aMsg" role="status"></p><ol id="rL"></ol><div><button id="rM" hidden>Show older</button></div>`);
 let old='',t=0;const get=async more=>{const q=$('rQ').value,r=(await call('GET',`audit?q=${encodeURIComponent(q)}${more?'&before='+old:''}`)).rows;if(!$('rL')||$('rQ').value!==q)return;
  const h=r.map(x=>`<li><div class="soft">${day(x.at)}, ${esc(x.who)}</div><b>${esc(x.what)}</b> ${esc(x.text)}${x.device?`<div class="soft num">${esc(x.device)}</div>`:''}</li>`).join('');
  $('rL').innerHTML=more?$('rL').innerHTML+h:h||'<li>Nothing found.</li>';old=r.at(-1)?.id;$('rM').hidden=r.length<100};
 $('rQ').oninput=()=>{clearTimeout(t);t=setTimeout(safely(()=>get()),250)};$('rM').onclick=safely(()=>get(true));await get();
}
async function backups(msg){
 const {files}=await call('GET','backups');
 const g=box(`${top_('Backups')}<p>The site saves a backup every night by itself and keeps the last 30. Restore puts back the devices and locations from that time. Also click Menu, Download all devices once a week and keep the Excel file.</p><p id="aMsg" role="status">${esc(msg||'')}</p><div><button class="main" id="bN">Back up now</button></div><div class="list">${files.map((f,i)=>`<div><span class="num">${esc(f.name.replace(/\.db$/,'').replace(/_(\d\d)(\d\d)(\d\d)/,' $1:$2').replace('_before-restore',' (before a restore)'))} <span class="soft">${f.n} device${f.n===1?'':'s'}</span></span><span class="row"><button data-b="${i}">Restore</button></span></div>`).join('')||'<p>No backups yet.</p>'}</div>`);
 $('bN').onclick=safely(async()=>{await call('POST','backups',{});await backups('Backup saved.')});
 g.querySelectorAll('[data-b]').forEach(b=>{const f=files[+b.dataset.b];twice(b,'Press again to restore',async()=>{await call('POST','restore',{name:f.name});rev=-1;await load();await backups('Restored. The devices from before the restore were saved as a new backup.')})});
}
function pass(){
 box(`${top_('Change password')}<form id="pf" class="fields">${field('pO','Present password','password','autocomplete="current-password" required')}${field('pN','New password, at least 8 characters','password','autocomplete="new-password" minlength="8" required')}<div style="align-self:end"><button class="main">Save</button></div></form><p id="aMsg" role="status"></p>`);
 $('pf').onsubmit=safely(async()=>{await call('POST','password',{old:$('pO').value,new:$('pN').value});$('pf').reset();tell('Your password is changed.',1)});
}
const open_=fn=>async()=>{menu(false);try{await fn()}catch(e){note(e.message)}};
$('aUsers').onclick=open_(()=>users());$('aLoc').onclick=open_(()=>places());$('aLog').onclick=open_(record);$('aBack').onclick=open_(()=>backups());$('aPass').onclick=open_(pass);
$('in').onclick=()=>gate();
$('aOut').onclick=async()=>{menu(false);try{await call('POST','logout',{})}catch{}me=null;start()};
setInterval(()=>{if(!document.hidden)load()},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
start();
}

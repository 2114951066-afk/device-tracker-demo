/* Demo version: there is no server. Devices are kept only in this browser. */
{
const KEY='device-tracker-demo-1';
const LOCATIONS=['DIP-CTL-Unit-1','DIP-CTL-Unit-2','DIP-CTL-Unit-3','DIP-CTL-Unit-4','DIP-CTL-Unit-5','DIP-CTL-Unit-6','CAL-Unit-1','CAL-Unit-2','CAL-Unit-3','CAL-Unit-4'];
const check=s=>{let t=0;[...s].reverse().forEach((c,i)=>{let n=+c;if(i%2===0){n*=2;if(n>9)n-=9}t+=n});return s+(10-t%10)%10};
function samples(){
 const M=['Samsung','Honor','Walton','Lenovo'],D={};
 for(let i=0;i<24;i++){
  const imei=check('00000000'+String(100001+i*137)),floor=i===4?['Tab']:null,given=i%3?['Tab','Charger']:['Tab','Charger','Cover'];
  D[imei]={v:1,doc:{id:imei,imei,imei2:'',serial:'',name:'Sample Person '+(i+1),staffId:String(90001+i),model:M[i%4],line:'Line '+(i+1),unit:LOCATIONS[i%10],dept:'',condition:i===9?'Damaged':i%2?'Good':'New',issued:'',status:'In use',misItems:given,floorItems:floor,seenAt:'',sig:null,past:[],hist:[{at:'2026-12-31T04:00:00Z',text:'Sample device'}]}};
 }
 return D;
}
let D;try{D=JSON.parse(localStorage.getItem(KEY))}catch{}
D=D||samples();
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(D));return true}catch{return false}};
const say=(status,o)=>new Response(JSON.stringify(o),{status,headers:{'Content-Type':'application/json'}});
const real=window.fetch.bind(window);
window.fetch=async(url,o={})=>{
 if(!String(url).startsWith('/api/'))return real(url,o);
 const path=String(url).slice(5).split('?')[0],m=path.match(/^devices\/(.+)$/),body=o.body?JSON.parse(o.body):{};
 if(path==='me')return say(200,{user:{id:1,username:'demo',name:'Demo',role:'editor',active:1,must_change:0},setup:false,company:'Demo with made-up devices',open:false});
 if(path==='devices')return say(200,{rev:1,guest:false,full:true,items:Object.values(D),gone:[],locations:LOCATIONS,company:'Demo with made-up devices'});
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
document.getElementById('demoReset').onclick=()=>{try{localStorage.removeItem(KEY)}catch{}location.reload()};
}

(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const isoOf=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const isoToday=()=>isoOf(new Date());
const addDays=(iso,n)=>{const [y,m,d]=iso.split("-").map(Number);return isoOf(new Date(y,m-1,d+n))};
const daysBetween=(a,b)=>{const p=s=>{const [y,m,d]=s.split("-").map(Number);return Date.UTC(y,m-1,d)};return Math.round((p(b)-p(a))/864e5)};
const fmt=iso=>{if(!iso||!/^\d{4}-\d\d-\d\d$/.test(iso))return iso||"";const [y,m,d]=iso.split("-");return d+"/"+m+"/"+y};
const dmyToIso=s=>{const m=String(s||"").match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);if(!m)return"";let y=m[3];if(y.length===2)y="20"+y;return y+"-"+pad(m[2])+"-"+pad(m[1])};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let tToast;function toast(m){const t=$("#toast");t.textContent=m;t.hidden=false;clearTimeout(tToast);tToast=setTimeout(()=>t.hidden=true,2800)}
const lines=s=>String(s||"").split("\n").map(x=>x.trim().replace(/^\d+[.)]\s*/,"")).filter(Boolean);
function say(el,msg,kind){el.hidden=!msg;el.textContent=msg||"";el.className="status"+(kind?" "+kind:"")}

/* ---------- server API ---------- */
const OFFICE=document.body.dataset.office||"";
const srv={ai:false,user:null};
async function api(path,opts={}){
  const o={credentials:"same-origin",...opts,headers:{"X-Requested-With":"dm-app",...(opts.headers||{})}};
  if(o.json!==undefined){o.body=JSON.stringify(o.json);o.headers["Content-Type"]="application/json";delete o.json}
  let r;try{r=await fetch(path,o)}catch(e){throw{code:"network",message:"सर्वर से जुड़ नहीं पाए। WiFi या सर्वर जाँचें।"}}
  if(r.status===401){location.href="/login?next=/";throw{code:"login_required",message:"दोबारा लॉगिन करें।"}}
  let d=null;try{d=await r.json()}catch(e){}
  if(!r.ok)throw{code:(d&&d.error)||"http_"+r.status,message:(d&&d.message)||("सर्वर त्रुटि ("+r.status+")")};
  return d}
function capsChanged(){$("#ai-off").hidden=srv.ai}

/* ---------- storage (office server, shared by all users) ---------- */
let items=[];let mode="loading";let cursor=0;const byId=new Map();
function refreshItems(){items=[...byId.values()]}
function applyItems(list){for(const it of list){if(it.deleted)byId.delete(it.id);else byId.set(it.id,it)}refreshItems()}
async function put(doc){
  byId.set(doc.id,{...doc});refreshItems();renderAll();
  const body={...doc};delete body.updatedAt;
  try{const d=await api("/api/items/"+encodeURIComponent(doc.id),{method:"PUT",json:body});byId.set(d.item.id,d.item);refreshItems();renderAll()}
  catch(e){toast("सहेजा नहीं जा सका: "+(e.message||"दोबारा कोशिश करें"));sync()}}
async function del(id){const old=byId.get(id);byId.delete(id);refreshItems();renderAll();
  try{await api("/api/items/"+encodeURIComponent(id),{method:"DELETE"})}
  catch(e){if(old)byId.set(id,old);refreshItems();renderAll();toast("हटाया नहीं जा सका: "+(e.message||""))}}
function setStatus(ok,e){$("#store-status").textContent=ok?"सभी बदलाव ऑफिस सर्वर पर सहेजे जाते हैं। साथियों के बदलाव हर 20 सेकंड में अपने-आप दिखते हैं।":"सर्वर से संपर्क नहीं हो पा रहा ("+((e&&e.message)||"")+")। दोबारा जुड़ने की कोशिश जारी है।"}
let syncing=false;
async function sync(){if(syncing||mode==="loading")return;syncing=true;
  try{const d=await api("/api/items?since="+cursor);if(d.items.length){applyItems(d.items);renderAll()}cursor=d.cursor;setStatus(true);buildCheck(d.build)}catch(e){setStatus(false,e)}
  syncing=false}
(async()=>{
  try{const d=await api("/api/bootstrap");srv.ai=!!d.ai;srv.user=d.user;applyItems(d.items);cursor=d.cursor;mode="db";capsChanged();renderAll();setStatus(true)}
  catch(e){mode="db";renderAll();setStatus(false,e)}
  setInterval(()=>{if(!document.hidden)sync()},20000);
  checkUpdate();setInterval(()=>{if(!document.hidden)checkUpdate()},30*60*1000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
})();
const of=k=>items.filter(x=>x.kind===k);
const tasks=()=>of("task");
const letters=()=>of("letter").sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
const notes=()=>of("note").sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
const contacts=()=>of("contacts").sort((a,b)=>String(a.name).localeCompare(String(b.name),"hi"));

/* ---------- app update ---------- */
const PAGE_BUILD=document.body.dataset.build||"";
let updState=null,updConfirm=false,newBuildShown=false;
function buildCheck(build){
  // The server was updated (by anyone): offer a reload so this page runs the new code too.
  if(!build||build===PAGE_BUILD||newBuildShown)return;newBuildShown=true;
  $("#upd-banner").hidden=false;$("#upd-banner-text").textContent="ऐप अपडेट हो गया है। नया version देखने के लिए पेज दोबारा लोड करें।";
  const go=$("#upd-banner-go");go.textContent="पेज दोबारा लोड करें";go.href="#";go.onclick=e=>{e.preventDefault();location.reload()}}
function renderUpdate(st){
  updState=st;const msg=$("#upd-msg"),btn=$("#upd-apply");updConfirm=false;btn.textContent="अभी अपडेट करें";
  if(st.zipUrl&&st.zipUrl.startsWith("https://codeload.github.com/"))$("#upd-zip-link").href=st.zipUrl;
  $("#upd-current").textContent=st.current||"—";$("#upd-latest").textContent=st.latest||"—";
  const n=$("#n-update");n.textContent=st.available?"1":"";
  if(!newBuildShown)$("#upd-banner").hidden=!(st.available&&st.canApply);
  btn.disabled=!(st.enabled&&st.available&&st.canApply);
  msg.className="status";
  if(!st.enabled){msg.textContent=st.reason||"अपडेट बंद है।"}
  else if(st.error){msg.textContent=st.error}
  else if(st.available){msg.className="status note-box";msg.textContent=st.canApply?"नया version उपलब्ध है। “अभी अपडेट करें” दबाएँ।":"नया version उपलब्ध है। व्यवस्थापक (admin) से अपडेट करवाएँ।"}
  else{msg.className="status ok-box";msg.textContent="ऐप सबसे नए version पर है।"}
  $("#upd-note").textContent=st.enabled&&st.canRestart===false?"यह सर्वर serve.py से नहीं चल रहा, इसलिए अपडेट के बाद उसे खुद दोबारा चालू करना होगा।":"अपडेट में 10–30 सेकंड लगते हैं। उस दौरान सभी साथियों के लिए ऐप कुछ पल रुकेगा, फिर अपने-आप चलने लगेगा।"}
async function waitForNewBuild(msg){
  await new Promise(res=>setTimeout(res,3000));
  for(let i=0;i<45;i++){try{const st=await api("/api/update");if(st.build&&st.build!==PAGE_BUILD){msg.textContent="हो गया! नया version खुल रहा है…";setTimeout(()=>location.reload(),800);return}}catch(err){}
    await new Promise(res=>setTimeout(res,2000))}
  msg.className="status note-box";msg.textContent="सर्वर अभी वापस नहीं आया। डेस्कटॉप शॉर्टकट से ऐप खोलें।"}
$("#upd-zip-file").addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;const msg=$("#upd-zip-msg");
  if(!(srv.user&&srv.user.isAdmin)){say(msg,"ऐप अपडेट सिर्फ़ व्यवस्थापक कर सकते हैं।");return}
  say(msg,"“"+f.name+"” से अपडेट हो रहा है…");const fd=new FormData();fd.append("file",f);
  let r;try{r=await api("/api/update/upload",{method:"POST",body:fd})}catch(err){msg.className="status note-box";msg.textContent=err.message||"अपडेट नहीं लग पाया।";return}
  if(!r.restarting){msg.className="status note-box";msg.textContent=r.message;return}
  msg.textContent="अपडेट लग गया ("+r.version+")। ऐप दोबारा शुरू हो रहा है…";await waitForNewBuild(msg)});
async function checkUpdate(){try{renderUpdate(await api("/api/update"))}catch(e){$("#upd-msg").textContent="अपडेट की जाँच नहीं हो पाई: "+(e.message||"")}}
$("#upd-check").onclick=async e=>{const b=e.currentTarget;b.disabled=true;$("#upd-msg").textContent="जाँच हो रही है…";await checkUpdate();b.disabled=false};
$("#upd-apply").onclick=async e=>{const btn=e.currentTarget;
  if(!updConfirm){updConfirm=true;btn.textContent="पक्का? फिर से दबाएँ";$("#upd-msg").className="status note-box";$("#upd-msg").textContent="ऐप कुछ सेकंड के लिए रुकेगा। आपका डेटा सुरक्षित रहेगा। आगे बढ़ने के लिए बटन फिर से दबाएँ।";return}
  btn.disabled=true;$("#upd-check").disabled=true;const msg=$("#upd-msg");msg.className="status";msg.textContent="नया version डाउनलोड हो रहा है…";
  let r;try{r=await api("/api/update",{method:"POST"})}catch(err){msg.className="status note-box";msg.textContent=err.message||"अपडेट नहीं लग पाया।";$("#upd-check").disabled=false;return}
  if(!r.restarting){msg.className="status note-box";msg.textContent=r.message;$("#upd-check").disabled=false;return}
  msg.textContent="अपडेट लग गया ("+r.version+")। ऐप दोबारा शुरू हो रहा है…";
  await new Promise(res=>setTimeout(res,3000));
  for(let i=0;i<45;i++){ // wait up to ~90 s for the new server
    try{const st=await api("/api/update");if(st.build&&st.build!==PAGE_BUILD){msg.textContent="हो गया! नया version खुल रहा है…";setTimeout(()=>location.reload(),800);return}}catch(err){}
    await new Promise(res=>setTimeout(res,2000))}
  msg.className="status note-box";msg.textContent="सर्वर अभी वापस नहीं आया। डेस्कटॉप शॉर्टकट से ऐप खोलें।"};

/* ---------- files the browser downloads ---------- */
function downloadFile(name,data,type){
  const blob=data instanceof Blob?data:new Blob([data],{type});const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
function saveCSV(name,header,rows){
  const q=v=>{const s=String(v??"");return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const csv="\uFEFF"+[header,...rows].map(r=>r.map(q).join(",")).join("\r\n");
  downloadFile(name+"-"+isoToday()+".csv",csv,"text/csv;charset=utf-8");toast("फ़ाइल डाउनलोड हुई। Excel या Numbers में खोलें")}

/* calendar (.ics): an all-day event with a reminder at 9 am the day before */
const icsText=s=>String(s??"").replace(/\\/g,"\\\\").replace(/;/g,"\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
function icsEvent(title,iso,desc){const d=iso.replace(/-/g,""),e=addDays(iso,1).replace(/-/g,"");
  return["BEGIN:VEVENT","UID:"+uid()+"-"+d+"@dm-section","DTSTAMP:"+new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z","DTSTART;VALUE=DATE:"+d,"DTEND;VALUE=DATE:"+e,
    "SUMMARY:"+icsText(title),"DESCRIPTION:"+icsText(desc||OFFICE),"BEGIN:VALARM","TRIGGER:-PT15H","ACTION:DISPLAY","DESCRIPTION:"+icsText(title),"END:VALARM","END:VEVENT"]}
function icsFile(events){return["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//DM Section//HI","CALSCALE:GREGORIAN","METHOD:PUBLISH",...events.flat(),"END:VCALENDAR"].join("\r\n")+"\r\n"}
function addToCalendar(title,iso,desc){
  downloadFile("tarikh-"+iso+".ics",icsFile([icsEvent(title,iso,desc)]),"text/calendar;charset=utf-8");
  toast("कैलेंडर फ़ाइल बनी: खोलकर “Add to Calendar” दबाएँ")}

/* Word: an HTML document saved as .doc opens in Word, Pages and Google Docs */
function makeGDoc(title,html,msgEl,fileName){
  const doc='<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>'+esc(title)+'</title>'+
    '<style>@page{size:21cm 29.7cm;margin:2cm}body{font-family:Arial,"Nirmala UI",Mangal,sans-serif;font-size:12pt}</style></head><body>'+html+'</body></html>';
  // ASCII file name: iPad Files and some browsers drop non-Latin download names.
  const num=(String(title).match(/\d+/)||[""])[0];
  const name=fileName?String(fileName).replace(/[^A-Za-z0-9._-]+/g,"-")+".doc":(String(title).startsWith("नोटशीट")?"notesheet":"patra")+(num?"-"+num:"")+"-"+isoToday()+".doc";
  downloadFile(name,"\uFEFF"+doc,"application/msword");say(msgEl,"Word फ़ाइल डाउनलोड हुई: "+name)}

/* ---------- AI helper (runs on the server) ---------- */
async function aiCall(task,text,extra){if(!srv.ai)throw{code:"off",message:"AI सुविधा सर्वर पर चालू नहीं है।"};return api("/api/ai",{method:"POST",json:{task,text,...(extra||{})}})}
const aiErr=e=>(e&&e.message)||"AI से जवाब नहीं मिला, दोबारा कोशिश करें।";

/* ---------- routing ---------- */
/* ---------- sections (शाखाएँ) ---------- */
const SECS=[
 {id:"tech",icon:"compass",hi:"तकनीकी शाखा",en:"Technical Section",work:"वन स्वीकृति (FC) प्रकरण, मौका निरीक्षण, नस्ती और तकनीकी प्रतिवेदन।",regs:["fc","insp","file"],alias:["तकनीकी","तक.अधि","technical"]},
 {id:"exp",icon:"rupee",hi:"व्यय शाखा",en:"Expenditure Section",work:"देयक (बिल), भुगतान और बजट मद-वार व्यय।",regs:["bill"],alias:["व्यय","लेखा","expenditure"]},
 {id:"estab",icon:"badge",hi:"स्थापना शाखा",en:"Establishment Section",work:"वेतनवृद्धि, पदोन्नति, स्थानांतरण, पेंशन, विभागीय जाँच और अवकाश।",regs:["estab","leave"],alias:["स्थापना","establishment"]},
 {id:"hc",icon:"clip",hi:"मुख्य लिपिक",en:"Head Clerk",work:"आवक-जावक, नस्ती की आवाजाही, बैठकें और सभी शाखाओं की निगरानी।",regs:["inward","register","file","meet"],alias:["मुख्य लिपिक","प्रधान लिपिक","head clerk"]},
 {id:"campa",icon:"sprout",hi:"कैम्पा शाखा",en:"CAMPA Section",work:"APO के कार्य, क्षतिपूर्ति वृक्षारोपण, NPV/CAT कार्य, स्वीकृत राशि और व्यय।",regs:["campa","fc"],alias:["कैम्पा","campa"]},
 {id:"rev",icon:"shield",hi:"राजस्व शाखा",en:"Revenue Section",work:"वन अपराध प्रकरण (POR), जप्ती, राजीनामा राशि और न्यायालयीन प्रकरण।",regs:["por","court"],alias:["राजस्व","revenue"]},
 {id:"audit",icon:"audit",hi:"अंकेक्षण शाखा",en:"Audit Section",work:"महालेखाकार, स्थानीय निधि और आंतरिक ऑडिट की कंडिकाएँ और उनके उत्तर।",regs:["audit"],alias:["अंकेक्षण","ऑडिट","audit"]},
 {id:"rti",icon:"info",hi:"सूचना का अधिकार शाखा",en:"RTI Section",work:"RTI आवेदन, 30 दिन की समय सीमा, प्रथम अपील और उत्तर।",regs:["rti"],alias:["सूचना का अधिकार","rti"]}];
const ico=(name,cls)=>'<svg class="'+(cls||"ic")+'" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const SEC_OPTS=[["","— शाखा चुनें —"],...SECS.map(s=>[s.id,s.hi])];
const secName=id=>(SECS.find(s=>s.id===id)||{}).hi||"";
function secOf(r){if(SECS.some(s=>s.id===r.sec))return r.sec;const t=((r.sec||"")+" "+(r.to||"")).toLowerCase();if(!t.trim())return"";const s=SECS.find(s=>s.alias.some(a=>t.includes(a.toLowerCase())));return s?s.id:""}
const rs=n=>"₹"+Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const fyStart=()=>{const d=new Date();return(d.getMonth()>=3?d.getFullYear():d.getFullYear()-1)+"-04-01"};
$("#t-sec").innerHTML=SEC_OPTS.map(o=>'<option value="'+o[0]+'">'+(o[0]?o[1]:"— कोई नहीं —")+'</option>').join("");
/* Sub-areas of a section (only तकनीकी शाखा has them so far): FCA, FRA, Working Plan */
const SUBTABS={tech:[["s-tech","अवलोकन","grid"],["fca","FCA – वन संरक्षण","tree"],["fra","FRA – वन अधिकार","users"],["wp","कार्य आयोजना","book"],["ntpc","NTPC तलाईपाली हस्तांतरण","pin"]],campa:[["s-campa","अवलोकन","grid"],["apo","Campa APO 2026-27","sprout"],["apo28","Campa APO 2027-28","sprout"]]};
$("#secnav").innerHTML=SECS.map(s=>'<a href="#s-'+s.id+'" data-v="s-'+s.id+'">'+ico(s.icon)+'<span class="lbl">'+s.hi+'</span><span class="n" id="n-s-'+s.id+'"></span></a>'+
  (SUBTABS[s.id]?'<div class="subnav" data-group="'+s.id+'">'+SUBTABS[s.id].slice(1).map(t=>'<a href="#'+t[0]+'" data-v="'+t[0]+'">'+ico(t[2])+'<span class="lbl">'+t[1]+'</span><span class="n" id="n-'+t[0]+'"></span></a>').join("")+'</div>':"")).join("");
function subtabsHTML(group,active){return'<nav class="subtabs" aria-label="उप-विभाग">'+SUBTABS[group].map(t=>'<a href="#'+t[0]+'"'+(t[0]===active?' aria-current="page"':"")+'>'+ico(t[2])+'<span>'+t[1]+'</span></a>').join("")+'</nav>'}
const HOOKS={render:[],dated:[],attn:[],route:[]};

const VIEWS=["fca","fra","wp","docs","office","wdoc","wsheet","ntpc","apo","apo28","update","home","tasks","letter","note","tools","inward","register","file","rti","court","fc","insp","leave","meet","contacts","google","guide","bill","estab","campa","por","audit",...SECS.map(s=>"s-"+s.id)];
function route(){const [h0,param]=location.hash.slice(1).split("/");const v=VIEWS.includes(h0)?h0:"home";
  document.querySelectorAll("section.view").forEach(s=>s.hidden=s.id!=="v-"+v);
  document.querySelectorAll("nav.side a").forEach(a=>{if(a.dataset.v===v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  const a=document.querySelector('nav.side a[data-v="'+v+'"]');$("#where").textContent=a?(a.querySelector(".lbl")||a).textContent.trim():(typeof REG!=="undefined"&&REG[v]?REG[v].title:"");
  const grp=Object.keys(SUBTABS).find(g=>SUBTABS[g].some(t=>t[0]===v));
  document.querySelectorAll(".subnav").forEach(n=>n.classList.toggle("open",n.dataset.group===grp));
  if(grp){const p=document.querySelector('nav.side a[data-v="s-'+grp+'"]');if(p&&v!=="s-"+grp)p.classList.add("parent-open")}
  document.querySelectorAll("nav.side a.parent-open").forEach(a=>{if(!grp||a.dataset.v!=="s-"+grp)a.classList.remove("parent-open")});
  HOOKS.route.forEach(f=>{try{f(v,param?decodeURIComponent(param):"")}catch(e){console.error(e)}});
  closeMenu();if(!param)window.scrollTo(0,0)}
addEventListener("hashchange",route);
document.addEventListener("click",e=>{const g=e.target.closest("[data-go]");if(g)location.hash=g.dataset.go});
function closeMenu(){$("#side").classList.remove("open");$("#menubtn").setAttribute("aria-expanded","false")}
$("#menubtn").onclick=e=>{e.stopPropagation();const o=$("#side").classList.toggle("open");$("#menubtn").setAttribute("aria-expanded",o)};
document.addEventListener("click",e=>{if($("#side").classList.contains("open")&&!e.target.closest("#side")&&!e.target.closest("#menubtn"))closeMenu()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu()});

/* ---------- tasks ---------- */
const PRI={high:["उच्च","high"],mid:["सामान्य","mid"],low:["कम",""]};
let filter="open";
function dueState(t){if(t.done)return"done";if(!t.due)return"none";const td=isoToday();return t.due<td?"over":t.due===td?"today":"later"}
function dueBadgeISO(iso){if(!iso)return"";const td=isoToday();if(iso<td)return'<span class="pill over">'+fmt(iso)+' · देर</span>';if(iso===td)return'<span class="pill today">आज</span>';const n=daysBetween(td,iso);return'<span class="pill'+(n<=3?" mid":"")+'">'+fmt(iso)+(n<=7?" · "+n+" दिन":"")+'</span>'}
function dueBadge(t){return t.done?'<span class="pill ok">पूर्ण</span>':dueBadgeISO(t.due)}
const priIdx=p=>["high","mid","low"].indexOf(p);
function sortTasks(a){return a.sort((x,y)=>(x.done-y.done)||((x.due||"9999")<(y.due||"9999")?-1:(x.due||"9999")>(y.due||"9999")?1:0)||(priIdx(x.pri)-priIdx(y.pri)))}
function renderTasks(){
  const all=sortTasks(tasks());
  const list=all.filter(t=>filter==="all"||(filter==="done"?t.done:filter==="open"?!t.done:dueState(t)===filter));
  const ul=$("#t-list");
  if(mode==="loading"){ul.innerHTML='<li class="empty">कार्य लोड हो रहे हैं…</li>';return}
  if(!list.length){ul.innerHTML='<li class="empty"><b>'+(all.length?"इस फ़िल्टर में कोई कार्य नहीं":"अभी कोई कार्य नहीं")+'</b>'+(all.length?"दूसरा फ़िल्टर चुनें।":'ऊपर कार्य लिखकर “जोड़ें” दबाएँ।')+'</li>';return}
  ul.innerHTML=list.map(t=>'<li class="task'+(t.done?" done":"")+'" data-id="'+esc(t.id)+'"><input type="checkbox" aria-label="पूर्ण" '+(t.done?"checked":"")+'><div class="t">'+esc(t.title)+(t.sec?'<span class="meta" style="display:block">'+esc(secName(t.sec))+'</span>':"")+'</div><span class="pr">'+(t.pri!=="low"?'<span class="pill '+PRI[t.pri||"mid"][1]+'">'+PRI[t.pri||"mid"][0]+'</span>':"")+'</span><div class="actions" style="flex-wrap:nowrap">'+dueBadge(t)+(t.due&&!t.done?'<button class="ghost" data-cal title="कैलेंडर में जोड़ें" aria-label="कैलेंडर में जोड़ें">📅</button>':"")+'<button class="ghost" aria-label="हटाएँ" data-del>✕</button></div></li>').join("");
}
$("#t-list").addEventListener("change",e=>{const li=e.target.closest(".task");const t=tasks().find(x=>x.id===li.dataset.id);if(t)put({...t,done:e.target.checked})});
$("#t-list").addEventListener("click",e=>{const li=e.target.closest(".task");if(!li)return;const t=tasks().find(x=>x.id===li.dataset.id);if(!t)return;
  if(e.target.closest("[data-del]")){del(t.id);toast("कार्य हटाया गया")}
  if(e.target.closest("[data-cal]"))addToCalendar(t.title,t.due,"")});
$("#t-filters").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;filter=b.dataset.f;document.querySelectorAll("#t-filters button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderTasks()});
$("#t-due").value=isoToday();
$("#task-form").addEventListener("submit",e=>{e.preventDefault();const title=$("#t-title").value.trim();if(!title)return;
  addTask(title,$("#t-due").value,$("#t-pri").value,$("#t-sec").value);$("#t-title").value="";toast("कार्य जोड़ा गया")});
function addTask(title,due,pri,sec){put({id:uid(),kind:"task",title,due:due||"",pri:pri||"mid",sec:sec||"",done:false,createdAt:Date.now()})}

/* ---------- contact pickers ---------- */
const contactAddr=c=>(c.addr&&c.addr.trim())?c.addr.trim():[c.name,c.office].filter(Boolean).join(",\n");
function fillPickers(){const C=contacts();
  [["#l-topick","डायरी से “प्रति” जोड़ें…"],["#l-ccpick","डायरी से प्रतिलिपि जोड़ें…"]].forEach(([s,ph])=>{
    $(s).innerHTML='<option value="">'+(C.length?ph:"डायरी खाली है: “फ़ोन / पता डायरी” में पते जोड़ें")+'</option>'+C.map(c=>'<option value="'+esc(c.id)+'">'+esc([c.name,c.office].filter(Boolean).join(", "))+'</option>').join("")})}
$("#l-topick").onchange=e=>{const c=contacts().find(x=>x.id===e.target.value);if(c){$("#l-to").value=contactAddr(c);renderLetter()}e.target.value=""};
$("#l-ccpick").onchange=e=>{const c=contacts().find(x=>x.id===e.target.value);if(c){const v=$("#l-cc").value.trim();$("#l-cc").value=(v?v+"\n":"")+contactAddr(c).replace(/\n/g," ")+" की ओर सूचनार्थ।";renderLetter()}e.target.value=""};

/* ---------- letter ---------- */
const F=["type","no","date","pno","place","to","subj","refs","body","encl","cc","sign","office","contact"];
const SAMPLE={type:"पत्र",place:"रायगढ़",office:"कार्यालय वनमण्डलाधिकारी, रायगढ़ वनमण्डल, रायगढ़ (छ.ग.)",contact:"☎ 07762-224426 (O), 07762-222178 (R), 07762-226047 (F) E-mail: dfo-raigarh.cg@gov.in",
no:"1703",date:"20/11/2026",pno:"1704",to:"मुख्य वन संरक्षक,\nबिलासपुर वृत्त,\nबिलासपुर (छ.ग.)",
subj:"Submission of yearly compliance report of Stage-II forest clearance of forest land.",
refs:"आवेदक संस्थान महाप्रबंधक, एस.ई.सी.एल. रायगढ़ का पत्र क्रमांक/SECL/RGH/SAM/BRD/BIJ/L&R/E&F/2026/2538 दिनांक 08.10.2026\nउप वनमण्डलाधिकारी घरघोड़ा का पृ. क्रमांक/शि.लि./1496 एवं 1497 दिनांक 20.11.2026\nवन परिक्षेत्राधिकारी, घरघोड़ा का पत्र क्रमांक/घरघोड़ा दिनांक/3383 एवं 3384 दिनांक 20.11.2026",
body:"उपरोक्त विषयांतर्गत आवेदक संस्थान महाप्रबंधक, एस.ई.सी.एल. रायगढ़ द्वारा बरौद ओपन कास्ट माईंस में प्राप्त स्वीकृत प्रकरण रकबा 19.001 हे., रकबा 123.899 हे. तथा रकबा 238.373 हे. क्षेत्र के लिए भारत सरकार, पर्यावरण वन एवं जलवायु परिवर्तन मंत्रालय द्वारा प्राप्त अंतिम चरण स्वीकृति का पालन प्रतिवेदन इस कार्यालय को संदर्भित पत्र क्रमांक–1 के माध्यम से प्रेषित किया गया है।\n\nअतः आवेदक संस्थान द्वारा प्रेषित पालन प्रतिवेदन को सत्यापन हेतु उप वनमण्डलाधिकारी घरघोड़ा को कार्यालयीन पत्र क्रमांक/तक.अधि./3321 दिनांक 20.11.2026 द्वारा प्रेषित किया गया था। संदर्भित पत्र क्रमांक–2 एवं 03 के माध्यम से बरौद ओपन कास्ट माईंस में प्राप्त स्वीकृत प्रकरण रकबा 19.001 हे., रकबा 123.899 हे. तथा रकबा 238.373 हे. का पालन प्रतिवेदन को मौका निरीक्षण के आधार पर सत्यापन किया गया है। अतः सत्यापित पालन प्रतिवेदन अग्रिम कार्यवाही हेतु सादर संप्रेषित है।",
encl:"सत्यापित पालन प्रतिवेदन।",
cc:"अपर प्रधान मुख्य वन संरक्षक, (भू–प्रबंध/वन (सं एवं सं.)अ.) अटल नगर नवा रायपुर छ.ग. की ओर सूचनार्थ संप्रेषित।\nउप वनमण्डलाधिकारी, घरघोड़ा की ओर सूचनार्थ एवं आवश्यक कार्यवाही हेतु अग्रेषित।\nमहाप्रबंधक, एस.ई.सी.एल. रायगढ़ की ओर सूचनार्थ प्रेषित।",
sign:"वनमण्डलाधिकारी\nरायगढ़ वनमण्डल, रायगढ़"};
let editingId=null;
const val=k=>$("#l-"+k).value;
function setForm(o){F.forEach(k=>$("#l-"+k).value=o[k]??(k==="type"?"पत्र":k==="place"?"रायगढ़":""));renderLetter()}
function letterHTML(forCopy){
  const o={};F.forEach(k=>o[k]=val(k));
  const yr=(o.date.split(/[\/.]/)[2])||new Date().getFullYear();const place=o.place||"";
  const ink=t=>forCopy?esc(t):'<span class="ink">'+esc(t)+'</span>';
  const S=forCopy?{hd:'style="text-align:center;font-size:18pt"',box:'style="border:1px solid #000;text-align:center;font-size:10pt;padding:3px"',dt:'style="text-align:center;font-size:14pt"',
    tbl:'style="border-collapse:collapse;width:100%"',td:'style="border:none;vertical-align:top;padding:2px 4px"',bd:'style="text-indent:48pt;text-align:justify"',sig:'style="text-align:right"',to:'style="margin-left:72pt"'}:{};
  const g=k=>S[k]||"";
  const lr=(a,b)=>forCopy?'<table '+g("tbl")+'><tr><td '+g("td")+'>'+a+'</td><td '+g("td").replace('"','"text-align:right;')+'>'+b+'</td></tr></table>':'<div class="lr"><span>'+a+'</span><span>'+b+'</span></div>';
  const kv=(k,v)=>forCopy?'<tr><td '+g("td").replace('"','"width:15%;')+'><b>'+k+'</b></td><td '+g("td")+'>'+v+'</td></tr>':'<b>'+k+'</b><div>'+v+'</div>';
  const kvWrap=inner=>forCopy?'<table '+g("tbl")+'>'+inner+'</table>':'<div class="kv">'+inner+'</div>';
  const ol=arr=>forCopy?arr.map((x,i)=>(i+1)+". "+esc(x)).join("<br>"):'<ol>'+arr.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ol>';
  const refs=lines(o.refs),cc=lines(o.cc);const paras=o.body.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
  const sign=forCopy?'<p '+g("sig")+'><br><br><b>'+esc(o.sign).replace(/\n/g,"<br>")+'</b></p>':'<div class="sig">'+esc(o.sign)+'</div>';
  const typeLine=o.type&&o.type!=="पत्र"?(forCopy?'<p '+g("dt")+'><b><u>'+esc(o.type)+'</u></b></p>':'<div class="dtype"><u>'+esc(o.type)+'</u></div>'):"";
  let h='<p '+(forCopy?g("hd"):'class="hd"')+'>'+(forCopy?'<b><u>'+esc(o.office)+'</u></b>':esc(o.office))+'</p>';
  if(o.contact)h+=forCopy?'<table '+g("tbl")+'><tr><td '+g("box")+'>'+esc(o.contact)+'</td></tr></table>':'<div class="box">'+esc(o.contact)+'</div>';
  if(o.type==="आदेश"||o.type==="परिपत्र")h+=typeLine;
  h+=lr('क्रमांक/तक.अधि./ '+ink(o.no),'/'+esc(yr)+'/'+esc(place)+', दिनांक – '+ink(o.date));
  if(o.type!=="आदेश"&&o.type!=="परिपत्र")h+=typeLine;
  if(o.to.trim())h+='<p>प्रति,</p>'+(forCopy?'<p '+g("to")+'>'+esc(o.to).replace(/\n/g,"<br>")+'</p>':'<div class="to">'+esc(o.to)+'</div>');
  let kvs="";if(o.subj.trim())kvs+=kv('विषय :–','<b>'+esc(o.subj)+'</b>');if(refs.length)kvs+=kv('संदर्भ :–',ol(refs));if(kvs)h+=kvWrap(kvs);
  if(kvs)h+=forCopy?'<p style="text-align:center">--------------</p>':'<div class="rule">––––––––</div>';
  h+=paras.map(p=>'<p '+(forCopy?g("bd"):'class="bd"')+'>'+esc(p)+'</p>').join("");
  if(o.encl)h+=kvWrap(kv('संलग्न :–','<b>'+esc(o.encl)+'</b>'));
  h+=sign;
  if(cc.length){h+=forCopy?'<p><br></p>':'<hr>';h+=lr('पृ. क्रमांक/तक.अधि./ '+ink(o.pno),'/'+esc(yr)+'/'+esc(place)+', दिनांक :- '+ink(o.date));h+=kvWrap(kv('प्रतिलिपि :–',ol(cc)));h+=sign}
  return h;
}
function renderLetter(){$("#l-sheet").innerHTML=letterHTML(false)}
$("#l-form").addEventListener("input",renderLetter);$("#l-type").addEventListener("change",renderLetter);
$("#l-todaybtn").onclick=()=>{$("#l-date").value=fmt(isoToday());renderLetter()};
$("#l-sample").onclick=()=>{editingId=null;setForm(SAMPLE);toast("नमूना पत्र भरा गया")};
function nextNo(){const n=letters().map(l=>Math.max(parseInt(l.no)||0,parseInt(l.pno)||0));return n.length?Math.max(...n)+1:""}
const fixed=()=>({office:val("office")||SAMPLE.office,contact:val("contact")||SAMPLE.contact,sign:val("sign")||SAMPLE.sign,place:val("place")||"रायगढ़"});
function blankLetter(extra){const n=nextNo();return{...fixed(),type:"पत्र",no:n?String(n):"",pno:n?String(n+1):"",date:fmt(isoToday()),...extra}}
$("#l-new").onclick=()=>{editingId=null;setForm(blankLetter({type:val("type")}));toast("नया दस्तावेज़: क्रमांक और तारीख अपने-आप भरे गए")};
$("#l-save").onclick=()=>{if(!val("subj").trim()&&!val("body").trim()){toast("पहले विषय या विवरण लिखें");return}
  const o={};F.forEach(k=>o[k]=val(k));const id=editingId||uid();const old=letters().find(x=>x.id===id)||{};editingId=id;
  put({...old,...o,id,kind:"letter",reply:old.reply||"",savedAt:old.savedAt||Date.now()});toast("जावक रजिस्टर में सहेजा गया")};
function copyRich(html,el){
  const text=el.innerText;
  const fallback=()=>{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);toast("चुन लिया गया है, अब Copy दबाएँ")};
  try{if(window.ClipboardItem&&navigator.clipboard?.write){
      navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([html],{type:"text/html"}),"text/plain":new Blob([text],{type:"text/plain"})})])
      .then(()=>toast("कॉपी हो गया। Word या Google Docs में पेस्ट करें"),()=>navigator.clipboard.writeText(text).then(()=>toast("सादा टेक्स्ट कॉपी हुआ"),fallback));
    }else if(navigator.clipboard?.writeText){navigator.clipboard.writeText(text).then(()=>toast("सादा टेक्स्ट कॉपी हुआ"),fallback)}else fallback();
  }catch(e){fallback()}}
$("#l-copy").onclick=()=>copyRich('<div style="font-family:Arial;font-size:12pt">'+letterHTML(true)+'</div>',$("#l-sheet"));
$("#l-gdoc").onclick=e=>makeGDoc((val("type")||"पत्र")+" "+val("no")+" – "+(val("subj")||"").slice(0,70),'<div style="font-family:Arial;font-size:12pt">'+letterHTML(true)+'</div>',$("#l-msg"),e.currentTarget);
$("#l-aibtn").onclick=async e=>{const q=$("#l-ai").value.trim();if(!q){toast("पहले लिखें कि कैसा पत्र चाहिए");return}
  const b=e.currentTarget;b.disabled=true;b.textContent="AI लिख रहा है…";
  try{const r=(await aiCall("letter",q,{office:val("office")||SAMPLE.office,type:val("type")})).data;
    if(!r||typeof r!=="object")throw{code:"invalid_json"};
    editingId=null;setForm(blankLetter({type:["पत्र","आदेश","ज्ञापन","परिपत्र","स्मरण पत्र"].includes(r.type)?r.type:val("type"),to:String(r.to||""),subj:String(r.subj||""),refs:String(r.refs||""),body:String(r.body||""),encl:String(r.encl||""),cc:String(r.cc||"")}));
    toast("मसौदा तैयार: एक बार पढ़कर सुधार लें")}catch(err){toast(aiErr(err))}
  b.disabled=false;b.textContent="AI से भरें"};
setForm(SAMPLE);

/* ---------- notesheet ---------- */
const NF=["file","sec","subj","paras","margin","prop","by","date","chain","office"];
const NSAMPLE={office:"कार्यालय वनमण्डलाधिकारी, रायगढ़ वनमण्डल, रायगढ़ (छ.ग.)",file:"तक.अधि./व.सं./2026/117",sec:"तकनीकी शाखा",date:"20/11/2026",
subj:"बरौद ओपन कास्ट माईंस (एस.ई.सी.एल.) के Stage-II वन स्वीकृति का वार्षिक पालन प्रतिवेदन प्रेषित करने बाबत्।",
paras:"आवेदक संस्थान महाप्रबंधक, एस.ई.सी.एल. रायगढ़ का पत्र क्रमांक SECL/RGH/SAM/BRD/BIJ/L&R/E&F/2026/2538 दिनांक 08.10.2026 पत्राचार पृष्ठ पर अवलोकनीय है, जिसके माध्यम से बरौद ओपन कास्ट माईंस के स्वीकृत प्रकरण रकबा 19.001 हे., 123.899 हे. तथा 238.373 हे. का वार्षिक पालन प्रतिवेदन प्रेषित किया गया है।\n\nपालन प्रतिवेदन का सत्यापन उप वनमण्डलाधिकारी घरघोड़ा से कराया गया। सत्यापन प्रतिवेदन उनके पृ. क्रमांक/शि.लि./1496 एवं 1497 दिनांक 20.11.2026 द्वारा प्राप्त हुआ है, जिसमें मौका निरीक्षण के आधार पर पालन प्रतिवेदन सही पाया गया है।\n\nसत्यापित पालन प्रतिवेदन मुख्य वन संरक्षक, बिलासपुर वृत्त, बिलासपुर को प्रेषित किए जाने हेतु पत्र का प्रारूप अनुमोदनार्थ संलग्न है।",
margin:"पृ. 1–14/प.\nपृ. 15–16/प.\nप्रारूप संलग्न",prop:"अतः प्रकरण अवलोकन एवं प्रारूप पत्र पर अनुमोदन हेतु सादर प्रस्तुत है।",
by:"सहायक ग्रेड–2\nतकनीकी शाखा",chain:"उप वनमण्डलाधिकारी (मुख्यालय)\nवनमण्डलाधिकारी, रायगढ़"};
const nv=k=>$("#n-"+k).value;
const noteBlank=()=>({office:nv("office")||NSAMPLE.office,by:nv("by")||NSAMPLE.by,chain:nv("chain")||NSAMPLE.chain,sec:nv("sec")||"",prop:"अतः प्रकरण अवलोकनार्थ एवं आदेशार्थ सादर प्रस्तुत है।",date:fmt(isoToday())});
let noteId=null;
function setNote(o){NF.forEach(k=>$("#n-"+k).value=o[k]??"");renderNote()}
function noteHTML(forCopy){
  const o={};NF.forEach(k=>o[k]=nv(k));
  const paras=o.paras.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);const mg=o.margin.split("\n");const chain=lines(o.chain);
  const ink=t=>forCopy?"<b>"+esc(t)+"</b>":'<span class="ink">'+esc(t)+'</span>';
  if(forCopy){
    const td='style="border:none;vertical-align:top;padding:4px 8px"';const tdj='style="border:none;vertical-align:top;padding:4px 8px;text-align:justify"';
    const tm='style="border:none;border-right:1.5pt solid #c0392b;vertical-align:top;padding:4px 8px;width:18%;font-size:10pt"';
    let h='<p style="text-align:center;font-size:16pt"><b><u>'+esc(o.office)+'</u></b></p><p style="text-align:center;font-size:14pt"><b>नोटशीट</b></p>';
    h+='<table style="border-collapse:collapse;width:100%;border-top:1pt solid #000;border-bottom:1pt solid #000"><tr><td '+td+'>नस्ती क्रमांक: <b>'+esc(o.file)+'</b></td><td style="border:none;text-align:right;padding:4px 8px">शाखा: '+esc(o.sec)+'</td></tr></table>';
    h+='<table style="border-collapse:collapse;width:100%"><tr><td '+tm+'></td><td '+td+'><b>विषय :–</b> <b>'+esc(o.subj)+'</b></td></tr>';
    paras.forEach((p,i)=>h+='<tr><td '+tm+'>'+esc(mg[i]||"")+'</td><td '+tdj+'><b>'+(i+1)+'.</b> '+esc(p)+'</td></tr>');
    if(o.prop)h+='<tr><td '+tm+'></td><td '+td+'><p style="text-indent:36pt">'+esc(o.prop)+'</p></td></tr>';
    h+='<tr><td '+tm+'></td><td '+td+'><p style="text-align:right"><br><br><b>'+esc(o.by).replace(/\n/g,"<br>")+'</b><br>दिनांक: '+esc(o.date)+'</p></td></tr>';
    chain.forEach(c=>h+='<tr><td '+tm+'></td><td '+td+'><p style="text-align:right"><br><br><b>'+esc(c)+'</b></p></td></tr>');
    return h+'</table>';}
  let h='<div class="hd">'+esc(o.office)+'</div><div class="ttl">नोटशीट</div>';
  h+='<div class="meta2"><span>नस्ती क्रमांक: '+ink(o.file)+'</span><span>शाखा: '+esc(o.sec)+'</span></div>';
  h+='<div class="grid2"><div class="mg"></div><div class="tx" style="padding-top:.6em"><p><b>विषय :–</b> <b>'+esc(o.subj)+'</b></p></div>';
  paras.forEach((p,i)=>h+='<div class="mg">'+esc(mg[i]||"")+'</div><div class="tx"><p><span class="k">'+(i+1)+'.</span>'+esc(p)+'</p></div>');
  if(o.prop)h+='<div class="mg"></div><div class="tx"><p style="text-indent:2.5em">'+esc(o.prop)+'</p></div>';
  h+='<div class="mg"></div><div class="tx"><div class="sign2">'+esc(o.by)+'<span class="dt">दिनांक: '+ink(o.date)+'</span></div></div>';
  chain.forEach(c=>h+='<div class="mg"></div><div class="tx fw"><div class="sign2" style="margin-top:2em">'+esc(c)+'</div></div>');
  return h+'</div>';}
function renderNote(){$("#n-sheet").innerHTML=noteHTML(false)}
function renderNotes(){const N=notes();
  $("#n-saved").innerHTML=N.length?N.map(n=>'<li data-id="'+esc(n.id)+'"><span class="t">'+esc(n.subj||"(बिना विषय)")+'<span class="meta" style="display:block">'+esc(n.file)+' · '+esc(n.date)+'</span></span><span style="white-space:nowrap"><button class="sm" data-open>खोलें</button> <button class="ghost" data-del aria-label="हटाएँ">✕</button></span></li>').join(""):'<li class="meta">अभी कोई नोटशीट सहेजी नहीं गई।</li>'}
$("#n-form").addEventListener("input",renderNote);
$("#n-saved").addEventListener("click",e=>{const li=e.target.closest("li[data-id]");if(!li)return;const n=notes().find(x=>x.id===li.dataset.id);if(!n)return;
  if(e.target.closest("[data-open]")){noteId=n.id;setNote(n);window.scrollTo(0,0);toast("नोटशीट खुली")}
  if(e.target.closest("[data-del]")){del(n.id);if(noteId===n.id)noteId=null;toast("नोटशीट हटाई गई")}});
$("#n-sample").onclick=()=>{noteId=null;setNote(NSAMPLE);toast("नमूना नोटशीट भरी गई")};
$("#n-new").onclick=()=>{noteId=null;setNote(noteBlank());toast("नई नोटशीट")};
$("#n-save").onclick=()=>{if(!nv("subj").trim()){toast("पहले विषय लिखें");return}
  const o={};NF.forEach(k=>o[k]=nv(k));const id=noteId||uid();noteId=id;put({...o,id,kind:"note",savedAt:Date.now()});toast("नोटशीट सहेजी गई")};
$("#n-copy").onclick=()=>copyRich('<div style="font-family:Arial;font-size:12pt">'+noteHTML(true)+'</div>',$("#n-sheet"));
$("#n-gdoc").onclick=e=>makeGDoc("नोटशीट – "+(nv("subj")||"").slice(0,70),'<div style="font-family:Arial;font-size:12pt">'+noteHTML(true)+'</div>',$("#n-msg"),e.currentTarget);
$("#n-aibtn").onclick=async e=>{const q=$("#n-ai").value.trim();if(!q){toast("पहले लिखें कि टीप किस बारे में है");return}
  const b=e.currentTarget;b.disabled=true;b.textContent="AI लिख रहा है…";
  try{const r=(await aiCall("note",q)).data;
    if(!r||typeof r!=="object")throw{code:"invalid_json"};
    noteId=null;setNote({...noteBlank(),file:nv("file"),subj:String(r.subj||""),paras:String(r.paras||""),margin:String(r.margin||""),prop:String(r.prop||"")});
    toast("टीप तैयार: एक बार पढ़कर सुधार लें")}catch(err){toast(aiErr(err))}
  b.disabled=false;b.textContent="AI से भरें"};
setNote(NSAMPLE);

/* ---------- tools ---------- */
async function runTool(btn,out,task,text){const t=btn.textContent;btn.disabled=true;btn.textContent="काम चल रहा है…";out.textContent="AI लिख रहा है…";
  try{out.textContent=(await aiCall(task,text)).text}catch(e){out.textContent=aiErr(e)}
  btn.disabled=false;btn.textContent=t}
$("#kd-go").onclick=e=>{const s=$("#kd-in").value.trim();if(!s){toast("पहले टेक्स्ट पेस्ट करें");return}runTool(e.currentTarget,$("#kd-out"),"kruti",s)};
$("#tr-go").onclick=e=>{const s=$("#tr-in").value.trim();if(!s){toast("पहले टेक्स्ट पेस्ट करें");return}runTool(e.currentTarget,$("#tr-out"),$("#tr-mode").value,s)};
function copyPlain(el){const t=el.textContent;if(!t){toast("अभी कुछ कॉपी करने को नहीं");return}
  try{navigator.clipboard.writeText(t).then(()=>toast("कॉपी हो गया"),()=>{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);toast("चुन लिया गया है, अब Copy दबाएँ")})}catch(e){}}
$("#kd-copy").onclick=()=>copyPlain($("#kd-out"));$("#tr-copy").onclick=()=>copyPlain($("#tr-out"));

/* ---------- jāvak register ---------- */
let rFilter="all";
const letterIso=l=>dmyToIso(l.date)||(l.savedAt?isoOf(new Date(l.savedAt)):"");
const lateReply=l=>l.reply==="wait"&&letterIso(l)&&daysBetween(letterIso(l),isoToday())>=15;
function renderRegister(){
  const q=$("#r-q").value.trim().toLowerCase();const all=letters();
  const L=all.filter(l=>(rFilter==="all"||(rFilter==="wait"?l.reply==="wait":lateReply(l)))&&(!q||[l.no,l.subj,l.to,l.date,l.type].join(" ").toLowerCase().includes(q)));
  const em=$("#r-empty");em.hidden=L.length>0;em.innerHTML=!all.length?"<b>जावक रजिस्टर खाली है</b>“पत्र / आदेश” में दस्तावेज़ भरकर “जावक रजिस्टर में सहेजें” दबाएँ।":"<b>कोई पत्र नहीं मिला</b>दूसरा फ़िल्टर या शब्द चुनें।";
  $("#r-body").innerHTML=L.map(l=>{const late=lateReply(l);
    const rep=l.reply==="wait"?'<button class="st '+(late?"bad":"pend")+'" data-rep>'+(late?"स्मरण बाकी":"अपेक्षित")+'</button>':l.reply==="got"?'<button class="st done" data-rep>प्राप्त</button>':'<button class="st neutral" data-rep>—</button>';
    return '<tr data-id="'+esc(l.id)+'"><td class="num">'+esc(l.no)+'</td><td style="white-space:nowrap">'+esc(l.date)+'</td><td>'+esc(l.type||"पत्र")+'</td><td>'+esc((l.to||"").split("\n")[0])+'</td><td>'+esc(l.subj)+'</td><td>'+rep+'</td><td class="act"><div class="actions"><button class="sm" data-open>खोलें</button>'+(l.reply==="wait"?'<button class="sm" data-remind>स्मरण पत्र</button>':"")+'<button class="ghost" data-del aria-label="हटाएँ">✕</button></div></td></tr>'}).join("");
}
$("#r-q").addEventListener("input",renderRegister);
$("#r-filters").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;rFilter=b.dataset.f;document.querySelectorAll("#r-filters button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderRegister()});
$("#r-body").addEventListener("click",e=>{const tr=e.target.closest("tr");if(!tr)return;const l=letters().find(x=>x.id===tr.dataset.id);if(!l)return;
  if(e.target.closest("[data-rep]")){const nx={"":"wait",wait:"got",got:""}[l.reply||""];put({...l,reply:nx});toast(nx==="wait"?"जवाब अपेक्षित: 15 दिन बाद याद दिलाया जाएगा":nx==="got"?"जवाब प्राप्त":"जवाब की ज़रूरत नहीं")}
  if(e.target.closest("[data-open]")){editingId=l.id;setForm(l);location.hash="letter";toast("दस्तावेज़ खुला: बदलाव करके दोबारा सहेजें")}
  if(e.target.closest("[data-remind]")){editingId=null;
    setForm(blankLetter({type:"स्मरण पत्र",to:l.to,subj:l.subj,refs:"इस कार्यालय का पत्र क्रमांक/तक.अधि./"+(l.no||"—")+" दिनांक "+(l.date||"—").replace(/\//g,"."),body:"उपरोक्त विषयांतर्गत इस कार्यालय के संदर्भित पत्र द्वारा वांछित जानकारी/प्रतिवेदन चाहा गया था, जो आज दिनांक तक अप्राप्त है।\n\nअतः कृपया वांछित जानकारी/प्रतिवेदन तत्काल इस कार्यालय को उपलब्ध कराने का कष्ट करें।",encl:"",cc:l.cc||""}));
    location.hash="letter";toast("स्मरण पत्र तैयार")}
  if(e.target.closest("[data-del]")){del(l.id);toast("पत्र रजिस्टर से हटाया गया")}});

/* ---------- generic registers ---------- */
const S=(v,l,c)=>[v,l,c];
const REG={
 inward:{title:"आवक पत्र रजिस्टर",sub:"कार्यालय में आए पत्रों की प्रविष्टि, किसे सौंपा गया और निराकरण। 7 दिन से ज़्यादा लंबित पत्र डैशबोर्ड पर दिखेंगे।",newLabel:"नया आवक पत्र दर्ज करें",open:true,
  fields:[{k:"no",label:"आवक क्रमांक",w:"0 1 120px",def:()=>nextNum("inward","no")},{k:"rdate",label:"प्राप्ति दिनांक",type:"date",def:isoToday},{k:"from",label:"प्रेषक (कहाँ से आया)",req:1,w:"2 1 240px",ph:"जैसे: महाप्रबंधक, एस.ई.सी.एल. रायगढ़"},
   {k:"lno",label:"पत्र क्रमांक",ph:"जैसे: SECL/RGH/2026/2538"},{k:"ldate",label:"पत्र दिनांक",type:"date"},{k:"sec",label:"शाखा",type:"select",opts:SEC_OPTS},{k:"to",label:"किसे सौंपा (अधिकारी / लिपिक)",ph:"जैसे: सहायक ग्रेड–2"},
   {k:"subj",label:"विषय",req:1,w:"3 1 300px"},{k:"att",label:"स्कैन / PDF (वैकल्पिक)",type:"file"}],
  extraForm:'<div class="row"><label class="chk" style="flex:0 1 auto"><input type="checkbox" id="inward-mktask"> कार्य सूची में भी जोड़ें</label><label class="f" style="flex:0 1 180px">जवाब की अंतिम तिथि<input id="inward-taskdue" type="date"></label></div>',
  onCreate:r=>{if($("#inward-mktask").checked){addTask("आवक क्र. "+r.no+": "+r.subj+" ("+r.from+")",$("#inward-taskdue").value,"mid",r.sec);$("#inward-mktask").checked=false;$("#inward-taskdue").value="";return", कार्य सूची में भी जोड़ा"}},
  statusKey:"status",statuses:[S("pend","लंबित","pend"),S("done","निराकृत","done")],def:"pend",filterDef:"pend",onStatus:(r,v)=>({doneOn:v==="done"?isoToday():""}),
  sort:(a,b)=>(parseInt(b.no)||0)-(parseInt(a.no)||0)||(b.createdAt||0)-(a.createdAt||0),
  cols:[["आवक क्र.",r=>esc(r.no),"num"],["प्राप्ति",r=>esc(fmt(r.rdate))+(r.status!=="done"&&r.rdate&&daysBetween(r.rdate,isoToday())>7?'<span class="meta" style="color:var(--bad)">'+daysBetween(r.rdate,isoToday())+' दिन से</span>':"")],["प्रेषक / पत्र",r=>esc(r.from)+(r.lno||r.ldate?'<span class="meta">'+esc(r.lno)+(r.ldate?" दि. "+esc(fmt(r.ldate)):"")+'</span>':"")],["विषय",r=>esc(r.subj)+att(r)],["शाखा / सौंपा",r=>esc(secName(secOf(r)))+(r.to&&r.to!==secName(secOf(r))?'<span class="meta">'+esc(r.to)+'</span>':"")]],
  attn:r=>r.status!=="done"&&r.rdate&&daysBetween(r.rdate,isoToday())>7?"आवक क्र. "+r.no+" "+daysBetween(r.rdate,isoToday())+" दिन से लंबित":null,
  actions:[["जवाब लिखें",r=>{editingId=null;setForm(blankLetter({to:r.from.replace(/,\s*/g,",\n"),subj:r.subj,refs:"आपका पत्र क्रमांक "+(r.lno||"—")+(r.ldate?" दिनांक "+fmt(r.ldate).replace(/\//g,"."):""),body:"उपरोक्त विषयांतर्गत संदर्भित पत्र के माध्यम से ",encl:"",cc:""}));location.hash="letter";toast("जवाब का पत्र तैयार: विवरण भरें")}],
           ["नोटशीट",r=>{noteId=null;setNote({...noteBlank(),subj:r.subj,paras:r.from+" का पत्र क्रमांक "+(r.lno||"—")+(r.ldate?" दिनांक "+fmt(r.ldate).replace(/\//g,"."):"")+" (आवक क्र. "+r.no+", दिनांक "+fmt(r.rdate).replace(/\//g,".")+") पत्राचार पृष्ठ पर अवलोकनीय है, जिसमें \n\n",margin:"पृ.    /प."});location.hash="note";toast("नोटशीट शुरू: टीप पूरी करें")}]],
  csv:"aavak-register"},
 file:{title:"नस्ती (फ़ाइल) रजिस्टर",sub:"हर नस्ती अभी किसके पास है और कब भेजी गई। 7 दिन से ज़्यादा एक जगह रुकी नस्ती डैशबोर्ड पर दिखेगी।",newLabel:"नई नस्ती दर्ज करें",
  fields:[{k:"no",label:"नस्ती क्रमांक",req:1},{k:"subj",label:"विषय",req:1,w:"3 1 300px"},{k:"sec",label:"शाखा",type:"select",opts:SEC_OPTS},{k:"opened",label:"खुलने की तिथि",type:"date",def:isoToday},
   {k:"with",label:"अभी किसके पास",ph:"जैसे: उप वनमण्डलाधिकारी (मुख्यालय)"},{k:"sentOn",label:"कब भेजी गई",type:"date",def:isoToday},{k:"log",label:"आवाजाही का इतिहास",type:"textarea",w:"1 1 100%",ph:"हर बार नई लाइन: तारीख – किसको भेजी"}],
  statusKey:"status",statuses:[S("open","चालू","pend"),S("closed","बंद","done")],def:"open",filterDef:"open",
  cols:[["नस्ती क्र.",r=>esc(r.no),"num"],["विषय",r=>esc(r.subj)+(r.sec?'<span class="meta">'+esc(secName(secOf(r))||r.sec)+'</span>':"")],["अभी कहाँ",r=>esc(r.with)+(r.sentOn?'<span class="meta">'+esc(fmt(r.sentOn))+(r.status==="open"&&daysBetween(r.sentOn,isoToday())>7?' · '+daysBetween(r.sentOn,isoToday())+' दिन':"")+'</span>':"")]],
  attn:r=>r.status==="open"&&r.sentOn&&daysBetween(r.sentOn,isoToday())>7?"नस्ती "+r.no+" "+daysBetween(r.sentOn,isoToday())+" दिन से "+(r.with||"एक जगह")+" के पास":null,
  actions:[["आगे भेजें",r=>{const to=window.__moveTo?.(r);}]],
  csv:"nasti-register"},
 rti:{title:"RTI आवेदन रजिस्टर",sub:"प्राप्ति की तारीख से 30 दिन की समय सीमा अपने-आप गिनी जाती है।",newLabel:"नया RTI आवेदन दर्ज करें",
  fields:[{k:"no",label:"आवेदन क्रमांक",w:"0 1 140px",def:()=>nextNum("rti","no")},{k:"applicant",label:"आवेदक का नाम",req:1},{k:"rdate",label:"प्राप्ति दिनांक",type:"date",def:isoToday,req:1},
   {k:"subj",label:"माँगी गई जानकारी",req:1,w:"3 1 300px"},{k:"fee",label:"शुल्क / BPL",ph:"जैसे: ₹10 नकद"},{k:"replyDate",label:"उत्तर भेजने की तिथि",type:"date"}],
  statusKey:"status",statuses:[S("pend","लंबित","pend"),S("sent","उत्तर भेजा","done"),S("appeal","प्रथम अपील","bad")],def:"pend",filterDef:"pend",
  due:r=>r.status!=="sent"&&r.rdate?addDays(r.rdate,30):"",dueLabel:r=>"RTI "+(r.no||"")+": "+r.applicant,
  cols:[["क्र.",r=>esc(r.no),"num"],["आवेदक",r=>esc(r.applicant)+'<span class="meta">प्राप्त '+esc(fmt(r.rdate))+'</span>'],["जानकारी",r=>esc(r.subj)],["समय सीमा",r=>r.status==="sent"?'<span class="meta">उत्तर '+esc(fmt(r.replyDate))+'</span>':dueBadgeISO(addDays(r.rdate,30))]],
  csv:"rti-register"},
 court:{title:"कोर्ट केस / विधानसभा प्रश्न",sub:"पेशी की तारीख और जवाब भेजने की अंतिम तिथि। दोनों डैशबोर्ड और कैलेंडर में आती हैं।",newLabel:"नया प्रकरण / प्रश्न दर्ज करें",
  fields:[{k:"type",label:"प्रकार",type:"select",opts:[["case","कोर्ट केस"],["vs","विधानसभा प्रश्न"],["other","अन्य"]]},{k:"no",label:"प्रकरण / प्रश्न क्रमांक",req:1},{k:"court",label:"न्यायालय / सदन"},
   {k:"subj",label:"पक्षकार / विषय",req:1,w:"3 1 300px"},{k:"nextDate",label:"अगली पेशी",type:"date"},{k:"replyDue",label:"जवाब की अंतिम तिथि",type:"date"},{k:"notes",label:"टिप्पणी",type:"textarea",w:"1 1 100%"}],
  statusKey:"status",statuses:[S("open","चालू","pend"),S("closed","निराकृत","done")],def:"open",filterDef:"open",
  due:r=>r.status==="open"?[r.replyDue,r.nextDate].filter(Boolean).sort()[0]||"":"",dueLabel:r=>({case:"केस",vs:"वि.स. प्रश्न",other:"प्रकरण"}[r.type]||"केस")+" "+r.no+": "+r.subj,
  cols:[["क्रमांक",r=>esc(r.no)+'<span class="meta">'+esc({case:"कोर्ट केस",vs:"वि.स. प्रश्न",other:"अन्य"}[r.type]||"")+'</span>',"num"],["विषय",r=>esc(r.subj)+(r.court?'<span class="meta">'+esc(r.court)+'</span>':"")],["पेशी",r=>r.status==="open"?dueBadgeISO(r.nextDate):esc(fmt(r.nextDate))],["जवाब",r=>r.status==="open"?dueBadgeISO(r.replyDue):esc(fmt(r.replyDue))]],
  csv:"court-register"},
 fc:{title:"वन स्वीकृति (FC) प्रकरण",sub:"हर प्रकरण का रकबा, स्टेज, शर्तें और अगले वार्षिक पालन प्रतिवेदन की तारीख।",newLabel:"नया FC प्रकरण जोड़ें",
  fields:[{k:"name",label:"परियोजना / प्रकरण",req:1,w:"2 1 260px",ph:"जैसे: बरौद ओपन कास्ट माईंस"},{k:"agency",label:"आवेदक संस्था",ph:"जैसे: एस.ई.सी.एल. रायगढ़"},{k:"area",label:"रकबा (हे.)",type:"number",ph:"19.001"},
   {k:"stage",label:"स्टेज",type:"select",opts:[["proc","प्रक्रियाधीन"],["s1","Stage-I"],["s2","Stage-II (अंतिम)"]]},{k:"apNo",label:"स्वीकृति क्रमांक"},{k:"apDate",label:"स्वीकृति दिनांक",type:"date"},
   {k:"nextReport",label:"अगला पालन प्रतिवेदन",type:"date"},{k:"cond",label:"मुख्य शर्तें",type:"textarea",w:"1 1 100%",ph:"हर शर्त नई लाइन में: CA, NPV, फेंसिंग…"}],
  statusKey:"status",statuses:[S("active","सक्रिय","pend"),S("closed","बंद","done")],def:"active",filterDef:"active",
  due:r=>r.status==="active"?r.nextReport||"":"",dueLabel:r=>"FC पालन प्रतिवेदन: "+r.name,
  cols:[["प्रकरण",r=>esc(r.name)+'<span class="meta">'+esc(r.agency)+'</span>'],["रकबा",r=>r.area?esc(r.area)+" हे.":""],["स्टेज",r=>esc({proc:"प्रक्रियाधीन",s1:"Stage-I",s2:"Stage-II"}[r.stage]||"")+(r.apNo?'<span class="meta">'+esc(r.apNo)+(r.apDate?" · "+esc(fmt(r.apDate)):"")+'</span>':"")],["अगला प्रतिवेदन",r=>dueBadgeISO(r.nextReport)]],
  actions:[["कार्य बनाएँ",r=>{if(!r.nextReport){toast("पहले अगले प्रतिवेदन की तारीख भरें");return}addTask("FC पालन प्रतिवेदन: "+r.name+" ("+(r.area||"")+" हे.)",addDays(r.nextReport,-7),"high");toast("कार्य जोड़ा: तारीख से 7 दिन पहले")}]],
  csv:"fc-prakaran"},
 insp:{title:"मौका निरीक्षण",sub:"स्थल, तारीख, अधिकारी, टिप्पणी और फ़ोटो। यहीं से सत्यापन की नोटशीट शुरू करें।",newLabel:"नया निरीक्षण दर्ज करें",
  fields:[{k:"place",label:"स्थल",req:1,w:"2 1 240px",ph:"जैसे: कक्ष क्र. 524, घरघोड़ा परिक्षेत्र"},{k:"date",label:"निरीक्षण दिनांक",type:"date",def:isoToday},{k:"officer",label:"निरीक्षणकर्ता अधिकारी"},
   {k:"related",label:"संबंधित प्रकरण",ph:"जैसे: बरौद OCM, FC पालन"},{k:"notes",label:"टिप्पणी / पाया गया",type:"textarea",w:"1 1 100%",req:1},{k:"att",label:"फ़ोटो / PDF (वैकल्पिक)",type:"file"}],
  sort:(a,b)=>String(b.date).localeCompare(String(a.date)),
  cols:[["दिनांक",r=>esc(fmt(r.date))],["स्थल",r=>esc(r.place)+(r.related?'<span class="meta">'+esc(r.related)+'</span>':"")],["अधिकारी",r=>esc(r.officer)],["टिप्पणी",r=>esc(String(r.notes||"").slice(0,140))+(String(r.notes||"").length>140?"…":"")+att(r)]],
  actions:[["नोटशीट",r=>{noteId=null;setNote({...noteBlank(),subj:(r.related?r.related+" का ":"")+"मौका निरीक्षण प्रतिवेदन बाबत्।",paras:"दिनांक "+fmt(r.date).replace(/\//g,".")+" को "+(r.officer||"—")+" द्वारा "+r.place+" का मौका निरीक्षण किया गया।\n\n"+r.notes,margin:""});location.hash="note";toast("निरीक्षण से नोटशीट तैयार")}]],
  csv:"nirikshan"},
 leave:{title:"अवकाश रजिस्टर",sub:"कर्मचारियों के अवकाश। दिन अपने-आप गिने जाते हैं और ऊपर इस वर्ष का हिसाब दिखता है।",newLabel:"नया अवकाश दर्ज करें",
  fields:[{k:"emp",label:"कर्मचारी का नाम / पद",req:1,w:"2 1 220px"},{k:"type",label:"प्रकार",type:"select",opts:[["CL","आकस्मिक (CL)"],["EL","अर्जित (EL)"],["ML","चिकित्सा (मेडिकल)"],["OL","ऐच्छिक"],["other","अन्य"]]},
   {k:"from",label:"से",type:"date",def:isoToday,req:1},{k:"to",label:"तक",type:"date",def:isoToday,req:1},{k:"reason",label:"कारण",w:"2 1 220px"}],
  statusKey:"status",statuses:[S("applied","आवेदित","pend"),S("ok","स्वीकृत","done"),S("no","अस्वीकृत","bad")],def:"applied",filterDef:"all",
  sort:(a,b)=>String(b.from).localeCompare(String(a.from)),
  cols:[["कर्मचारी",r=>esc(r.emp)],["प्रकार",r=>esc(r.type)],["अवधि",r=>esc(fmt(r.from))+" – "+esc(fmt(r.to))+'<span class="meta">'+leaveDays(r)+' दिन</span>'],["कारण",r=>esc(r.reason)]],
  summary:()=>{const y=String(new Date().getFullYear());const m={};of("leave").filter(r=>r.status!=="no"&&String(r.from).startsWith(y)).forEach(r=>{const k=r.emp.trim();m[k]=m[k]||{};m[k][r.type]=(m[k][r.type]||0)+leaveDays(r)});
    const ks=Object.keys(m);return ks.length?'<div class="label">'+y+' में लिए गए अवकाश (दिन)</div><ul class="mini">'+ks.map(k=>'<li><span class="t">'+esc(k)+'</span><span>'+Object.entries(m[k]).map(([t,n])=>'<span class="pill">'+esc(t)+" "+n+'</span>').join(" ")+'</span></li>').join("")+'</ul>':""},
  csv:"avkash-register"},
 meet:{title:"बैठक और कार्यवृत्त",sub:"बैठक की तारीख, उपस्थित अधिकारी और निर्णय। हर निर्णय को एक बटन से कार्य सूची में डालें या कार्यवृत्त बनाएँ।",newLabel:"नई बैठक दर्ज करें",
  fields:[{k:"title",label:"बैठक का विषय",req:1,w:"2 1 260px"},{k:"date",label:"दिनांक",type:"date",def:isoToday},{k:"place",label:"स्थान"},
   {k:"who",label:"उपस्थित अधिकारी",type:"textarea",w:"1 1 100%",ph:"हर नाम नई लाइन में"},{k:"decisions",label:"निर्णय",type:"textarea",w:"1 1 100%",ph:"हर निर्णय नई लाइन में"}],
  sort:(a,b)=>String(b.date).localeCompare(String(a.date)),
  due:r=>r.date&&r.date>=isoToday()?r.date:"",dueLabel:r=>"बैठक: "+r.title,
  cols:[["दिनांक",r=>dueBadgeISO(r.date)||""],["विषय",r=>esc(r.title)+(r.place?'<span class="meta">'+esc(r.place)+'</span>':"")],["निर्णय",r=>lines(r.decisions).length+" निर्णय"]],
  actions:[["निर्णय → कार्य",r=>{const d=lines(r.decisions);if(!d.length){toast("पहले निर्णय लिखें");return}d.forEach(x=>addTask(x+" (बैठक "+fmt(r.date)+")","","mid"));toast(d.length+" कार्य जोड़े गए")}],
           ["कार्यवृत्त",r=>{editingId=null;setForm(blankLetter({type:"ज्ञापन",to:"",subj:r.title+" विषयक बैठक दिनांक "+fmt(r.date).replace(/\//g,".")+" का कार्यवृत्त।",refs:"",body:"दिनांक "+fmt(r.date).replace(/\//g,".")+" को "+(r.place||"इस कार्यालय")+" में "+r.title+" विषयक बैठक आयोजित की गई। बैठक में उपस्थित अधिकारी: "+lines(r.who).join(", ")+"।\n\nबैठक में निम्नलिखित निर्णय लिए गए:\n\n"+lines(r.decisions).map((x,i)=>(i+1)+". "+x).join("\n\n"),encl:"",cc:lines(r.who).map(x=>x+" की ओर सूचनार्थ एवं आवश्यक कार्यवाही हेतु।").join("\n")}));location.hash="letter";toast("कार्यवृत्त तैयार")}]],
  csv:"baithak"},
 bill:{title:"देयक (बिल) रजिस्टर",sub:"व्यय शाखा: प्राप्त देयक, पारित और भुगतान। ऊपर इस वित्तीय वर्ष का मद-वार हिसाब दिखता है। 15 दिन से लंबित देयक डैशबोर्ड पर आते हैं।",newLabel:"नया देयक दर्ज करें",
  fields:[{k:"no",label:"देयक क्रमांक",w:"0 1 120px",def:()=>nextNum("bill","no")},{k:"date",label:"प्राप्ति दिनांक",type:"date",def:isoToday},{k:"payee",label:"भुगतान किसे",req:1,w:"2 1 220px",ph:"फ़र्म / कर्मचारी का नाम"},
   {k:"head",label:"बजट मद",ph:"जैसे: कार्यालय व्यय / 2406-01"},{k:"purpose",label:"विवरण",req:1,w:"3 1 300px"},{k:"amount",label:"राशि (₹)",type:"number",req:1},{k:"token",label:"टोकन / वाउचर क्र."},{k:"paidOn",label:"भुगतान दिनांक",type:"date"}],
  statusKey:"status",statuses:[S("recv","प्राप्त","pend"),S("pass","पारित","neutral"),S("paid","भुगतान हुआ","done")],pend:["recv","pass"],def:"recv",filterDef:"all",onStatus:(r,v)=>v==="paid"&&!r.paidOn?{paidOn:isoToday()}:{},
  sort:(a,b)=>String(b.date).localeCompare(String(a.date))||(parseInt(b.no)||0)-(parseInt(a.no)||0),
  cols:[["क्र.",r=>esc(r.no),"num"],["दिनांक",r=>esc(fmt(r.date))],["भुगतान किसे",r=>esc(r.payee)+'<span class="meta">'+esc(r.purpose)+'</span>'],["मद",r=>esc(r.head)+(r.token?'<span class="meta">टोकन '+esc(r.token)+'</span>':"")],["राशि",r=>esc(rs(r.amount)),"amt"]],
  attn:r=>r.status!=="paid"&&r.date&&daysBetween(r.date,isoToday())>15?"देयक क्र. "+r.no+" ("+rs(r.amount)+") "+daysBetween(r.date,isoToday())+" दिन से लंबित":null,
  summary:()=>{const B=of("bill");if(!B.length)return"";const fy=fyStart();const sum=f=>B.filter(f).reduce((a,r)=>a+(+r.amount||0),0);const heads={};B.filter(r=>r.status==="paid"&&(r.paidOn||r.date)>=fy).forEach(r=>{const h=r.head||"(मद नहीं)";heads[h]=(heads[h]||0)+(+r.amount||0)});
    return'<div class="label">देयकों का हिसाब</div><div class="nums actions" style="margin:8px 0"><span class="pill mid">लंबित '+esc(rs(sum(r=>r.status!=="paid")))+'</span><span class="pill ok">इस वर्ष भुगतान '+esc(rs(sum(r=>r.status==="paid"&&(r.paidOn||r.date)>=fy)))+'</span></div>'+(Object.keys(heads).length?'<ul class="mini">'+Object.entries(heads).map(([h,v])=>'<li><span class="t">'+esc(h)+'</span><span style="font-variant-numeric:tabular-nums">'+esc(rs(v))+'</span></li>').join("")+'</ul>':"")},
  csv:"deyak-register"},
 estab:{title:"स्थापना प्रकरण",sub:"स्थापना शाखा: कर्मचारियों के वेतनवृद्धि, पदोन्नति, स्थानांतरण, पेंशन और विभागीय जाँच के प्रकरण। नियत तिथि डैशबोर्ड और कैलेंडर में आती है।",newLabel:"नया स्थापना प्रकरण",
  fields:[{k:"emp",label:"कर्मचारी का नाम / पद",req:1,w:"2 1 220px"},{k:"type",label:"प्रकरण का प्रकार",type:"select",opts:[["inc","वार्षिक वेतनवृद्धि"],["promo","पदोन्नति / समयमान"],["transfer","स्थानांतरण"],["pension","पेंशन / सेवानिवृत्ति"],["de","विभागीय जाँच"],["acr","गोपनीय प्रतिवेदन (ACR)"],["other","अन्य"]]},
   {k:"subj",label:"विवरण",w:"3 1 300px"},{k:"date",label:"प्रारंभ दिनांक",type:"date",def:isoToday},{k:"due",label:"नियत / अंतिम तिथि",type:"date"}],
  statusKey:"status",statuses:[S("pend","लंबित","pend"),S("done","निराकृत","done")],def:"pend",filterDef:"pend",
  due:r=>r.status==="pend"?r.due||"":"",dueLabel:r=>estabType(r.type)+": "+r.emp,
  cols:[["कर्मचारी",r=>esc(r.emp)],["प्रकार",r=>esc(estabType(r.type))],["विवरण",r=>esc(r.subj)],["तिथि",r=>r.status==="pend"?dueBadgeISO(r.due):esc(fmt(r.due))]],
  csv:"sthapna-prakaran"},
 campa:{title:"कैम्पा कार्य",sub:"कैम्पा शाखा: APO के कार्य, स्वीकृत राशि, व्यय और भौतिक प्रगति। स्वीकृत राशि से ज़्यादा व्यय डैशबोर्ड पर दिखेगा।",newLabel:"नया कैम्पा कार्य",
  fields:[{k:"work",label:"कार्य का नाम",req:1,w:"2 1 260px",ph:"जैसे: क्षतिपूर्ति वृक्षारोपण, कक्ष 524"},{k:"apo",label:"APO वर्ष",ph:"2026-27"},{k:"comp",label:"घटक",type:"select",opts:[["ca","क्षतिपूर्ति वृक्षारोपण (CA)"],["npv","NPV कार्य"],["cat","जलग्रहण क्षेत्र उपचार (CAT)"],["wl","वन्यप्राणी प्रबंधन"],["infra","अधोसंरचना"],["other","अन्य"]]},
   {k:"range",label:"परिक्षेत्र"},{k:"target",label:"भौतिक लक्ष्य",ph:"जैसे: 25 हे. / 27,500 पौधे"},{k:"sanct",label:"स्वीकृत राशि (₹)",type:"number"},{k:"spent",label:"व्यय (₹)",type:"number"},{k:"prog",label:"भौतिक प्रगति (%)",type:"number"}],
  statusKey:"status",statuses:[S("run","चालू","pend"),S("done","पूर्ण","done")],def:"run",filterDef:"run",
  cols:[["कार्य",r=>esc(r.work)+'<span class="meta">'+esc([campaComp(r.comp),r.range].filter(Boolean).join(" · "))+'</span>'],["APO",r=>esc(r.apo)],["व्यय / स्वीकृत",r=>esc(rs(r.spent))+" / "+esc(rs(r.sanct))+(+r.sanct?'<span class="meta"'+(+r.spent>+r.sanct?' style="color:var(--bad)"':"")+'>'+Math.round((+r.spent||0)*100/(+r.sanct))+'% वित्तीय</span>':""),"amt"],["भौतिक प्रगति",r=>{const p=Math.max(0,Math.min(100,+r.prog||0));return esc(r.target)+'<div class="bar2" title="'+p+'%"><i style="width:'+p+'%"></i></div><span class="meta">'+p+'%</span>'}]],
  attn:r=>r.status==="run"&&+r.sanct&&+r.spent>+r.sanct?"कैम्पा: "+r.work+" में स्वीकृत राशि से अधिक व्यय":null,
  summary:()=>{const C=of("campa");if(!C.length)return"";const by={};C.forEach(r=>{const k=r.apo||"(वर्ष नहीं)";by[k]=by[k]||[0,0];by[k][0]+=+r.sanct||0;by[k][1]+=+r.spent||0});
    return'<div class="label">APO वर्ष-वार राशि</div><ul class="mini">'+Object.entries(by).sort().reverse().map(([k,[s,e]])=>'<li><span class="t">'+esc(k)+'</span><span style="font-variant-numeric:tabular-nums">'+esc(rs(e))+" / "+esc(rs(s))+(s?" · "+Math.round(e*100/s)+"%":"")+'</span></li>').join("")+'</ul>'},
  csv:"campa-karya"},
 por:{title:"वन अपराध प्रकरण (POR)",sub:"राजस्व शाखा: वन अपराध, जप्ती, राजीनामा राशि और न्यायालय में प्रस्तुत प्रकरण।",newLabel:"नया वन अपराध प्रकरण",
  fields:[{k:"no",label:"POR / प्रकरण क्रमांक",req:1},{k:"date",label:"दिनांक",type:"date",def:isoToday},{k:"range",label:"परिक्षेत्र / बीट"},{k:"offender",label:"आरोपी",w:"2 1 200px"},
   {k:"type",label:"अपराध",type:"select",opts:[["cut","अवैध कटाई"],["transport","अवैध परिवहन"],["encroach","अतिक्रमण"],["mining","अवैध उत्खनन"],["wildlife","वन्यप्राणी अपराध"],["other","अन्य"]]},
   {k:"act",label:"धारा",ph:"जैसे: भा.व.अ. 1927 धारा 26"},{k:"seized",label:"जप्त सामग्री",w:"2 1 220px"},{k:"fine",label:"राजीनामा / वसूली राशि (₹)",type:"number"},{k:"nextDate",label:"अगली कार्यवाही / पेशी",type:"date"}],
  statusKey:"status",statuses:[S("inv","विवेचनाधीन","pend"),S("comp","राजीनामा","done"),S("court","न्यायालय में","bad"),S("closed","समाप्त","neutral")],pend:["inv","court"],def:"inv",filterDef:"all",
  due:r=>(r.status==="inv"||r.status==="court")?r.nextDate||"":"",dueLabel:r=>(/^POR/i.test(r.no)?"":"POR ")+r.no+": "+(r.offender||porType(r.type)),
  sort:(a,b)=>String(b.date).localeCompare(String(a.date)),
  cols:[["POR क्र.",r=>esc(r.no)+'<span class="meta">'+esc(fmt(r.date))+'</span>',"num"],["अपराध",r=>esc(porType(r.type))+'<span class="meta">'+esc([r.range,r.act].filter(Boolean).join(" · "))+'</span>'],["आरोपी / जप्ती",r=>esc(r.offender)+(r.seized?'<span class="meta">'+esc(r.seized)+'</span>':"")],["राशि",r=>+r.fine?esc(rs(r.fine)):"","amt"],["अगली तिथि",r=>(r.status==="inv"||r.status==="court")?dueBadgeISO(r.nextDate):""]],
  summary:()=>{const P=of("por");if(!P.length)return"";const c=s=>P.filter(r=>r.status===s).length;const f=P.filter(r=>r.status==="comp").reduce((a,r)=>a+(+r.fine||0),0);
    return'<div class="label">प्रकरणों की स्थिति</div><div class="actions" style="margin-top:8px"><span class="pill mid">विवेचनाधीन '+c("inv")+'</span><span class="pill high">न्यायालय में '+c("court")+'</span><span class="pill ok">राजीनामा '+c("comp")+' · '+esc(rs(f))+'</span><span class="pill">समाप्त '+c("closed")+'</span></div>'},
  csv:"van-apradh"},
 audit:{title:"ऑडिट कंडिकाएँ",sub:"अंकेक्षण शाखा: हर ऑडिट आपत्ति, उसकी राशि, उत्तर की अंतिम तिथि और निराकरण।",newLabel:"नई ऑडिट कंडिका",
  fields:[{k:"report",label:"ऑडिट प्रतिवेदन / वर्ष",req:1,ph:"जैसे: AG ऑडिट 2024-25"},{k:"agency",label:"ऑडिट दल",type:"select",opts:[["ag","महालेखाकार (AG)"],["lf","स्थानीय निधि संपरीक्षा"],["int","आंतरिक ऑडिट"],["other","अन्य"]]},{k:"para",label:"कंडिका क्र.",req:1,w:"0 1 120px"},
   {k:"amount",label:"आपत्ति राशि (₹)",type:"number"},{k:"due",label:"उत्तर की अंतिम तिथि",type:"date"},{k:"replyDate",label:"उत्तर भेजा",type:"date"},{k:"obj",label:"आपत्ति",type:"textarea",w:"1 1 100%",req:1}],
  statusKey:"status",statuses:[S("pend","लंबित","pend"),S("replied","उत्तर भेजा","neutral"),S("settled","निराकृत","done")],pend:["pend","replied"],def:"pend",filterDef:"pend",onStatus:(r,v)=>v==="replied"&&!r.replyDate?{replyDate:isoToday()}:{},
  due:r=>r.status==="pend"?r.due||"":"",dueLabel:r=>"ऑडिट कंडिका "+r.para+": "+r.report,
  cols:[["कंडिका",r=>esc(r.para),"num"],["प्रतिवेदन",r=>esc(r.report)+'<span class="meta">'+esc(({ag:"महालेखाकार",lf:"स्थानीय निधि",int:"आंतरिक",other:"अन्य"})[r.agency]||"")+'</span>'],["आपत्ति",r=>esc(String(r.obj||"").slice(0,140))+(String(r.obj||"").length>140?"…":"")],["राशि",r=>+r.amount?esc(rs(r.amount)):"","amt"],["उत्तर",r=>r.status==="pend"?dueBadgeISO(r.due):esc(fmt(r.replyDate))]],
  summary:()=>{const A=of("audit");if(!A.length)return"";const p=A.filter(r=>r.status!=="settled");return'<div class="label">लंबित कंडिकाएँ</div><div class="actions" style="margin-top:8px"><span class="pill mid">'+p.length+' कंडिकाएँ</span><span class="pill high">'+esc(rs(p.reduce((a,r)=>a+(+r.amount||0),0)))+' राशि</span></div>'},
  csv:"audit-kandika"},
 contacts:{title:"फ़ोन / पता डायरी",sub:"अधिकारियों और कार्यालयों के पते, फ़ोन और ईमेल। पत्र में “प्रति” और प्रतिलिपि यहीं से चुनी जा सकती है।",newLabel:"नया संपर्क जोड़ें",
  fields:[{k:"name",label:"पद / नाम",req:1,ph:"जैसे: मुख्य वन संरक्षक"},{k:"office",label:"कार्यालय / स्थान",ph:"जैसे: बिलासपुर वृत्त, बिलासपुर (छ.ग.)"},{k:"phone",label:"फ़ोन"},{k:"email",label:"ईमेल"},
   {k:"addr",label:"पत्र में पता (जैसा “प्रति” में लिखना है)",type:"textarea",w:"1 1 100%",ph:"मुख्य वन संरक्षक,\nबिलासपुर वृत्त,\nबिलासपुर (छ.ग.)"}],
  sort:(a,b)=>String(a.name).localeCompare(String(b.name),"hi"),
  cols:[["पद / नाम",r=>esc(r.name)+'<span class="meta">'+esc(r.office)+'</span>'],["फ़ोन",r=>'<span style="user-select:all">'+esc(r.phone)+'</span>'],["ईमेल",r=>'<span style="user-select:all">'+esc(r.email)+'</span>']],
  actions:[["पत्र लिखें",r=>{editingId=null;setForm(blankLetter({to:contactAddr(r),subj:"",refs:"",body:"",encl:"",cc:""}));location.hash="letter"}]],
  csv:"phone-diary"}
};
const estabType=v=>(REG.estab.fields[1].opts.find(o=>o[0]===v)||[,""])[1];
const campaComp=v=>(REG.campa.fields[2].opts.find(o=>o[0]===v)||[,""])[1];
const porType=v=>(REG.por.fields[4].opts.find(o=>o[0]===v)||[,""])[1];
function leaveDays(r){return r.from&&r.to?Math.max(1,daysBetween(r.from,r.to)+1):0}
function nextNum(kind,k){const n=of(kind).map(x=>parseInt(x[k])||0);return String((n.length?Math.max(...n):0)+1)}
function att(r){return r.attUrl&&String(r.attUrl).startsWith("/files/")?' <a class="att" href="'+esc(r.attUrl)+'" target="_blank" rel="noopener">📎 '+esc(r.attName||"फ़ाइल")+'</a>':""}
const regState={};const editing={};const pendingAtt={};
function fieldHTML(kind,f){const id=kind+"-"+f.k;const st=f.w?' style="flex:'+f.w+'"':"";const req=f.req?" required":"";const ph=f.ph?' placeholder="'+esc(f.ph)+'"':"";
  if(f.type==="textarea")return'<label class="f"'+st+'>'+f.label+'<textarea id="'+id+'" rows="3"'+req+ph+'></textarea></label>';
  if(f.type==="select")return'<label class="f"'+st+'>'+f.label+'<select id="'+id+'">'+f.opts.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join("")+'</select></label>';
  if(f.type==="file")return'<label class="f"'+st+'>'+f.label+'<input id="'+id+'" type="file" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"><span class="hint" id="'+id+'-st"></span></label>';
  return'<label class="f"'+st+'>'+f.label+'<input id="'+id+'" type="'+(f.type||"text")+'"'+(f.type==="number"?' step="any"':"")+req+ph+'></label>'}
function buildRegViews(){let h="";
  for(const [kind,c] of Object.entries(REG)){regState[kind]={filter:c.filterDef||"all",q:""};
    const st=c.statuses?'<div class="filters" role="group" aria-label="फ़िल्टर" data-filters="'+kind+'">'+c.statuses.map(s=>'<button aria-pressed="'+(c.filterDef===s[0])+'" data-f="'+s[0]+'">'+s[1]+'</button>').join("")+'<button aria-pressed="'+(!c.filterDef||c.filterDef==="all")+'" data-f="all">सभी</button></div>':'<div class="filters"></div>';
    h+='<section class="view" id="v-'+kind+'" hidden><div class="head"><div><h1>'+c.title+'</h1><p class="sub">'+c.sub+'</p></div><button data-csv="'+kind+'">Excel (.csv) में डाउनलोड</button></div>'+
      '<details class="newform"'+(c.open?" open":"")+' id="'+kind+'-det"><summary class="btn primary" style="background:var(--accent);color:var(--accent-fg);border-color:var(--accent)">＋ '+c.newLabel+'</summary>'+
      '<form class="panel" id="'+kind+'-form" autocomplete="off"><div class="row">'+c.fields.map(f=>fieldHTML(kind,f)).join("")+'</div>'+(c.extraForm||"")+
      '<div class="actions" style="margin-top:12px;justify-content:flex-end"><button type="button" class="ghost" id="'+kind+'-cancel" hidden>रद्द करें</button><button class="primary" type="submit" id="'+kind+'-submit">सहेजें</button></div></form></details>'+
      (c.summary?'<div class="panel" id="'+kind+'-summary" style="margin-bottom:16px" hidden></div>':"")+
      '<div class="panel"><div class="regtools">'+st+'<input placeholder="खोजें" id="'+kind+'-q" aria-label="खोजें"></div><div class="tablewrap"><table class="reg"><thead><tr>'+c.cols.map(x=>'<th>'+x[0]+'</th>').join("")+(c.statuses?'<th>स्थिति</th>':"")+'<th></th></tr></thead><tbody id="'+kind+'-body"></tbody></table></div><div class="empty" id="'+kind+'-empty" hidden></div></div></section>'}
  $("#regviews").outerHTML=h;
  for(const [kind,c] of Object.entries(REG)){
    resetReg(kind);
    $("#"+kind+"-form").addEventListener("submit",e=>{e.preventDefault();saveReg(kind)});
    $("#"+kind+"-cancel").onclick=()=>{resetReg(kind);toast("बदलाव रद्द")};
    $("#"+kind+"-q").addEventListener("input",e=>{regState[kind].q=e.target.value.trim().toLowerCase();renderReg(kind)});
    const fl=document.querySelector('[data-filters="'+kind+'"]');if(fl)fl.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;regState[kind].filter=b.dataset.f;fl.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderReg(kind)});
    c.fields.filter(f=>f.type==="file").forEach(f=>{$("#"+kind+"-"+f.k).addEventListener("change",async e=>{const file=e.target.files[0];const stl=$("#"+kind+"-"+f.k+"-st");if(!file)return;
      stl.textContent="अपलोड हो रहा है…";try{const fd=new FormData();fd.append("file",file);const r=await api("/api/upload",{method:"POST",body:fd});pendingAtt[kind]={attId:r.id,attUrl:r.url,attName:file.name};stl.textContent="✓ "+file.name+" जुड़ गई"}catch(err){pendingAtt[kind]=null;stl.textContent="अपलोड नहीं हुआ: "+(err&&err.message||"त्रुटि")+" (फ़ाइल 25 MB से छोटी रखें)"}})});
    $("#"+kind+"-body").addEventListener("click",e=>{const tr=e.target.closest("tr");if(!tr)return;const r=of(kind).find(x=>x.id===tr.dataset.id);if(!r)return;
      const s=e.target.closest("[data-st]");if(s){const L=c.statuses;const i=L.findIndex(x=>x[0]===r[c.statusKey]);const nx=L[(i+1)%L.length][0];put({...r,[c.statusKey]:nx,...(c.onStatus?c.onStatus(r,nx):{})});toast("स्थिति: "+L.find(x=>x[0]===nx)[1]);return}
      if(e.target.closest("[data-edit]")){editReg(kind,r);return}
      if(e.target.closest("[data-del]")){del(r.id);toast("प्रविष्टि हटाई गई");return}
      if(e.target.closest("[data-cal]")){const d=c.due(r);if(d)addToCalendar(c.dueLabel(r),d,"");return}
      const a=e.target.closest("[data-act]");if(a)c.actions[+a.dataset.act][1](r)});
  }
  $("#inward-taskdue").value=addDays(isoToday(),7);
}
function resetReg(kind){const c=REG[kind];editing[kind]=null;pendingAtt[kind]=null;
  c.fields.forEach(f=>{const el=$("#"+kind+"-"+f.k);if(f.type==="file"){el.value="";$("#"+kind+"-"+f.k+"-st").textContent="";return}el.value=f.def?f.def():(f.type==="select"?f.opts[0][0]:"")});
  $("#"+kind+"-submit").textContent="सहेजें";$("#"+kind+"-cancel").hidden=true}
function editReg(kind,r){const c=REG[kind];editing[kind]=r.id;pendingAtt[kind]=null;
  c.fields.forEach(f=>{const el=$("#"+kind+"-"+f.k);if(f.type==="file"){el.value="";$("#"+kind+"-"+f.k+"-st").textContent=r.attName?"अभी जुड़ी: "+r.attName+" (नई चुनें तो बदल जाएगी)":"";return}el.value=r[f.k]??""});
  $("#"+kind+"-det").open=true;$("#"+kind+"-submit").textContent="बदलाव सहेजें";$("#"+kind+"-cancel").hidden=false;$("#"+kind+"-det").scrollIntoView({behavior:"smooth",block:"start"})}
function saveReg(kind){const c=REG[kind];const o={};
  for(const f of c.fields){if(f.type==="file")continue;const v=$("#"+kind+"-"+f.k).value.trim();if(f.req&&!v){toast(f.label+" भरें");return}o[f.k]=v}
  const old=editing[kind]?of(kind).find(x=>x.id===editing[kind]):null;
  const r={...(old||{}),...o,...(pendingAtt[kind]||{}),id:old?old.id:uid(),kind,createdAt:old?.createdAt||Date.now()};
  if(c.statusKey&&!r[c.statusKey])r[c.statusKey]=c.def;
  put(r);let extra="";if(!old&&c.onCreate)extra=c.onCreate(r)||"";
  toast((old?"बदलाव सहेजे गए":"प्रविष्टि सहेजी गई")+extra);resetReg(kind);if(kind==="contacts")fillPickers()}
function renderReg(kind){const c=REG[kind];const all=of(kind).sort(c.sort||((a,b)=>(b.createdAt||0)-(a.createdAt||0)));const st=regState[kind];
  const L=all.filter(r=>(!c.statuses||st.filter==="all"||r[c.statusKey]===st.filter)&&(!st.q||Object.values(r).join(" ").toLowerCase().includes(st.q)));
  const em=$("#"+kind+"-empty");em.hidden=L.length>0;em.innerHTML=mode==="loading"?"लोड हो रहा है…":!all.length?"<b>अभी कोई प्रविष्टि नहीं</b>ऊपर “"+c.newLabel+"” दबाकर पहली प्रविष्टि करें।":"<b>इस फ़िल्टर में कुछ नहीं</b>दूसरा फ़िल्टर या शब्द चुनें।";
  $("#"+kind+"-body").innerHTML=L.map(r=>{const sv=c.statuses?c.statuses.find(x=>x[0]===r[c.statusKey])||c.statuses[0]:null;const d=c.due?c.due(r):"";
    return'<tr data-id="'+esc(r.id)+'">'+c.cols.map(x=>'<td'+(x[2]?' class="'+x[2]+'"':"")+'>'+x[1](r)+'</td>').join("")+(sv?'<td><button class="st '+sv[2]+'" data-st title="स्थिति बदलें">'+sv[1]+'</button></td>':"")+
    '<td class="act"><div class="actions">'+(c.actions||[]).map((a,i)=>'<button class="sm" data-act="'+i+'">'+a[0]+'</button>').join("")+(d?'<button class="ghost" data-cal title="कैलेंडर में जोड़ें" aria-label="कैलेंडर में जोड़ें">📅</button>':"")+'<button class="ghost" data-edit aria-label="बदलें" title="बदलें">✎</button><button class="ghost" data-del aria-label="हटाएँ">✕</button></div></td></tr>'}).join("");
  if(c.summary){const s=c.summary();const el=$("#"+kind+"-summary");el.hidden=!s;el.innerHTML=s}}
buildRegViews();
/* file movement: quick “forward” */
window.__moveTo=r=>{editReg("file",r);const w=$("#file-with");w.value="";$("#file-sentOn").value=isoToday();w.focus();toast("नया नाम लिखकर “बदलाव सहेजें” दबाएँ");
  const lg=$("#file-log");const line=fmt(isoToday())+" – "+(r.with||"—")+" से आगे भेजी";lg.value=(lg.value?lg.value+"\n":"")+line};

/* ---------- section pages ---------- */
const pendOf=k=>{const c=REG[k];if(k==="register")return letters().filter(l=>l.reply==="wait");if(!c||!c.statuses)return of(k);const P=c.pend||[c.statuses[0][0]];return of(k).filter(r=>P.includes(r[c.statusKey]||c.def))};
const regTitle=k=>k==="register"?"जावक पत्र रजिस्टर":REG[k].title;
function secData(id){const td=isoToday();
  const inw=of("inward").filter(r=>r.status!=="done"&&secOf(r)===id);
  const late=inw.filter(r=>r.rdate&&daysBetween(r.rdate,td)>7);
  const T=tasks().filter(t=>!t.done&&t.sec===id);const tOver=T.filter(t=>t.due&&t.due<td);
  return{inw,late,T,tOver}}
function secKey(id){const td=isoToday();
  switch(id){
   case"tech":return[of("fc").filter(r=>{const d=REG.fc.due(r);return d&&d<=addDays(td,30)}).length,"FC प्रतिवेदन (30 दिन में)"];
   case"exp":return[rs(pendOf("bill").reduce((a,r)=>a+(+r.amount||0),0)),"भुगतान लंबित"];
   case"estab":return[pendOf("estab").length,"लंबित स्थापना प्रकरण"];
   case"hc":return[of("inward").filter(r=>r.status!=="done"&&r.rdate&&daysBetween(r.rdate,td)>7).length,"7+ दिन लंबित आवक (कुल)"];
   case"campa":return[pendOf("campa").length,"चालू कैम्पा कार्य"];
   case"rev":return[pendOf("por").length,"लंबित वन अपराध प्रकरण"];
   case"audit":return[pendOf("audit").filter(r=>r.status==="pend").length,"उत्तर बाकी कंडिकाएँ"];
   case"rti":return[pendOf("rti").length,"लंबित RTI"];}}
function buildSecViews(){
  $("#secviews").outerHTML=SECS.map(s=>'<section class="view" id="v-s-'+s.id+'" hidden>'+(SUBTABS[s.id]?subtabsHTML(s.id,"s-"+s.id):"")+
    '<div class="head"><div class="sechead"><span class="chip big c-'+s.id+'">'+ico(s.icon)+'</span><div><div class="label">'+esc(s.en)+'</div><h1>'+esc(s.hi)+'</h1><p class="sub">'+esc(s.work)+'</p></div></div><div class="actions"><button class="primary" data-secin="'+s.id+'">आवक दर्ज करें</button><button data-sectask="'+s.id+'">पत्र लिखें</button></div></div>'+
    '<div class="grid stats"><div class="panel stat"><span class="chip c-blue">'+ico("inbox")+'</span><b id="sx-'+s.id+'-inw">0</b><span>लंबित आवक</span></div><div class="panel stat alert" id="sx-'+s.id+'-latec"><span class="chip c-red">'+ico("clock")+'</span><b id="sx-'+s.id+'-late">0</b><span>7 दिन से ज़्यादा</span></div><div class="panel stat"><span class="chip c-green">'+ico("check")+'</span><b id="sx-'+s.id+'-t">0</b><span>लंबित कार्य</span></div><div class="panel stat"><span class="chip c-'+s.id+'">'+ico(s.icon)+'</span><b id="sx-'+s.id+'-k" style="font-size:1.5rem">0</b><span id="sx-'+s.id+'-kl"></span></div></div>'+
    (s.id==="hc"?'<div class="panel" style="margin-top:16px"><div class="label">सभी शाखाओं की स्थिति</div><div class="tablewrap"><table class="reg" style="min-width:520px"><thead><tr><th>शाखा</th><th>लंबित आवक</th><th>7+ दिन</th><th>लंबित कार्य</th><th>समय पार कार्य</th></tr></thead><tbody id="sx-hc-all"></tbody></table></div></div>':"")+
    '<div class="grid three" style="margin-top:16px">'+
     '<div class="panel"><div class="label">शाखा के लंबित आवक पत्र</div><ul class="mini" id="sx-'+s.id+'-inwl"></ul></div>'+
     '<div class="panel"><div class="label">शाखा के कार्य</div><form class="quick" data-secq="'+s.id+'"><input type="text" placeholder="नया कार्य" aria-label="नया कार्य" required><input type="date" aria-label="अंतिम तिथि"><button class="primary sm" type="submit">जोड़ें</button></form><ul class="mini" id="sx-'+s.id+'-tl"></ul></div>'+
     '<div class="panel"><div class="label">शाखा के रजिस्टर</div><div id="sx-'+s.id+'-regs"></div></div>'+
    '</div></section>').join("");
  document.addEventListener("submit",e=>{const f=e.target.closest("[data-secq]");if(!f)return;e.preventDefault();const [ti,du]=f.querySelectorAll("input");if(!ti.value.trim())return;addTask(ti.value.trim(),du.value,"mid",f.dataset.secq);ti.value="";du.value="";toast("कार्य जोड़ा गया")});
  document.addEventListener("click",e=>{
    const a=e.target.closest("[data-secin]");if(a){resetReg("inward");$("#inward-sec").value=a.dataset.secin;$("#inward-det").open=true;location.hash="inward";toast(secName(a.dataset.secin)+" चुनी गई: बाकी जानकारी भरें");return}
    const b=e.target.closest("[data-sectask]");if(b){editingId=null;setForm(blankLetter({}));location.hash="letter";return}
    const c=e.target.closest("[data-secdone]");if(c){const t=tasks().find(x=>x.id===c.dataset.secdone);if(t){put({...t,done:true});toast("कार्य पूर्ण")}return}
    const n=e.target.closest("[data-regnew]");if(n){const k=n.dataset.regnew;resetReg(k);$("#"+k+"-det").open=true;location.hash=k;return}});
}
function renderSecs(){const td=isoToday();const loading='<li class="empty">लोड हो रहा है…</li>';
  SECS.forEach(s=>{const d=secData(s.id);const k=secKey(s.id);
    $("#sx-"+s.id+"-inw").textContent=d.inw.length;$("#sx-"+s.id+"-late").textContent=d.late.length;$("#sx-"+s.id+"-latec").classList.toggle("zero",!d.late.length);
    $("#sx-"+s.id+"-t").textContent=d.T.length;$("#sx-"+s.id+"-k").textContent=k[0];$("#sx-"+s.id+"-kl").textContent=k[1];
    $("#sx-"+s.id+"-inwl").innerHTML=mode==="loading"?loading:d.inw.length?d.inw.sort((a,b)=>String(a.rdate).localeCompare(String(b.rdate))).slice(0,8).map(r=>{const n=r.rdate?daysBetween(r.rdate,td):0;return'<li><a class="t" href="#inward" style="color:inherit;font-weight:400;text-decoration:none">'+esc(r.subj)+'<span class="meta">आ.क्र. '+esc(r.no)+' · '+esc(r.from)+'</span></a><span class="pill'+(n>7?" high":"")+'">'+n+' दिन</span></li>'}).join(""):'<li class="empty" style="display:block"><b>कोई लंबित आवक नहीं</b>आवक दर्ज करते समय “शाखा” में '+esc(s.hi)+' चुनें।</li>';
    const T=sortTasks(d.T.slice());
    $("#sx-"+s.id+"-tl").innerHTML=mode==="loading"?loading:T.length?T.slice(0,8).map(t=>'<li><span class="t">'+esc(t.title)+'</span><span class="actions" style="flex-wrap:nowrap">'+dueBadgeISO(t.due)+'<button class="ghost" data-secdone="'+esc(t.id)+'" title="पूर्ण करें" aria-label="पूर्ण करें">✓</button></span></li>').join(""):'<li class="meta" style="display:block">कोई लंबित कार्य नहीं।</li>';
    $("#sx-"+s.id+"-regs").innerHTML=s.regs.map(k=>{const all=k==="register"?letters():of(k);const p=pendOf(k);
      return'<div class="reglink"><span class="t">'+esc(regTitle(k))+'<span class="meta">कुल '+all.length+(k==="contacts"?"":" · लंबित "+p.length)+'</span></span><span class="actions" style="flex-wrap:nowrap"><a class="btn sm" href="#'+k+'" style="min-height:32px;padding:3px 10px;font-size:.88rem">खोलें</a>'+(k!=="register"?'<button class="sm" data-regnew="'+k+'">＋ नई</button>':"")+'</span></div>'}).join("");
  });
  $("#sx-hc-all").innerHTML=SECS.map(s=>{const d=secData(s.id);return'<tr><td><a href="#s-'+s.id+'">'+esc(s.hi)+'</a></td><td>'+d.inw.length+'</td><td'+(d.late.length?' style="color:var(--bad);font-weight:700"':"")+'>'+d.late.length+'</td><td>'+d.T.length+'</td><td'+(d.tOver.length?' style="color:var(--bad);font-weight:700"':"")+'>'+d.tOver.length+'</td></tr>'}).join("")+
    (()=>{const u=of("inward").filter(r=>r.status!=="done"&&!secOf(r)).length;return u?'<tr><td class="meta">बिना शाखा के आवक</td><td>'+u+'</td><td colspan="3" class="meta">आवक रजिस्टर में ✎ से शाखा चुनें</td></tr>':""})();
  $("#d-secs").innerHTML=SECS.map(s=>{const d=secData(s.id);const k=secKey(s.id);
    return'<a class="seccard" href="#s-'+s.id+'"><span class="sc-top"><span class="chip c-'+s.id+'">'+ico(s.icon)+'</span><span class="en">'+esc(s.en)+'</span></span><b>'+esc(s.hi)+'</b><span class="nums"><span class="pill'+(d.late.length?" high":"")+'">आवक '+d.inw.length+(d.late.length?" · "+d.late.length+" देर":"")+'</span><span class="pill'+(d.tOver.length?" high":"")+'">कार्य '+d.T.length+'</span></span><span class="meta">'+esc(k[1])+': '+esc(String(k[0]))+'</span></a>'}).join("");
  SECS.forEach(s=>{const d=secData(s.id);const el=$("#n-s-"+s.id);if(el)el.textContent=(d.late.length+d.tOver.length)||""});
}
buildSecViews();

/* CSV buttons */
document.addEventListener("click",e=>{const b=e.target.closest("[data-csv]");if(!b)return;const k=b.dataset.csv;
  if(k==="task")return saveCSV("karya-suchi",["कार्य","अंतिम तिथि","प्राथमिकता","स्थिति"],sortTasks(tasks()).map(t=>[t.title,fmt(t.due),PRI[t.pri||"mid"][0],t.done?"पूर्ण":"लंबित"]));
  if(k==="letter")return saveCSV("javak-register",["क्रमांक","दिनांक","प्रकार","प्रति","विषय","संलग्न","जवाब"],letters().map(l=>[l.no,l.date,l.type||"पत्र",(l.to||"").replace(/\n/g," "),l.subj,l.encl,{wait:"अपेक्षित",got:"प्राप्त"}[l.reply]||""]));
  const c=REG[k];const fs=c.fields.filter(f=>f.type!=="file");
  saveCSV(c.csv,[...fs.map(f=>f.label),...(c.statuses?["स्थिति"]:[])],of(k).sort(c.sort||((a,b)=>(a.createdAt||0)-(b.createdAt||0))).map(r=>[...fs.map(f=>{const v=r[f.k]??"";return f.type==="date"?fmt(v):f.type==="select"?(f.opts.find(o=>o[0]===v)||[,v])[1]:String(v).replace(/\n/g," | ")}),...(c.statuses?[(c.statuses.find(s=>s[0]===r[c.statusKey])||[,""])[1]]:[])]))});

/* ---------- dated items (dashboard + calendar) ---------- */
function datedItems(){const out=[];
  tasks().filter(t=>!t.done&&t.due).forEach(t=>out.push({d:t.due,label:t.title,where:"tasks",tag:"कार्य"}));
  const TAG={rti:"RTI",court:"कोर्ट / वि.स.",fc:"FC प्रकरण",meet:"बैठक"};
  for(const [k,c] of Object.entries(REG))if(c.due)of(k).forEach(r=>{const d=c.due(r);if(d)out.push({d,label:c.dueLabel(r),where:k,tag:TAG[k]||c.title})});
  HOOKS.dated.forEach(f=>{try{out.push(...f())}catch(e){console.error(e)}});
  return out.sort((a,b)=>a.d.localeCompare(b.d))}

/* ---------- calendar view ---------- */
function renderCalList(){const L=datedItems().filter(x=>x.d>=isoToday()).slice(0,25);
  $("#c-list").innerHTML=L.length?L.map((x,i)=>'<li><span class="t">'+esc(x.label)+'<span class="meta">'+esc(x.tag)+'</span></span><span class="actions" style="flex-wrap:nowrap">'+dueBadgeISO(x.d)+'<button class="sm" data-calx="'+i+'">कैलेंडर फ़ाइल</button></span></li>').join(""):'<li class="empty" style="display:block"><b>कोई आने वाली तारीख नहीं</b>कार्य, RTI, कोर्ट केस, FC प्रकरण या बैठक में तारीख डालें।</li>';
  window.__cal=L}
$("#c-list").addEventListener("click",e=>{const b=e.target.closest("[data-calx]");if(!b)return;const x=window.__cal[+b.dataset.calx];addToCalendar(x.label,x.d,x.tag)});
$("#c-all").onclick=()=>{const L=datedItems().filter(x=>x.d>=isoToday());if(!L.length){toast("कोई आने वाली तारीख नहीं");return}
  downloadFile("sabhi-tarikhen-"+isoToday()+".ics",icsFile(L.map(x=>icsEvent(x.label,x.d,x.tag))),"text/calendar;charset=utf-8");toast(L.length+" तारीखों की कैलेंडर फ़ाइल बनी")};
const bImp=$("#b-import");if(bImp)bImp.addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;
  let data;try{data=JSON.parse(await f.text())}catch(err){say($("#b-msg"),"यह JSON बैकअप फ़ाइल नहीं है।");return}
  say($("#b-msg"),"बैकअप वापस लाया जा रहा है…");
  try{const r=await api("/api/import",{method:"POST",json:{items:Array.isArray(data)?data:data.items}});say($("#b-msg"),r.imported+" प्रविष्टियाँ वापस आईं"+(r.skipped?", "+r.skipped+" छोड़ी गईं":"")+"।");cursor=0;sync()}
  catch(err){say($("#b-msg"),"बैकअप वापस नहीं आया: "+(err.message||""))}});
$("#b-json").onclick=()=>{downloadFile("dm-section-backup-"+isoToday()+".json",JSON.stringify({office:OFFICE,exportedAt:new Date().toISOString(),items},null,1),"application/json");toast(items.length+" प्रविष्टियों का बैकअप डाउनलोड हुआ")};

/* ---------- dashboard ---------- */
function renderHome(){
  const h=new Date().getHours();$("#greet").textContent=h<12?"सुप्रभात":h<17?"नमस्ते":"शुभ संध्या";
  $("#today").textContent=new Date().toLocaleDateString("hi-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  const td=isoToday();const D=datedItems();const over=D.filter(x=>x.d<td);
  $("#s-over").textContent=over.length;$("#st-over").classList.toggle("zero",!over.length);
  const openT=tasks().filter(t=>!t.done);$("#s-open").textContent=openT.length;
  const pin=of("inward").filter(x=>x.status!=="done");$("#s-in").textContent=pin.length;
  const prti=of("rti").filter(x=>x.status!=="sent");$("#s-rti").textContent=prti.length;
  const loading='<li class="empty">लोड हो रहा है…</li>';
  const up=D.filter(x=>x.d<=addDays(td,14)).slice(0,8);
  $("#d-upcoming").innerHTML=mode==="loading"?loading:up.length?up.map(x=>'<li><a class="t" href="#'+x.where+'" style="color:inherit;font-weight:400;text-decoration:none">'+esc(x.label)+'<span class="meta">'+esc(x.tag)+'</span></a>'+dueBadgeISO(x.d)+'</li>').join(""):'<li class="empty" style="display:block"><b>अगले 14 दिन में कोई तारीख नहीं</b>कार्य, RTI, पेशी या FC प्रतिवेदन की तारीखें यहाँ दिखेंगी।</li>';
  const at=[];for(const [k,c] of Object.entries(REG))if(c.attn)of(k).forEach(r=>{const m=c.attn(r);if(m)at.push([m,k])});
  HOOKS.attn.forEach(f=>{try{at.push(...f())}catch(e){console.error(e)}});
  letters().filter(lateReply).forEach(l=>at.push(["जावक "+l.no+" का जवाब "+daysBetween(letterIso(l),td)+" दिन से नहीं आया","register"]));
  $("#d-attn").innerHTML=mode==="loading"?loading:at.length?at.slice(0,8).map(([m,k])=>'<li><span class="t">'+esc(m)+'</span><a class="pill high" href="#'+k+'" style="text-decoration:none">देखें</a></li>').join(""):'<li class="empty" style="display:block"><b>सब ठीक है</b>7 दिन से लंबित आवक, रुकी नस्ती और बिना जवाब के जावक पत्र यहाँ दिखेंगे।</li>';
  const L=letters().slice(0,5);
  $("#d-letters").innerHTML=mode==="loading"?loading:L.length?L.map(l=>'<li><span class="t">'+esc(l.subj||l.type)+'</span><span class="pill">'+esc(l.no)+' · '+esc(l.date)+'</span></li>').join(""):'<li class="empty" style="display:block"><b>अभी कोई पत्र नहीं</b><a href="#letter">पत्र बनाएँ</a> और रजिस्टर में सहेजें।</li>';
  const n=nextNo();$("#d-next").textContent=n?"अगला जावक क्रमांक: "+n:"";
  /* side badges */
  const setN=(id,n)=>{const el=$("#n-"+id);if(el)el.textContent=n?String(n):""};
  setN("home",over.length+at.length);setN("tasks",openT.filter(t=>dueState(t)==="over").length);
  setN("inward",pin.filter(x=>x.rdate&&daysBetween(x.rdate,td)>7).length);setN("register",letters().filter(lateReply).length);
  setN("file",of("file").filter(r=>REG.file.attn(r)).length);
  ["rti","court","fc"].forEach(k=>setN(k,of(k).filter(r=>{const d=REG[k].due(r);return d&&d<=addDays(td,3)}).length));
}
function renderAll(){renderHome();renderTasks();renderRegister();renderNotes();Object.keys(REG).forEach(renderReg);fillPickers();renderCalList();renderSecs();
  HOOKS.render.forEach(f=>{try{f()}catch(e){console.error(e)}});
  const bn=$("#bill-no");if(document.activeElement!==bn&&!editing.bill&&!$("#bill-payee").value)bn.value=nextNum("bill","no");
  const ni=$("#inward-no");if(document.activeElement!==ni&&!editing.inward&&!$("#inward-from").value&&!$("#inward-subj").value)ni.value=nextNum("inward","no");
  const rn=$("#rti-no");if(document.activeElement!==rn&&!editing.rti&&!$("#rti-applicant").value)rn.value=nextNum("rti","no")}
window.DM={$,esc,fmt,dmyToIso,isoToday,addDays,daysBetween,uid,toast,say,api,put,del,of,items:()=>items,mode:()=>mode,
  downloadFile,saveCSV,makeWord:makeGDoc,addTask,ico,rs,lines,dueBadgeISO,secName,subtabsHTML,HOOKS,route,renderAll,
  openNote:o=>{noteId=null;setNote({...noteBlank(),...o});location.hash="note"},
  openLetter:o=>{editingId=null;setForm(blankLetter(o));location.hash="letter"},
  srv:()=>srv,user:()=>srv.user,sync};
capsChanged();route();renderAll();
})();

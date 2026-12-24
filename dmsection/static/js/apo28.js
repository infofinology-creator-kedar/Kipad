/* CAMPA APO 2027-28 (draft): the same code as the claude.ai app, given the Flask app's helpers. */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { esc, toast, put, del } = D;
const of = k => D.of(k), isLoading = () => D.mode() === "loading";
const saveCSV = (name, head, rows) => D.saveCSV(name, head, rows);
/* ---------- CAMPA APO 2027-28 (प्रारूप): works entered in the app, laid out like the APO tables ---------- */
const APO28=(()=>{
const YEAR="2027-28",KIND="apo2";
const TABLES=[[1,"क्षतिपूर्ति वनीकरण (CA / PCA)","अनिवार्य","CA / PCA"],[2,"जलग्रहण क्षेत्र उपचार (CAT)","अनिवार्य","CAT"],[3,"एकीकृत वन्यप्राणी प्रबंधन योजना (IWMP)","अनिवार्य","IWMP"],
 [4,"अन्य घटक (पारेषण लाइन, सुरक्षा क्षेत्र, SMC, एवीफ़ौना)","अनिवार्य","अन्य घटक"],[7,"मृदा-नमी संरक्षण (नरवा)","NPV 80%","मृदा-नमी (नरवा)"],[9,"अग्नि प्रबंधन","NPV 80%","अग्नि प्रबंधन"],
 [11,"मैदानी अमले के भवन / आवास","NPV 20%","स्टाफ भवन"],[12,"आकस्मिक श्रमिक","NPV 20%","आकस्मिक श्रमिक"],[13,"स्ट्राइक फ़ोर्स वाहन संधारण","NPV 80%","स्ट्राइक फ़ोर्स वाहन"],
 [14,"अन्य गतिविधियाँ","NPV 80%","अन्य गतिविधियाँ"],[15,"अन्य गतिविधियाँ / ओवरहेड","NPV 20%","अन्य / ओवरहेड"]];
const TT=Object.fromEntries(TABLES.map(t=>[t[0],t]));
const TITLE={1:"Table 1: Mandatory Activities – Compensatory Afforestation (CA) / Penal Compensatory Afforestation (PCA) / Add C.A",2:"Table 2: Mandatory Activity – Catchment Area Treatment Plan (CAT)",
 3:"Table 3: Mandatory Activity – Integrated Wildlife Management Plan (IWMP)",4:"Table 4: Mandatory Activity – Other Component",7:"Table 7: 80% of NPV – Soil-Moisture Conservation",9:"Table 9: 80% of NPV – Fire Management",
 11:"Table 11: 20% of NPV – Frontline Staff Quarters",12:"Table 12: 20% of NPV – Casual Labours",13:"Table 13: 80% of NPV – Strike Force Vehicles",14:"Table 14: 80% of NPV – Other Activities",15:"Table 15: 20% of NPV – Other Activities / Overhead Expenditure"};
const ST=[["draft","प्रारूप"],["sent","वृत्त / मुख्यालय को प्रेषित"],["ok","स्वीकृत"],["drop","हटाया गया"]];const STN=Object.fromEntries(ST);
/* the two FCA cases with Final Diversion Order (PARIVESH list) start the CA / PCA table */
const SEED=[{id:"apo2-2728-t1-cspgcl",t:1,blk:"1",proj:"Construction of railway line up to Gare Pelma Sector III coal block railway siding (0.288 ha.)",propNo:"FP/CG/RAIL/522698/2025",agency:"Chhattisgarh State Power Generation Co. Ltd. (CSPGCL)",divArea:"0.288",pstat:"Final Diversion Order Issued"},
 {id:"apo2-2728-t1-cerl",t:1,blk:"2",proj:"Kharsia–Dharamjaigarh Spur 2nd Block Section (Bhalumuda–Gare Pelma) of East Rail Corridor (4.459 ha.)",propNo:"FP/CG/RAIL/529129/2025",agency:"Chhattisgarh East Railway Limited (CERL)",divArea:"4.459",pstat:"Final Diversion Order Issued"}];
const q=id=>document.getElementById(id);
const L=n=>(+n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:3});
const n=v=>{const x=parseFloat(String(v??"").replace(/,/g,""));return isFinite(x)?x:0};
const haOf=s=>{const t=String(s??"");const m=t.match(/([\d.]+)\s*ha\b/i);if(m)return +m[1];const l=t.match(/^\s*(\d+(?:\.\d+)?)(?:\s|$|\()/);return l?+l[1]:0};
const view={t:1};let seeded=false;
const works=()=>of(KIND).filter(w=>w.year===YEAR&&w.st!=="drop").sort((a,b)=>a.t-b.t||String(a.blk||"").localeCompare(String(b.blk||""),"hi",{numeric:true})||(a.createdAt||0)-(b.createdAt||0));
const remOf=w=>w.remF!==""&&w.remF!=null?n(w.remF):(w.tot!==""&&w.tot!=null?n(w.tot)-n(w.exF)-n(w.fin):"");
async function seed(){if(seeded||isLoading())return;seeded=true;const have=new Set(of(KIND).map(x=>x.id));
  for(const s of SEED)if(!have.has(s.id))await put({kind:KIND,year:YEAR,vs:"",rng:"",caArea:"",loc0:"",tot:"",exP:"0",exF:"0",loc:"",phy:"",fin:"",remP:"",remF:"",intr:"",st:"draft",note:"वनमण्डल / वृत्त के अभिलेख से CA क्षेत्र, स्थल और राशि भरें",createdAt:Date.now(),...s})}
function skeleton(){const el=q("apo28-root");if(!el||el.dataset.ready)return;el.dataset.ready="1";
  el.innerHTML='<div class="head"><div><div class="label">CAMPA · Annual Plan of Operation · रायगढ़ वनमण्डल</div><h1>Campa APO 2027-28 <span class="pill mid" style="font-size:.8rem;vertical-align:middle">प्रारूप</span></h1>'+
   '<p class="sub">अगले वर्ष की APO यहीं तैयार करें: हर तालिका में कार्य जोड़ें, Total, Grand Total और Goswara (सार) अपने-आप बनते हैं। तैयार होने पर Excel (.csv) में डाउनलोड करें।</p></div>'+
   '<div class="ntp-dl"><button type="button" id="a28-gos">Goswara (सार) .csv</button><button type="button" class="primary" id="a28-all">पूरी APO .csv</button></div></div>'+
   '<div class="grid stats" id="a28-kpi"></div><div class="panel" style="margin-top:16px"><div class="label">Goswara (सार) – APO 2027-28</div><div class="tablewrap"><table class="reg apo-sum"><thead><tr><th>क्र.</th><th>तालिका</th><th>निधि</th><th class="n">कार्य</th><th class="n">राशि (लाख)</th></tr></thead><tbody id="a28-gtb"></tbody></table></div></div>'+
   '<div class="panel apo-works" id="a28-works" style="margin-top:16px"></div>'+
   '<dialog class="ntp-d wide" id="a28-d"><form class="ntp-db" id="a28-f" method="dialog"><div><div class="label" id="a28-dt"></div><h3 id="a28-dh">कार्य</h3></div><div class="a28-grid" id="a28-fields"></div><div class="ntp-err" id="a28-err"></div>'+
   '<div class="actions"><button type="button" class="ghost" id="a28-del">कार्य हटाएँ</button><span style="flex:1"></span><button type="button" id="a28-cancel">रद्द करें</button><button type="submit" class="primary">सहेजें</button></div></form></dialog>';
  bind()}
const MF=[["blk","समूह (Total:- के लिए, जैसे 1, 2)",""],["vs","विधानसभा",""],["rng","परिक्षेत्र",""],["proj","FC प्रस्ताव / परियोजना","w2"],["propNo","प्रस्ताव क्र. (PARIVESH)",""],["agency","उपयोगकर्ता अभिकरण",""],["divArea","व्यपवर्तित वन भूमि (हे.)",""],
 ["caArea","CA क्षेत्र / गतिविधि (FC प्रस्ताव अनुसार)",""],["loc0","स्थल (कक्ष क्र. / KML)",""],["tot","वित्तीय, FC अनुसार (लाख)","num"],["exP","Executed भौतिक",""],["exF","Executed वित्तीय (लाख)","num"],
 ["loc","2027-28 स्थल (कक्ष क्र. / KML)",""],["phy","2027-28 भौतिक",""],["fin","2027-28 वित्तीय (लाख)","num"],["remP","शेष भौतिक",""],["remF","शेष वित्तीय (लाख) – खाली छोड़ें तो अपने-आप",""],["intr","ब्याज राशि (लाख)","num"],["st","स्थिति","st"],["note","टिप्पणी","w2"]];
const NF=[["blk","समूह (Total:- के लिए)",""],["vs","विधानसभा",""],["rng","परिक्षेत्र",""],["proj","परियोजना / लक्ष्य (नियमित मद)","w2"],["act","गतिविधि का नाम","w2"],["phy","भौतिक लक्ष्य",""],["loc","स्थल (कक्ष क्र. / KML)",""],["rate","दर",""],["fin","वित्तीय (लाख)","num"],["st","स्थिति","st"],["note","टिप्पणी","w2"]];
let cur=null;
function openForm(w,t){t=w?w.t:t;cur=w||{id:"apo2-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),kind:KIND,year:YEAR,t,st:"draft",createdAt:Date.now(),exP:"0",exF:"0"};
  const F=t<=4?MF:NF;q("a28-dt").textContent="तालिका "+t+" · "+TT[t][1];q("a28-dh").textContent=w?"कार्य बदलें":"नया कार्य जोड़ें";
  q("a28-fields").innerHTML=F.map(([k,l,c])=>'<label class="f'+(c==="w2"?" w2":"")+'">'+esc(l)+(c==="st"?'<select data-k="st">'+ST.map(s=>'<option value="'+s[0]+'"'+(s[0]===(cur.st||"draft")?" selected":"")+'>'+s[1]+'</option>').join("")+'</select>'
    :c==="w2"?'<textarea data-k="'+k+'" rows="2">'+esc(cur[k]??"")+'</textarea>':'<input data-k="'+k+'"'+(c==="num"?' inputmode="decimal"':"")+' value="'+esc(cur[k]??"")+'">')+'</label>').join("");
  q("a28-del").hidden=!w;q("a28-err").textContent="";q("a28-d").showModal()}
function kpi(){const W=works(),tot=W.reduce((s,w)=>s+n(w.fin),0),miss=W.filter(w=>!n(w.fin)).length;
  q("a28-kpi").innerHTML='<div class="panel stat"><b>'+L(tot)+'<small> लाख</small></b><span>कुल प्रस्तावित राशि 2027-28</span></div><div class="panel stat"><b>'+W.length+'</b><span>कार्य</span><span class="meta">'+W.filter(w=>w.st==="ok").length+' स्वीकृत · '+W.filter(w=>w.st==="sent").length+' प्रेषित</span></div>'+
   '<div class="panel stat'+(miss?" alert":"")+'"><b>'+miss+'</b><span>राशि भरनी बाकी</span><span class="meta">जिन कार्यों में 2027-28 की राशि नहीं</span></div><div class="panel stat"><b>'+W.filter(w=>w.t===1).length+'</b><span>CA / PCA कार्य</span><span class="meta">'+L(W.filter(w=>w.t===1).reduce((s,w)=>s+n(w.fin),0))+' लाख</span></div>';
  const rows=TABLES.map(([t,nm,fund])=>{const ws=W.filter(w=>w.t===t);return[t,nm,fund,ws.length,ws.reduce((s,w)=>s+n(w.fin),0)]});
  q("a28-gtb").innerHTML=rows.map(r=>'<tr data-a28t="'+r[0]+'" style="cursor:pointer"><td>'+r[0]+'</td><td>Table '+r[0]+': '+esc(r[1])+'</td><td>'+esc(r[2])+'</td><td class="n">'+r[3]+'</td><td class="n">'+L(r[4])+'</td></tr>').join("")+'<tr class="apo-tot"><td></td><td>कुल (Total)</td><td></td><td class="n">'+W.length+'</td><td class="n">'+L(tot)+'</td></tr>'}
function sumRows(rs){const s={a:0,tot:0,exP:0,exF:0,phy:0,fin:0,remP:0,rem:0,intr:0,div:0};rs.forEach(w=>{s.a+=haOf(w.caArea);s.tot+=n(w.tot);s.exP+=n(w.exP);s.exF+=n(w.exF);s.phy+=w.t<=2?haOf(w.phy):n(w.phy);s.fin+=n(w.fin);s.remP+=n(w.remP);s.rem+=n(remOf(w));s.intr+=n(w.intr);s.div+=n(w.divArea)});return s}
function rWorks(){const el=q("a28-works");if(!el)return;const t=view.t,mand=t<=4,rows=works().filter(w=>w.t===t),f3=v=>v?v.toLocaleString("en-IN",{minimumFractionDigits:3,maximumFractionDigits:3}):"";
  const blank='<span class="a28-miss">भरें</span>',cell=(v,num)=>v===""||v==null?blank:num?L(v):esc(v);
  let h='<div class="head" style="margin-bottom:8px"><div><div class="label">कार्य (Works) · APO 2027-28</div><h2>'+t+". "+esc(TT[t][1])+'</h2></div><div class="ntp-dl"><button type="button" class="primary sm" id="a28-add">+ कार्य जोड़ें</button><button type="button" class="sm" id="a28-csv">यह तालिका .csv</button></div></div>'+
   '<div class="apo-wtabs" role="tablist">'+TABLES.map(x=>'<button type="button" role="tab" data-a28t="'+x[0]+'" aria-selected="'+(x[0]===t)+'"><b>'+x[0]+'.</b> '+esc(x[3])+' <small>('+works().filter(w=>w.t===x[0]).length+')</small></button>').join("")+'</div>'+
   '<p class="apo-wt">'+esc(TITLE[t])+' – APO '+YEAR+'</p><div class="ntp-wrap"><table class="ntp-t apo-wtab"><thead>';
  if(mand)h+='<tr><th rowspan="2">S.No</th><th rowspan="2">विधानसभा</th><th rowspan="2">वनमण्डल</th><th rowspan="2">परिक्षेत्र</th><th rowspan="2">FC प्रस्ताव / परियोजना</th><th colspan="3" class="gh">FC प्रस्ताव के अनुसार</th><th colspan="2" class="gh">Executed (पिछले वर्षों तक)</th><th colspan="3" class="hv">प्रस्तावित 2027-28</th><th colspan="2" class="gh">शेष</th><th rowspan="2">ब्याज राशि (लाख)</th><th rowspan="2" class="pg">स्थिति</th><th rowspan="2" class="pg"></th></tr>'+
    '<tr><th>'+(t<=2?"क्षेत्र (हे.)":"गतिविधि")+'</th><th>स्थल (कक्ष क्र. / KML)</th><th class="n">वित्तीय (लाख)</th><th class="n">भौतिक</th><th class="n">वित्तीय (लाख)</th><th class="hv">स्थल</th><th class="hv">भौतिक</th><th class="n hv">वित्तीय (लाख)</th><th class="n">भौतिक</th><th class="n">वित्तीय (लाख)</th></tr>'+
    '<tr class="cn">'+Array.from({length:16},(_,i)=>'<th>'+(i+1)+'</th>').join("")+'<th></th><th></th></tr>';
  else h+='<tr><th>S.No</th><th>विधानसभा</th><th>परिक्षेत्र</th><th>परियोजना / लक्ष्य</th><th>गतिविधि का नाम</th><th class="hv">भौतिक लक्ष्य</th><th>स्थल</th><th class="n">दर</th><th class="n hv">वित्तीय (लाख)</th><th class="pg">स्थिति</th><th class="pg"></th></tr>';
  h+='</thead><tbody>';let sn=0;const blks=[...new Set(rows.map(w=>String(w.blk||"")))];
  blks.forEach(b=>{const br=rows.filter(w=>String(w.blk||"")===b);br.forEach(w=>{sn++;
      const tail='<td><span class="pill'+(w.st==="ok"?" ok":w.st==="sent"?" today":"")+'">'+STN[w.st||"draft"]+'</span></td><td><button type="button" class="sm" data-a28e="'+esc(w.id)+'">बदलें</button></td>';
      h+=mand?'<tr><td class="n">'+sn+'</td><td>'+cell(w.vs)+'</td><td>Raigarh</td><td>'+cell(w.rng)+'</td><td class="wp">'+esc(w.proj||"")+(w.propNo?'<span class="sub">'+esc(w.propNo)+(w.agency?" · "+esc(w.agency):"")+(w.divArea?" · व्यपवर्तित "+esc(w.divArea)+" हे.":"")+'</span>':"")+(w.note?'<span class="sub up">'+esc(w.note)+'</span>':"")+'</td>'+
        '<td>'+cell(w.caArea)+'</td><td>'+cell(w.loc0)+'</td><td class="n num">'+cell(w.tot,1)+'</td><td class="n">'+esc(w.exP??"")+'</td><td class="n num">'+(w.exF===""||w.exF==null?"":L(w.exF))+'</td><td class="hv">'+cell(w.loc)+'</td><td class="hv">'+cell(w.phy)+'</td><td class="n num hv">'+cell(w.fin,1)+'</td>'+
        '<td class="n">'+esc(w.remP??"")+'</td><td class="n num">'+(remOf(w)===""?"":L(remOf(w)))+'</td><td class="n num">'+(w.intr===""||w.intr==null?"":L(w.intr))+'</td>'+tail+'</tr>'
       :'<tr><td class="n">'+sn+'</td><td>'+esc(w.vs||"")+'</td><td>'+esc(w.rng||"")+'</td><td class="wp">'+esc(w.proj||"")+'</td><td>'+esc(w.act||"")+'</td><td class="hv">'+esc(w.phy||"")+'</td><td>'+esc(w.loc||"")+'</td><td class="n">'+esc(w.rate||"")+'</td><td class="n num hv">'+cell(w.fin,1)+'</td>'+tail+'</tr>'});
    if(blks.length>1){const s=sumRows(br);h+=mand?'<tr class="vs"><td colspan="5">Total:-</td><td class="n num">'+f3(s.a)+'</td><td></td><td class="n num">'+L(s.tot)+'</td><td class="n num">'+f3(s.exP)+'</td><td class="n num">'+L(s.exF)+'</td><td></td><td class="n num">'+f3(s.phy)+'</td><td class="n num">'+L(s.fin)+'</td><td class="n num">'+f3(s.remP)+'</td><td class="n num">'+L(s.rem)+'</td><td class="n num">'+L(s.intr)+'</td><td colspan="2"></td></tr>'
      :'<tr class="vs"><td colspan="5">Total:-</td><td></td><td></td><td></td><td class="n num">'+L(s.fin)+'</td><td colspan="2"></td></tr>'}});
  const s=sumRows(rows);
  h+=rows.length?(mand?'<tr class="gt"><td colspan="5">Table '+String(t).padStart(2,"0")+' Grand Total:-</td><td class="n num">'+f3(s.a)+'</td><td></td><td class="n num">'+L(s.tot)+'</td><td class="n num">'+f3(s.exP)+'</td><td class="n num">'+L(s.exF)+'</td><td></td><td class="n num">'+f3(s.phy)+'</td><td class="n num">'+L(s.fin)+'</td><td class="n num">'+f3(s.remP)+'</td><td class="n num">'+L(s.rem)+'</td><td class="n num">'+L(s.intr)+'</td><td colspan="2"></td></tr>'
     :'<tr class="gt"><td colspan="5">Table '+String(t).padStart(2,"0")+' Grand Total:-</td><td></td><td></td><td></td><td class="n num">'+L(s.fin)+'</td><td colspan="2"></td></tr>')
    :'<tr><td colspan="'+(mand?18:11)+'"><div class="empty"><b>इस तालिका में अभी कोई कार्य नहीं</b>“+ कार्य जोड़ें” दबाएँ।</div></td></tr>';
  h+='</tbody></table></div><p class="ntp-note">“भरें” वाले खाने अभी खाली हैं: “बदलें” से भरें। शेष वित्तीय खाली छोड़ने पर FC राशि − Executed − 2027-28 राशि से अपने-आप निकलता है। एक ही “समूह” क्रमांक वाले कार्यों का Total:- साथ बनता है।</p>';
  el.innerHTML=h;
  el.querySelectorAll("[data-a28t]").forEach(b=>b.onclick=()=>{view.t=+b.dataset.a28t;rWorks()});
  q("a28-add").onclick=()=>openForm(null,t);
  el.querySelectorAll("[data-a28e]").forEach(b=>b.onclick=()=>openForm(works().find(w=>w.id===b.dataset.a28e)));
  q("a28-csv").onclick=()=>saveCSV("campa-apo-2027-28-table-"+t,...csvOf(rows,mand))}
function csvOf(rows,mand){return mand?[["S.No","समूह","विधानसभा","वनमण्डल","परिक्षेत्र","FC प्रस्ताव / परियोजना","प्रस्ताव क्र.","उपयोगकर्ता अभिकरण","व्यपवर्तित (हे.)","CA क्षेत्र / गतिविधि","स्थल","वित्तीय FC (लाख)","Executed भौतिक","Executed वित्तीय","2027-28 स्थल","2027-28 भौतिक","2027-28 वित्तीय","शेष भौतिक","शेष वित्तीय","ब्याज","स्थिति","टिप्पणी"],
   rows.map((w,i)=>[i+1,w.blk||"",w.vs||"","Raigarh",w.rng||"",w.proj||"",w.propNo||"",w.agency||"",w.divArea||"",w.caArea||"",w.loc0||"",w.tot??"",w.exP??"",w.exF??"",w.loc||"",w.phy||"",w.fin??"",w.remP??"",remOf(w),w.intr??"",STN[w.st||"draft"],w.note||""])]
  :[["S.No","समूह","विधानसभा","परिक्षेत्र","परियोजना / लक्ष्य","गतिविधि","भौतिक लक्ष्य","स्थल","दर","वित्तीय (लाख)","स्थिति","टिप्पणी"],rows.map((w,i)=>[i+1,w.blk||"",w.vs||"",w.rng||"",w.proj||"",w.act||"",w.phy||"",w.loc||"",w.rate||"",w.fin??"",STN[w.st||"draft"],w.note||""])]}
function bind(){
  q("a28-cancel").onclick=()=>q("a28-d").close();
  q("a28-del").onclick=async()=>{if(!cur||!confirm("यह कार्य APO 2027-28 से हटाएँ?"))return;q("a28-d").close();await del(cur.id);toast("कार्य हटाया गया")};
  q("a28-f").addEventListener("submit",async e=>{e.preventDefault();const d={...cur};q("a28-fields").querySelectorAll("[data-k]").forEach(el=>{d[el.dataset.k]=el.value.trim()});
    for(const k of["tot","exF","fin","intr","remF"])if(d[k]!==undefined&&d[k]!==""&&!isFinite(parseFloat(d[k]))){q("a28-err").textContent="राशि के खाने में सिर्फ़ अंक लिखें (लाख में)।";return}
    if(!(d.proj||d.act)){q("a28-err").textContent="परियोजना या गतिविधि का नाम लिखें।";return}
    delete d.updatedAt;q("a28-d").close();await put(d);toast("सहेजा गया")});
  q("v-apo28").addEventListener("click",e=>{const r=e.target.closest("tr[data-a28t]");if(r){view.t=+r.dataset.a28t;rWorks();q("a28-works").scrollIntoView({behavior:"smooth",block:"start"})}});
  q("a28-gos").onclick=()=>{const W=works();saveCSV("campa-apo-2027-28-goswara",["S.No","Table No.","निधि","कार्य","Amount (in Lakh)"],TABLES.map(([t,nm,f],i)=>[i+1,"Table "+t+": "+nm,f,W.filter(w=>w.t===t).length,W.filter(w=>w.t===t).reduce((s,w)=>s+n(w.fin),0).toFixed(3)]).concat([["","Total","",W.length,W.reduce((s,w)=>s+n(w.fin),0).toFixed(3)]]))};
  q("a28-all").onclick=()=>{const W=works();const rows=W.map(w=>[w.t,TT[w.t][1],TT[w.t][2],w.blk||"",w.vs||"",w.rng||"",w.proj||"",w.propNo||"",w.agency||"",w.act||w.caArea||"",w.loc0||"",w.tot??"",w.exF??"",w.loc||"",w.phy||"",w.fin??"",remOf(w),w.intr??"",STN[w.st||"draft"],w.note||""]);
    saveCSV("campa-apo-2027-28",["तालिका","तालिका का नाम","निधि","समूह","विधानसभा","परिक्षेत्र","परियोजना","प्रस्ताव क्र.","अभिकरण","CA क्षेत्र / गतिविधि","स्थल (FC)","वित्तीय FC","Executed वित्तीय","2027-28 स्थल","2027-28 भौतिक","2027-28 वित्तीय (लाख)","शेष वित्तीय","ब्याज","स्थिति","टिप्पणी"],rows)}}
function render(){if(!q("v-apo28"))return;skeleton();seed();kpi();rWorks()}
const stats=()=>{const W=works();return{n:W.length,fin:W.reduce((s,w)=>s+n(w.fin),0)}};
return{render,stats};
})();

window.APO28 = APO28;
D.HOOKS.render.push(() => { try { APO28.render(); } catch (e) { console.error(e); } });
D.HOOKS.route.push(v => { if (v === "apo28") { const sl = document.querySelector("#v-apo28 .sub-slot"); if (sl && !sl.firstChild) sl.innerHTML = D.subtabsHTML("campa", "apo28"); APO28.render(); } });
})();

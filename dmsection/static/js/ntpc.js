/* Ported from the claude.ai office app: same code, given the Flask app's helpers (window.DM). */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { esc, fmt, isoToday, daysBetween, toast, put, del } = D;
const of = k => D.of(k), mode = "db";
const saveCSV = (name, head, rows) => D.saveCSV(name, head, rows);
const cap = { downloads: { save: async ({ filename, data }) => { D.downloadFile(filename, data); return { status: "saved" }; } } };
const NTPC=(()=>{
const NA=`Talaipalli|50|2.2470701|2.247
Talaipalli|16/1|0.656571|0.657
Talaipalli|13|0.126171|0.126
Talaipalli|65/1|1.1956|1.196
Talaipalli|14/1*|0.999684|1.000
Talaipalli|52|1.6247|1.625
Talaipalli|109|5.8846402|5.885
Talaipalli|89|1.13833|1.138
Talaipalli|90|4.16187|4.162
Talaipalli|85|2.8700199|2.870
Talaipalli|99|1.1668|1.167
Talaipalli|122|5.71631|5.716
Talaipalli|1|2.3218701|2.322
Talaipalli|5|0.0911957|0.091
Talaipalli|118/1|4.6030998|4.603
Talaipalli|57/1|8.2618704|8.262
Talaipalli|112|0.0166308|0.017
Salehpalli|203|2.45577|2.456
Salehpalli|205/1|0.623271|0.623
Raikera|191|0.406203|0.406
Raikera|189|0.757528|0.758
Raikera|188|0.954168|0.954
Raikera|254/1|25.4309006|25.431
Raikera|186|1.24736|1.247
Raikera|231/1|2.1487701|2.149
Raikera|226|0.494679|0.495
Raikera|144|11.3309002|11.331
Raikera|242/1|0.84025|0.840
Raikera|235|4.97191|4.972
Raikera|342/1|41.5318985|41.532
Raikera|258|0.092973|0.093
Raikera|302/1|12.7035999|12.704
Raikera|275|2.5868599|2.587
Raikera|364/1|5.6129699|5.613
Raikera|353|0.448279|0.448
Raikera|358|1.20961|1.210
Raikera|357|0.116739|0.117
Raikera|279|0.229403|0.229
Raikera|35|0.102742|0.103
Raikera|311|1.4723001|1.472
Raikera|372|0.393637|0.394
Raikera|395/1|16.4225998|16.423
Raikera|370|0.538622|0.539
Raikera|399/1|5.3147502|5.315
Raikera|397/1|1.60816|1.608
Raikera|383/1|2.6496401|2.650
Raikera|411/1|39.6100998|39.610
Raikera|350|4.0967398|4.097
Raikera|307|5.21596|5.216
Nayarampur|96|1.06941|1.069
Nayarampur|106|2.5709701|2.571
Nayarampur|104|1.03249|1.032
Nayarampur|94|2.16627|2.166
Nayarampur|109|0.144028|0.144
Nayarampur|119|0.78387|0.784
Nayarampur|140|0.146839|0.147
Nayarampur|89|0.150844|0.151
Nayarampur|154|0.0327385|0.033
Nayarampur|172|0.332936|0.333
Nayarampur|170|0.0895127|0.090
Nayarampur|83|0.532552|0.533
Nayarampur|201|1.21557|1.216
Nayarampur|175|0.279959|0.280
Nayarampur|204|0.431614|0.432
Nayarampur|190|0.715595|0.716
Nayarampur|363|1.1874599|1.187
Nayarampur|352|1.2816499|1.282
Nayarampur|334|2.2755001|2.276
Nayarampur|341|0.492899|0.493
Nayarampur|199|0.762288|0.762
Chotiguda|300/3|0.2747|0.275
Chotiguda|66|0.290031|0.290
Chotiguda|315|0.166342|0.166
Chotiguda|338|0.245345|0.245
Chotiguda|328|1.21974|1.220
Chotiguda|64|0.353975|0.354
Chotiguda|362/5|1.04901|1.049
Chotiguda|367/1|0.57747|0.577
Chotiguda|362/1|0.0291416|0.029
Chotiguda|372|0.161075|0.161
Chotiguda|362/9|0.651393|0.651
Chotiguda|218|0.291834|0.292
Chotiguda|84|0.473302|0.473
Chotiguda|367/3|1.1162601|1.116
Chotiguda|367/4|1.3123|1.312
Kudurmoha|23|0.326169|0.326
Kudurmoha|26|0.709027|0.709
Kudurmoha|142|0.179811|0.180
Kudurmoha|157|0.0303012|0.030
Kudurmoha|141|0.753577|0.754
Kudurmoha|140|0.347362|0.347
Kudurmoha|89|0.735361|0.735
Kudurmoha|134|0.0564684|0.056
Kudurmoha|132|0.0612252|0.061
Kudurmoha|136|0.10648|0.106
Kudurmoha|91|0.614909|0.615
Kudurmoha|137|0.637694|0.638
Kudurmoha|31|0.274514|0.275
Kudurmoha|169|0.752178|0.752
Kudurmoha|168|0.063355|0.063
Kudurmoha|175|0.883172|0.883
Kudurmoha|167|0.0802345|0.080
Kudurmoha|191|0.305197|0.305
Kudurmoha|180|1.06582|1.066
Kudurmoha|190|0.590935|0.591
Kudurmoha|25|0.0921701|0.092
Kudurmoha|21|0.38204|0.382
Kudurmoha|159|0.0556623|0.056
Bichinara|110|0.126582|0.127
Bichinara|125|0.0896193|0.090
Bichinara|13/1*|5.4694901|5.469
Bichinara|138|0.256689|0.257
Bichinara|167|2.08815|2.088
Bichinara|171/1|2.1072199|2.107
Bichinara|20|4.3053498|4.305
Bichinara|25|2.28756|2.288
Bichinara|38/1|3.88164|3.882
Bichinara|52|7.45261|7.453
Bichinara|6|2.0531399|2.053
Bichinara|91|0.779655|0.780
Bichinara|92|0.77308|0.773
Bichinara|1/1*|5.03019|5.030
Bichinara|59|0.360755|0.361
Bichinara|166|0.0858954|0.086
Bichinara|70/1|7.7213101|7.721
Bichinara|88/1|4.5752702|4.575
Bichinara|143/1|38.6385994|38.639
Bichinara|170|0.100494|0.100`;
const NB=`RF|297|5.4386501|5.439
—|1344|6.0941|6.094
OA|1346|12.9196997|12.919
PF|1348|9.2020302|9.202
PF|1349|32.1151009|32.115
OA|1350|9.5002899|9.500
PF|1351|24.0139999|24.014
RF|1352|88.6371994|88.637
OA|1353|29.8532009|29.853
PF|1354|17.2292995|17.229
PF|1355|28.9510002|28.951
PF|1356|12.5382996|12.538
PF|1357|52.2114983|52.211
OA|1358|0.486725|0.487
OA|1363|10.8190002|10.819`;
const NC=`Tarpali|525/1|0.0787123|0.079|C
Tarpali|50/1|0.161281|0.161|C
Tarpali|37|0.293372|0.293|B
Sambalpuri|216|0.193526|0.194|C
Regda|240|0.788686|0.789|C
Regda|239/1|0.157789|0.158|B
Regda|196|0.399026|0.399|C
Regda|148|0.683818|0.684|C
Regda|1|0.295084|0.295|C
Badgaon|136/1|0.428741|0.429|B
Badgaon|138|0.377776|0.378|B
Badgaon|102|0.300704|0.301|B
Kanta Jhariya|5|1.62808|1.628|C
Kasdol|146/1|0.263755|0.264|C
Kasdol|100/1|0.810512|0.811|C
Godhi|513/1d|0.10687|0.107|C
Godhi|19/3|0.997383|0.997|C
Godhi|172/1|0.158274|0.158|C
Godhi|189|0.314438|0.314|C
Godhi|187|0.0310534|0.031|C
Banai|750/1|0.848081|0.848|B
Banai|674/1|0.660517|0.661|C
Kerakhol|214|0.429616|0.430|M
Kerakhol|135|0.138229|0.138|M
Kerakhol|90|0.0802784|0.080|B
Raikera|613|0.182113|0.182|C
Raikera|661/1|1.45507|1.455|C
Raikera|624/1|0.023433|0.023|C
Basanpali|61/1|0.0121337|0.012|B
Basanpali|470/1|0.088309|0.088|C
Patrapali|557|0.036262|0.036|C
Patrapali|552|0.0470395|0.047|C
Sambalpuri|225/1|0.294551|0.295|C
Kasdol|144/1|0.128179|0.128|C
Badgaon|71/1|0.285897|0.286|B
Danot|186/1|1.8610801|1.861|B
Tarpali|634/9|0.325553|0.326|B
Tarpali|634/9|0.352486|0.352|B
Tarpali|634/9|1.72451|1.725|B
Tarpali|147|0.165265|0.165|B
Tarpali|147|0.361242|0.361|B
Tarpali|9/1|0.315129|0.315|B
Kanta Jhariya|2|0.0512749|0.051|C
Danot|186/1|0.490648|0.491|B
Tarpali|1/1|0.0213613|0.021|B`;
const ND=`PF|806 P|784|3.97387|3.974
PF|807 P|785|0.544598|0.545
PF|809 P|787|3.4806199|3.481
OA|860|1543|1.0356899|1.036
RF|897|751|1.3491499|1.349
RF|900|754|2.44701|2.447
RF|967|815|4.8927102|4.893
PF|934 P|793P|0.565661|0.566
RF|926|780|0.0834799|0.083
RF|966|814|2.44502|2.445
RF|898|752|10.4223003|10.422
RF|924|778|5.2670102|5.267`;
const PARTS=[
 {k:"CR",src:NA,name:"कोल माइंस · राजस्व वन",full:"तलाईपाली कोल माइनिंग परियोजना — राजस्व वन",unit:"खसरा"},
 {k:"CF",src:NB,name:"कोल माइंस · वन भूमि",full:"तलाईपाली कोल माइनिंग परियोजना — वन भूमि (RF/PF/OA), घरघोड़ा",unit:"कक्ष"},
 {k:"RR",src:NC,name:"MGR रेल · राजस्व वन",full:"मेरी-गो-राउंड (MGR) रेल लाइन — राजस्व वन",unit:"खसरा"},
 {k:"RF",src:ND,name:"MGR रेल · वन भूमि",full:"मेरी-गो-राउंड (MGR) रेल लाइन — वन भूमि (RF/PF/OA)",unit:"कक्ष"}];
const JH={B:"बड़े झाड़",C:"छोटे झाड़",M:"छोटे/बड़े झाड़"};
const ROWS=[];
PARTS.forEach(s=>s.src.split("\n").forEach((line,i)=>{const p=line.split("|");const r={sec:s.k,sno:i+1,id:s.k+"-"+String(i+1).padStart(3,"0")};
  if(s.k==="CR"){Object.assign(r,{village:p[0],plot:p[1].replace("*",""),flag:p[1].endsWith("*"),type:"राजस्व",group:p[0],gis:+p[2],dgps:+p[3]})}
  else if(s.k==="CF"){Object.assign(r,{village:"Ghargoda",plot:p[1],type:p[0],group:"Ghargoda · "+(p[0]==="—"?"अवर्गीकृत":p[0]),gis:+p[2],dgps:+p[3]})}
  else if(s.k==="RR"){Object.assign(r,{village:p[0],plot:p[1],type:JH[p[4]],group:p[0],gis:+p[2],dgps:+p[3]})}
  else{Object.assign(r,{village:"Raigarh",plot:p[1],old:p[2],type:p[0],group:"कक्ष · "+p[0],gis:+p[3],dgps:+p[4]})}
  ROWS.push(r)}));
const BY=Object.fromEntries(ROWS.map(r=>[r.id,r]));
const AB="ABCD";const pIdx=k=>PARTS.findIndex(s=>s.k===k);const part=k=>PARTS[pIdx(k)];
const g=id=>document.getElementById(id);
const f3=n=>(Math.round(n*1000)/1000).toLocaleString("en-IN",{minimumFractionDigits:3,maximumFractionDigits:3});
let E={};
const load=()=>{E={};of("ntpc").forEach(x=>{if(BY[x.row])E[x.row]=x})};
const manOf=r=>{const e=E[r.id];const m=e?+e.manual:0;return m>0?m:null};
const baseOf=r=>manOf(r)??r.dgps;
function calc(r){const e=E[r.id];const m=manOf(r);const base=m??r.dgps;const h=e?Math.min(Math.max(+e.area||0,0),base):0;const rem=Math.max(base-h,0);return{e,m,base,h,rem,st:rem<0.0005?"done":h>0?"part":"pend"}}
function sum(rows){let t=0,h=0,d=0,nm=0;rows.forEach(r=>{const c=calc(r);t+=c.base;h+=c.h;d+=r.dgps;if(c.m!=null)nm++});return{t,h,d,nm,rem:t-h,pct:t?h/t*100:0}}
const STL={done:"हस्तांतरित",part:"आंशिक",pend:"लंबित"};
const pill=st=>'<span class="pill st-'+st+'">'+STL[st]+'</span>';
const typeCell=r=>r.sec==="CR"?'<span class="meta">राजस्व</span>':'<span class="ntp-ft">'+esc(r.type)+'</span>';
const st={sec:"",v:"",s:"",q:"",sel:new Set()};const ls={kind:"handed",sec:""};

function rKpi(){const s=sum(ROWS);const c={done:0,part:0,pend:0};ROWS.forEach(r=>c[calc(r).st]++);
  g("ntp-k-total").innerHTML=f3(s.t)+"<small>हे.</small>";
  g("ntp-k-total-h").textContent=s.nm?"DGPS "+f3(s.d)+" हे. · "+s.nm+" खसरों में मैनुअल रकबा":"200 खसरा / कक्ष · DGPS रकबा";
  g("ntp-k-done").innerHTML=f3(s.h)+"<small>हे.</small>";g("ntp-k-rem").innerHTML=f3(s.rem)+"<small>हे.</small>";
  g("ntp-k-done-h").textContent=c.done+" पूर्ण · "+c.part+" आंशिक";g("ntp-k-rem-h").textContent=(c.pend+c.part)+" खसरा / कक्ष शेष";
  g("ntp-k-pct").textContent=s.pct.toFixed(1)+"%";g("ntp-k-bar").style.width=s.pct+"%"}
function rParts(){g("ntp-parts").innerHTML=PARTS.map((s,i)=>{const rows=ROWS.filter(r=>r.sec===s.k);const m=sum(rows);
  return'<button type="button" class="panel ntp-part" data-ntpsec="'+s.k+'" aria-pressed="'+(st.sec===s.k)+'"><span class="tg"><i>'+AB[i]+'</i>'+rows.length+" "+s.unit+'</span><b class="t">'+esc(s.full)+'</b>'+
   '<span class="ln"><span>कुल रकबा</span><span class="big num">'+f3(m.t)+' हे.</span></span><span class="ntp-bar"><i style="width:'+m.pct+'%"></i></span>'+
   '<span class="ln"><span style="color:var(--good)">हस्तांतरित '+f3(m.h)+'</span><span style="color:var(--warn)">शेष '+f3(m.rem)+'</span></span></button>'}).join("")}
function rVill(){let h="";PARTS.forEach(s=>{h+='<div class="ntp-vg">'+AB[pIdx(s.k)]+" · "+esc(s.name)+'</div>';
  [...new Set(ROWS.filter(r=>r.sec===s.k).map(r=>r.group))].forEach(gr=>{const rows=ROWS.filter(r=>r.sec===s.k&&r.group===gr);const m=sum(rows);
   h+='<div class="ntp-v"><span class="nm" title="'+esc(gr)+'">'+esc(gr)+'<small>'+rows.length+'</small></span><span class="ntp-bar"><i style="width:'+m.pct+'%"></i></span><span class="fig">'+f3(m.h)+" / "+f3(m.t)+'</span></div>'})});
  g("ntp-vl").innerHTML=h}
function rLetters(){const mp=new Map();ROWS.forEach(r=>{const c=calc(r);if(!c.e||!c.e.letter)return;const k=String(c.e.letter).trim()+"|"+(c.e.date||"");
  if(!mp.has(k))mp.set(k,{no:String(c.e.letter).trim(),date:c.e.date||"",a:0,n:0,v:new Set()});const L=mp.get(k);L.a+=c.h;L.n++;L.v.add(r.group)});
  const L=[...mp.values()].sort((a,b)=>(b.date||"").localeCompare(a.date||""));g("ntp-lc").textContent=L.length?"("+L.length+" पत्र)":"";
  g("ntp-letters").innerHTML=L.length?L.map(x=>'<div class="ntp-letter"><span class="no">पत्र क्र. '+esc(x.no)+'</span><span class="dt">'+(x.date?esc(fmt(x.date)):"दिनांक नहीं")+'</span><span class="pl">'+x.n+" खसरा / कक्ष · "+esc([...x.v].join(", "))+'</span><span class="ar">'+f3(x.a)+' हे.</span></div>').join("")
   :'<div class="empty"><b>अभी कोई हस्तांतरण पत्र नहीं</b>नीचे रजिस्टर में खसरे चुनकर “हस्तांतरित दर्ज करें” दबाएँ, या किसी एक खसरे पर “अपडेट” दबाएँ।</div>'}
function rTabs(){const t=[["","सभी"]].concat(PARTS.map((s,i)=>[s.k,AB[i]+" · "+s.name]));
  g("ntp-tabs").innerHTML=t.map(x=>'<button type="button" data-ntpsec="'+x[0]+'" aria-pressed="'+(st.sec===x[0])+'">'+esc(x[1])+'</button>').join("");
  const vs=[...new Set(ROWS.filter(r=>!st.sec||r.sec===st.sec).map(r=>r.group))];if(st.v&&!vs.includes(st.v))st.v="";
  g("ntp-fv").innerHTML='<option value="">सभी ग्राम / ब्लॉक</option>'+vs.map(v=>'<option'+(v===st.v?" selected":"")+'>'+esc(v)+'</option>').join("")}
function vis(){const q=st.q.trim().toLowerCase();return ROWS.filter(r=>{if(st.sec&&r.sec!==st.sec)return false;if(st.v&&r.group!==st.v)return false;const c=calc(r);
  if(st.s==="handed"){if(!(c.h>0))return false}else if(st.s==="remaining"){if(!(c.rem>=0.0005))return false}else if(st.s&&c.st!==st.s)return false;
  if(q){const hy=[r.village,r.plot,r.type,r.old,r.group,c.e?.letter,c.e?.remark].join(" ").toLowerCase();if(!hy.includes(q))return false}return true})}
function rTable(){const rows=vis();let h="",cur="";const ok=mode!=="loading";
  rows.forEach(r=>{if(r.sec!==cur){cur=r.sec;h+='<tr class="sc"><td colspan="14">'+AB[pIdx(cur)]+" · "+esc(part(cur).full)+'</td></tr>'}
   const c=calc(r),e=c.e||{};
   h+='<tr><td><input type="checkbox" data-ntpsel="'+r.id+'"'+(st.sel.has(r.id)?" checked":"")+' aria-label="चुनें '+esc(r.village+" "+r.plot)+'"></td><td class="n meta">'+r.sno+'</td><td>'+esc(r.village)+'</td>'+
    '<td class="num">'+esc(r.plot)+(r.flag?'<span class="meta" title="PDF में तारीख के रूप में था">*</span>':"")+(r.old?'<span class="sub">पुराना '+esc(r.old)+'</span>':"")+'</td><td>'+typeCell(r)+'</td>'+
    '<td class="n num meta">'+r.gis+'</td><td class="n num">'+f3(r.dgps)+'</td>'+
    '<td class="n num mn">'+(c.m!=null?'<b>'+f3(c.m)+'</b>'+(c.m>r.dgps+0.0005?'<span class="sub up">+'+f3(c.m-r.dgps)+'</span>':c.m<r.dgps-0.0005?'<span class="sub">'+f3(c.m-r.dgps)+'</span>':""):'<span class="meta">—</span>')+'</td>'+
    '<td class="n num hv">'+(c.h>0?f3(c.h):'<span class="meta">—</span>')+'</td><td class="hv">'+(e.letter?esc(e.letter):'<span class="meta">—</span>')+(e.remark?'<span class="sub">'+esc(e.remark)+'</span>':"")+'</td>'+
    '<td class="hv num">'+(e.date?esc(fmt(e.date)):'<span class="meta">—</span>')+'</td><td class="n num '+(c.rem<0.0005?"rz":"rm")+'">'+f3(c.rem)+'</td><td>'+pill(c.st)+'</td>'+
    '<td>'+(ok?'<button type="button" class="sm" data-ntped="'+r.id+'">अपडेट</button>':"")+'</td></tr>'});
  g("ntp-tb").innerHTML=h||'<tr><td colspan="14"><div class="empty"><b>कोई खसरा नहीं मिला</b>दूसरा फ़िल्टर या शब्द चुनें।</div></td></tr>';
  const m=sum(rows);
  g("ntp-tf").innerHTML='<td></td><td colspan="5">दिख रहे '+rows.length+' का योग</td><td class="n num">'+f3(m.d)+'</td><td class="n num mn">'+(m.nm?f3(m.t):"")+'</td><td class="n num hv">'+f3(m.h)+'</td><td class="hv"></td><td class="hv"></td><td class="n num">'+f3(m.rem)+'</td><td colspan="2" class="meta">'+m.pct.toFixed(1)+'% पूर्ण</td>';
  g("ntp-rc").textContent=rows.length+" / "+ROWS.length+" पंक्तियाँ";
  const ids=rows.map(r=>r.id);g("ntp-all").checked=ids.length>0&&ids.every(id=>st.sel.has(id));rSel()}
function rSel(){g("ntp-sel").hidden=!st.sel.size;g("ntp-sn").textContent=st.sel.size;let a=0;st.sel.forEach(id=>a+=baseOf(BY[id]));g("ntp-sa").textContent=f3(a)+" हे."}

/* KPI lists */
const lRows=()=>ROWS.filter(r=>{if(ls.sec&&r.sec!==ls.sec)return false;const c=calc(r);return ls.kind==="handed"?c.h>0:c.rem>=0.0005});
function rList(){const H=ls.kind==="handed";const rows=lRows();
  g("ntp-le").textContent=H?"हस्तांतरित हो चुका":"हस्तांतरण हेतु शेष";g("ntp-lt").textContent=H?"जिन खसरों का रकबा हस्तांतरित हुआ":"जिन खसरों का रकबा अभी हस्तांतरण हेतु शेष है";
  g("ntp-ltabs").innerHTML=[["","सभी"]].concat(PARTS.map((s,i)=>[s.k,AB[i]+" · "+s.name])).map(x=>'<button type="button" data-ntplsec="'+x[0]+'" aria-pressed="'+(ls.sec===x[0])+'">'+esc(x[1])+'</button>').join("");
  g("ntp-lh").innerHTML=H?'<tr><th class="n">#</th><th>भाग</th><th>ग्राम</th><th>खसरा / कक्ष</th><th class="n">रकबा (हे.)</th><th class="n hv">हस्तांतरित (हे.)</th><th class="hv">पत्र क्र.</th><th class="hv">दिनांक</th><th class="n">शेष (हे.)</th><th>स्थिति</th></tr>'
   :'<tr><th class="n">#</th><th>भाग</th><th>ग्राम</th><th>खसरा / कक्ष</th><th>प्रकार</th><th class="n">रकबा (हे.)</th><th class="n">हस्तांतरित (हे.)</th><th class="n">शेष (हे.)</th><th>स्थिति</th></tr>';
  let h="",gr=null,gA=0,gX=0,n=0,TA=0,TX=0;
  const fl=()=>{if(gr!==null)h+='<tr class="vs"><td></td><td colspan="'+(H?3:4)+'">'+esc(gr)+' का योग</td><td class="n num">'+f3(gA)+'</td>'+(H?'<td class="n num">'+f3(gX)+'</td><td colspan="4"></td>':'<td></td><td class="n num">'+f3(gX)+'</td><td></td>')+'</tr>'};
  rows.forEach(r=>{const c=calc(r),e=c.e||{};const gi=pIdx(r.sec);const gn=AB[gi]+" · "+r.group;if(gn!==gr){fl();gr=gn;gA=0;gX=0}
    n++;gA+=c.base;TA+=c.base;const x=H?c.h:c.rem;gX+=x;TX+=x;const ar=f3(c.base)+(c.m!=null?' <span class="meta" title="मैनुअल रकबा">(M)</span>':"");
    h+=H?'<tr><td class="n meta">'+n+'</td><td class="meta">'+AB[gi]+'</td><td>'+esc(r.village)+'</td><td class="num">'+esc(r.plot)+'</td><td class="n num">'+ar+'</td><td class="n num hv">'+f3(c.h)+'</td><td class="hv">'+esc(e.letter||"—")+'</td><td class="hv num">'+(esc(fmt(e.date))||"—")+'</td><td class="n num">'+f3(c.rem)+'</td><td>'+pill(c.st)+'</td></tr>'
     :'<tr><td class="n meta">'+n+'</td><td class="meta">'+AB[gi]+'</td><td>'+esc(r.village)+'</td><td class="num">'+esc(r.plot)+'</td><td>'+typeCell(r)+'</td><td class="n num">'+ar+'</td><td class="n num">'+(c.h>0?f3(c.h):'<span class="meta">—</span>')+'</td><td class="n num rm">'+f3(c.rem)+'</td><td>'+pill(c.st)+'</td></tr>'});fl();
  g("ntp-lb").innerHTML=h||'<tr><td colspan="10"><div class="empty">'+(H?"इस भाग में अभी कुछ हस्तांतरित नहीं हुआ।":"इस भाग में कुछ शेष नहीं, पूरा रकबा हस्तांतरित है।")+'</div></td></tr>';
  g("ntp-lf").innerHTML=H?'<td></td><td colspan="3">कुल · '+n+' खसरा / कक्ष</td><td class="n num">'+f3(TA)+'</td><td class="n num">'+f3(TX)+'</td><td colspan="4"></td>':'<td></td><td colspan="4">कुल · '+n+' खसरा / कक्ष</td><td class="n num">'+f3(TA)+'</td><td></td><td class="n num">'+f3(TX)+'</td><td></td>';
  const cnt=s=>rows.filter(r=>calc(r).st===s).length;const lt=new Set(rows.map(r=>calc(r).e?.letter).filter(Boolean)).size;
  g("ntp-lsum").innerHTML=H?'<span>खसरा / कक्ष<b>'+n+'</b></span><span>पूर्ण<b>'+cnt("done")+'</b></span><span>आंशिक<b>'+cnt("part")+'</b></span><span>हस्तांतरित रकबा<b>'+f3(TX)+' हे.</b></span><span>पत्र<b>'+lt+'</b></span>'
   :'<span>खसरा / कक्ष<b>'+n+'</b></span><span>शुरू नहीं हुआ<b>'+cnt("pend")+'</b></span><span>आंशिक<b>'+cnt("part")+'</b></span><span>शेष रकबा<b>'+f3(TX)+' हे.</b></span>'}

function render(){if(!g("v-ntpc"))return;load();rKpi();rParts();rVill();rLetters();rTabs();rTable();if(g("ntp-ld").open)rList()}

/* writes */
const docOf=id=>"ntpc-"+id;
async function save(id,data){await put({id:docOf(id),kind:"ntpc",row:id,...data})}

/* events */
document.addEventListener("click",e=>{
  const s=e.target.closest("[data-ntpsec]");if(s){const k=s.dataset.ntpsec;st.sec=(s.classList.contains("ntp-part")&&st.sec===k)?"":k;rParts();rTabs();rTable();if(s.classList.contains("ntp-part"))g("ntp-tb").closest(".ntp-wrap").scrollIntoView({behavior:"smooth",block:"start"});return}
  const ed=e.target.closest("[data-ntped]");if(ed){openEd(ed.dataset.ntped);return}
  const kl=e.target.closest("[data-ntplist]");if(kl){ls.kind=kl.dataset.ntplist;ls.sec="";rList();g("ntp-ld").showModal();return}
  const lt=e.target.closest("[data-ntplsec]");if(lt){ls.sec=lt.dataset.ntplsec;rList();return}});
g("ntp-tb").addEventListener("change",e=>{const c=e.target.closest("[data-ntpsel]");if(!c)return;c.checked?st.sel.add(c.dataset.ntpsel):st.sel.delete(c.dataset.ntpsel);rTable()});
g("ntp-all").addEventListener("change",e=>{vis().forEach(r=>e.target.checked?st.sel.add(r.id):st.sel.delete(r.id));rTable()});
g("ntp-fv").addEventListener("change",e=>{st.v=e.target.value;rTable()});
g("ntp-fs").addEventListener("change",e=>{st.s=e.target.value;rTable()});
g("ntp-q").addEventListener("input",e=>{st.q=e.target.value;rTable()});
g("ntp-clr").addEventListener("click",()=>{st.sel.clear();rTable()});
let cur=null;
function openEd(id){const r=BY[id];cur=r;const e=E[id]||{};
  g("ntp-es").textContent=AB[pIdx(r.sec)]+" · "+part(r.sec).name;g("ntp-et").textContent=r.village+" · "+(r.sec==="CR"||r.sec==="RR"?"खसरा ":"कक्ष ")+r.plot;
  g("ntp-efa").innerHTML='<div>DGPS रकबा<b class="num">'+f3(r.dgps)+'</b></div><div>GIS रकबा<b class="num">'+r.gis+'</b></div><div>प्रकार<b style="font-size:.85rem">'+esc(r.type)+'</b></div>';
  g("ntp-em").value=e.manual>0?e.manual:"";g("ntp-ea").value=e.area>0?e.area:"";g("ntp-el").value=e.letter||"";g("ntp-edt").value=e.date||"";g("ntp-er").value=e.remark||"";g("ntp-ee").textContent="";
  g("ntp-eclear").hidden=!E[id];g("ntp-ed").showModal();g("ntp-ea").focus()}
const eBase=()=>{const m=+g("ntp-em").value;return m>0?m:cur.dgps};
g("ntp-efull").addEventListener("click",()=>{g("ntp-ea").value=eBase().toFixed(3)});
g("ntp-ecancel").addEventListener("click",()=>g("ntp-ed").close());
g("ntp-eclear").addEventListener("click",async()=>{const id=cur.id;g("ntp-ed").close();await del(docOf(id));toast("प्रविष्टि हटाई गई")});
g("ntp-ef").addEventListener("submit",async ev=>{ev.preventDefault();const err=g("ntp-ee");
  const mv=g("ntp-em").value.trim(),man=mv===""?0:+mv;if(!(man>=0)){err.textContent="मैनुअल रकबा हेक्टेयर में संख्या लिखें, या खाली छोड़ें।";return}
  const a=g("ntp-ea").value.trim()===""?0:+g("ntp-ea").value;if(!(a>=0)){err.textContent="हस्तांतरित रकबा हेक्टेयर में लिखें (0 या अधिक)।";return}
  const base=eBase();if(a>base+0.0005){err.textContent="हस्तांतरित रकबा "+(man>0?"मैनुअल":"DGPS")+" रकबे "+f3(base)+" हे. से ज़्यादा नहीं हो सकता।"+(man>0?"":" मैनुअल नस्ती में रकबा ज़्यादा है तो पहले “मैनुअल रकबा” भरें।");return}
  if(a>0&&!g("ntp-el").value.trim()){err.textContent="इस हस्तांतरण का पत्र क्रमांक लिखें।";return}
  if(a===0&&!(man>0)&&!g("ntp-el").value.trim()&&!g("ntp-er").value.trim()){err.textContent="सहेजने को कुछ नहीं। मैनुअल रकबा या हस्तांतरित रकबा भरें।";return}
  const id=cur.id;g("ntp-ed").close();
  await save(id,{manual:man>0?Math.round(man*1000)/1000:null,area:Math.round(a*1000)/1000,letter:g("ntp-el").value.trim(),date:g("ntp-edt").value,remark:g("ntp-er").value.trim()});toast("सहेजा गया")});
g("ntp-bulk").addEventListener("click",()=>{let a=0;st.sel.forEach(id=>a+=baseOf(BY[id]));g("ntp-bt").textContent=st.sel.size+" खसरा / कक्ष · "+f3(a)+" हे.";g("ntp-be").textContent="";g("ntp-bd").showModal();g("ntp-bl").focus()});
g("ntp-bcancel").addEventListener("click",()=>g("ntp-bd").close());
g("ntp-bf").addEventListener("submit",async ev=>{ev.preventDefault();const letter=g("ntp-bl").value.trim(),date=g("ntp-bdt").value,remark=g("ntp-br").value.trim();
  if(!letter){g("ntp-be").textContent="पत्र क्रमांक लिखें।";return}
  const ids=[...st.sel];g("ntp-bd").close();toast(ids.length+" खसरे सहेजे जा रहे हैं…");
  for(const id of ids){const r=BY[id];await save(id,{manual:manOf(r),area:baseOf(r),letter,date,remark})}
  st.sel.clear();rTable();toast(ids.length+" खसरे हस्तांतरित दर्ज किए गए")});
g("ntp-lx").addEventListener("click",()=>g("ntp-ld").close());
g("ntp-ld").addEventListener("click",e=>{if(e.target===g("ntp-ld"))g("ntp-ld").close()});
g("ntp-lreg").addEventListener("click",()=>{st.sec=ls.sec;st.v="";st.s=ls.kind;st.q="";g("ntp-fs").value=ls.kind;g("ntp-q").value="";g("ntp-ld").close();rParts();rTabs();rTable();g("ntp-tb").closest(".ntp-wrap").scrollIntoView({behavior:"smooth",block:"start"})});
const HEAD=["भाग","क्र.","ग्राम / परिक्षेत्र","खसरा / कक्ष क्र.","पुराना कक्ष क्र.","प्रकार","GIS रकबा (हे.)","DGPS रकबा (हे.)","मैनुअल रकबा (हे.)","लागू रकबा (हे.)","हस्तांतरित (हे.)","पत्र क्र.","पत्र दिनांक","शेष (हे.)","स्थिति","टिप्पणी"];
const csvRow=r=>{const c=calc(r),e=c.e||{};return[part(r.sec).full,r.sno,r.village,r.plot,r.old||"",r.type,r.gis,r.dgps.toFixed(3),c.m!=null?c.m.toFixed(3):"",c.base.toFixed(3),c.h.toFixed(3),e.letter||"",fmt(e.date||""),c.rem.toFixed(3),STL[c.st],e.remark||""]};
g("ntp-csv").addEventListener("click",()=>saveCSV("ntpc-talaipali-hastantaran",HEAD,vis().map(csvRow)));
g("ntp-lcsv").addEventListener("click",()=>saveCSV(ls.kind==="handed"?"ntpc-hastantarit-suchi":"ntpc-shesh-suchi",HEAD,lRows().map(csvRow)));
/* ---------- PDF report: every figure of the project on A4 pages ---------- */
const RP_LIBS=["/static/vendor/pdf/html2canvas.min.js","/static/vendor/pdf/jspdf.umd.min.js"];
const loadJs=src=>new Promise((ok,no)=>{if(document.querySelector('script[src="'+src+'"]'))return ok();const t=document.createElement("script");t.src=src;t.onload=ok;t.onerror=()=>no(new Error("lib"));document.head.appendChild(t)});
const pct=(h,t)=>t?(h/t*100).toFixed(1)+"%":"—";
const TYPE_ORDER=["राजस्व","RF","PF","OA","—","बड़े झाड़","छोटे झाड़","छोटे/बड़े झाड़"];
const typeName=t=>({RF:"आरक्षित वन (RF)",PF:"संरक्षित वन (PF)",OA:"अन्य क्षेत्र (OA)","—":"अवर्गीकृत",राजस्व:"राजस्व वन"}[t]||t);
const stCls=st=>'<span class="s-'+st+'">'+STL[st]+'</span>';
/* Blocks become pages: a block is html, or a table {head, rows:[{h, cls}]} whose head repeats on every page it spans. */
function reportBlocks(){
  load();const all=sum(ROWS),cnt={done:0,part:0,pend:0};ROWS.forEach(r=>cnt[calc(r).st]++);
  const B=[],T=(title,head,rows,note)=>B.push({title,head,rows,note});
  const line=(cells)=>cells.map(c=>Array.isArray(c)?'<td class="'+c[1]+'">'+c[0]+'</td>':'<td>'+c+'</td>').join("");
  const nums=m=>[[f3(m.t),"n"],[f3(m.h),"n"],[f3(m.rem),"n"],[pct(m.h,m.t),"n"]];
  B.push({html:'<h1>NTPC तलाईपाली कोल माइनिंग परियोजना<br>वन भूमि हस्तांतरण – विस्तृत प्रतिवेदन</h1>'+
    '<p class="rp-sub">FMIS रायपुर के DGPS सर्वे के हर खसरा / कक्ष का रकबा, हस्तांतरित रकबा, हस्तांतरण पत्र और शेष रकबा। जहाँ मैनुअल रकबा दर्ज है, वहाँ वही लिया गया है।</p>'+
    '<div class="rp-meta"><div><span>FCA पंजीयन क्र.</span><b>BLS/RGH/RGH/MIN/2009/021</b></div><div><span>DGPS सर्वे पत्र</span><b>FMIS/DM/VM/2017/279 दि. 04/04/2017</b></div><div><span>प्रतिवेदन दिनांक</span><b>'+fmt(isoToday())+'</b></div></div>'+
    '<div class="rp-kpis"><div class="rp-kpi"><b>'+f3(all.t)+' हे.</b><span>परियोजना का कुल रकबा · '+ROWS.length+' खसरा / कक्ष</span></div>'+
    '<div class="rp-kpi g"><b>'+f3(all.h)+' हे.</b><span>हस्तांतरित हो चुका · '+cnt.done+' पूर्ण, '+cnt.part+' आंशिक</span></div>'+
    '<div class="rp-kpi o"><b>'+f3(all.rem)+' हे.</b><span>हस्तांतरण हेतु शेष · '+(cnt.pend+cnt.part)+' खसरा / कक्ष</span></div>'+
    '<div class="rp-kpi"><b>'+all.pct.toFixed(1)+'%</b><span>प्रगति</span><div class="rp-barw"><i style="width:'+all.pct+'%"></i></div></div></div>'+
    (all.nm?'<p class="rp-sub">'+all.nm+' खसरों में मैनुअल रकबा लिया गया है (DGPS कुल '+f3(all.d)+' हे.)।</p>':"")});
  // 1. part-wise
  const pr=PARTS.map((s,i)=>{const rows=ROWS.filter(r=>r.sec===s.k),m=sum(rows),c=k=>rows.filter(r=>calc(r).st===k).length;
    return{h:line([AB[i],esc(s.full),[rows.length,"n"],...nums(m),[c("done"),"n"],[c("part"),"n"],[c("pend"),"n"]])}});
  pr.push({cls:"tt",h:line(["","कुल योग",[ROWS.length,"n"],...nums(all),[cnt.done,"n"],[cnt.part,"n"],[cnt.pend,"n"]])});
  T("1. भाग-वार स्थिति",["भाग","विवरण",["संख्या","n"],["कुल रकबा (हे.)","n"],["हस्तांतरित (हे.)","n"],["शेष (हे.)","n"],["प्रगति","n"],["पूर्ण","n"],["आंशिक","n"],["लंबित","n"]],pr);
  // 2. forest / land type-wise (all parts together, then within each part)
  const types=[...new Set(ROWS.map(r=>r.type))].sort((a,b)=>(TYPE_ORDER.indexOf(a)+99)%99-(TYPE_ORDER.indexOf(b)+99)%99);
  const tr=types.map(t=>{const rows=ROWS.filter(r=>r.type===t),m=sum(rows);return{h:line([esc(typeName(t)),esc([...new Set(rows.map(r=>AB[pIdx(r.sec)]))].join(", ")),[rows.length,"n"],...nums(m)])}});
  tr.push({cls:"tt",h:line(["कुल योग","",[ROWS.length,"n"],...nums(all)])});
  T("2. वन / भूमि के प्रकार-वार स्थिति",["वन / भूमि का प्रकार","भाग",["संख्या","n"],["कुल रकबा (हे.)","n"],["हस्तांतरित (हे.)","n"],["शेष (हे.)","n"],["प्रगति","n"]],tr);
  const tp=[];PARTS.forEach((s,i)=>{tp.push({cls:"gh",h:'<td colspan="6">'+AB[i]+" · "+esc(s.full)+'</td>'});
    [...new Set(ROWS.filter(r=>r.sec===s.k).map(r=>r.type))].forEach(t=>{const rows=ROWS.filter(r=>r.sec===s.k&&r.type===t);tp.push({h:line([esc(typeName(t)),[rows.length,"n"],...nums(sum(rows))])})});
    const rows=ROWS.filter(r=>r.sec===s.k);tp.push({cls:"st",h:line([AB[i]+" का योग",[rows.length,"n"],...nums(sum(rows))])})});
  T("3. भाग एवं प्रकार-वार विवरण",["वन / भूमि का प्रकार",["संख्या","n"],["कुल रकबा (हे.)","n"],["हस्तांतरित (हे.)","n"],["शेष (हे.)","n"],["प्रगति","n"]],tp);
  // 3. site (village / block)-wise
  const vr=[];PARTS.forEach((s,i)=>{vr.push({cls:"gh",h:'<td colspan="7">'+AB[i]+" · "+esc(s.full)+'</td>'});
    [...new Set(ROWS.filter(r=>r.sec===s.k).map(r=>r.group))].forEach(gr=>{const rows=ROWS.filter(r=>r.sec===s.k&&r.group===gr);
      vr.push({h:line([esc(gr),esc([...new Set(rows.map(r=>typeName(r.type)))].join(", ")),[rows.length,"n"],...nums(sum(rows))])})});
    const rows=ROWS.filter(r=>r.sec===s.k);vr.push({cls:"st",h:line([AB[i]+" का योग","",[rows.length,"n"],...nums(sum(rows))])})});
  vr.push({cls:"tt",h:line(["कुल योग","",[ROWS.length,"n"],...nums(all)])});
  T("4. स्थल (ग्राम / ब्लॉक)-वार स्थिति",["ग्राम / ब्लॉक","प्रकार",["संख्या","n"],["कुल रकबा (हे.)","n"],["हस्तांतरित (हे.)","n"],["शेष (हे.)","n"],["प्रगति","n"]],vr);
  // 4. handover letters
  const mp=new Map();ROWS.forEach(r=>{const c=calc(r);if(!c.e||!c.e.letter||!(c.h>0))return;const k=String(c.e.letter).trim()+"|"+(c.e.date||"");
    if(!mp.has(k))mp.set(k,{no:String(c.e.letter).trim(),date:c.e.date||"",a:0,n:0,v:new Set()});const L=mp.get(k);L.a+=c.h;L.n++;L.v.add(AB[pIdx(r.sec)]+" · "+r.group)});
  const Ls=[...mp.values()].sort((a,b)=>(a.date||"").localeCompare(b.date||""));
  const lr=Ls.map((x,i)=>({h:line([[i+1,"n"],esc(x.no),x.date?fmt(x.date):"—",[x.n,"n"],[f3(x.a),"n"],esc([...x.v].join(", "))])}));
  if(Ls.length)lr.push({cls:"tt",h:line(["","कुल","",[Ls.reduce((a,x)=>a+x.n,0),"n"],[f3(Ls.reduce((a,x)=>a+x.a,0)),"n"],""])});
  else lr.push({h:'<td colspan="6">अभी कोई हस्तांतरण पत्र दर्ज नहीं है।</td>'});
  T("5. हस्तांतरण पत्र-वार विवरण",[["क्र.","n"],"पत्र क्रमांक","दिनांक",["खसरा / कक्ष","n"],["रकबा (हे.)","n"],"भाग · ग्राम / ब्लॉक"],lr);
  // 5. remaining list, 6. handed-over list, 7. full register
  const listT=(title,pick,cols,cell,handed)=>{const rr=[];let gr=null,gA=0,gX=0,n=0,TA=0,TX=0;const rows=ROWS.filter(pick);
    const fl=()=>{if(gr!==null)rr.push({cls:"st",h:'<td colspan="'+(cols.length-4)+'">'+esc(gr)+' का योग</td><td class="n">'+f3(gA)+'</td><td></td><td class="n">'+f3(gX)+'</td><td></td>'})};
    rows.forEach(r=>{const c=calc(r),k=AB[pIdx(r.sec)]+" · "+r.group;if(k!==gr){fl();gr=k;gA=0;gX=0;rr.push({cls:"gh",h:'<td colspan="'+cols.length+'">'+esc(k)+'</td>'})}
      n++;gA+=c.base;TA+=c.base;const x=handed?c.h:c.rem;gX+=x;TX+=x;rr.push({h:cell(r,c,n)})});fl();
    rr.push(n?{cls:"tt",h:'<td colspan="'+(cols.length-4)+'">कुल · '+n+' खसरा / कक्ष</td><td class="n">'+f3(TA)+'</td><td></td><td class="n">'+f3(TX)+'</td><td></td>'}:{h:'<td colspan="'+cols.length+'">कोई खसरा नहीं।</td>'});
    T(title,cols,rr)};
  const area=(r,c)=>f3(c.base)+(c.m!=null?" (M)":"");
  listT("6. हस्तांतरण हेतु शेष खसरा / कक्ष",r=>calc(r).rem>=0.0005,[["क्र.","n"],"ग्राम","खसरा / कक्ष","प्रकार",["लागू रकबा (हे.)","n"],["हस्तांतरित (हे.)","n"],["शेष (हे.)","n"],"स्थिति"],
    (r,c,n)=>line([[n,"n"],esc(r.village),esc(r.plot)+(r.old?" (पुराना "+esc(r.old)+")":""),esc(typeName(r.type)),[area(r,c),"n"],[c.h>0?f3(c.h):"—","n"],[f3(c.rem),"n"],stCls(c.st)]));
  listT("7. हस्तांतरित खसरा / कक्ष",r=>calc(r).h>0,[["क्र.","n"],"ग्राम","खसरा / कक्ष","पत्र क्र. / दिनांक",["लागू रकबा (हे.)","n"],["शेष (हे.)","n"],["हस्तांतरित (हे.)","n"],"स्थिति"],
    (r,c,n)=>{const e=c.e||{};return line([[n,"n"],esc(r.village),esc(r.plot),esc(e.letter||"—")+(e.date?" · "+fmt(e.date):""),[area(r,c),"n"],[f3(c.rem),"n"],[f3(c.h),"n"],stCls(c.st)])},true);
  const fr=[];let cur2="";ROWS.forEach(r=>{const c=calc(r),e=c.e||{};if(r.sec!==cur2){cur2=r.sec;fr.push({cls:"gh",h:'<td colspan="12">'+AB[pIdx(r.sec)]+" · "+esc(part(r.sec).full)+'</td>'})}
    fr.push({h:line([[r.sno,"n"],esc(r.village),esc(r.plot)+(r.old?"<br><small>पुराना "+esc(r.old)+"</small>":""),esc(typeName(r.type)),[String(r.gis),"n"],[f3(r.dgps),"n"],[c.m!=null?f3(c.m):"—","n"],[c.h>0?f3(c.h):"—","n"],esc(e.letter||"—")+(e.date?"<br>"+fmt(e.date):""),[f3(c.rem),"n"],stCls(c.st),esc(e.remark||"")])})});
  fr.push({cls:"tt",h:'<td colspan="5">कुल योग · '+ROWS.length+'</td><td class="n">'+f3(all.d)+'</td><td></td><td class="n">'+f3(all.h)+'</td><td></td><td class="n">'+f3(all.rem)+'</td><td colspan="2"></td>'});
  T("8. पूर्ण खसरा / कक्ष रजिस्टर",[["क्र.","n"],"ग्राम / परिक्षेत्र","खसरा / कक्ष","प्रकार",["GIS (हे.)","n"],["DGPS (हे.)","n"],["मैनुअल (हे.)","n"],["हस्तांतरित (हे.)","n"],"पत्र क्र. / दिनांक",["शेष (हे.)","n"],"स्थिति","टिप्पणी"],fr,
    "स्रोत: FMIS रायपुर DGPS रकबा विवरण (पत्र दि. 04/04/2017)। (M) = मैनुअल नस्ती का रकबा लिया गया। * वाले खसरा क्रमांक PDF में तारीख के रूप में थे (14/1, 13/1, 1/1), खसरे से मिलान करें।");
  return B;
}
function newPage(){const p=document.createElement("div");p.className="rp-page";
  p.innerHTML='<div class="rp-h"><div><b>कार्यालय वनमण्डलाधिकारी, रायगढ़ वनमण्डल, रायगढ़ (छ.ग.)</b><br>NTPC तलाईपाली – वन भूमि हस्तांतरण प्रतिवेदन</div><div style="text-align:right">FCA Reg. BLS/RGH/RGH/MIN/2009/021<br>दिनांक '+fmt(isoToday())+'</div></div><div class="rp-body"></div><div class="rp-f"><span>DM Section · NTPC तलाईपाली हस्तांतरण</span><span class="pg"></span></div>';
  document.body.appendChild(p);return p}
function paginate(blocks){
  const pages=[];let p=newPage(),body=p.querySelector(".rp-body");pages.push(p);
  const fits=()=>body.scrollHeight<=body.clientHeight+1;
  const next=()=>{p=newPage();body=p.querySelector(".rp-body");pages.push(p)};
  const th=h=>'<thead><tr>'+h.map(c=>Array.isArray(c)?'<th class="'+c[1]+'">'+c[0]+'</th>':'<th>'+c+'</th>').join("")+'</tr></thead>';
  blocks.forEach(b=>{
    if(b.html){const d=document.createElement("div");d.innerHTML=b.html;body.appendChild(d);if(!fits()&&body.children.length>1){d.remove();next();body.appendChild(d)}return}
    const h2=document.createElement("h2");h2.textContent=b.title;body.appendChild(h2);
    let tb=document.createElement("table");tb.innerHTML=th(b.head)+"<tbody></tbody>";body.appendChild(tb);
    let tbody=tb.tBodies[0],firstRow=true;
    b.rows.forEach(row=>{const tr=document.createElement("tr");if(row.cls)tr.className=row.cls;tr.innerHTML=row.h;tbody.appendChild(tr);
      if(!fits()){tr.remove();if(firstRow){h2.remove();tb.remove();next();body.appendChild(h2);body.appendChild(tb)}
        else{next();const c=document.createElement("div");c.className="rp-note";c.style.margin="0 0 4px";c.textContent=b.title+" (जारी)";body.appendChild(c);
          const carry=row.cls==="tt"&&tbody.rows.length>1?tbody.rows[tbody.rows.length-1]:null;  // never leave a total alone on a page
          tb=document.createElement("table");tb.innerHTML=th(b.head)+"<tbody></tbody>";body.appendChild(tb);const old=tbody;tbody=tb.tBodies[0];if(carry){old.removeChild(carry);tbody.appendChild(carry)}}
        tbody.appendChild(tr)}
      firstRow=false});
    if(b.note){const n=document.createElement("p");n.className="rp-note";n.textContent=b.note;body.appendChild(n);if(!fits()){n.remove();next();body.appendChild(n)}}
  });
  pages.forEach((pg,i)=>pg.querySelector(".pg").textContent="पृष्ठ "+(i+1)+" / "+pages.length);
  return pages}
let pdfBusy=false;
async function makePDF(){
  if(pdfBusy)return;
  if(!cap.downloads){toast("डाउनलोड इस जगह नहीं चलता। claude.ai पर ऐप खोलकर करें");return}
  pdfBusy=true;const ov=document.createElement("div");ov.className="ntp-busy";ov.innerHTML='<div><b>PDF रिपोर्ट बन रही है…</b><span class="meta" id="ntp-pdfmsg">तैयारी</span></div>';document.body.appendChild(ov);
  const say=t=>{const m=document.getElementById("ntp-pdfmsg");if(m)m.textContent=t};let pages=[];
  try{
    await Promise.all(RP_LIBS.map(loadJs));if(document.fonts&&document.fonts.ready)await document.fonts.ready;
    pages=paginate(reportBlocks());
    const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:"mm",format:"a4",orientation:"portrait",compress:true});
    for(let i=0;i<pages.length;i++){say("पृष्ठ "+(i+1)+" / "+pages.length);
      const cv=await window.html2canvas(pages[i],{scale:1.6,backgroundColor:"#ffffff",logging:false,useCORS:true,width:794,height:1123,windowWidth:794,windowHeight:1123,x:0,y:0,scrollX:0,scrollY:0});
      if(i)doc.addPage();doc.addImage(cv.toDataURL("image/jpeg",0.82),"JPEG",0,0,210,297,undefined,"FAST")}
    doc.setProperties({title:"NTPC तलाईपाली वन भूमि हस्तांतरण प्रतिवेदन"});
    const blob=doc.output("blob");pages.forEach(p=>p.remove());pages=[];ov.remove();
    await cap.downloads.save({filename:"NTPC-Talaipali-Hastantaran-Report-"+isoToday()+".pdf",data:blob});toast("PDF रिपोर्ट सहेजी गई")
  }catch(e){if(e?.code==="declined"){}else if(e?.message==="lib")toast("PDF बनाने का हिस्सा लोड नहीं हुआ, ऐप अपडेट करें");
    else toast(e?.code==="host_unavailable"?"यह ऐप फ़ाइल सहेज नहीं सकता, ब्राउज़र में खोलें":"PDF नहीं बन पाई: "+(e?.message||e?.code||"त्रुटि"))}
  finally{pages.forEach(p=>p.remove());ov.remove();pdfBusy=false}
}
g("ntp-pdf").addEventListener("click",makePDF);
const stats=()=>{load();const s=sum(ROWS);return{rem:s.rem,h:s.h,t:s.t,pct:s.pct}};
return{render,stats};
})();

window.NTPC = NTPC;
D.HOOKS.render.push(() => { try { NTPC.render(); } catch (e) { console.error(e); } });
D.HOOKS.route.push(v => { if (v === "ntpc") { const sl = document.querySelector("#v-ntpc .sub-slot"); if (sl && !sl.firstChild) sl.innerHTML = D.subtabsHTML("tech", "ntpc"); } });
D.HOOKS.route.push(v => { if (v === "ntpc") NTPC.render(); });
})();

/* FRA workspace (Scheduled Tribes and Other Traditional Forest Dwellers (Recognition of Forest Rights) Act, 2006)
   for तकनीकी शाखा. One item of kind "fra" per claim: IFR (Form A), CR (Form B), CFR (Form C) or a Section 3(2)
   development-work proposal (approved by the DFO). Uses window.DM (app.js) and the geometry helpers in window.FCA. */
(function () {
"use strict";
const D = window.DM, G = window.FCA; if (!D || !G) return;
const { $, esc, fmt, isoToday, addDays, daysBetween, uid, toast, api, put, del, ico } = D;

/* ------------------------------------------------------------------ vocabularies */
const TYPES = [
  ["ifr", "व्यक्तिगत वन अधिकार (IFR)", "IFR", "user", "धारा 3(1)(a), प्रपत्र-क"],
  ["cr", "सामुदायिक अधिकार (CR)", "CR", "users", "धारा 3(1)(b)–(l), प्रपत्र-ख"],
  ["cfr", "सामुदायिक वन संसाधन (CFR)", "CFR", "tree", "धारा 3(1)(i), प्रपत्र-ग"],
  ["dev", "धारा 3(2) विकास कार्य", "3(2)", "clip", "सरकारी सुविधा हेतु ≤ 1 हे. वन भूमि, DFO स्वीकृति"],
];
const TYPE = Object.fromEntries(TYPES.map(t => [t[0], t]));
const CLAIM_STAGES = [
  ["recv", "वन अधिकार समिति (FRC) में प्राप्त", "FRC प्राप्त"],
  ["jv", "संयुक्त स्थल सत्यापन (FRC + वन + राजस्व)", "संयुक्त सत्यापन"],
  ["gs", "ग्राम सभा की अनुशंसा", "ग्राम सभा"],
  ["sdlc", "उपखण्ड स्तरीय समिति (SDLC) में", "SDLC"],
  ["dlc", "जिला स्तरीय समिति (DLC) में", "DLC"],
  ["title", "मान्य, पट्टा / अधिकार-पत्र वितरित", "पट्टा वितरित"],
  ["ror", "अभिलेख दुरुस्त (राजस्व / वन अभिलेख)", "अभिलेख दुरुस्त"],
  ["rejected", "निरस्त", "निरस्त"],
  ["appeal", "अपील / पुनर्विचार", "अपील / पुनर्विचार"],
];
const DEV_STAGES = [
  ["recv", "प्रस्ताव प्राप्त", "प्राप्त"], ["gs", "ग्राम सभा की अनुशंसा", "ग्राम सभा"], ["site", "वन विभाग का स्थल निरीक्षण", "स्थल निरीक्षण"],
  ["approved", "DFO द्वारा स्वीकृत", "DFO स्वीकृत"], ["done", "कार्य पूर्ण", "कार्य पूर्ण"], ["rejected", "अस्वीकृत", "अस्वीकृत"],
];
const stagesOf = t => t === "dev" ? DEV_STAGES : CLAIM_STAGES;
const stageName = (t, s, i) => ((stagesOf(t).find(x => x[0] === s) || [, s, s])[i || 2]);
const PENDING = { ifr: ["recv", "jv", "gs", "sdlc", "dlc", "appeal"], cr: ["recv", "jv", "gs", "sdlc", "dlc", "appeal"], cfr: ["recv", "jv", "gs", "sdlc", "dlc", "appeal"], dev: ["recv", "gs", "site"] };
const RECOG = { ifr: ["title", "ror"], cr: ["title", "ror"], cfr: ["title", "ror"], dev: ["approved", "done"] };
const CATS = [["st", "अनुसूचित जनजाति (ST)"], ["otfd", "अन्य परंपरागत वन निवासी (OTFD)"]];
const CR_RIGHTS = [["nistar", "निस्तार"], ["mfp", "लघु वनोपज (MFP)"], ["grazing", "चराई"], ["fish", "मत्स्य / जल निकाय"], ["habitat", "पर्यावास (PVTG)"],
  ["access", "पारंपरिक पहुँच"], ["conversion", "वन ग्राम का राजस्व ग्राम में परिवर्तन"], ["other", "अन्य"]];
const FACILITIES = [["school", "विद्यालय"], ["dispensary", "औषधालय / अस्पताल"], ["anganwadi", "आंगनबाड़ी"], ["pds", "उचित मूल्य दुकान"], ["power", "विद्युत / दूरसंचार लाइन"],
  ["tank", "तालाब / लघु जल निकाय"], ["water", "पेयजल आपूर्ति / पाइपलाइन"], ["rainwater", "वर्षा जल संचयन"], ["irrigation", "लघु सिंचाई नहर"], ["energy", "गैर-परंपरागत ऊर्जा स्रोत"],
  ["skill", "कौशल उन्नयन / व्यावसायिक प्रशिक्षण केंद्र"], ["road", "सड़क"], ["community", "सामुदायिक केंद्र"]];
const REJECT = [["", "—"], ["no_evidence", "पर्याप्त साक्ष्य नहीं"], ["after_cutoff", "13.12.2005 के बाद का कब्ज़ा"], ["otfd_75", "OTFD: 75 वर्ष का निवास सिद्ध नहीं"],
  ["non_forest", "भूमि वन भूमि नहीं"], ["duplicate", "दोहरा दावा"], ["other", "अन्य"]];
const opts = (list, v, blank) => (blank ? '<option value="">' + blank + "</option>" : "") +
  list.map(o => '<option value="' + o[0] + '"' + (o[0] === (v ?? "") ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
const label = (list, v) => (list.find(x => x[0] === v) || [, ""])[1];
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const ha = v => (Math.round(num(v) * 1000) / 1000).toLocaleString("en-IN", { maximumFractionDigits: 3 });
const claims = () => D.of("fra").sort((a, b) => String(a.village || "").localeCompare(String(b.village || ""), "hi") || String(a.claimNo || "").localeCompare(String(b.claimNo || ""), "hi", { numeric: true }));
const isPending = c => (PENDING[c.type] || []).includes(c.stage);
const isRecog = c => (RECOG[c.type] || []).includes(c.stage);
const devWaiting = c => c.type === "dev" && ["recv", "gs", "site"].includes(c.stage) ? daysBetween(c.recvDate || isoToday(), isoToday()) : -1;

/* ------------------------------------------------------------------ state */
let current = "", curParam = "", maps = [], pendingRender = false, selected = new Set();
const view = { type: "all", q: "", stage: "", village: "", limit: 100, tab: "detail", flash: "" };
const root = () => $("#fra-root");
const getC = id => D.of("fra").find(c => c.id === id);
function killMaps() { maps.forEach(m => { try { m.stop(); m.off(); m.remove(); } catch (e) { /* gone */ } }); maps = []; }
function upd(id, fn, msg) { const c0 = getC(id); if (!c0) return; const c = JSON.parse(JSON.stringify(c0)); fn(c); put({ ...c, kind: "fra" }); if (msg) toast(msg); }
function newClaim(type) {
  const t = type && TYPE[type] ? type : "ifr";
  const c = { id: uid(), kind: "fra", type: t, claimNo: "", name: "", relative: "", category: "st", members: "", village: view.village || "", gp: "", tehsil: "", range: "", beat: "", compartment: "", khasra: "",
    areaClaimed: "", areaRecognized: "", since: "", rights: "", facility: "school", agency: "", trees: "", stage: "recv", recvDate: isoToday(), jvDate: "", gsDate: "", sdlcDate: "", dlcDate: "",
    titleNo: "", titleDate: "", rejectReason: "", appealDate: "", approvalNo: "", approvalDate: "", notes: "", plot: null, docs: [],
    timeline: [{ id: uid(), date: isoToday(), stage: "recv", note: "दावा दर्ज किया गया" }], createdAt: Date.now() };
  put(c); toast("नया " + TYPE[t][2] + " दावा बना: विवरण भरें"); location.hash = "fra/" + c.id; view.tab = "detail";
}

/* ------------------------------------------------------------------ list view */
function scoped() { return claims().filter(c => view.type === "all" || view.type === "village" || c.type === view.type); }
function kpis(C) {
  const rec = C.filter(isRecog), rej = C.filter(c => c.stage === "rejected"), pen = C.filter(isPending);
  const dev = C.filter(c => c.type === "dev"), devLate = dev.filter(c => devWaiting(c) > 30);
  const k = [
    ["inbox", "c-blue", C.length, "दावे प्राप्त", ha(C.reduce((s, c) => s + num(c.areaClaimed), 0)) + " हे. दावा"],
    ["check", "c-green", rec.length, "मान्य / पट्टा वितरित", ha(rec.reduce((s, c) => s + num(c.areaRecognized), 0)) + " हे. मान्य"],
    ["clock", "c-amber", pen.length, "लंबित", ["recv", "jv", "gs", "sdlc", "dlc"].map(s => C.filter(c => c.type !== "dev" && c.stage === s).length).join(" · ") + " (FRC·सत्या.·GS·SDLC·DLC)"],
    ["alert", "c-red", rej.length, "निरस्त", C.filter(c => c.stage === "appeal").length + " अपील / पुनर्विचार में"],
  ];
  if (view.type === "all" || view.type === "dev") k.push(["clip", devLate.length ? "c-red" : "c-estab", dev.filter(c => devWaiting(c) >= 0).length, "धारा 3(2): DFO निर्णय लंबित", devLate.length + " प्रस्ताव 30 दिन से ज़्यादा"]);
  return k;
}
function renderList() {
  const ALL = claims(), C = scoped(); const q = view.q.toLowerCase();
  const L = C.filter(c => (!view.stage || c.stage === view.stage) && (!view.village || c.village === view.village) &&
    (!q || [c.claimNo, c.name, c.relative, c.village, c.gp, c.compartment, c.khasra, c.titleNo, c.agency].join(" ").toLowerCase().includes(q)));
  const villages = [...new Set(ALL.map(c => c.village).filter(Boolean))].sort((a, b) => a.localeCompare(b, "hi"));
  const typeTabs = [["all", "सभी दावे", "grid"], ...TYPES.map(t => [t[0], t[2] === "3(2)" ? "धारा 3(2)" : t[2], t[3]]), ["village", "ग्राम-वार", "pin"]];
  const stages = view.type === "dev" ? DEV_STAGES : view.type === "all" || view.type === "village" ? [...CLAIM_STAGES, ...DEV_STAGES.filter(s => !CLAIM_STAGES.some(c => c[0] === s[0]))] : CLAIM_STAGES;
  let h = D.subtabsHTML("tech", "fra") +
    '<div class="head"><div class="sechead"><span class="chip big c-estab">' + ico("users", "ic") + '</span><div><div class="label">Forest Rights Act · वन अधिकार अधिनियम, 2006</div><h1>FRA दावा निगरानी</h1>' +
    '<p class="sub">व्यक्तिगत, सामुदायिक और CFR दावे, धारा 3(2) विकास कार्य, ग्राम-वार प्रगति और दावों के नक्शे।</p></div></div>' +
    '<div class="actions"><button class="primary" id="fra-new">' + ico("plus") + 'नया ' + esc(view.type !== "all" && view.type !== "village" ? TYPE[view.type][2] : "") + ' दावा</button>' +
    '<label class="btn" for="fra-import">' + ico("inbox") + 'CSV से दावे लाएँ</label><input type="file" id="fra-import" accept=".csv,text/csv" hidden>' +
    '<button id="fra-template">खाली CSV नमूना</button><button id="fra-csv">Excel (.csv)</button><button id="fra-mpr">' + ico("note") + 'मासिक प्रगति प्रतिवेदन</button></div></div>' +
    '<nav class="ptabs portal-tabs" aria-label="दावे का प्रकार">' + typeTabs.map(t => '<a href="#fra/' + t[0] + '"' + (view.type === t[0] ? ' aria-current="page"' : "") + '>' + ico(t[2]) + '<span>' + esc(t[1]) + '</span>' +
      (t[0] !== "village" ? '<span class="pc">' + (t[0] === "all" ? ALL.length : ALL.filter(c => c.type === t[0]).length) + '</span>' : "") + '</a>').join("") + '</nav>' +
    '<p class="status' + (view.flash ? " ok-box" : "") + '" id="fra-msg"' + (view.flash ? "" : " hidden") + '>' + esc(view.flash) + '</p>';
  h += '<div class="fca-kpis">' + kpis(C).map(k => '<div class="panel stat"><span class="chip ' + k[1] + '">' + ico(k[0]) + '</span><b>' + esc(String(k[2])) + '</b><span>' + esc(k[3]) + '<span class="meta" style="display:block">' + esc(k[4]) + '</span></span></div>').join("") + '</div>';
  if (view.type === "village") { root().innerHTML = h + villageTable(ALL); bindCommon(); return; }
  const pipe = (view.type === "dev" ? DEV_STAGES : CLAIM_STAGES); const maxN = Math.max(1, ...pipe.map(s => C.filter(c => c.stage === s[0]).length));
  h += '<div class="fca-grid2"><div class="panel"><div class="label">' + ico("grid") + 'चरण-वार स्थिति</div><div class="pipeline">' +
    pipe.map(s => { const n = C.filter(c => c.stage === s[0]); return '<button class="pl-row' + (view.stage === s[0] ? " on" : "") + '" data-stage="' + s[0] + '"><span class="pl-name">' + esc(s[2]) + '</span><span class="pl-bar"><i style="width:' + (n.length / maxN * 100) + '%"></i></span><span class="pl-n">' + n.length + '</span><span class="pl-a">' + (n.length ? ha(n.reduce((t, c) => t + num(isRecog(c) ? c.areaRecognized : c.areaClaimed), 0)) + " हे." : "") + '</span></button>'; }).join("") +
    '</div></div><div class="panel"><div class="label">' + ico("pin") + 'दावों का नक्शा</div><div class="fca-map" id="fra-map"></div><p class="meta" id="fra-map-note"></p></div></div>';
  h += '<div class="panel"><div class="regtools"><div class="filters"><select id="fra-fstage" aria-label="चरण">' + opts(stages.map(s => [s[0], s[2]]), view.stage, "सभी चरण") + '</select>' +
    '<select id="fra-fvillage" aria-label="ग्राम">' + opts(villages.map(v => [v, v]), view.village, "सभी ग्राम") + '</select></div><input id="fra-q" placeholder="दावा क्र., नाम, ग्राम, कक्ष, खसरा से खोजें" value="' + esc(view.q) + '"></div>';
  h += '<div class="bulk" id="fra-bulk" ' + (selected.size ? "" : "hidden") + '><b>' + selected.size + ' चुने गए</b><select id="fra-bstage" aria-label="नया चरण">' + opts(stages.map(s => [s[0], s[1]]), "") + '</select>' +
    '<input type="date" id="fra-bdate" value="' + isoToday() + '" aria-label="दिनांक"><button class="primary sm" id="fra-bapply">चरण बदलें</button><button class="ghost" id="fra-bclear">चयन हटाएँ</button></div>';
  if (!C.length) h += '<div class="empty"><b>अभी कोई दावा नहीं</b>“नया दावा” से एक-एक करके, या “CSV से दावे लाएँ” से एक साथ बहुत से दावे जोड़ें। पहले “खाली CSV नमूना” डाउनलोड करके Excel में भरें।</div>';
  else if (!L.length) h += '<div class="empty"><b>इस फ़िल्टर में कोई दावा नहीं</b>फ़िल्टर बदलें।</div>';
  else {
    const shown = L.slice(0, view.limit);
    h += '<div class="tablewrap"><table class="reg"><thead><tr><th><input type="checkbox" id="fra-all" aria-label="सभी चुनें"' + (shown.every(c => selected.has(c.id)) ? " checked" : "") + '></th><th>दावा</th><th>दावेदार / समुदाय</th><th>ग्राम</th><th>कक्ष / खसरा</th><th>रकबा (हे.)</th><th>चरण</th><th></th></tr></thead><tbody>' +
      shown.map(c => { const w = devWaiting(c); return '<tr><td><input type="checkbox" data-sel="' + esc(c.id) + '"' + (selected.has(c.id) ? " checked" : "") + ' aria-label="चुनें"></td>' +
        '<td><a href="#fra/' + esc(c.id) + '"><b>' + esc(c.claimNo || "—") + '</b></a><span class="meta"><span class="pill tp tp-' + c.type + '">' + esc(TYPE[c.type][2]) + '</span>' + (c.plot ? " " + ico("pin", "ic xs") : "") + '</span></td>' +
        '<td>' + esc(c.name || "—") + '<span class="meta">' + esc(c.type === "dev" ? label(FACILITIES, c.facility) + (c.agency ? " · " + c.agency : "") : c.type === "ifr" ? [c.relative, label(CATS, c.category)].filter(Boolean).join(" · ") : label(CR_RIGHTS, c.rights)) + '</span></td>' +
        '<td>' + esc(c.village) + '<span class="meta">' + esc(c.gp || "") + '</span></td><td>' + esc([c.compartment, c.khasra].filter(Boolean).join(" / ")) + '</td>' +
        '<td class="amt">' + ha(c.areaClaimed) + (isRecog(c) ? '<span class="meta" style="color:var(--good)">मान्य ' + ha(c.areaRecognized) + '</span>' : "") + '</td>' +
        '<td><span class="pill fs fs-' + esc(c.stage) + '">' + esc(stageName(c.type, c.stage)) + '</span>' + (w > 30 ? '<span class="meta" style="color:var(--bad)">' + w + ' दिन से</span>' : "") + '</td>' +
        '<td class="act"><a class="btn sm" href="#fra/' + esc(c.id) + '">खोलें</a></td></tr>'; }).join("") + '</tbody></table></div>' +
      (L.length > shown.length ? '<div class="actions" style="justify-content:center;margin-top:12px"><button id="fra-more">और ' + Math.min(100, L.length - shown.length) + ' दिखाएँ (कुल ' + L.length + ')</button></div>' : "");
  }
  h += '</div>';
  root().innerHTML = h; bindCommon();
  $("#fra-q").oninput = e => { view.q = e.target.value; view.limit = 100; const pos = e.target.selectionStart; render(); const n = $("#fra-q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* */ } };
  $("#fra-fstage").onchange = e => { view.stage = e.target.value; render(); };
  $("#fra-fvillage").onchange = e => { view.village = e.target.value; render(); };
  root().querySelectorAll(".pl-row").forEach(b => b.onclick = () => { view.stage = view.stage === b.dataset.stage ? "" : b.dataset.stage; render(); });
  if ($("#fra-more")) $("#fra-more").onclick = () => { view.limit += 100; render(); };
  root().querySelectorAll("[data-sel]").forEach(cb => cb.onchange = () => { cb.checked ? selected.add(cb.dataset.sel) : selected.delete(cb.dataset.sel); render(); });
  if ($("#fra-all")) $("#fra-all").onchange = e => { L.slice(0, view.limit).forEach(c => e.target.checked ? selected.add(c.id) : selected.delete(c.id)); render(); };
  if ($("#fra-bapply")) $("#fra-bapply").onclick = bulkStage;
  if ($("#fra-bclear")) $("#fra-bclear").onclick = () => { selected.clear(); render(); };
  drawMap("fra-map", C.filter(c => c.plot && c.plot.geo), "fra-map-note");
}
function bindCommon() {
  $("#fra-new").onclick = () => newClaim(view.type);
  $("#fra-import").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) importCSV(f); };
  $("#fra-template").onclick = () => D.downloadFile("fra-dave-namuna.csv", "\uFEFF" + CSV_COLS.map(c => c[1]).join(",") + "\r\nIFR,IFR/001,रामसिंह,पिता श्यामलाल,ST,बरौद,बरौद,घरघोड़ा,घरघोड़ा,524,12/3,1.5,,FRC प्राप्त,,,01/04/2025\r\n", "text/csv;charset=utf-8");
  $("#fra-csv").onclick = exportCSV; $("#fra-mpr").onclick = mpr;
  root().querySelectorAll("[data-vil]").forEach(a => a.onclick = e => { e.preventDefault(); view.village = a.dataset.vil; location.hash = "fra/all"; });
}
function villageTable(ALL) {
  const V = {}; ALL.forEach(c => { const k = c.village || "(ग्राम नहीं)"; const v = V[k] = V[k] || { gp: c.gp || "", ifr: [0, 0, 0, 0, 0], cr: 0, cfr: 0, dev: 0, crRec: 0, cfrRec: 0 };
    if (c.type === "ifr") { v.ifr[0]++; if (isRecog(c)) { v.ifr[1]++; v.ifr[4] += num(c.areaRecognized); } else if (c.stage === "rejected") v.ifr[2]++; else v.ifr[3]++; }
    else if (c.type === "cr") { v.cr++; if (isRecog(c)) v.crRec++; } else if (c.type === "cfr") { v.cfr++; if (isRecog(c)) v.cfrRec++; } else v.dev++; });
  const rows = Object.entries(V).sort((a, b) => a[0].localeCompare(b[0], "hi"));
  if (!rows.length) return '<div class="panel empty"><b>अभी कोई दावा नहीं</b>दावे जुड़ने पर यहाँ हर ग्राम का सारांश दिखेगा।</div>';
  const tot = rows.reduce((t, [, v]) => { v.ifr.forEach((x, i) => t.ifr[i] += x); t.cr += v.cr; t.cfr += v.cfr; t.dev += v.dev; t.crRec += v.crRec; t.cfrRec += v.cfrRec; return t; }, { ifr: [0, 0, 0, 0, 0], cr: 0, cfr: 0, dev: 0, crRec: 0, cfrRec: 0 });
  const tr = (name, v, foot) => '<tr' + (foot ? ' class="tot"' : "") + '><td>' + (foot ? "<b>कुल</b>" : '<a href="#fra/all" data-vil="' + esc(name) + '">' + esc(name) + '</a><span class="meta">' + esc(v.gp) + '</span>') + '</td>' +
    v.ifr.slice(0, 4).map(x => '<td class="amt">' + x + '</td>').join("") + '<td class="amt">' + ha(v.ifr[4]) + '</td><td class="amt">' + v.crRec + '/' + v.cr + '</td><td class="amt">' + v.cfrRec + '/' + v.cfr + '</td><td class="amt">' + v.dev + '</td>' +
    '<td>' + (v.ifr[0] ? '<div class="bar2" title="निपटारा"><i style="width:' + ((v.ifr[1] + v.ifr[2]) / v.ifr[0] * 100) + '%"></i></div><span class="meta">' + Math.round((v.ifr[1] + v.ifr[2]) / v.ifr[0] * 100) + '% निपटारा</span>' : "") + '</td></tr>';
  return '<div class="panel"><div class="label">' + ico("pin") + 'ग्राम-वार प्रगति (ग्राम पर क्लिक करें तो उसके दावे खुलेंगे)</div><div class="tablewrap"><table class="reg vtable"><thead><tr><th rowspan="2">ग्राम</th><th colspan="5">व्यक्तिगत (IFR)</th><th rowspan="2">CR<br>मान्य/कुल</th><th rowspan="2">CFR<br>मान्य/कुल</th><th rowspan="2">3(2)</th><th rowspan="2">IFR निपटारा</th></tr>' +
    '<tr><th>प्राप्त</th><th>मान्य</th><th>निरस्त</th><th>लंबित</th><th>मान्य रकबा (हे.)</th></tr></thead><tbody>' + rows.map(([k, v]) => tr(k, v)).join("") + tr("", tot, true) + '</tbody></table></div></div>';
}
function bulkStage() {
  const st = $("#fra-bstage").value, dt = $("#fra-bdate").value || isoToday(); if (!st) { toast("नया चरण चुनें"); return; }
  const dateKey = { jv: "jvDate", gs: "gsDate", sdlc: "sdlcDate", dlc: "dlcDate", title: "titleDate", appeal: "appealDate", approved: "approvalDate" }[st];
  let n = 0;
  [...selected].forEach(id => { const c0 = getC(id); if (!c0 || !stagesOf(c0.type).some(s => s[0] === st)) return;
    const c = JSON.parse(JSON.stringify(c0)); c.stage = st; if (dateKey) c[dateKey] = dt; (c.timeline = c.timeline || []).push({ id: uid(), date: dt, stage: st, note: "चरण बदला (एक साथ): " + stageName(c.type, st, 1) }); put({ ...c, kind: "fra" }); n++; });
  selected.clear(); toast(n + " दावों का चरण बदला: " + stageName(view.type === "dev" ? "dev" : "ifr", st));
}

/* ------------------------------------------------------------------ claim view */
function field(c, k, lab, type, extra) {
  const v = c[k] ?? ""; const id = "fr-" + k;
  if (type === "select") return '<label class="f">' + lab + '<select id="' + id + '" data-k="' + k + '">' + opts(extra, v) + '</select></label>';
  if (type === "textarea") return '<label class="f" style="flex:1 1 100%">' + lab + '<textarea id="' + id + '" data-k="' + k + '" rows="3">' + esc(v) + '</textarea></label>';
  return '<label class="f"' + (extra ? ' style="flex:' + extra + '"' : "") + '>' + lab + '<input id="' + id + '" data-k="' + k + '" type="' + (type || "text") + '"' + (type === "number" ? ' step="any" min="0"' : "") + ' value="' + esc(v) + '"></label>';
}
function checks(c) {
  const out = [], add = (lvl, msg) => out.push([lvl, msg]);
  const claimed = num(c.areaClaimed), rec = num(c.areaRecognized), kml = c.plot ? num(c.plot.stats.areaHa) : 0;
  if (c.type === "ifr") {
    if (rec > 4) add("bad", "मान्य रकबा " + ha(rec) + " हे. है; धारा 4(6) के अनुसार व्यक्तिगत अधिकार अधिकतम 4 हे. तक।");
    if (c.category === "otfd") add("info", "OTFD दावेदार: 13.12.2005 से पहले कम से कम 3 पीढ़ी (75 वर्ष) से निवास का साक्ष्य आवश्यक।");
    if (c.since && +c.since > 2005) add("bad", "कब्ज़ा वर्ष " + c.since + " है; 13 दिसंबर 2005 के बाद का कब्ज़ा मान्य नहीं।");
  }
  if (c.type === "dev") {
    if (claimed > 1) add("bad", "धारा 3(2) में प्रति कार्य अधिकतम 1 हे. वन भूमि; प्रस्ताव " + ha(claimed) + " हे. का है।");
    if (num(c.trees) && claimed && num(c.trees) / claimed > 75) add("bad", "प्रति हेक्टेयर " + Math.round(num(c.trees) / claimed) + " वृक्ष कटेंगे; सीमा 75 वृक्ष प्रति हेक्टेयर।");
    const w = devWaiting(c); if (w > 30) add("warn", "प्रस्ताव " + w + " दिन से DFO निर्णय के लिए लंबित।");
  }
  if (rec && claimed && rec > claimed) add("warn", "मान्य रकबा दावा किए रकबे से ज़्यादा है।");
  if (kml && (claimed || rec)) { const base = rec || claimed, d = kml - base, pc = d / base * 100;
    add(Math.abs(pc) > 10 ? "bad" : Math.abs(pc) > 2 ? "warn" : "ok", "नक्शे का क्षेत्रफल " + ha(kml) + " हे., " + (rec ? "मान्य" : "दावा") + " रकबा " + ha(base) + " हे. · अंतर " + (d >= 0 ? "+" : "") + ha(d) + " हे. (" + pc.toFixed(1) + "%)"); }
  if (c.plot && c.plot.geo) { // overlap with FCA proposals (forest land being diverted)
    G.projects().forEach(p => (p.layers || []).filter(l => l.role === "proposal").forEach(l => { const ov = G.overlapHa(c.plot.geo, l.geo);
      if (ov > 0.001) add("bad", "यह भूखंड FCA प्रकरण “" + (p.name || p.propNo || "") + "” की प्रस्तावित वन भूमि से लगभग " + ha(ov) + " हे. ओवरलैप करता है। FRA निपटारा प्रमाण-पत्र से पहले जाँचें।"); })); }
  if (c.village) { const fcaHere = G.projects().filter(p => String(p.villages || "").includes(c.village) && !["closed", "rejected"].includes(p.stage));
    if (fcaHere.length && isPending(c)) add("warn", "ग्राम " + c.village + " में " + fcaHere.length + " FCA प्रस्ताव चल रहे हैं; लंबित FRA दावे FRA प्रमाण-पत्र (MoEF 03.08.2009) को प्रभावित करते हैं।"); }
  if (!out.length) add("ok", "कोई विसंगति नहीं मिली।");
  return out;
}
function stepper(c) {
  const steps = stagesOf(c.type).filter(s => !["rejected", "appeal"].includes(s[0])); const i = steps.findIndex(s => s[0] === c.stage);
  if (i < 0) return '<div class="stepper-off"><span class="pill fs fs-' + esc(c.stage) + '">' + esc(stageName(c.type, c.stage, 1)) + '</span>' + (c.rejectReason ? ' <span class="meta">कारण: ' + esc(label(REJECT, c.rejectReason)) + '</span>' : "") + '</div>';
  return '<ol class="stepper">' + steps.map((s, j) => '<li class="' + (j < i ? "done" : j === i ? "now" : "") + '"><span class="dot">' + (j < i ? "✓" : j + 1) + '</span><span class="st-l">' + esc(s[2]) + '</span></li>').join("") + '</ol>';
}
const TABS = [["detail", "विवरण", "note"], ["map", "नक्शा", "pin"], ["time", "समयरेखा", "clock"], ["docs", "दस्तावेज़", "folder"]];
function renderClaim(c) {
  const T = TYPE[c.type];
  root().innerHTML = D.subtabsHTML("tech", "fra") + '<div class="fca-crumb"><a href="#fra/' + c.type + '">← ' + esc(T[1]) + '</a></div>' +
    '<div class="panel fca-title"><div class="ft-top"><div><div class="label"><span class="pill tp tp-' + c.type + '">' + esc(T[2]) + '</span> ' + esc(c.claimNo || "दावा क्र. —") + ' · ' + esc(T[4]) + '</div>' +
    '<h1>' + esc(c.name || "(नाम नहीं)") + '</h1><p class="sub">ग्राम ' + esc(c.village || "—") + (c.gp ? ", ग्रा.पं. " + esc(c.gp) : "") + ' · दावा ' + ha(c.areaClaimed) + ' हे.' + (isRecog(c) ? ' · <b style="color:var(--good)">मान्य ' + ha(c.areaRecognized) + ' हे.</b>' : "") + (c.plot ? ' · नक्शा ' + ha(c.plot.stats.areaHa) + ' हे.' : "") + '</p></div>' +
    '<div class="ft-stage"><label class="f">चरण बदलें<select id="fr-stage">' + opts(stagesOf(c.type).map(s => [s[0], s[1]]), c.stage) + '</select></label></div></div>' + stepper(c) +
    '<ul class="checks">' + checks(c).map(x => '<li class="ckl ' + x[0] + '">' + esc(x[1]) + '</li>').join("") + '</ul></div>' +
    '<nav class="ptabs">' + TABS.map(t => '<button data-tab="' + t[0] + '"' + (view.tab === t[0] ? ' aria-current="page"' : "") + '>' + ico(t[2]) + '<span>' + t[1] + '</span></button>').join("") + '</nav><div id="fr-body"></div>';
  root().querySelectorAll(".ptabs button").forEach(b => b.onclick = () => { view.tab = b.dataset.tab; render(); });
  $("#fr-stage").onchange = e => { const v = e.target.value; const key = { jv: "jvDate", gs: "gsDate", sdlc: "sdlcDate", dlc: "dlcDate", title: "titleDate", appeal: "appealDate", approved: "approvalDate" }[v];
    upd(c.id, x => { x.stage = v; if (key && !x[key]) x[key] = isoToday(); (x.timeline = x.timeline || []).push({ id: uid(), date: isoToday(), stage: v, note: "चरण बदला: " + stageName(x.type, v, 1) }); }, "चरण बदला, समयरेखा में दर्ज"); };
  ({ detail: tabDetail, map: tabMap, time: tabTime, docs: tabDocs })[view.tab](c, $("#fr-body"));
}
function tabDetail(c, box) {
  const t = c.type; let f = field(c, "type", "दावे का प्रकार", "select", TYPES.map(x => [x[0], x[1]])) + field(c, "claimNo", "दावा / प्रस्ताव क्र.");
  if (t === "ifr") f += field(c, "name", "दावेदार का नाम", "text", "2 1 220px") + field(c, "relative", "पिता / पति का नाम", "text", "2 1 220px") + field(c, "category", "वर्ग", "select", CATS) + field(c, "members", "परिवार के सदस्य (संख्या)", "number") + field(c, "since", "कब्ज़ा किस वर्ष से", "number");
  else if (t === "dev") f += field(c, "name", "कार्य का नाम", "text", "2 1 260px") + field(c, "facility", "सुविधा", "select", FACILITIES) + field(c, "agency", "प्रस्तावक विभाग / एजेंसी", "text", "2 1 220px") + field(c, "trees", "काटे जाने वाले वृक्ष", "number");
  else f += field(c, "name", "समुदाय / ग्राम सभा का नाम", "text", "2 1 260px") + field(c, "rights", "अधिकार का प्रकार", "select", CR_RIGHTS);
  f += field(c, "village", "ग्राम") + field(c, "gp", "ग्राम पंचायत") + field(c, "tehsil", "तहसील") + field(c, "range", "परिक्षेत्र") + field(c, "beat", "बीट") + field(c, "compartment", "कक्ष क्र.") + field(c, "khasra", "खसरा क्र.") +
    field(c, "areaClaimed", t === "dev" ? "प्रस्तावित वन भूमि (हे.)" : "दावा रकबा (हे.)", "number") + (t === "dev" ? "" : field(c, "areaRecognized", "मान्य रकबा (हे.)", "number"));
  f += field(c, "recvDate", "प्राप्ति दिनांक", "date");
  if (t === "dev") f += field(c, "gsDate", "ग्राम सभा अनुशंसा", "date") + field(c, "approvalNo", "DFO स्वीकृति आदेश क्र.") + field(c, "approvalDate", "स्वीकृति दिनांक", "date");
  else f += field(c, "jvDate", "संयुक्त सत्यापन", "date") + field(c, "gsDate", "ग्राम सभा संकल्प", "date") + field(c, "sdlcDate", "SDLC निर्णय", "date") + field(c, "dlcDate", "DLC निर्णय", "date") +
    field(c, "titleNo", "पट्टा / अधिकार-पत्र क्र.") + field(c, "titleDate", "पट्टा वितरण दिनांक", "date") + field(c, "rejectReason", "निरस्ती का कारण", "select", REJECT) + field(c, "appealDate", "अपील / पुनर्विचार दिनांक", "date");
  f += field(c, "notes", "टिप्पणी", "textarea");
  box.innerHTML = '<div class="panel"><div class="label">' + ico("note") + 'दावे का विवरण <span class="meta">(हर बदलाव अपने-आप सहेजा जाता है)</span></div><div class="row fp-form">' + f + '</div></div>' +
    '<div class="panel"><div class="label">' + ico("spark") + 'इस दावे से</div><div class="actions" style="margin-top:8px">' +
    (t === "dev" ? '<button id="fr-order">' + ico("mail") + 'DFO स्वीकृति आदेश</button>' : '<button id="fr-letter">' + ico("mail") + 'संयुक्त सत्यापन / टिप्पणी पत्र</button>') +
    '<button id="fr-note">' + ico("note") + 'नोटशीट</button><button class="ghost" id="fr-del">दावा हटाएँ</button></div></div>';
  box.querySelectorAll("[data-k]").forEach(el => el.addEventListener("change", () => upd(c.id, x => { x[el.dataset.k] = el.value; if (el.dataset.k === "type" && !stagesOf(el.value).some(s => s[0] === x.stage)) x.stage = "recv"; }, "सहेजा गया")));
  if ($("#fr-order")) $("#fr-order").onclick = () => D.openLetter({ type: "आदेश", to: "", subj: "वन अधिकार अधिनियम, 2006 की धारा 3(2) के अंतर्गत " + label(FACILITIES, c.facility) + " हेतु वन भूमि के व्यपवर्तन की अनुमति – " + (c.name || ""),
    refs: [c.agency ? c.agency + " का प्रस्ताव" + (c.claimNo ? " क्रमांक " + c.claimNo : "") : "", c.gsDate ? "ग्राम सभा " + (c.village || "") + " का संकल्प दिनांक " + fmt(c.gsDate).replace(/\//g, ".") : ""].filter(Boolean).join("\n"),
    body: "वन अधिकार अधिनियम, 2006 की धारा 3(2) के अंतर्गत " + (c.agency || "प्रस्तावक विभाग") + " को ग्राम " + (c.village || "—") + ", कक्ष क्रमांक " + (c.compartment || "—") + " की " + ha(c.areaClaimed) + " हे. वन भूमि पर " + label(FACILITIES, c.facility) + " (" + (c.name || "") + ") के निर्माण हेतु निम्न शर्तों पर अनुमति दी जाती है:\n\n1. वन भूमि का उपयोग केवल स्वीकृत प्रयोजन हेतु होगा; भूमि का स्वामित्व वन विभाग का बना रहेगा।\n\n2. न्यूनतम आवश्यक वृक्ष (" + (c.trees || "—") + ") ही वन विभाग की देखरेख में काटे जाएँगे।\n\n3. कार्य स्वीकृत सीमा के भीतर ही किया जाएगा।",
    cc: "कलेक्टर, जिला रायगढ़ की ओर सूचनार्थ।\nउप वनमण्डलाधिकारी की ओर सूचनार्थ एवं आवश्यक कार्यवाही हेतु।\nपरिक्षेत्र अधिकारी " + (c.range || "") + " की ओर पालनार्थ।\n" + (c.agency || "प्रस्तावक विभाग") + " की ओर सूचनार्थ।" });
  if ($("#fr-letter")) $("#fr-letter").onclick = () => D.openLetter({ type: "पत्र", to: "अनुविभागीय अधिकारी (राजस्व) एवं अध्यक्ष,\nउपखण्ड स्तरीय वन अधिकार समिति,\n" + (c.tehsil || "") + " (छ.ग.)",
    subj: "वन अधिकार दावा क्रमांक " + (c.claimNo || "—") + " (" + (c.name || "") + ", ग्राम " + (c.village || "") + ") पर वन विभाग की टिप्पणी।",
    body: "उपरोक्त विषयांतर्गत " + TYPE[c.type][1] + " दावा क्रमांक " + (c.claimNo || "—") + ", ग्राम " + (c.village || "—") + ", कक्ष क्रमांक " + (c.compartment || "—") + (c.khasra ? ", खसरा " + c.khasra : "") + " (दावा रकबा " + ha(c.areaClaimed) + " हे.) का संयुक्त स्थल सत्यापन " + (c.jvDate ? "दिनांक " + fmt(c.jvDate).replace(/\//g, ".") + " को " : "") + "किया गया।\n\nस्थल पर " + (c.areaRecognized ? ha(c.areaRecognized) + " हे. " : "— हे. ") + "भूमि पर दावेदार का कब्ज़ा पाया गया। वन विभाग के अभिलेख, उपग्रह चित्र एवं वन अपराध प्रकरणों के आधार पर टिप्पणी सादर प्रेषित है।", encl: "संयुक्त सत्यापन प्रतिवेदन एवं नक्शा।" });
  $("#fr-note").onclick = () => D.openNote({ subj: TYPE[c.type][1] + " दावा क्रमांक " + (c.claimNo || "—") + " (" + (c.name || "") + ", ग्राम " + (c.village || "") + ") बाबत्।",
    paras: (c.name || "दावेदार") + " का " + TYPE[c.type][1] + " दावा क्रमांक " + (c.claimNo || "—") + " पत्राचार पृष्ठ पर अवलोकनीय है। दावा ग्राम " + (c.village || "—") + ", कक्ष क्रमांक " + (c.compartment || "—") + " की " + ha(c.areaClaimed) + " हे. भूमि का है।\n\nदावा वर्तमान में “" + stageName(c.type, c.stage, 1) + "” चरण में है।", margin: "पृ.    /प." });
  let arm = false; $("#fr-del").onclick = e => { if (!arm) { arm = true; e.currentTarget.textContent = "पक्का? फिर से दबाएँ"; return; } del(c.id); location.hash = "fra/" + c.type; toast("दावा हटाया गया"); };
}
function tabMap(c, box) {
  const s = c.plot && c.plot.stats;
  box.innerHTML = '<div class="fca-grid2 map-first"><div class="panel"><div class="label">' + ico("pin") + 'भूखंड का नक्शा</div><div class="fca-map tall" id="fr-map"></div><p class="meta" id="fr-map-note"></p></div>' +
    '<div class="panel"><div class="label">' + ico("plus") + (c.plot ? "नक्शा बदलें" : "GPS / KML नक्शा जोड़ें") + '</div>' +
    '<label class="drop" id="fr-drop"><input type="file" id="fr-file" accept=".kml,.kmz,.geojson,.json" hidden>' + ico("folder") + '<b>फ़ाइल चुनें या यहाँ छोड़ें</b><span class="meta">GPS से बनी .kml / .kmz, या .geojson</span></label><p class="status" id="fr-kmsg" hidden></p>' +
    (s ? '<div class="layer-stats" style="margin-top:12px">' + [["क्षेत्रफल", ha(s.areaHa) + " हे."], ["परिधि", num(s.perimKm).toFixed(3) + " कि.मी."], ["केन्द्र बिंदु", s.centroid ? G.latlon(s.centroid) : "—"], ["शीर्ष बिंदु", String(s.vertices)]]
      .map(x => '<div class="ls"><span class="label">' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join("") + '</div><ul class="checks">' + (s.issues || []).map(i => '<li class="ckl ' + i.lvl + '">' + esc(i.msg) + '</li>').join("") + '</ul>' +
      '<div class="actions" style="margin-top:10px">' + (c.plot.fileUrl ? '<a class="btn sm" href="' + esc(c.plot.fileUrl) + '" target="_blank" rel="noopener">मूल फ़ाइल</a>' : "") + '<button class="sm" id="fr-geo">GeoJSON</button><button class="ghost" id="fr-unplot">नक्शा हटाएँ</button></div>' : "") + '</div></div>';
  // show this plot with neighbouring claims and FCA proposals for context
  const others = D.of("fra").filter(x => x.id !== c.id && x.plot && x.plot.geo && x.village === c.village);
  drawMap("fr-map", [c, ...others].filter(x => x.plot && x.plot.geo), "fr-map-note", c.id);
  const fi = $("#fr-file"), dr = $("#fr-drop");
  fi.onchange = () => setPlot(c.id, fi.files[0]);
  ["dragover", "dragenter"].forEach(ev => dr.addEventListener(ev, e => { e.preventDefault(); dr.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => dr.addEventListener(ev, e => { e.preventDefault(); dr.classList.remove("over"); }));
  dr.addEventListener("drop", e => setPlot(c.id, (e.dataTransfer.files || [])[0]));
  if ($("#fr-geo")) $("#fr-geo").onclick = () => D.downloadFile("fra-" + (c.claimNo || c.id).replace(/[\\/:*?"<>|]+/g, "-") + ".geojson", JSON.stringify(c.plot.geo), "application/geo+json");
  if ($("#fr-unplot")) { let arm = false; $("#fr-unplot").onclick = e => { if (!arm) { arm = true; e.currentTarget.textContent = "पक्का?"; return; } upd(c.id, x => { x.plot = null; }, "नक्शा हटाया गया"); }; }
}
async function setPlot(id, file) {
  if (!file) return; const msg = $("#fr-kmsg"); D.say(msg, "“" + file.name + "” पढ़ी जा रही है…");
  try {
    const feats = await G.readGeoFile(file); const stats = G.analyse(feats); const geo = G.toGeo(feats, 800);
    let fileUrl = ""; try { const fd = new FormData(); fd.append("file", file); fileUrl = (await api("/api/upload", { method: "POST", body: fd })).url; } catch (e) { /* keep analysis */ }
    upd(id, x => { x.plot = { fileName: file.name, fileUrl, date: isoToday(), stats, geo }; (x.timeline = x.timeline || []).push({ id: uid(), date: isoToday(), stage: x.stage, note: "नक्शा जोड़ा: " + ha(stats.areaHa) + " हे." }); }, "नक्शा जुड़ा: " + ha(stats.areaHa) + " हे.");
  } catch (e) { D.say(msg, e.message || "फ़ाइल नहीं पढ़ी जा सकी"); }
}
function tabTime(c, box) {
  const T = (c.timeline || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  box.innerHTML = '<div class="panel"><form class="row" id="frt-form"><label class="f" style="flex:0 1 170px">दिनांक<input type="date" id="frt-date" value="' + isoToday() + '"></label>' +
    '<label class="f" style="flex:3 1 300px">क्या हुआ<input id="frt-note" placeholder="जैसे: संयुक्त सत्यापन किया, SDLC बैठक में प्रस्तुत, आपत्ति प्राप्त" required></label><div style="flex:0 0 auto"><button class="primary" type="submit">जोड़ें</button></div></form></div>' +
    '<div class="panel"><ol class="timeline">' + (T.length ? T.map(t => '<li data-tid="' + esc(t.id) + '"><span class="tl-dot"></span><div><b>' + esc(fmt(t.date)) + '</b> <span class="pill fs fs-' + esc(t.stage || "") + '">' + esc(stageName(c.type, t.stage)) + '</span><p>' + esc(t.note) + '</p></div><button class="ghost" data-tdel aria-label="हटाएँ">✕</button></li>').join("") : '<li class="meta">अभी कोई घटना नहीं।</li>') + '</ol></div>';
  $("#frt-form").onsubmit = e => { e.preventDefault(); const note = $("#frt-note").value.trim(); if (!note) return; upd(c.id, x => { (x.timeline = x.timeline || []).push({ id: uid(), date: $("#frt-date").value || isoToday(), stage: x.stage, note }); }, "समयरेखा में जोड़ा"); };
  box.querySelectorAll("[data-tdel]").forEach(b => b.onclick = () => { const tid = b.closest("li").dataset.tid; upd(c.id, x => { x.timeline = x.timeline.filter(t => t.id !== tid); }, "घटना हटाई गई"); });
}
function tabDocs(c, box) {
  const Dc = c.docs || [];
  box.innerHTML = '<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("folder") + 'दस्तावेज़ (दावा प्रपत्र, साक्ष्य, ग्राम सभा संकल्प, सत्यापन प्रतिवेदन, पट्टा)</div><label class="btn primary" for="frd-file">' + ico("plus") + 'फ़ाइल जोड़ें</label><input type="file" id="frd-file" hidden multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"></div>' +
    '<p class="status" id="frd-msg" hidden></p>' + (Dc.length ? '<ul class="mini">' + Dc.map(d => '<li data-did="' + esc(d.id) + '"><a class="t" href="' + esc(d.url) + '" target="_blank" rel="noopener">📎 ' + esc(d.name) + '<span class="meta">' + esc(fmt(d.date)) + '</span></a><button class="ghost" data-ddel aria-label="हटाएँ">✕</button></li>').join("") + '</ul>'
      : '<div class="empty"><b>अभी कोई दस्तावेज़ नहीं</b>दावा प्रपत्र, साक्ष्य, ग्राम सभा संकल्प और पट्टे की प्रति यहाँ रखें।</div>') + '</div>';
  $("#frd-file").onchange = async e => { const add = [];
    for (const f of Array.from(e.target.files)) { D.say($("#frd-msg"), "“" + f.name + "” अपलोड हो रही है…"); try { const fd = new FormData(); fd.append("file", f); const r = await api("/api/upload", { method: "POST", body: fd }); add.push({ id: uid(), name: f.name, url: r.url, date: isoToday() }); } catch (err) { D.say($("#frd-msg"), "“" + f.name + "”: " + (err.message || "अपलोड नहीं हुआ")); } }
    if (add.length) upd(c.id, x => { (x.docs = x.docs || []).push(...add); }, add.length + " दस्तावेज़ जुड़े"); };
  box.querySelectorAll("[data-ddel]").forEach(b => b.onclick = () => { const did = b.closest("li").dataset.did; upd(c.id, x => { x.docs = x.docs.filter(d => d.id !== did); }, "दस्तावेज़ हटाया गया"); });
}

/* ------------------------------------------------------------------ map */
const TYPE_COLOR = { ifr: "#D9480F", cr: "#3B5BDB", cfr: "#2B8A3E", dev: "#9C36B5" };
function drawMap(elId, list, noteId, focusId) {
  const el = document.getElementById(elId); if (!el) return; const note = document.getElementById(noteId);
  const fca = G.projects().flatMap(p => (p.layers || []).filter(l => l.role === "proposal").map(l => ({ l, p })));
  if (typeof L === "undefined") { el.innerHTML = G.svgPreview(list.map(c => ({ l: { geo: c.plot.geo, role: "proposal" } }))); if (note) note.textContent = "नक्शे की लाइब्रेरी लोड नहीं हुई; सादा रेखाचित्र दिखाया गया।"; return; }
  const m = L.map(el, { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }); maps.push(m);
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" });
  const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri" });
  (focusId ? sat : osm).addTo(m); const claimsG = L.featureGroup().addTo(m), fcaG = L.featureGroup();
  list.forEach(c => { const col = TYPE_COLOR[c.type] || "#555"; const focus = c.id === focusId;
    L.geoJSON(c.plot.geo, { style: { color: col, weight: focus ? 3 : 1.5, fillColor: col, fillOpacity: focus ? .3 : .15, dashArray: isRecog(c) ? null : "4 3" }, pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 5, color: col }) })
      .bindPopup('<b>' + esc(c.claimNo || "") + '</b> ' + esc(c.name || "") + '<br>' + esc(TYPE[c.type][2]) + ' · ' + esc(stageName(c.type, c.stage)) + '<br>' + ha(c.plot.stats.areaHa) + ' हे.' + (focus ? "" : '<br><a href="#fra/' + esc(c.id) + '">दावा खोलें</a>')).addTo(claimsG); });
  fca.forEach(({ l, p }) => L.geoJSON(l.geo, { style: { color: "#E8590C", weight: 2, fill: false, dashArray: "8 4" } }).bindPopup("FCA: " + esc(p.name || "")).addTo(fcaG));
  if (fca.length) fcaG.addTo(m);
  L.control.layers({ "सड़क नक्शा": osm, "उपग्रह चित्र": sat }, { "FRA दावे": claimsG, "FCA प्रस्ताव (सीमा)": fcaG }, { position: "topright" }).addTo(m); L.control.scale({ imperial: false }).addTo(m);
  const b = claimsG.getBounds(); if (b.isValid()) m.fitBounds(b.pad(0.2), { animate: false }); else m.setView([22.1, 83.4], 8, { animate: false });
  if (note) note.textContent = list.length ? "नारंगी: IFR · नीला: CR · हरा: CFR · बैंगनी: धारा 3(2) · ठोस सीमा: मान्य, बिंदीदार: लंबित · नारंगी डैश: FCA प्रस्ताव" : "अभी किसी दावे का नक्शा नहीं। दावा खोलकर “नक्शा” टैब में GPS / KML फ़ाइल जोड़ें।";
  setTimeout(() => { if (maps.includes(m) && el.isConnected) m.invalidateSize(false); }, 60);
}

/* ------------------------------------------------------------------ CSV import / export, MPR */
const CSV_COLS = [["type", "दावा प्रकार"], ["claimNo", "दावा क्र."], ["name", "दावेदार / समुदाय / कार्य"], ["relative", "पिता / पति"], ["category", "वर्ग"], ["village", "ग्राम"], ["gp", "ग्राम पंचायत"],
  ["tehsil", "तहसील"], ["range", "परिक्षेत्र"], ["compartment", "कक्ष"], ["khasra", "खसरा"], ["areaClaimed", "दावा रकबा (हे.)"], ["areaRecognized", "मान्य रकबा (हे.)"], ["stage", "स्थिति"],
  ["titleNo", "पट्टा क्र."], ["titleDate", "पट्टा दिनांक"], ["recvDate", "प्राप्ति दिनांक"]];
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false; text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; } else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (ch !== "\r") cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function toIso(v) { v = String(v || "").trim(); if (/^\d{4}-\d\d-\d\d$/.test(v)) return v; return D.dmyToIso(v) || ""; }
function matchType(v) { v = String(v || "").trim().toLowerCase(); if (!v) return "ifr"; if (v.includes("3(2)") || v.includes("dev") || v.includes("विकास")) return "dev";
  if (v.includes("cfr") || v.includes("संसाधन")) return "cfr"; if (v === "cr" || v.includes("सामुदायिक") || v.includes("community")) return "cr"; return "ifr"; }
function matchStage(type, v) { v = String(v || "").trim(); if (!v) return "recv"; const S = stagesOf(type);
  const hit = S.find(s => s[0] === v.toLowerCase() || s[1] === v || s[2] === v) || S.find(s => s[2].includes(v) || v.includes(s[2]) || s[1].includes(v));
  if (hit) return hit[0]; if (/पट्टा|मान्य|title/i.test(v)) return type === "dev" ? "approved" : "title"; if (/निरस्त|reject/i.test(v)) return "rejected"; return "recv"; }
async function importCSV(file) {
  const msg = $("#fra-msg"); let rows;
  try { rows = parseCSV(await file.text()); } catch (e) { D.say(msg, "CSV पढ़ी नहीं जा सकी।"); return; }
  if (rows.length < 2) { D.say(msg, "CSV में कोई दावा नहीं मिला (पहली पंक्ति शीर्षक होनी चाहिए)।"); return; }
  const head = rows[0].map(h => h.trim()); const idx = k => { const col = CSV_COLS.find(c => c[0] === k); return head.findIndex(h => h === col[1] || h.toLowerCase() === k.toLowerCase()); };
  const map = Object.fromEntries(CSV_COLS.map(c => [c[0], idx(c[0])]));
  if (map.name < 0 && map.claimNo < 0) { D.say(msg, "शीर्षक नहीं पहचाने गए। “खाली CSV नमूना” वाले शीर्षक इस्तेमाल करें।"); return; }
  const existing = new Map(D.of("fra").map(c => [(c.type + "|" + (c.claimNo || "")).toLowerCase(), c]));
  let added = 0, updated = 0; const out = [];
  rows.slice(1).forEach(r => { const get = k => map[k] >= 0 ? String(r[map[k]] || "").trim() : "";
    const type = matchType(get("type")); const key = (type + "|" + get("claimNo")).toLowerCase(); const old = get("claimNo") ? existing.get(key) : null;
    const base = old ? JSON.parse(JSON.stringify(old)) : { id: uid(), kind: "fra", type, docs: [], plot: null, timeline: [{ id: uid(), date: isoToday(), stage: "recv", note: "CSV से आयात" }], createdAt: Date.now(), category: "st", facility: "school", rights: "nistar" };
    CSV_COLS.forEach(([k]) => { const v = get(k); if (!v) return; if (k === "type") return; if (k === "stage") base.stage = matchStage(type, v);
      else if (k === "category") base.category = /otfd|अन्य/i.test(v) ? "otfd" : "st"; else if (/Date$/.test(k)) base[k] = toIso(v); else if (/^area/.test(k)) base[k] = String(num(v) || ""); else base[k] = v; });
    base.type = type; if (!base.stage) base.stage = "recv"; out.push(base); old ? updated++ : added++; });
  D.say(msg, out.length + " दावे सहेजे जा रहे हैं…");
  try {
    if (D.user() && D.user().isAdmin) { await api("/api/import", { method: "POST", json: { items: out } }); await D.sync(); } // one request for many rows
    else for (const c of out) await put(c);
    view.flash = added + " नए दावे जोड़े, " + updated + " पुराने दावे (वही प्रकार + दावा क्र.) अपडेट किए।"; render();
    setTimeout(() => { view.flash = ""; }, 15000);
  } catch (e) { D.say(msg, "आयात नहीं हो पाया: " + (e.message || "")); }
}
function exportCSV() {
  const C = scoped(); const q = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [CSV_COLS.map(c => c[1]).concat(["नक्शा क्षेत्रफल (हे.)", "ग्राम सभा", "SDLC", "DLC", "निरस्ती का कारण"])];
  C.forEach(c => rows.push(CSV_COLS.map(([k]) => k === "type" ? TYPE[c.type][2] : k === "stage" ? stageName(c.type, c.stage) : k === "category" ? (c.type === "ifr" ? (c.category === "otfd" ? "OTFD" : "ST") : "") : /Date$/.test(k) ? fmt(c[k]) : c[k] || "")
    .concat([c.plot ? num(c.plot.stats.areaHa).toFixed(3) : "", fmt(c.gsDate), fmt(c.sdlcDate), fmt(c.dlcDate), label(REJECT, c.rejectReason)])));
  D.downloadFile("fra-dave-" + view.type + "-" + isoToday() + ".csv", "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n"), "text/csv;charset=utf-8"); toast(C.length + " दावों की सूची डाउनलोड हुई");
}
function mpr() {
  const C = claims(); const month = isoToday().slice(0, 7);
  const row = (name, list) => { const rec = list.filter(isRecog); return [name, list.length, list.filter(c => (c.recvDate || "").startsWith(month)).length, rec.length, rec.filter(c => (c.titleDate || c.approvalDate || "").startsWith(month)).length,
    ha(rec.reduce((s, c) => s + num(c.areaRecognized || (c.type === "dev" ? c.areaClaimed : 0)), 0)), list.filter(c => c.stage === "rejected").length, list.filter(isPending).length, list.filter(c => c.stage === "appeal").length]; };
  const rows = [row("व्यक्तिगत (IFR)", C.filter(c => c.type === "ifr")), row("सामुदायिक (CR)", C.filter(c => c.type === "cr")), row("सामुदायिक वन संसाधन (CFR)", C.filter(c => c.type === "cfr")), row("धारा 3(2) विकास कार्य", C.filter(c => c.type === "dev"))];
  const tot = ["कुल", ...rows[0].slice(1).map((_, i) => i === 4 ? ha(rows.reduce((s, r) => s + num(String(r[5]).replace(/,/g, "")), 0)) : rows.reduce((s, r) => s + num(r[i + 1]), 0))];
  const hd = ["प्रकार", "कुल प्राप्त", "इस माह प्राप्त", "मान्य / पट्टे", "इस माह वितरित", "मान्य रकबा (हे.)", "निरस्त", "लंबित", "अपील / पुनर्विचार"];
  const cellS = 'style="border:1px solid #999;padding:4px 6px"';
  const html = '<p style="text-align:center;font-size:15pt"><b><u>' + esc(document.body.dataset.office || "") + '</u></b></p><p style="text-align:center;font-size:13pt"><b>वन अधिकार अधिनियम, 2006 – मासिक प्रगति प्रतिवेदन</b><br>माह: ' + esc(month.split("-").reverse().join("/")) + '</p>' +
    '<table style="border-collapse:collapse;width:100%;font-size:11pt"><tr>' + hd.map(x => '<th style="border:1px solid #999;padding:4px 6px;background:#eef5f0">' + x + '</th>').join("") + '</tr>' +
    [...rows, tot].map((r, i) => '<tr>' + r.map(x => '<td ' + cellS + '>' + (i === rows.length ? "<b>" + esc(String(x)) + "</b>" : esc(String(x))) + '</td>').join("") + '</tr>').join("") + '</table>' +
    '<p style="font-size:10pt">टिप्पणी: “मान्य” में पट्टा वितरित एवं अभिलेख दुरुस्त दोनों शामिल; धारा 3(2) में DFO स्वीकृत एवं पूर्ण कार्य।</p>';
  D.makeWord("FRA मासिक प्रगति प्रतिवेदन " + month, '<div style="font-family:Arial;font-size:11pt">' + html + '</div>', $("#fra-msg"), "fra-mpr-" + month);
}

/* ------------------------------------------------------------------ hooks */
const TYPE_TABS = ["all", "ifr", "cr", "cfr", "dev", "village"];
function render() {
  const el = root(); if (!el || current !== "fra") return; killMaps();
  if (curParam) { const c = getC(curParam); if (c) { renderClaim(c); return; }
    el.innerHTML = D.mode() === "loading" ? '<div class="empty">लोड हो रहा है…</div>' : D.subtabsHTML("tech", "fra") + '<div class="empty"><b>यह दावा नहीं मिला</b><a href="#fra">सभी दावे देखें</a></div>'; return; }
  renderList();
}
D.HOOKS.route.push((v, param) => {
  current = v; curParam = v === "fra" ? param : "";
  if (v === "fra" && TYPE_TABS.includes(curParam)) { if (view.type !== curParam) { view.stage = ""; view.limit = 100; selected.clear(); } view.type = curParam; curParam = ""; }
  if (v === "fra") render(); else killMaps();
});
D.HOOKS.render.push(() => {
  const el = root(); if (el && el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.id !== "fra-q" && document.activeElement.type !== "checkbox") { pendingRender = true; return; }
  render();
  const n = document.getElementById("n-fra"); const late = D.of("fra").filter(c => devWaiting(c) > 30).length; if (n) n.textContent = late ? String(late) : "";
});
document.addEventListener("focusout", e => { const el = root(); if (pendingRender && el && el.contains(e.target)) setTimeout(() => { if (!el.contains(document.activeElement) || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { pendingRender = false; render(); } }, 120); });
D.HOOKS.attn.push(() => D.of("fra").filter(c => devWaiting(c) > 30).map(c => ["FRA धारा 3(2): " + (c.name || c.claimNo) + " " + devWaiting(c) + " दिन से DFO निर्णय हेतु लंबित", "fra/" + c.id]));
D.route();
window.FRA = { parseCSV, matchStage, matchType, checks };
})();

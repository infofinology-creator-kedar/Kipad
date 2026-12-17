/* Working Plan (कार्य आयोजना) workspace for तकनीकी शाखा, following the National Working Plan Code.
   Records: wpplan (plan + working circles + revision steps), wpcomp (compartment register with history and map),
   wpcoupe (coupes / annual operations per financial year), wpdev (deviation register).
   Uses window.DM (app.js) and the geometry helpers in window.FCA. */
(function () {
"use strict";
const D = window.DM, G = window.FCA; if (!D || !G) return;
const { $, esc, fmt, isoToday, daysBetween, uid, toast, api, put, del, ico } = D;

/* ------------------------------------------------------------------ vocabularies */
const WC_STD = [
  ["सुधार कार्य वृत्त", "Improvement WC", "सुधार पातन (Improvement felling)", 20, false],
  ["बिगड़े वनों का सुधार कार्य वृत्त", "Rehabilitation of Degraded Forests WC", "पुनर्वास / ठूँठ कटाई, मृदा-जल संरक्षण", 10, false],
  ["वृक्षारोपण कार्य वृत्त", "Plantation WC", "वृक्षारोपण एवं रख-रखाव", 10, false],
  ["बाँस अतिव्यापी कार्य वृत्त", "Bamboo (Overlapping) WC", "भिर्रा सफाई / बाँस पातन", 4, true],
  ["लघु वनोपज अतिव्यापी कार्य वृत्त", "NTFP (Overlapping) WC", "टिकाऊ विदोहन", 1, true],
  ["वन्यप्राणी प्रबंधन अतिव्यापी कार्य वृत्त", "Wildlife Management (Overlapping) WC", "पर्यावास सुधार, जल स्रोत", 0, true],
  ["संरक्षण अतिव्यापी कार्य वृत्त", "Protection (Overlapping) WC", "अग्नि सुरक्षा, अतिक्रमण नियंत्रण", 0, true],
  ["संयुक्त वन प्रबंधन अतिव्यापी कार्य वृत्त", "JFM (Overlapping) WC", "समिति के माध्यम से कार्य", 0, true],
];
const FTYPES = [["dry", "उष्णकटिबंधीय शुष्क पर्णपाती (5A)"], ["moist", "उष्णकटिबंधीय नम पर्णपाती (3C)"], ["sal", "साल वन"], ["teak", "सागौन वन"], ["mixed", "मिश्रित वन"], ["bamboo", "बाँस वन"], ["plantation", "रोपण क्षेत्र"], ["other", "अन्य"]];
const DENS = [["vd", "अति सघन (> 70%)"], ["md", "सघन (40–70%)"], ["open", "खुला (10–40%)"], ["scrub", "झाड़ीदार (< 10%)"], ["blank", "रिक्त"]];
const LEGAL = [["rf", "आरक्षित वन"], ["pf", "संरक्षित वन"], ["orange", "नारंगी क्षेत्र"], ["revenue", "राजस्व वन"], ["other", "अन्य"]];
const HIST_OPS = [["felling", "पातन"], ["thinning", "विरलन"], ["cleaning", "सफाई / भिर्रा सफाई"], ["plantation", "वृक्षारोपण"], ["smc", "मृदा-जल संरक्षण"], ["fire", "अग्नि घटना"],
  ["illicit", "अवैध कटाई / अतिक्रमण"], ["survey", "सर्वेक्षण / गणना"], ["other", "अन्य"]];
const COUPE_ST = [["prop", "प्रस्तावित (APO)", "pend"], ["mark", "चिन्हांकन / गणना", "pend"], ["appr", "स्वीकृत", "neutral"], ["work", "पातन / कार्य जारी", "neutral"], ["done", "कार्य पूर्ण / कूप बंद", "done"], ["skip", "नहीं लिया गया", "bad"]];
const DEV_ST = [["prop", "प्रस्तावित", "pend"], ["appr", "स्वीकृत", "done"], ["rej", "अस्वीकृत", "bad"]];
const DEV_AUTH = [["ccf", "मुख्य वन संरक्षक (CCF)"], ["pccf", "प्रधान मुख्य वन संरक्षक (PCCF)"], ["moef", "MoEFCC क्षेत्रीय कार्यालय"], ["other", "अन्य"]];
const REV_STEPS = [
  ["start", "पुनरीक्षण की तैयारी शुरू (अवधि समाप्ति से 2–3 वर्ष पहले)"], ["pwpr", "प्रारंभिक कार्य आयोजना प्रतिवेदन (PWPR) तैयार"],
  ["pwpr_slc", "PWPR – राज्य स्तरीय समिति (SLC) में प्रस्तुत"], ["pwpr_ok", "PWPR स्वीकृत"],
  ["field", "क्षेत्र कार्य: स्टॉक मैपिंग, वनसंपदा गणना, पुनरुत्पादन सर्वे, GIS मानचित्र"], ["social", "सामाजिक-आर्थिक / जैव विविधता सर्वे"],
  ["draft", "प्रारूप कार्य आयोजना तैयार"], ["draft_slc", "प्रारूप – राज्य स्तरीय समिति की अनुशंसा"], ["moef", "MoEFCC क्षेत्रीय कार्यालय से स्वीकृति"], ["live", "नई कार्य आयोजना लागू"],
];
const opts = (list, v, blank) => (blank ? '<option value="">' + blank + "</option>" : "") + list.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v ?? "") ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
const label = (list, v) => (list.find(x => x[0] === v) || [, ""])[1];
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const ha = v => (Math.round(num(v) * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fyOf = iso => { const [y, m] = String(iso || isoToday()).split("-").map(Number); return m >= 4 ? y : y - 1; };
const fyLabel = y => y + "-" + String(y + 1).slice(2);
const plans = () => D.of("wpplan").sort((a, b) => num(b.startYear) - num(a.startYear));
const plan = () => plans().find(p => p.active !== false) || plans()[0];
const comps = () => D.of("wpcomp").sort((a, b) => String(a.no).localeCompare(String(b.no), "hi", { numeric: true }));
const coupes = () => D.of("wpcoupe");
const devs = () => D.of("wpdev").sort((a, b) => String(b.date).localeCompare(String(a.date)));
const wcName = (p, id) => ((p && p.wcs || []).find(w => w.id === id) || {}).name || "";
const splitComps = s => String(s || "").split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
const WC_COLORS = ["#2B8A3E", "#1971C2", "#E8590C", "#9C36B5", "#C2255C", "#0C8599", "#5C940D", "#E67700"];

/* ------------------------------------------------------------------ state */
let current = "", curParam = "", maps = [], pendingRender = false;
const view = { tab: "summary", year: fyOf(), q: "", range: "", wc: "", ctab: "detail", limit: 100 };
const root = () => $("#wp-root");
function killMaps() { maps.forEach(m => { try { m.stop(); m.off(); m.remove(); } catch (e) { /* gone */ } }); maps = []; }
function upd(kind, id, fn, msg) { const x0 = D.of(kind).find(x => x.id === id); if (!x0) return; const x = JSON.parse(JSON.stringify(x0)); fn(x); put({ ...x, kind }); if (msg) toast(msg); }
const TABS = [["summary", "सारांश", "grid"], ["wc", "कार्य वृत्त", "book"], ["comp", "कक्ष रजिस्टर", "pin"], ["coupe", "कूप / वार्षिक कार्य", "tree"], ["dev", "विचलन पंजी", "audit"], ["rev", "पुनरीक्षण", "refresh"]];
function shell(inner) {
  const p = plan();
  return D.subtabsHTML("tech", "wp") + '<div class="head"><div class="sechead"><span class="chip big c-hc">' + ico("book", "ic") + '</span><div><div class="label">Working Plan · National Working Plan Code</div>' +
    '<h1>' + esc(p ? p.name || "कार्य आयोजना" : "कार्य आयोजना") + '</h1><p class="sub">' + (p ? "अवधि " + fyLabel(num(p.startYear)) + " से " + fyLabel(num(p.endYear) - 1) + (p.approvalNo ? " · स्वीकृति " + esc(p.approvalNo) : "") : "कार्य वृत्त, कक्ष इतिहास, वार्षिक कूप, विचलन और अगली कार्य आयोजना का पुनरीक्षण एक जगह।") + '</p></div></div></div>' +
    (p ? '<nav class="ptabs portal-tabs" aria-label="कार्य आयोजना">' + TABS.map(t => '<a href="#wp/' + t[0] + '"' + (view.tab === t[0] ? ' aria-current="page"' : "") + '>' + ico(t[2]) + '<span>' + t[1] + '</span></a>').join("") + '</nav>' : "") +
    '<p class="status" id="wp-msg" hidden></p>' + inner;
}

/* ------------------------------------------------------------------ plan setup */
function setupPlan() {
  root().innerHTML = shell('<div class="panel"><div class="label">' + ico("plus") + 'कार्य आयोजना दर्ज करें</div><p class="sub">पहले चालू कार्य आयोजना की मूल जानकारी भरें। उसके बाद कार्य वृत्त, कक्ष और वार्षिक कूप जोड़ें।</p>' +
    '<form class="row fp-form" id="wp-setup" style="margin-top:10px"><label class="f" style="flex:3 1 320px">कार्य आयोजना का नाम<input id="wps-name" required value="रायगढ़ वनमण्डल की कार्य आयोजना"></label>' +
    '<label class="f">आरंभ वर्ष (वित्त वर्ष)<input id="wps-start" type="number" min="1990" max="2100" required value="' + (fyOf() - 5) + '"></label><label class="f">अवधि (वर्ष)<input id="wps-years" type="number" min="1" max="20" required value="10"></label>' +
    '<label class="f">कुल वन क्षेत्र (हे.)<input id="wps-area" type="number" step="any" min="0"></label><label class="f">MoEFCC स्वीकृति पत्र क्र.<input id="wps-appr"></label><label class="f">स्वीकृति दिनांक<input id="wps-date" type="date"></label>' +
    '<label class="chk" style="flex:1 1 100%"><input type="checkbox" id="wps-std" checked> मानक कार्य वृत्त (सुधार, बिगड़े वन, वृक्षारोपण, बाँस, लघु वनोपज, वन्यप्राणी, संरक्षण, JFM) जोड़ें</label>' +
    '<div><button class="primary" type="submit">' + ico("plus") + 'कार्य आयोजना बनाएँ</button></div></form></div>');
  $("#wp-setup").onsubmit = e => { e.preventDefault(); const start = num($("#wps-start").value), years = num($("#wps-years").value) || 10;
    const p = { id: uid(), kind: "wpplan", active: true, name: $("#wps-name").value.trim(), startYear: start, endYear: start + years, area: $("#wps-area").value, approvalNo: $("#wps-appr").value.trim(), approvalDate: $("#wps-date").value,
      midReview: "", notes: "", wcs: $("#wps-std").checked ? WC_STD.map(w => ({ id: uid(), name: w[0], en: w[1], treatment: w[2], cycle: w[3], overlap: w[4], area: "", comps: "", prescription: "" })) : [],
      revision: REV_STEPS.map(r => ({ step: r[0], status: "", date: "", note: "" })), createdAt: Date.now() };
    put(p); toast("कार्य आयोजना बनी"); view.tab = "summary"; location.hash = "wp/summary"; };
}

/* ------------------------------------------------------------------ summary */
function renderSummary(p) {
  const C = comps(), K = coupes(), Dv = devs(); const start = num(p.startYear), end = num(p.endYear), fy = fyOf();
  const total = Math.max(1, end - start), done = Math.min(total, Math.max(0, fy - start + 1)), left = end - fy - 1;
  const yearK = K.filter(k => num(k.year) === fy), yearDone = yearK.filter(k => k.stage === "done");
  const revStarted = (p.revision || []).some(r => r.status === "done" || r.status === "doing");
  let warn = "";
  if (fy >= end) warn = '<li class="ckl bad">कार्य आयोजना की अवधि ' + fyLabel(end - 1) + ' में समाप्त हो चुकी है।' + (revStarted ? "" : " नई कार्य आयोजना का पुनरीक्षण तुरंत शुरू करें।") + '</li>';
  else if (left <= 2 && !revStarted) warn = '<li class="ckl warn">कार्य आयोजना के केवल ' + (left + 1) + ' वर्ष शेष हैं; कोड के अनुसार पुनरीक्षण (PWPR) अवधि समाप्ति से 2–3 वर्ष पहले शुरू होना चाहिए।</li>';
  const pendDev = Dv.filter(d => d.status === "prop");
  if (pendDev.length) warn += '<li class="ckl warn">' + pendDev.length + ' विचलन प्रस्ताव स्वीकृति के लिए लंबित।</li>';
  const k = [["cal", "c-blue", fyLabel(fy), "चालू वर्ष (" + done + "/" + total + ")", left >= 0 ? (left + 1) + " वर्ष शेष (समाप्ति " + fyLabel(end - 1) + ")" : "अवधि समाप्त"],
    ["book", "c-estab", (p.wcs || []).length, "कार्य वृत्त", (p.wcs || []).filter(w => w.overlap).length + " अतिव्यापी"],
    ["pin", "c-green", C.length, "कक्ष", ha(C.reduce((s, c) => s + num(c.area), 0)) + " हे. दर्ज" + (p.area ? " / " + ha(p.area) + " हे." : "")],
    ["tree", "c-amber", yearDone.length + "/" + yearK.length, "इस वर्ष के कूप पूर्ण", ha(yearDone.reduce((s, x) => s + num(x.areaDone || x.area), 0)) + " / " + ha(yearK.reduce((s, x) => s + num(x.area), 0)) + " हे."],
    ["audit", pendDev.length ? "c-red" : "c-tech", Dv.length, "विचलन", pendDev.length + " स्वीकृति हेतु लंबित"]];
  const years = []; for (let y = start; y < end; y++) years.push(y);
  const maxA = Math.max(1, ...years.map(y => K.filter(x => num(x.year) === y).reduce((s, x) => s + num(x.area), 0)));
  const chart = '<div class="ychart">' + years.map(y => { const L = K.filter(x => num(x.year) === y); const pr = L.reduce((s, x) => s + num(x.area), 0), ac = L.filter(x => x.stage === "done").reduce((s, x) => s + num(x.areaDone || x.area), 0);
    return '<div class="yc' + (y === fy ? " now" : "") + '" title="' + fyLabel(y) + ': निर्धारित ' + ha(pr) + ' हे., पूर्ण ' + ha(ac) + ' हे."><div class="yc-bars"><i class="pr" style="height:' + (pr / maxA * 100) + '%"></i><i class="ac" style="height:' + (ac / maxA * 100) + '%"></i></div><span>' + fyLabel(y).slice(2) + '</span></div>'; }).join("") + '</div>' +
    '<p class="meta"><span class="lg pr"></span> निर्धारित कूप क्षेत्र &nbsp; <span class="lg ac"></span> कार्य पूर्ण क्षेत्र (हे.)</p>';
  const wcRows = (p.wcs || []).map((w, i) => { const cs = C.filter(c => (c.wcs || []).includes(w.id)); const ky = yearK.filter(x => x.wcId === w.id);
    return '<tr><td><span class="swatch" style="background:' + WC_COLORS[i % WC_COLORS.length] + '"></span> ' + esc(w.name) + (w.overlap ? ' <span class="pill">अतिव्यापी</span>' : "") + '<span class="meta">' + esc(w.treatment || "") + '</span></td><td class="amt">' + ha(w.area || cs.reduce((s, c) => s + num(c.area), 0)) + '</td><td class="amt">' + cs.length + '</td><td class="amt">' + (w.cycle || "—") + '</td><td class="amt">' + ky.filter(x => x.stage === "done").length + '/' + ky.length + '</td></tr>'; }).join("");
  root().innerHTML = shell((warn ? '<ul class="checks" style="margin:0 0 14px">' + warn + '</ul>' : "") +
    '<div class="panel" style="margin-bottom:16px"><div class="label">' + ico("clock") + 'योजना अवधि</div><div class="plan-prog"><div class="bar2"><i style="width:' + (done / total * 100) + '%"></i></div><span>' + fyLabel(start) + '</span><span>' + fyLabel(end - 1) + '</span></div></div>' +
    '<div class="fca-kpis">' + k.map(x => '<div class="panel stat"><span class="chip ' + x[1] + '">' + ico(x[0]) + '</span><b>' + esc(String(x[2])) + '</b><span>' + esc(x[3]) + '<span class="meta" style="display:block">' + esc(x[4]) + '</span></span></div>').join("") + '</div>' +
    '<div class="fca-grid2"><div class="panel"><div class="label">' + ico("grid") + 'वर्ष-वार कूप: निर्धारित बनाम पूर्ण</div>' + chart + '</div><div class="panel"><div class="label">' + ico("pin") + 'कक्ष मानचित्र (कार्य वृत्त के रंग में)</div><div class="fca-map" id="wp-map"></div><p class="meta" id="wp-map-note"></p></div></div>' +
    '<div class="panel"><div class="label">' + ico("book") + 'कार्य वृत्त सारांश</div>' + (wcRows ? '<div class="tablewrap"><table class="reg"><thead><tr><th>कार्य वृत्त</th><th>क्षेत्र (हे.)</th><th>कक्ष</th><th>चक्र (वर्ष)</th><th>' + fyLabel(fy) + ' कूप</th></tr></thead><tbody>' + wcRows + '</tbody></table></div>' : '<div class="empty">अभी कोई कार्य वृत्त नहीं। “कार्य वृत्त” टैब में जोड़ें।</div>') + '</div>' +
    '<div class="panel"><div class="label">' + ico("note") + 'योजना का विवरण <span class="meta">(अपने-आप सहेजा जाता है)</span></div><div class="row fp-form">' +
    [["name", "नाम", "text", "3 1 320px"], ["startYear", "आरंभ वर्ष", "number"], ["endYear", "समाप्ति वर्ष (अंतिम वर्ष +1)", "number"], ["area", "कुल वन क्षेत्र (हे.)", "number"], ["approvalNo", "स्वीकृति पत्र क्र."], ["approvalDate", "स्वीकृति दिनांक", "date"], ["midReview", "मध्यावधि समीक्षा दिनांक", "date"]]
      .map(f => '<label class="f"' + (f[3] ? ' style="flex:' + f[3] + '"' : "") + '>' + f[1] + '<input data-pk="' + f[0] + '" type="' + (f[2] || "text") + '" value="' + esc(p[f[0]] ?? "") + '"></label>').join("") +
    '<label class="f" style="flex:1 1 100%">टिप्पणी<textarea data-pk="notes" rows="2">' + esc(p.notes || "") + '</textarea></label></div>' +
    '<div class="actions" style="margin-top:10px"><button id="wp-annual">' + ico("note") + 'वार्षिक कार्य प्रतिवेदन (Word)</button><button id="wp-backup">' + ico("folder") + 'पूरी कार्य आयोजना (CSV)</button></div></div>');
  root().querySelectorAll("[data-pk]").forEach(el => el.addEventListener("change", () => upd("wpplan", p.id, x => { x[el.dataset.pk] = el.value; }, "सहेजा गया")));
  $("#wp-annual").onclick = () => annualReport(p, view.year); $("#wp-backup").onclick = () => exportAll(p);
  drawCompMap("wp-map", C, p, null, "wp-map-note");
}

/* ------------------------------------------------------------------ working circles */
function renderWC(p) {
  const C = comps(); const W = p.wcs || [];
  root().innerHTML = shell('<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("book") + W.length + ' कार्य वृत्त</div><button id="wc-std">' + ico("plus") + 'छूटे मानक कार्य वृत्त जोड़ें</button><button class="primary" id="wc-add">' + ico("plus") + 'नया कार्य वृत्त</button></div>' +
    (W.length ? W.map((w, i) => { const cs = C.filter(c => (c.wcs || []).includes(w.id));
      return '<div class="wc-card" data-wid="' + esc(w.id) + '"><div class="wc-head"><span class="swatch" style="background:' + WC_COLORS[i % WC_COLORS.length] + '"></span><input data-wk="name" value="' + esc(w.name) + '" aria-label="कार्य वृत्त का नाम" class="wc-name">' +
        '<label class="chk"><input type="checkbox" data-wk="overlap"' + (w.overlap ? " checked" : "") + '> अतिव्यापी</label><button class="ghost" data-wdel aria-label="हटाएँ">✕</button></div><div class="row">' +
        '<label class="f">अंग्रेज़ी नाम<input data-wk="en" value="' + esc(w.en || "") + '"></label><label class="f" style="flex:2 1 260px">उपचार / वनवर्धन पद्धति<input data-wk="treatment" value="' + esc(w.treatment || "") + '"></label>' +
        '<label class="f" style="flex:0 1 130px">पातन / उपचार चक्र (वर्ष)<input type="number" min="0" data-wk="cycle" value="' + esc(w.cycle ?? "") + '"></label><label class="f" style="flex:0 1 150px">क्षेत्र (हे.)<input type="number" step="any" min="0" data-wk="area" value="' + esc(w.area || "") + '" placeholder="' + ha(cs.reduce((s, c) => s + num(c.area), 0)) + '"></label>' +
        '<label class="f" style="flex:1 1 100%">मुख्य निर्धारण (Prescriptions)<textarea data-wk="prescription" rows="2">' + esc(w.prescription || "") + '</textarea></label></div>' +
        '<p class="meta">' + cs.length + ' कक्ष इस कार्य वृत्त में' + (cs.length ? ": " + esc(cs.slice(0, 30).map(c => c.no).join(", ")) + (cs.length > 30 ? " …" : "") : " (कक्ष रजिस्टर में कक्ष खोलकर कार्य वृत्त चुनें)") + '</p></div>'; }).join("")
      : '<div class="empty"><b>अभी कोई कार्य वृत्त नहीं</b>“छूटे मानक कार्य वृत्त जोड़ें” दबाएँ या नया बनाएँ।</div>') + '</div>');
  root().querySelectorAll(".wc-card").forEach(card => { const wid = card.dataset.wid;
    card.querySelectorAll("[data-wk]").forEach(el => el.addEventListener("change", () => upd("wpplan", p.id, x => { const w = x.wcs.find(y => y.id === wid); if (w) w[el.dataset.wk] = el.type === "checkbox" ? el.checked : el.value; }, "सहेजा गया")));
    let arm = false; card.querySelector("[data-wdel]").onclick = e => { if (!arm) { arm = true; e.currentTarget.textContent = "पक्का?"; return; } upd("wpplan", p.id, x => { x.wcs = x.wcs.filter(y => y.id !== wid); }, "कार्य वृत्त हटाया गया"); }; });
  $("#wc-add").onclick = () => upd("wpplan", p.id, x => { (x.wcs = x.wcs || []).push({ id: uid(), name: "नया कार्य वृत्त", en: "", treatment: "", cycle: "", overlap: false, area: "", prescription: "" }); }, "नया कार्य वृत्त जोड़ा");
  $("#wc-std").onclick = () => upd("wpplan", p.id, x => { const have = new Set((x.wcs || []).map(w => w.name)); WC_STD.forEach(w => { if (!have.has(w[0])) (x.wcs = x.wcs || []).push({ id: uid(), name: w[0], en: w[1], treatment: w[2], cycle: w[3], overlap: w[4], area: "", prescription: "" }); }); }, "मानक कार्य वृत्त जोड़े गए");
}

/* ------------------------------------------------------------------ compartments */
const COMP_COLS = [["no", "कक्ष क्र."], ["range", "परिक्षेत्र"], ["beat", "बीट"], ["area", "क्षेत्रफल (हे.)"], ["ftype", "वन प्रकार"], ["density", "घनत्व"], ["legal", "वैधानिक स्थिति"], ["wcNames", "कार्य वृत्त"], ["species", "मुख्य प्रजातियाँ"]];
function renderComps(p) {
  const C = comps(); const q = view.q.toLowerCase(); const ranges = [...new Set(C.map(c => c.range).filter(Boolean))].sort();
  const L = C.filter(c => (!view.range || c.range === view.range) && (!view.wc || (c.wcs || []).includes(view.wc)) && (!q || [c.no, c.range, c.beat, c.species, c.notes].join(" ").toLowerCase().includes(q)));
  const shown = L.slice(0, view.limit); const fy = fyOf();
  root().innerHTML = shell('<div class="panel"><div class="regtools"><div class="filters"><select id="cp-range" aria-label="परिक्षेत्र">' + opts(ranges.map(r => [r, r]), view.range, "सभी परिक्षेत्र") + '</select>' +
    '<select id="cp-wc" aria-label="कार्य वृत्त">' + opts((p.wcs || []).map(w => [w.id, w.name]), view.wc, "सभी कार्य वृत्त") + '</select></div><input id="cp-q" placeholder="कक्ष क्र., बीट, प्रजाति से खोजें" value="' + esc(view.q) + '"></div>' +
    '<div class="actions" style="margin-bottom:10px"><button class="primary" id="cp-add">' + ico("plus") + 'नया कक्ष</button><label class="btn" for="cp-import">' + ico("inbox") + 'CSV से कक्ष लाएँ</label><input type="file" id="cp-import" accept=".csv,text/csv" hidden>' +
    '<button id="cp-template">खाली CSV नमूना</button><button id="cp-csv">Excel (.csv)</button></div>' +
    (!C.length ? '<div class="empty"><b>अभी कोई कक्ष नहीं</b>कक्ष एक-एक करके जोड़ें, या “खाली CSV नमूना” भरकर सभी कक्ष एक साथ लाएँ।</div>' : !L.length ? '<div class="empty"><b>इस फ़िल्टर में कोई कक्ष नहीं</b></div>' :
      '<div class="tablewrap"><table class="reg"><thead><tr><th>कक्ष</th><th>परिक्षेत्र / बीट</th><th>क्षेत्रफल (हे.)</th><th>वन प्रकार / घनत्व</th><th>कार्य वृत्त</th><th>अंतिम कार्य</th><th></th></tr></thead><tbody>' +
      shown.map(c => { const last = (c.history || []).slice().sort((a, b) => num(b.year) - num(a.year))[0];
        return '<tr><td class="num"><a href="#wp/k-' + esc(c.id) + '">' + esc(c.no) + '</a>' + (c.plot ? ' ' + ico("pin", "ic xs") : "") + '</td><td>' + esc(c.range || "") + '<span class="meta">' + esc(c.beat || "") + '</span></td><td class="amt">' + ha(c.area) + (c.plot ? '<span class="meta">नक्शा ' + ha(c.plot.stats.areaHa) + '</span>' : "") + '</td>' +
          '<td>' + esc(label(FTYPES, c.ftype)) + '<span class="meta">' + esc(label(DENS, c.density)) + '</span></td><td>' + esc((c.wcs || []).map(id => wcName(p, id)).filter(Boolean).join(", ")) + '</td>' +
          '<td>' + (last ? esc(fyLabel(num(last.year))) + '<span class="meta">' + esc(label(HIST_OPS, last.op)) + '</span>' : '<span class="meta">—</span>') + (last && fy - num(last.year) > 10 ? '<span class="meta" style="color:var(--warn)">10+ वर्ष पुराना</span>' : "") + '</td>' +
          '<td class="act"><a class="btn sm" href="#wp/k-' + esc(c.id) + '">खोलें</a></td></tr>'; }).join("") + '</tbody></table></div>' +
      (L.length > shown.length ? '<div class="actions" style="justify-content:center;margin-top:12px"><button id="cp-more">और दिखाएँ (कुल ' + L.length + ')</button></div>' : "")) + '</div>');
  $("#cp-range").onchange = e => { view.range = e.target.value; render(); }; $("#cp-wc").onchange = e => { view.wc = e.target.value; render(); };
  $("#cp-q").oninput = e => { view.q = e.target.value; const pos = e.target.selectionStart; render(); const n = $("#cp-q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* */ } };
  if ($("#cp-more")) $("#cp-more").onclick = () => { view.limit += 100; render(); };
  $("#cp-add").onclick = () => { const c = { id: uid(), kind: "wpcomp", no: "", range: view.range || "", beat: "", area: "", ftype: "mixed", density: "md", legal: "rf", wcs: view.wc ? [view.wc] : [], species: "", notes: "", history: [], plot: null, createdAt: Date.now() };
    put(c); toast("नया कक्ष: क्रमांक भरें"); location.hash = "wp/k-" + c.id; };
  $("#cp-template").onclick = () => D.downloadFile("kaksh-namuna.csv", "\uFEFF" + COMP_COLS.map(c => c[1]).join(",") + "\r\n524,घरघोड़ा,बरौद,185.4,साल वन,सघन (40–70%),आरक्षित वन,सुधार कार्य वृत्त,\"साल, साजा, तेंदू\"\r\n", "text/csv;charset=utf-8");
  $("#cp-import").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) importComps(f, p); };
  $("#cp-csv").onclick = () => { const q2 = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [COMP_COLS.map(c => c[1]).concat(["नक्शा क्षेत्रफल (हे.)", "अंतिम कार्य"])];
    C.forEach(c => { const last = (c.history || []).slice().sort((a, b) => num(b.year) - num(a.year))[0]; rows.push([c.no, c.range, c.beat, c.area, label(FTYPES, c.ftype), label(DENS, c.density), label(LEGAL, c.legal), (c.wcs || []).map(id => wcName(p, id)).join("; "), c.species, c.plot ? num(c.plot.stats.areaHa).toFixed(2) : "", last ? fyLabel(num(last.year)) + " " + label(HIST_OPS, last.op) : ""]); });
    D.downloadFile("kaksh-register-" + isoToday() + ".csv", "\uFEFF" + rows.map(r => r.map(q2).join(",")).join("\r\n"), "text/csv;charset=utf-8"); toast(C.length + " कक्षों की सूची डाउनलोड हुई"); };
}
async function importComps(file, p) {
  const msg = $("#wp-msg"); const rows = window.FRA ? window.FRA.parseCSV(await file.text()) : null;
  if (!rows || rows.length < 2) { D.say(msg, "CSV में कोई कक्ष नहीं मिला।"); return; }
  const head = rows[0].map(h => h.trim()); const ix = k => head.indexOf((COMP_COLS.find(c => c[0] === k) || [])[1]);
  if (ix("no") < 0) { D.say(msg, "“कक्ष क्र.” शीर्षक नहीं मिला। खाली CSV नमूना इस्तेमाल करें।"); return; }
  const byNo = new Map(comps().map(c => [String(c.no).trim(), c])); const find = (list, v) => (list.find(x => x[1] === v || x[1].startsWith(v) || x[0] === v) || [])[0] || "";
  const out = []; let added = 0, updated = 0;
  rows.slice(1).forEach(r => { const g = k => ix(k) >= 0 ? String(r[ix(k)] || "").trim() : ""; const no = g("no"); if (!no) return;
    const old = byNo.get(no); const c = old ? JSON.parse(JSON.stringify(old)) : { id: uid(), kind: "wpcomp", no, history: [], plot: null, wcs: [], createdAt: Date.now() };
    if (g("range")) c.range = g("range"); if (g("beat")) c.beat = g("beat"); if (g("area")) c.area = String(num(g("area")));
    if (g("ftype")) c.ftype = find(FTYPES, g("ftype")) || "other"; if (g("density")) c.density = find(DENS, g("density")) || c.density || "md"; if (g("legal")) c.legal = find(LEGAL, g("legal")) || "other";
    if (g("species")) c.species = g("species");
    if (g("wcNames")) c.wcs = g("wcNames").split(/[;|]/).map(n => n.trim()).map(n => ((p.wcs || []).find(w => w.name === n || w.en === n) || {}).id).filter(Boolean);
    out.push(c); old ? updated++ : added++; });
  D.say(msg, out.length + " कक्ष सहेजे जा रहे हैं…");
  try { if (D.user() && D.user().isAdmin) { await api("/api/import", { method: "POST", json: { items: out } }); await D.sync(); } else for (const c of out) await put(c);
    D.say(msg, added + " नए कक्ष जोड़े, " + updated + " कक्ष अपडेट हुए।"); } catch (e) { D.say(msg, "आयात नहीं हो पाया: " + (e.message || "")); }
}
function renderComp(p, c) {
  const H = (c.history || []).slice().sort((a, b) => num(b.year) - num(a.year)); const K = coupes().filter(k => splitComps(k.comps).includes(String(c.no)));
  const T = [["detail", "विवरण"], ["hist", "कक्ष इतिहास (" + H.length + ")"], ["map", "नक्शा"]];
  let body = "";
  if (view.ctab === "detail") body = '<div class="panel"><div class="row fp-form">' +
    [["no", "कक्ष क्र."], ["range", "परिक्षेत्र"], ["beat", "बीट"], ["area", "क्षेत्रफल (हे.)", "number"], ["species", "मुख्य प्रजातियाँ", "text", "2 1 260px"]].map(f => '<label class="f"' + (f[3] ? ' style="flex:' + f[3] + '"' : "") + '>' + f[1] + '<input data-ck="' + f[0] + '" type="' + (f[2] || "text") + '"' + (f[2] === "number" ? ' step="any" min="0"' : "") + ' value="' + esc(c[f[0]] ?? "") + '"></label>').join("") +
    '<label class="f">वन प्रकार<select data-ck="ftype">' + opts(FTYPES, c.ftype) + '</select></label><label class="f">घनत्व<select data-ck="density">' + opts(DENS, c.density) + '</select></label><label class="f">वैधानिक स्थिति<select data-ck="legal">' + opts(LEGAL, c.legal) + '</select></label>' +
    '<fieldset class="f wcset" style="flex:1 1 100%"><legend>कार्य वृत्त (एक से ज़्यादा चुन सकते हैं)</legend>' + (p.wcs || []).map(w => '<label class="chk"><input type="checkbox" data-wcid="' + esc(w.id) + '"' + ((c.wcs || []).includes(w.id) ? " checked" : "") + '> ' + esc(w.name) + '</label>').join("") + '</fieldset>' +
    '<label class="f" style="flex:1 1 100%">विवरण / टिप्पणी<textarea data-ck="notes" rows="3">' + esc(c.notes || "") + '</textarea></label></div>' +
    (K.length ? '<div class="label" style="margin-top:12px">' + ico("tree") + 'इस कक्ष के कूप</div><ul class="mini">' + K.sort((a, b) => num(b.year) - num(a.year)).map(k => '<li><span class="t">' + esc(fyLabel(num(k.year))) + ' · कूप ' + esc(k.no || "") + '<span class="meta">' + esc(wcName(p, k.wcId)) + ' · ' + esc(k.treatment || "") + '</span></span><span class="pill wst-' + esc(k.stage) + '">' + esc(label(COUPE_ST, k.stage)) + '</span></li>').join("") + '</ul>' : "") +
    '<div class="actions" style="margin-top:12px"><button class="ghost" id="ck-del">कक्ष हटाएँ</button></div></div>';
  else if (view.ctab === "hist") body = '<div class="panel"><form class="row" id="ch-form"><label class="f" style="flex:0 1 140px">वर्ष (वित्त वर्ष का आरंभ)<input type="number" id="ch-year" value="' + fyOf() + '" min="1900" max="2100"></label>' +
    '<label class="f" style="flex:0 1 200px">कार्य<select id="ch-op">' + opts(HIST_OPS, "felling") + '</select></label><label class="f" style="flex:0 1 120px">क्षेत्र (हे.)<input type="number" step="any" min="0" id="ch-area"></label>' +
    '<label class="f" style="flex:2 1 240px">विवरण<input id="ch-note" placeholder="जैसे: सुधार पातन, 420 घ.मी. इमारती लकड़ी"></label><div style="flex:0 0 auto"><button class="primary" type="submit">जोड़ें</button></div></form></div>' +
    '<div class="panel"><ol class="timeline">' + (H.length ? H.map(h => '<li data-hid="' + esc(h.id) + '"><span class="tl-dot"></span><div><b>' + esc(fyLabel(num(h.year))) + '</b> <span class="pill">' + esc(label(HIST_OPS, h.op)) + '</span>' + (h.area ? ' <span class="meta">' + ha(h.area) + ' हे.</span>' : "") + (h.auto ? ' <span class="meta">(कूप से)</span>' : "") + '<p>' + esc(h.note || "") + '</p></div><button class="ghost" data-hdel aria-label="हटाएँ">✕</button></li>').join("") : '<li class="meta">अभी कोई प्रविष्टि नहीं। पूरे हुए कूप अपने-आप यहाँ जुड़ते हैं।</li>') + '</ol></div>';
  else { const s = c.plot && c.plot.stats;
    body = '<div class="fca-grid2 map-first"><div class="panel"><div class="fca-map tall" id="ck-map"></div><p class="meta" id="ck-map-note"></p></div><div class="panel"><label class="drop" id="ck-drop"><input type="file" id="ck-file" accept=".kml,.kmz,.geojson,.json" hidden>' + ico("folder") + '<b>' + (c.plot ? "नक्शा बदलें" : "कक्ष की सीमा (KML/KMZ) जोड़ें") + '</b><span class="meta">फ़ाइल चुनें या यहाँ छोड़ें</span></label><p class="status" id="ck-kmsg" hidden></p>' +
      (s ? '<div class="layer-stats" style="margin-top:12px">' + [["क्षेत्रफल", ha(s.areaHa) + " हे."], ["दर्ज क्षेत्रफल", ha(c.area) + " हे."], ["केन्द्र बिंदु", s.centroid ? G.latlon(s.centroid) : "—"], ["परिधि", num(s.perimKm).toFixed(2) + " कि.मी."]].map(x => '<div class="ls"><span class="label">' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join("") + '</div>' +
        '<ul class="checks">' + (num(c.area) ? (() => { const d = s.areaHa - num(c.area), pc = d / num(c.area) * 100; return '<li class="ckl ' + (Math.abs(pc) > 5 ? "bad" : Math.abs(pc) > 2 ? "warn" : "ok") + '">नक्शे और दर्ज क्षेत्रफल में अंतर ' + (d >= 0 ? "+" : "") + ha(d) + ' हे. (' + pc.toFixed(1) + '%)</li>'; })() : "") + (s.issues || []).map(i => '<li class="ckl ' + i.lvl + '">' + esc(i.msg) + '</li>').join("") + '</ul>' : "") + '</div></div>'; }
  root().innerHTML = shell('<div class="fca-crumb"><a href="#wp/comp">← कक्ष रजिस्टर</a></div><div class="panel fca-title"><div class="ft-top"><div><div class="label">' + esc(c.range || "परिक्षेत्र —") + (c.beat ? " · बीट " + esc(c.beat) : "") + '</div><h1>कक्ष क्र. ' + esc(c.no || "—") + '</h1><p class="sub">' + ha(c.area) + ' हे. · ' + esc(label(FTYPES, c.ftype)) + ' · ' + esc(label(DENS, c.density)) + ' · ' + esc((c.wcs || []).map(id => wcName(p, id)).filter(Boolean).join(", ") || "कार्य वृत्त —") + '</p></div></div></div>' +
    '<nav class="ptabs">' + T.map(t => '<button data-ct="' + t[0] + '"' + (view.ctab === t[0] ? ' aria-current="page"' : "") + '>' + t[1] + '</button>').join("") + '</nav>' + body);
  root().querySelectorAll("[data-ct]").forEach(b => b.onclick = () => { view.ctab = b.dataset.ct; render(); });
  root().querySelectorAll("[data-ck]").forEach(el => el.addEventListener("change", () => upd("wpcomp", c.id, x => { x[el.dataset.ck] = el.value; }, "सहेजा गया")));
  root().querySelectorAll("[data-wcid]").forEach(el => el.addEventListener("change", () => upd("wpcomp", c.id, x => { const s = new Set(x.wcs || []); el.checked ? s.add(el.dataset.wcid) : s.delete(el.dataset.wcid); x.wcs = [...s]; }, "कार्य वृत्त बदला")));
  if ($("#ck-del")) { let arm = false; $("#ck-del").onclick = e => { if (!arm) { arm = true; e.currentTarget.textContent = "पक्का? फिर से दबाएँ"; return; } del(c.id); location.hash = "wp/comp"; toast("कक्ष हटाया गया"); }; }
  if ($("#ch-form")) $("#ch-form").onsubmit = e => { e.preventDefault(); upd("wpcomp", c.id, x => { (x.history = x.history || []).push({ id: uid(), year: $("#ch-year").value, op: $("#ch-op").value, area: $("#ch-area").value, note: $("#ch-note").value.trim() }); }, "कक्ष इतिहास में जोड़ा"); };
  root().querySelectorAll("[data-hdel]").forEach(b => b.onclick = () => { const hid = b.closest("li").dataset.hid; upd("wpcomp", c.id, x => { x.history = x.history.filter(h => h.id !== hid); }, "प्रविष्टि हटाई गई"); });
  if ($("#ck-map")) { drawCompMap("ck-map", comps().filter(x => x.plot && (x.id === c.id || x.range === c.range)), p, c.id, "ck-map-note");
    const fi = $("#ck-file"), dr = $("#ck-drop"); const go = f => setPlot(c.id, f);
    fi.onchange = () => go(fi.files[0]); ["dragover", "dragenter"].forEach(ev => dr.addEventListener(ev, e => { e.preventDefault(); dr.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => dr.addEventListener(ev, e => { e.preventDefault(); dr.classList.remove("over"); })); dr.addEventListener("drop", e => go((e.dataTransfer.files || [])[0])); }
}
async function setPlot(id, file) {
  if (!file) return; const msg = $("#ck-kmsg"); D.say(msg, "“" + file.name + "” पढ़ी जा रही है…");
  try { const feats = await G.readGeoFile(file); const stats = G.analyse(feats); const geo = G.toGeo(feats, 1200);
    let fileUrl = ""; try { const fd = new FormData(); fd.append("file", file); fileUrl = (await api("/api/upload", { method: "POST", body: fd })).url; } catch (e) { /* keep analysis */ }
    upd("wpcomp", id, x => { x.plot = { fileName: file.name, fileUrl, date: isoToday(), stats, geo }; }, "नक्शा जुड़ा: " + ha(stats.areaHa) + " हे.");
  } catch (e) { D.say(msg, e.message || "फ़ाइल नहीं पढ़ी जा सकी"); }
}

/* ------------------------------------------------------------------ coupes / annual operations */
function renderCoupes(p) {
  const y = view.year, K = coupes().filter(k => num(k.year) === y).sort((a, b) => String(a.no).localeCompare(String(b.no), "hi", { numeric: true }));
  const years = []; for (let i = num(p.startYear); i < num(p.endYear); i++) years.push(i); if (!years.includes(y)) years.push(y);
  const sum = (f, L) => L.reduce((s, k) => s + num(k[f]), 0); const doneK = K.filter(k => k.stage === "done");
  const prevYear = coupes().filter(k => num(k.year) === y - 1);
  root().innerHTML = shell('<div class="panel"><div class="regtools"><label class="f" style="flex:0 1 200px">वर्ष<select id="cu-year">' + opts(years.sort().map(v => [v, fyLabel(v)]), y) + '</select></label><div style="flex:1"></div>' +
    (prevYear.length && !K.length ? '<button id="cu-copy">' + ico("refresh") + 'पिछले वर्ष के कूप की सूची लें</button>' : "") + '<button id="cu-report">' + ico("note") + 'वार्षिक प्रतिवेदन (Word)</button><button class="primary" id="cu-add">' + ico("plus") + 'नया कूप</button></div>' +
    '<div class="fca-kpis">' + [["tree", "c-green", doneK.length + "/" + K.length, "कूप पूर्ण"], ["pin", "c-blue", ha(sum("areaDone", doneK)) + " / " + ha(sum("area", K)) + " हे.", "क्षेत्र: पूर्ण / निर्धारित"],
      ["grid", "c-amber", Math.round(sum("timberAct", K)) + " / " + Math.round(sum("timberPres", K)), "इमारती लकड़ी घ.मी. (वास्तविक / निर्धारित)"], ["sprout", "c-campa", Math.round(sum("bambooAct", K)) + " / " + Math.round(sum("bambooPres", K)), "बाँस (नोशनल टन)"],
      ["rupee", "c-exp", D.rs(sum("revenue", K)), "राजस्व"]].map(x => '<div class="panel stat"><span class="chip ' + x[1] + '">' + ico(x[0]) + '</span><b style="font-size:1.3rem">' + esc(x[2]) + '</b><span>' + esc(x[3]) + '</span></div>').join("") + '</div>' +
    (K.length ? '<div class="tablewrap"><table class="reg cond coupe"><thead><tr><th>कूप क्र.</th><th>कार्य वृत्त / श्रेणी</th><th>कक्ष</th><th>क्षेत्र (हे.)</th><th>उपचार</th><th>स्थिति</th><th>इमारती घ.मी. (निर्धा./वास्त.)</th><th>जलाऊ घ.मी.</th><th>बाँस NT (निर्धा./वास्त.)</th><th>राजस्व (₹)</th><th></th></tr></thead><tbody>' +
      K.map(k => '<tr data-kid="' + esc(k.id) + '"><td><input data-kk="no" value="' + esc(k.no || "") + '" aria-label="कूप क्र." style="min-width:80px"></td><td><select data-kk="wcId" aria-label="कार्य वृत्त">' + opts((p.wcs || []).map(w => [w.id, w.name]), k.wcId, "—") + '</select><input data-kk="series" value="' + esc(k.series || "") + '" placeholder="पातन श्रेणी" aria-label="पातन श्रेणी"></td>' +
        '<td><input data-kk="comps" value="' + esc(k.comps || "") + '" placeholder="524, 525" aria-label="कक्ष"></td><td><input type="number" step="any" min="0" data-kk="area" value="' + esc(k.area || "") + '" aria-label="क्षेत्र"><input type="number" step="any" min="0" data-kk="areaDone" value="' + esc(k.areaDone || "") + '" placeholder="पूर्ण" aria-label="पूर्ण क्षेत्र"></td>' +
        '<td><input data-kk="treatment" value="' + esc(k.treatment || "") + '" aria-label="उपचार"></td><td><select data-kk="stage" class="cs cs-' + esc(k.stage) + '" aria-label="स्थिति">' + opts(COUPE_ST, k.stage) + '</select></td>' +
        '<td><input type="number" step="any" min="0" data-kk="timberPres" value="' + esc(k.timberPres || "") + '" placeholder="निर्धारित" aria-label="इमारती निर्धारित"><input type="number" step="any" min="0" data-kk="timberAct" value="' + esc(k.timberAct || "") + '" placeholder="वास्तविक" aria-label="इमारती वास्तविक"></td>' +
        '<td><input type="number" step="any" min="0" data-kk="fuelAct" value="' + esc(k.fuelAct || "") + '" placeholder="वास्तविक" aria-label="जलाऊ"></td><td><input type="number" step="any" min="0" data-kk="bambooPres" value="' + esc(k.bambooPres || "") + '" placeholder="निर्धारित" aria-label="बाँस निर्धारित"><input type="number" step="any" min="0" data-kk="bambooAct" value="' + esc(k.bambooAct || "") + '" placeholder="वास्तविक" aria-label="बाँस वास्तविक"></td>' +
        '<td><input type="number" step="any" min="0" data-kk="revenue" value="' + esc(k.revenue || "") + '" placeholder="₹" aria-label="राजस्व"></td><td class="act"><button class="ghost" data-kdel aria-label="हटाएँ">✕</button></td></tr>').join("") + '</tbody></table></div>'
      : '<div class="empty"><b>' + fyLabel(y) + ' के लिए अभी कोई कूप नहीं</b>वार्षिक कार्य योजना (APO) के कूप “नया कूप” से जोड़ें। कूप “कार्य पूर्ण” होने पर उसके कक्षों के इतिहास में अपने-आप दर्ज होगा।</div>') + '</div>');
  $("#cu-year").onchange = e => { view.year = num(e.target.value); render(); };
  $("#cu-add").onclick = () => { put({ id: uid(), kind: "wpcoupe", year: y, no: String(K.length + 1), wcId: (p.wcs || [])[0] ? p.wcs[0].id : "", series: "", comps: "", area: "", areaDone: "", treatment: "", stage: "prop", timberPres: "", timberAct: "", fuelAct: "", bambooPres: "", bambooAct: "", revenue: "", createdAt: Date.now() }); toast("नया कूप जोड़ा"); };
  if ($("#cu-copy")) $("#cu-copy").onclick = () => { prevYear.forEach(k => put({ ...k, id: uid(), kind: "wpcoupe", year: y, stage: "prop", areaDone: "", timberAct: "", fuelAct: "", bambooAct: "", revenue: "", createdAt: Date.now() })); toast(prevYear.length + " कूप की सूची " + fyLabel(y) + " में ली गई; कक्ष क्रमांक बदलें"); };
  $("#cu-report").onclick = () => annualReport(p, y);
  root().querySelectorAll("tr[data-kid]").forEach(tr => { const kid = tr.dataset.kid;
    tr.querySelectorAll("[data-kk]").forEach(el => el.addEventListener("change", () => { const k = el.dataset.kk, v = el.value;
      upd("wpcoupe", kid, x => { x[k] = v; if (k === "stage" && v === "done" && !x.areaDone) x.areaDone = x.area; }, k === "stage" ? "स्थिति: " + label(COUPE_ST, v) : "सहेजा गया");
      if (k === "stage" && v === "done") logCoupeHistory(kid); }));
    tr.querySelector("[data-kdel]").onclick = () => { del(kid); toast("कूप हटाया गया"); }; });
}
function logCoupeHistory(kid) { // a finished coupe is written into each compartment's history
  setTimeout(() => { const k = coupes().find(x => x.id === kid); if (!k) return; const p = plan(); const nos = splitComps(k.comps); let n = 0;
    comps().filter(c => nos.includes(String(c.no))).forEach(c => { if ((c.history || []).some(h => h.coupeId === kid)) return;
      upd("wpcomp", c.id, x => { (x.history = x.history || []).push({ id: uid(), year: String(k.year), op: /रोपण|plant/i.test(k.treatment || "") ? "plantation" : /विरल|thin/i.test(k.treatment || "") ? "thinning" : "felling",
        area: nos.length === 1 ? (k.areaDone || k.area) : "", note: "कूप " + (k.no || "") + " (" + wcName(p, k.wcId) + ") – " + (k.treatment || "") + (k.timberAct ? ", इमारती " + k.timberAct + " घ.मी." : ""), auto: true, coupeId: kid }); }); n++; });
    if (n) toast(n + " कक्षों के इतिहास में दर्ज"); }, 300);
}

/* ------------------------------------------------------------------ deviations */
function renderDevs(p) {
  const V = devs();
  root().innerHTML = shell('<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("audit") + 'विचलन पंजी (Deviation Register) – ' + V.length + ' प्रविष्टियाँ</div><button class="primary" id="dv-add">' + ico("plus") + 'नया विचलन</button></div>' +
    (V.length ? '<div class="tablewrap"><table class="reg cond"><thead><tr><th>दिनांक</th><th>कार्य वृत्त / कक्ष</th><th>निर्धारण (Prescription)</th><th>विचलन और कारण</th><th>स्वीकृति अधिकारी</th><th>स्थिति / आदेश</th><th></th></tr></thead><tbody>' +
      V.map(d => '<tr data-did="' + esc(d.id) + '"' + (d.status === "prop" && daysBetween(d.date || isoToday(), isoToday()) > 60 ? ' class="late"' : "") + '><td><input type="date" data-dk="date" value="' + esc(d.date || "") + '" aria-label="दिनांक"></td>' +
        '<td><select data-dk="wcId" aria-label="कार्य वृत्त">' + opts((p.wcs || []).map(w => [w.id, w.name]), d.wcId, "—") + '</select><input data-dk="comps" value="' + esc(d.comps || "") + '" placeholder="कक्ष" aria-label="कक्ष"></td>' +
        '<td><textarea data-dk="prescription" rows="2" aria-label="निर्धारण">' + esc(d.prescription || "") + '</textarea></td><td><textarea data-dk="deviation" rows="2" aria-label="विचलन">' + esc(d.deviation || "") + '</textarea><input data-dk="reason" value="' + esc(d.reason || "") + '" placeholder="कारण" aria-label="कारण"></td>' +
        '<td><select data-dk="auth" aria-label="स्वीकृति अधिकारी">' + opts(DEV_AUTH, d.auth) + '</select></td><td><select data-dk="status" class="cs cs-' + (d.status === "appr" ? "done" : d.status === "rej" ? "na" : "pend") + '" aria-label="स्थिति">' + opts(DEV_ST, d.status) + '</select><input data-dk="order" value="' + esc(d.order || "") + '" placeholder="आदेश क्र. / दिनांक" aria-label="आदेश"></td>' +
        '<td class="act"><button class="sm" data-dletter>पत्र</button><button class="ghost" data-ddel aria-label="हटाएँ">✕</button></td></tr>').join("") + '</tbody></table></div>'
      : '<div class="empty"><b>अभी कोई विचलन दर्ज नहीं</b>कार्य आयोजना के निर्धारण से हटकर किए गए या प्रस्तावित हर कार्य को कारण और स्वीकृति के साथ यहाँ दर्ज करें।</div>') + '</div>');
  $("#dv-add").onclick = () => { put({ id: uid(), kind: "wpdev", date: isoToday(), wcId: "", comps: "", prescription: "", deviation: "", reason: "", auth: "ccf", status: "prop", order: "", createdAt: Date.now() }); toast("नया विचलन जोड़ा: विवरण भरें"); };
  root().querySelectorAll("tr[data-did]").forEach(tr => { const did = tr.dataset.did;
    tr.querySelectorAll("[data-dk]").forEach(el => el.addEventListener("change", () => upd("wpdev", did, x => { x[el.dataset.dk] = el.value; }, "सहेजा गया")));
    tr.querySelector("[data-ddel]").onclick = () => { del(did); toast("प्रविष्टि हटाई गई"); };
    tr.querySelector("[data-dletter]").onclick = () => { const d = devs().find(x => x.id === did); if (!d) return;
      D.openLetter({ type: "पत्र", to: label(DEV_AUTH, d.auth) + ",\nबिलासपुर वृत्त, बिलासपुर (छ.ग.)", subj: (p.name || "कार्य आयोजना") + " के निर्धारण से विचलन की स्वीकृति बाबत्।",
        refs: p.approvalNo ? "कार्य आयोजना स्वीकृति पत्र क्रमांक " + p.approvalNo : "",
        body: "उपरोक्त विषयांतर्गत " + (wcName(p, d.wcId) || "कार्य वृत्त") + (d.comps ? ", कक्ष क्रमांक " + d.comps : "") + " में कार्य आयोजना का निर्धारण है: " + (d.prescription || "—") + "\n\nप्रस्तावित विचलन: " + (d.deviation || "—") + "\n\nकारण: " + (d.reason || "—") + "\n\nअतः उक्त विचलन की स्वीकृति प्रदान करने का कष्ट करें।", encl: "", cc: "" }); }; });
}

/* ------------------------------------------------------------------ revision of the next plan */
function renderRev(p) {
  const R = REV_STEPS.map(s => ({ ...s, ...((p.revision || []).find(r => r.step === s[0]) || {}) }));
  const doneN = R.filter(r => r.status === "done").length; const left = num(p.endYear) - fyOf() - 1;
  root().innerHTML = shell('<div class="panel"><div class="label">' + ico("refresh") + 'अगली कार्य आयोजना का पुनरीक्षण</div><p class="sub">वर्तमान कार्य आयोजना ' + fyLabel(num(p.endYear) - 1) + ' में समाप्त होगी' + (left >= 0 ? " (" + (left + 1) + " वर्ष शेष)" : " (समाप्त)") + '। ' + doneN + '/' + R.length + ' चरण पूर्ण।</p>' +
    '<div class="plan-prog"><div class="bar2"><i style="width:' + (doneN / R.length * 100) + '%"></i></div></div><ol class="revlist">' +
    R.map((r, i) => '<li class="rv rv-' + (r.status || "todo") + '" data-step="' + r[0] + '"><span class="dot">' + (r.status === "done" ? "✓" : i + 1) + '</span><div class="rv-body"><b>' + esc(r[1]) + '</b><div class="row"><label class="f" style="flex:0 1 160px">स्थिति<select data-rk="status">' + opts([["", "शुरू नहीं"], ["doing", "जारी"], ["done", "पूर्ण"]], r.status || "") + '</select></label>' +
      '<label class="f" style="flex:0 1 170px">दिनांक<input type="date" data-rk="date" value="' + esc(r.date || "") + '"></label><label class="f" style="flex:2 1 240px">टिप्पणी / पत्र क्र.<input data-rk="note" value="' + esc(r.note || "") + '"></label></div></div></li>').join("") + '</ol></div>');
  root().querySelectorAll("li[data-step]").forEach(li => { const st = li.dataset.step;
    li.querySelectorAll("[data-rk]").forEach(el => el.addEventListener("change", () => upd("wpplan", p.id, x => { x.revision = x.revision || []; let r = x.revision.find(y => y.step === st); if (!r) { r = { step: st }; x.revision.push(r); } r[el.dataset.rk] = el.value; if (el.dataset.rk === "status" && el.value === "done" && !r.date) r.date = isoToday(); }, "सहेजा गया"))); });
}

/* ------------------------------------------------------------------ map, reports */
function drawCompMap(elId, list, p, focusId, noteId) {
  const el = document.getElementById(elId); if (!el) return; const note = document.getElementById(noteId); const withGeo = list.filter(c => c.plot && c.plot.geo);
  const color = c => { const i = (p.wcs || []).findIndex(w => (c.wcs || [])[0] === w.id); return i >= 0 ? WC_COLORS[i % WC_COLORS.length] : "#868E96"; };
  if (typeof L === "undefined") { el.innerHTML = G.svgPreview(withGeo.map(c => ({ l: { geo: c.plot.geo, role: "other" } }))); return; }
  const m = L.map(el, { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }); maps.push(m);
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" });
  const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri" });
  (focusId ? sat : osm).addTo(m); L.control.layers({ "सड़क नक्शा": osm, "उपग्रह चित्र": sat }, null, { position: "topright" }).addTo(m); L.control.scale({ imperial: false }).addTo(m);
  const grp = L.featureGroup().addTo(m); const yearComps = new Set(coupes().filter(k => num(k.year) === fyOf()).flatMap(k => splitComps(k.comps)));
  withGeo.forEach(c => { const col = color(c), focus = c.id === focusId, inYear = yearComps.has(String(c.no));
    L.geoJSON(c.plot.geo, { style: { color: focus ? "#C92A2A" : col, weight: focus ? 3 : inYear ? 2.5 : 1.2, fillColor: col, fillOpacity: focus ? .35 : .2, dashArray: inYear ? "6 3" : null } })
      .bindTooltip("कक्ष " + esc(c.no), { permanent: withGeo.length <= 40, direction: "center", className: "cmp-label" })
      .bindPopup('<b>कक्ष ' + esc(c.no) + '</b><br>' + ha(c.plot.stats.areaHa) + ' हे.<br>' + esc((c.wcs || []).map(id => wcName(p, id)).join(", ")) + (focus ? "" : '<br><a href="#wp/k-' + esc(c.id) + '">कक्ष खोलें</a>')).addTo(grp); });
  const b = grp.getBounds(); if (b.isValid()) m.fitBounds(b.pad(0.1), { animate: false }); else m.setView([22.1, 83.4], 9, { animate: false });
  if (note) note.textContent = withGeo.length ? "रंग: कार्य वृत्त · बिंदीदार सीमा: इस वर्ष के कूप वाले कक्ष" : "अभी किसी कक्ष का नक्शा नहीं। कक्ष खोलकर “नक्शा” में KML जोड़ें।";
  setTimeout(() => { if (maps.includes(m) && el.isConnected) m.invalidateSize(false); }, 60);
}
function annualReport(p, y) {
  const K = coupes().filter(k => num(k.year) === y); const cell = 'style="border:1px solid #999;padding:4px 6px"', th = 'style="border:1px solid #999;padding:4px 6px;background:#eef5f0"';
  const byWc = (p.wcs || []).map(w => { const L = K.filter(k => k.wcId === w.id); return L.length ? [w.name, L.length, L.filter(k => k.stage === "done").length, ha(L.reduce((s, k) => s + num(k.area), 0)), ha(L.filter(k => k.stage === "done").reduce((s, k) => s + num(k.areaDone || k.area), 0)),
    Math.round(L.reduce((s, k) => s + num(k.timberPres), 0)), Math.round(L.reduce((s, k) => s + num(k.timberAct), 0)), Math.round(L.reduce((s, k) => s + num(k.bambooAct), 0)), D.rs(L.reduce((s, k) => s + num(k.revenue), 0))] : null; }).filter(Boolean);
  const html = '<p style="text-align:center;font-size:15pt"><b><u>' + esc(document.body.dataset.office || "") + '</u></b></p><p style="text-align:center;font-size:13pt"><b>' + esc(p.name || "कार्य आयोजना") + ' – वार्षिक कार्य प्रतिवेदन ' + fyLabel(y) + '</b></p>' +
    '<table style="border-collapse:collapse;width:100%;font-size:10.5pt"><tr>' + ["कार्य वृत्त", "कूप", "पूर्ण", "निर्धारित क्षेत्र (हे.)", "पूर्ण क्षेत्र (हे.)", "इमारती निर्धारित (घ.मी.)", "इमारती वास्तविक (घ.मी.)", "बाँस (NT)", "राजस्व"].map(x => '<th ' + th + '>' + x + '</th>').join("") + '</tr>' +
    byWc.map(r => '<tr>' + r.map(x => '<td ' + cell + '>' + esc(String(x)) + '</td>').join("") + '</tr>').join("") + '</table>' +
    '<p><b>कूप-वार विवरण</b></p><table style="border-collapse:collapse;width:100%;font-size:10pt"><tr>' + ["कूप", "कार्य वृत्त", "कक्ष", "क्षेत्र (हे.)", "उपचार", "स्थिति", "इमारती (घ.मी.)", "जलाऊ (घ.मी.)", "बाँस (NT)"].map(x => '<th ' + th + '>' + x + '</th>').join("") + '</tr>' +
    K.map(k => '<tr>' + [k.no, wcName(p, k.wcId), k.comps, ha(k.area), k.treatment, label(COUPE_ST, k.stage), k.timberAct, k.fuelAct, k.bambooAct].map(x => '<td ' + cell + '>' + esc(String(x || "")) + '</td>').join("") + '</tr>').join("") + '</table>' +
    (devs().filter(d => fyOf(d.date) === y).length ? '<p><b>इस वर्ष के विचलन:</b> ' + devs().filter(d => fyOf(d.date) === y).length + ' (विचलन पंजी देखें)</p>' : "");
  D.makeWord("कार्य आयोजना वार्षिक प्रतिवेदन " + fyLabel(y), '<div style="font-family:Arial;font-size:11pt">' + html + '</div>', $("#wp-msg"), "karya-ayojana-" + fyLabel(y));
}
function exportAll(p) {
  const q = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [["वर्ष", "कूप", "कार्य वृत्त", "श्रेणी", "कक्ष", "क्षेत्र (हे.)", "पूर्ण क्षेत्र", "उपचार", "स्थिति", "इमारती निर्धा.", "इमारती वास्त.", "जलाऊ", "बाँस निर्धा.", "बाँस वास्त.", "राजस्व"]];
  coupes().sort((a, b) => num(a.year) - num(b.year)).forEach(k => rows.push([fyLabel(num(k.year)), k.no, wcName(p, k.wcId), k.series, k.comps, k.area, k.areaDone, k.treatment, label(COUPE_ST, k.stage), k.timberPres, k.timberAct, k.fuelAct, k.bambooPres, k.bambooAct, k.revenue]));
  D.downloadFile("karya-ayojana-koop-" + isoToday() + ".csv", "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n"), "text/csv;charset=utf-8"); toast((rows.length - 1) + " कूप प्रविष्टियाँ डाउनलोड हुईं");
}

/* ------------------------------------------------------------------ routing + hooks */
const TAB_IDS = TABS.map(t => t[0]);
function render() {
  const el = root(); if (!el || current !== "wp") return; killMaps();
  const p = plan(); if (!p) { if (D.mode() === "loading") { el.innerHTML = '<div class="empty">लोड हो रहा है…</div>'; return; } setupPlan(); return; }
  if (curParam.startsWith("k-")) { const c = comps().find(x => x.id === curParam.slice(2)); if (c) { renderComp(p, c); return; } el.innerHTML = shell('<div class="empty"><b>यह कक्ष नहीं मिला</b><a href="#wp/comp">कक्ष रजिस्टर</a></div>'); return; }
  ({ summary: renderSummary, wc: renderWC, comp: renderComps, coupe: renderCoupes, dev: renderDevs, rev: renderRev })[view.tab](p);
}
D.HOOKS.route.push((v, param) => {
  const prev = curParam; current = v; curParam = v === "wp" ? (param || "") : "";
  if (v === "wp" && TAB_IDS.includes(curParam)) { view.tab = curParam; curParam = ""; }
  if (v === "wp" && curParam.startsWith("k-") && prev !== curParam) view.ctab = "detail";
  if (v === "wp") render(); else killMaps();
});
D.HOOKS.render.push(() => {
  const el = root(); if (el && el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.id !== "cp-q") { pendingRender = true; return; }
  render();
  const p = plan(); const n = document.getElementById("n-wp"); if (n) n.textContent = p ? String(devs().filter(d => d.status === "prop" && daysBetween(d.date || isoToday(), isoToday()) > 60).length || "") : "";
});
document.addEventListener("focusout", e => { const el = root(); if (pendingRender && el && el.contains(e.target)) setTimeout(() => { if (!el.contains(document.activeElement) || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { pendingRender = false; render(); } }, 120); });
D.HOOKS.attn.push(() => { const p = plan(); if (!p) return []; const out = []; const left = num(p.endYear) - fyOf() - 1;
  if (left <= 2 && !(p.revision || []).some(r => r.status)) out.push(["कार्य आयोजना के " + Math.max(0, left + 1) + " वर्ष शेष, पुनरीक्षण (PWPR) शुरू नहीं हुआ", "wp/rev"]);
  devs().filter(d => d.status === "prop" && daysBetween(d.date || isoToday(), isoToday()) > 60).forEach(d => out.push(["कार्य आयोजना विचलन " + daysBetween(d.date, isoToday()) + " दिन से स्वीकृति हेतु लंबित", "wp/dev"]));
  return out; });
D.HOOKS.dated.push(() => { const p = plan(); if (!p) return []; return (p.revision || []).filter(r => r.status === "doing" && r.date).map(r => ({ d: r.date, label: "कार्य आयोजना पुनरीक्षण: " + label(REV_STEPS, r.step), where: "wp/rev", tag: "Working Plan" })); });
D.route();
})();

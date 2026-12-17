/* PARIVESH-style proposal page for one FCA case (the "Parivesh विवरण" tab).
   Upload the proposal's documents (CAF / Form-A, KML, DGPS, CA, FRA, approvals…); the server reads them and the
   details found (proposal and Single Window numbers, category, areas, user agency, location, CA, trees, cost…) are
   shown like the portal, with the document each value came from, a document checklist and automatic checks.
   Stored on the case as p.pv = { fields: {key: {v, src, alt}}, kv: [[label, value, file]], at }. */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { $, esc, fmt, isoToday, uid, toast, api, ico } = D;
const G = () => window.FCA;

/* Exactly the "Proposal Details" box of a PARIVESH 2.0 FC proposal, in the same order and words. */
const PD = [["propNo", "Proposal No.", "id"], ["nsws", "Applied through NSWS", "id"], ["swNo", "Single Window No.", "id"], ["cafNo", "CAF No.", "id"],
  ["propName", "Project Name"], ["state", "State"], ["areaApplied", "Area (in ha)", "plain"], ["division", "Division(s)"], ["submitDate", "Proposal Submission Date", "date"],
  ["recvState", "Application received at State", "date"], ["recvIRO", "Application received at IRO", "date"], ["recvMoef", "Application received at MoEF&CC", "date"],
  ["agency", "Proponent Name"], ["scenario", "Scenario"], ["demandPayment", "Demand/Payment", "status"], ["addlDemand", "Additional Demand/Payment", "status"],
  ["inPrinciple", "In-Principle Approval", "approval"], ["finalApproval", "Final Approval", "approval"]];
const SECTIONS = [
  ["अन्य प्रस्ताव विवरण", "note", [["category", "श्रेणी (Category)"], ["shape", "परियोजना का आकार (Shape)"], ["status", "स्थिति (Status)"],
    ["moefNo", "MoEFCC / IRO फ़ाइल क्र."], ["projectCost", "परियोजना लागत (₹)", "money"], ["employment", "रोज़गार (व्यक्ति)"]]],
  ["उपयोगकर्ता अभिकरण (User Agency)", "users", [["agencyType", "अभिकरण का प्रकार"], ["agencyAddress", "पता"],
    ["applicant", "आवेदक / नोडल अधिकारी"], ["designation", "पद"], ["mobile", "मोबाइल"], ["email", "ईमेल"]]],
  ["स्थान (Location)", "pin", [["district", "जिला"], ["range", "परिक्षेत्र"], ["tehsil", "तहसील"],
    ["villages", "ग्राम"], ["compartments", "कक्ष क्र."], ["protectedArea", "संरक्षित क्षेत्र / ESZ"]]],
  ["भूमि का विवरण (Land Details)", "tree", [["areaApplied", "कुल आवेदित क्षेत्र (हे.)", "area"], ["areaForest", "वन भूमि (हे.)", "area"], ["areaNonForest", "गैर-वन भूमि (हे.)", "area"],
    ["areaTotal", "परियोजना का कुल क्षेत्र (हे.)", "area"], ["legalStatus", "वन भूमि की वैधानिक स्थिति"], ["trees", "काटे जाने वाले वृक्ष"]]],
  ["क्षतिपूर्ति वनीकरण व स्वीकृति (CA & Approval)", "sprout", [["caArea", "CA भूमि (हे.)", "area"], ["caType", "CA का प्रकार"], ["npv", "NPV (₹)", "money"],
    ["s1Date", "Stage-I दिनांक", "date"], ["s2Date", "Stage-II दिनांक", "date"]]]];
const ALLF = PD.concat(SECTIONS.flatMap(s => s[2]));
const LABEL = Object.fromEntries(ALLF.map(f => [f[0], f[1]]));
const TYPE = Object.fromEntries(ALLF.map(f => [f[0], f[2] || ""]));
/* PARIVESH field → the case's own field (so lists, letters and reports use it too) */
const MAP = { propNo: "propNo", swNo: "swNo", moefNo: "moefNo", propName: "name", agency: "agency", areaForest: "areaForest", areaNonForest: "areaNonForest",
  district: "district", range: "range", villages: "villages", compartments: "compartments", trees: "treesCount", submitDate: "recvDate", s1Date: "s1Date", s2Date: "s2Date" };
const DCATS = [["caf", "प्रस्ताव (CAF / Form-A / Part-I)"], ["kml", "KML / नक्शा फ़ाइल"], ["dgps", "DGPS / सर्वे नक्शा"], ["ca", "क्षतिपूर्ति वनीकरण (CA)"],
  ["fra", "FRA प्रमाण-पत्र / ग्राम सभा"], ["tree", "वृक्ष गणना"], ["cba", "लागत-लाभ विश्लेषण"], ["justif", "औचित्य / विकल्प"], ["undert", "शपथ पत्र / Undertaking"],
  ["site", "स्थल निरीक्षण / Part-II, III"], ["noc", "अनापत्ति / NOC"], ["approval", "स्वीकृति पत्र (Stage-I / II)"], ["eds", "EDS / कमियाँ / स्पष्टीकरण"],
  ["wildlife", "वन्यप्राणी संरक्षण योजना"], ["rr", "पुनर्वास (R&R)"], ["photo", "फ़ोटो"], ["other", "अन्य दस्तावेज़"]];
const DCAT = Object.fromEntries(DCATS);
const CHECKLIST = ["caf", "kml", "dgps", "ca", "fra", "tree", "cba", "justif", "undert", "site"];
const NAME_CATS = [["caf", /\b(caf|form[\s_-]?a|part[\s_-]?(i|1)\b|proposal|application)/], ["dgps", /dgps|topo\s?sheet|survey of india|geo.?referenced|\bmap\b|नक्शा/],
  ["ca", /compensatory|\bca\b|ca[\s_-]land|क्षतिपूर्ति/], ["fra", /\bfra\b|forest rights?|gram ?sabha|ग्राम सभा|वन अधिकार/], ["tree", /tree|enumeration|वृक्ष/],
  ["cba", /cost[\s_-]?benefit|\bcba\b/], ["justif", /justification|alternative|औचित्य/], ["undert", /undertaking|affidavit|शपथ/], ["noc", /\bnoc\b|no objection|अनापत्ति/],
  ["site", /site inspection|inspection report|part[\s_-]?(ii|2|iii|3)\b|स्थल निरीक्षण/], ["approval", /stage[\s_-]?(i|ii|1|2)\b|in[\s_-]?principle|approval|स्वीकृति/],
  ["eds", /\beds\b|essential details|shortcoming|clarification|deficiency/], ["wildlife", /wildlife|conservation plan|वन्यप्राणी/], ["rr", /r&r|rehabilitation|पुनर्वास/]];
function docCat(d) {
  if (d.dcat && DCAT[d.dcat]) return d.dcat;
  const n = String(d.name || "").toLowerCase();
  if (/\.(kml|kmz|geojson)$/.test(n)) return "kml"; if (/\.(jpe?g|png|webp|gif|heic)$/.test(n)) return "photo";
  const hit = NAME_CATS.find(([, rx]) => rx.test(n.replace(/[_]+/g, " "))); return hit ? hit[0] : "other";
}
const CAT_RX = [["mining", /\bmin(e|es|ing)\b|coal|bauxite|limestone|\bore\b|खनन|खदान/], ["road", /road|highway|सड़क|मार्ग/], ["rail", /rail|रेल/], ["irrigation", /irrigat|dam|canal|reservoir|सिंचाई|बाँध|बांध|नहर/],
  ["power", /transmission|power line|\bkv\b|sub.?station|पारेषण|विद्युत/], ["pipeline", /pipe/], ["water", /drinking water|water supply|पेयजल/], ["ofc", /optical|\bofc\b/],
  ["industry", /industr|plant|उद्योग/], ["defence", /defen[cs]e|रक्षा/]];
const LAND_RX = [["rf", /reserved|आरक्षित/], ["pf", /protected forest|संरक्षित वन/], ["orange", /orange|unclass|अवर्गीकृत|नारंगी/], ["revenue", /revenue|jhad|झाड़|राजस्व/]];

const num = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : 0; };
const ha = v => num(v).toLocaleString("en-IN", { maximumFractionDigits: 4 });
const rupees = v => "₹ " + num(v).toLocaleString("en-IN");
const short = v => { const n = num(v); return n >= 1e7 ? "₹ " + (n / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 2 }) + " करोड़" : n >= 1e5 ? "₹ " + (n / 1e5).toLocaleString("en-IN", { maximumFractionDigits: 2 }) + " लाख" : rupees(n); };
const state = { edit: false, busy: false, review: null, q: "" };

function fieldOf(p, k) {
  const f = p.pv && p.pv.fields && p.pv.fields[k];
  if (f && f.v !== "" && f.v != null) return f;
  if (MAP[k] && p[MAP[k]]) return { v: p[MAP[k]], src: "प्रकरण विवरण", alt: [] };
  if (k === "category" && p.cat && p.cat !== "other") { const c = (G().CATS || []).find(x => x[0] === p.cat); return c ? { v: c[1], src: "प्रकरण विवरण", alt: [] } : null; }
  return null;
}
const val = (p, k) => { const f = fieldOf(p, k); return f ? String(f.v) : ""; };
function show(k, v) {
  if (!v) return '<span class="pv-miss">—</span>';
  const t = TYPE[k];
  if (t === "area") return esc(ha(v)) + ' <span class="meta">हे.</span>';
  if (t === "money") return esc(rupees(v));
  if (t === "date") return /^\d{4}-\d\d-\d\d$/.test(v) ? esc(fmt(v)) : esc(v);
  if (t === "status" || t === "approval") { const [st, d] = String(v).split("|");
    const cls = /granted|completed|approved/i.test(st) ? "ok" : /reject|return|withdraw|closed/i.test(st) ? "high" : /pending|progress|process/i.test(st) ? "mid" : "";
    return (st ? '<span class="pd-badge ' + cls + '">' + esc(st) + '</span>' : "") + (d ? " " + esc(fmt(d)) : ""); }
  return esc(v);
}
/* Write one value onto the case (both p.pv and the mapped case field). */
function setField(p, k, v, src) {
  p.pv = p.pv || { fields: {}, kv: [] }; p.pv.fields = p.pv.fields || {};
  const old = p.pv.fields[k];
  p.pv.fields[k] = { v, src: src || "हाथ से", alt: (old && old.alt) || [] };
  if (MAP[k]) p[MAP[k]] = v;
  if (k === "areaApplied" && !p.areaForest) p.areaForest = v;  // PARIVESH "Area (in ha)" is the forest area applied for
  if (k === "inPrinciple" || k === "finalApproval") { const [st, d] = String(v).split("|"); const dk = k === "inPrinciple" ? "s1Date" : "s2Date";
    if (d && /granted|approved/i.test(st || "") && !p[dk]) p[dk] = d; }
  if (k === "propName" && !(p.pv.fields.category && p.pv.fields.category.v)) { const c = CAT_RX.find(([, rx]) => rx.test(String(v).toLowerCase())); if (c) p.cat = c[0]; }
  if (k === "category") { const c = CAT_RX.find(([, rx]) => rx.test(String(v).toLowerCase())); if (c) p.cat = c[0]; }
  if (k === "legalStatus") { const l = LAND_RX.find(([, rx]) => rx.test(String(v).toLowerCase())); if (l) p.landType = l[0]; }
}

/* ------------------------------------------------------------------ checks (monitoring) */
function checks(p) {
  const out = [], A = num(val(p, "areaForest") || val(p, "areaApplied")), NF = num(val(p, "areaNonForest")), AP = num(val(p, "areaApplied")), CA = num(val(p, "caArea"));
  const kml = (p.layers || []).filter(l => l.role === "proposal").reduce((s, l) => s + num(l.stats && l.stats.areaHa), 0);
  const kmlCA = (p.layers || []).filter(l => l.role === "ca").reduce((s, l) => s + num(l.stats && l.stats.areaHa), 0);
  ["propNo", "swNo", "cafNo", "propName", "agency"].forEach(k => { if (!val(p, k)) out.push(["warn", LABEL[k] + " नहीं मिला। दस्तावेज़ अपलोड करें या ✎ से भरें।"]); });
  if (A && kml) { const d = Math.abs(kml - A) / A * 100; out.push(d > 5 ? ["bad", "KML का क्षेत्रफल " + ha(kml) + " हे. है, जबकि दर्ज वन भूमि " + ha(A) + " हे. (" + d.toFixed(1) + "% अंतर)।"] : ["ok", "KML क्षेत्रफल (" + ha(kml) + " हे.) दर्ज वन भूमि से मेल खाता है।"]); }
  else if (A && !kml) out.push(["warn", "प्रस्तावित वन भूमि की KML नहीं जुड़ी है, नक्शे से जाँच नहीं हो सकती।"]);
  if (AP && A && Math.abs(AP - (A + NF)) > 0.01) out.push(["warn", "आवेदित क्षेत्र " + ha(AP) + " हे. ≠ वन भूमि + गैर-वन भूमि (" + ha(A + NF) + " हे.)।"]);
  if (A && CA) { const deg = /degrad|बिगड़े|अवनत/i.test(val(p, "caType")); const need = deg ? 2 * A : A;
    out.push(CA + 1e-6 < need ? ["bad", "CA भूमि " + ha(CA) + " हे. है; " + (deg ? "बिगड़े वन पर CA में वन भूमि का दोगुना" : "गैर-वन भूमि पर CA में वन भूमि के बराबर") + " (" + ha(need) + " हे.) सामान्यतः चाहिए।"] : ["ok", "CA भूमि (" + ha(CA) + " हे.) पर्याप्त है।"]); }
  if (CA && kmlCA && Math.abs(kmlCA - CA) / CA > 0.05) out.push(["warn", "CA भूमि की KML " + ha(kmlCA) + " हे. है, दर्ज CA भूमि " + ha(CA) + " हे.।"]);
  const fields = (p.pv && p.pv.fields) || {};
  Object.entries(fields).forEach(([k, f]) => { if (f.alt && f.alt.length && LABEL[k]) out.push(["warn", LABEL[k] + ": दस्तावेज़ों में अलग-अलग मान मिले: " + [f.v, ...f.alt].join(" / ") + "। सही मान जाँचें।"]); });
  const have = new Set((p.docs || []).map(docCat).concat((p.layers || []).length ? ["kml"] : []));
  const miss = CHECKLIST.filter(c => !have.has(c));
  if (miss.length) out.push(["warn", "ये दस्तावेज़ नहीं मिले: " + miss.map(c => DCAT[c]).join(", ") + "।"]);
  if (/yes|हाँ|within|inside/i.test(val(p, "protectedArea"))) out.push(["bad", "प्रस्ताव संरक्षित क्षेत्र / ESZ से जुड़ा है: वन्यप्राणी बोर्ड की अनुमति ज़रूरी।"]);
  return { list: out, have, miss, kml, A };
}

/* ------------------------------------------------------------------ render */
function tab(p, box, upd) {
  const C = checks(p), docs = p.docs || [], pv = p.pv || {}, cl = CHECKLIST.length - C.miss.length;
  const stg = (G().STAGES || []).find(s => s[0] === p.stage);
  let h = '<div class="panel pv-upload"><div class="regtools" style="flex-wrap:wrap;gap:8px"><div style="flex:1 1 280px"><div class="label">' + ico("folder") + 'Parivesh के दस्तावेज़ अपलोड करें</div>' +
    '<p class="meta">CAF / Form-A, KML, DGPS नक्शा, CA, FRA प्रमाण-पत्र, स्वीकृति पत्र… एक साथ कई फ़ाइलें चुनें या यहाँ खींचकर छोड़ें। ऐप सब पढ़कर नीचे की जानकारी भर देगा।</p></div>' +
    '<label class="btn primary" for="pv-file">' + ico("plus") + 'फ़ाइलें चुनें</label><input type="file" id="pv-file" hidden multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.kml,.kmz,.geojson,image/*">' +
    (D.srv().ai && docs.some(d => docCat(d) === "caf" || /\.pdf$/i.test(d.name)) ? '<button id="pv-ai"' + (state.busy ? " disabled" : "") + '>' + ico("spark") + 'AI से प्रस्ताव पढ़ें</button>' : "") +
    (docs.length ? '<button class="ghost" id="pv-reread"' + (state.busy ? " disabled" : "") + ' title="जुड़े हुए सब दस्तावेज़ फिर से पढ़ें">' + ico("refresh") + 'दोबारा पढ़ें</button>' : "") +
    '</div><p class="status" id="pv-msg" hidden></p></div>';
  if (state.review && state.review.id === p.id) h += reviewHTML(p);
  h += '<div class="panel pd-card"><div class="pd-title"><span>Proposal Details</span><span class="meta">' + esc(stg ? "चरण: " + stg[1] : "") + (pv.at ? ' · दस्तावेज़ों से पढ़ा: ' + esc(fmt(pv.at)) : "") + '</span></div><dl class="pd">' +
    PD.map(([k, lab, t]) => { const f = fieldOf(p, k), v = f ? String(f.v) : "";
      return '<dt>' + esc(lab) + ':</dt><dd class="' + (t === "id" ? "pd-id" : "") + '">' + (state.edit ? '<input data-pv="' + k + '"' + (t === "date" ? ' placeholder="YYYY-MM-DD या N/A"' : t === "approval" ? ' placeholder="Granted|2024-03-12"' : "") + ' value="' + esc(v) + '">'
        : (v ? show(k, v) : '<span class="pv-miss">—</span>') + (f && f.src && !state.edit ? '<span class="pd-src" title="स्रोत: ' + esc(f.src) + '" tabindex="0">📄</span>' : "")) + '</dd>'; }).join("") + '</dl>' +
    '<p class="meta pd-foot">📄 पर mouse ले जाएँ / tap करें: वो दस्तावेज़ जिससे मान लिया गया। खाली खाने ✎ “जानकारी बदलें” से भरें।</p></div>';
  const AF = val(p, "areaForest") || val(p, "areaApplied");
  const tiles = [["tree", "वन भूमि (Area)", AF ? ha(AF) + " हे." : "—", C.kml ? "KML: " + ha(C.kml) + " हे." : "KML नहीं"],
    ["grid", "कुल आवेदित क्षेत्र", val(p, "areaApplied") ? ha(val(p, "areaApplied")) + " हे." : "—", "गैर-वन: " + (val(p, "areaNonForest") ? ha(val(p, "areaNonForest")) + " हे." : "—")],
    ["sprout", "CA भूमि", val(p, "caArea") ? ha(val(p, "caArea")) + " हे." : "—", val(p, "caType") || "CA का प्रकार —"],
    ["audit", "काटे जाने वाले वृक्ष", val(p, "trees") ? num(val(p, "trees")).toLocaleString("en-IN") : "—", val(p, "legalStatus") || "वैधानिक स्थिति —"],
    ["folder", "दस्तावेज़ चेकलिस्ट", cl + " / " + CHECKLIST.length, docs.length + " फ़ाइलें, " + (p.layers || []).length + " नक्शे"],
    ["rupee", "परियोजना लागत", val(p, "projectCost") ? short(val(p, "projectCost")) : "—", val(p, "npv") ? "NPV " + short(val(p, "npv")) : "NPV —"]];
  h += '<div class="pv-tiles">' + tiles.map(t => '<div class="stat"><span class="chip">' + ico(t[0]) + '</span><b>' + esc(t[2]) + '</b><span class="meta">' + esc(t[1]) + '<br>' + esc(t[3]) + '</span></div>').join("") + '</div>';
  h += '<div class="panel pv-checks"><div class="label">' + ico("alert") + 'अपने-आप जाँच</div><ul>' + C.list.map(([t, m]) => '<li class="' + t + '">' + (t === "ok" ? "✓" : t === "bad" ? "✕" : "!") + ' ' + esc(m) + '</li>').join("") + '</ul></div>';
  h += '<div class="pv-grid">' + SECTIONS.map(([title, icon, F]) => '<div class="panel pv-sec"><div class="label">' + ico(icon) + esc(title) + '</div><dl>' + F.map(([k, lab]) => {
    const f = fieldOf(p, k);
    return '<div><dt>' + esc(lab) + '</dt><dd>' + (state.edit ? '<input data-pv="' + k + '"' + (TYPE[k] === "date" ? ' type="date"' : TYPE[k] ? ' type="number" step="any"' : "") + ' value="' + esc(f ? f.v : "") + '">'
      : show(k, f && f.v) + (f && f.src ? '<span class="pv-src" title="स्रोत">📄 ' + esc(f.src) + '</span>' : "")) + '</dd></div>';
  }).join("") + '</dl></div>').join("") + '</div>';
  h += '<div class="row" style="justify-content:flex-end;margin:-4px 0 12px"><button id="pv-edit">' + (state.edit ? ico("check") + "बदलाव पूरे" : "✎ जानकारी बदलें") + '</button></div>';
  // documents by category
  const byCat = {}; docs.forEach(d => (byCat[docCat(d)] = byCat[docCat(d)] || []).push(d));
  (p.layers || []).forEach(l => (byCat.kml = byCat.kml || []).push({ name: l.fileName || l.name, url: l.fileUrl, layer: true }));
  h += '<div class="panel"><div class="label">' + ico("folder") + 'दस्तावेज़ (श्रेणी-वार) · चेकलिस्ट ' + cl + ' / ' + CHECKLIST.length + '</div><div class="pv-docs">' +
    DCATS.filter(([k]) => CHECKLIST.includes(k) || byCat[k]).map(([k, lab]) => { const L = byCat[k] || [];
      return '<div class="pv-dc ' + (L.length ? "has" : CHECKLIST.includes(k) ? "miss" : "") + '"><div class="pv-dch">' + (L.length ? "✓" : CHECKLIST.includes(k) ? "✕" : "") + ' ' + esc(lab) + ' <span class="meta">' + (L.length || "") + '</span></div>' +
        (L.length ? '<ul>' + L.map(d => '<li>' + (d.url ? '<a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.name) + '</a>' : esc(d.name)) + '</li>').join("") + '</ul>' : '<p class="meta">नहीं मिला</p>') + '</div>'; }).join("") + '</div></div>';
  const KV = (pv.kv || []).filter(r => !state.q || r.join(" ").toLowerCase().includes(state.q.toLowerCase()));
  if ((pv.kv || []).length) h += '<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("book") + 'दस्तावेज़ों में मिली सभी जानकारी (' + pv.kv.length + ')</div><input id="pv-q" placeholder="खोजें…" value="' + esc(state.q) + '" style="max-width:220px"></div>' +
    '<div class="tablewrap"><table class="reg"><thead><tr><th>विवरण</th><th>मान</th><th>दस्तावेज़</th></tr></thead><tbody>' + KV.slice(0, 400).map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="meta">' + esc(r[2]) + '</td></tr>').join("") + '</tbody></table></div></div>';
  box.innerHTML = h;
  bind(p, box, upd);
}

function reviewHTML(p) {
  const R = state.review;
  return '<div class="panel pv-review"><div class="label">' + ico("check") + 'दस्तावेज़ों से मिली जानकारी: जाँचें और लागू करें</div>' +
    '<p class="meta">' + R.newDocs + ' नए दस्तावेज़' + (R.layers ? ', ' + R.layers + ' नक्शे' : "") + (R.skipped ? ', ' + R.skipped + ' पहले से जुड़े' : "") + (R.scanned ? ' · ' + R.scanned + ' स्कैन PDF (टेक्स्ट नहीं' + (D.srv().ai ? ', “AI से प्रस्ताव पढ़ें” आज़माएँ' : "") + ')' : "") + '</p>' +
    (R.rows.length ? '<div class="tablewrap"><table class="reg"><thead><tr><th></th><th>जानकारी</th><th>अभी</th><th>दस्तावेज़ में मिला</th><th>स्रोत</th></tr></thead><tbody>' +
      R.rows.map((r, i) => { const st = r.k === "_stage", o = st ? stageName(r.old) : r.old, v = st ? stageName(r.v) : r.v;
        return '<tr><td><input type="checkbox" data-rv="' + i + '"' + (r.on ? " checked" : "") + '></td><td>' + esc(st ? "चरण" : LABEL[r.k] || r.k) + '</td><td>' + (o ? (st ? esc(o) : show(r.k, o)) : '<span class="pv-miss">—</span>') + '</td><td><b>' + (st ? esc(v) : show(r.k, v)) + '</b>' +
        (r.old && r.old !== r.v ? ' <span class="pill mid">अलग</span>' : "") + '</td><td class="meta">' + esc(r.src) + '</td></tr>'; }).join("") + '</tbody></table></div>'
      : '<p class="meta">दस्तावेज़ों में कोई नई जानकारी नहीं मिली।' + (R.scanned ? " स्कैन PDF से जानकारी पढ़ने के लिए AI चाहिए, या ✎ से भरें।" : "") + '</p>') +
    '<div class="row" style="justify-content:flex-end;gap:8px"><button class="ghost" id="pv-cancel">रद्द करें</button><button class="primary" id="pv-apply">' + ico("check") + 'लागू करें</button></div></div>';
}

/* ------------------------------------------------------------------ upload → read → review → apply */
/* A value counts as "already decided" only when it came from documents or was typed on this page. */
const fromDocs = (p, k) => !!(p.pv && p.pv.fields && p.pv.fields[k] && p.pv.fields[k].v);
const stageName = v => { const s = (G().STAGES || []).find(x => x[0] === v); return s ? s[1] : v; };
function say(t) { const m = $("#pv-msg"); if (m) D.say(m, t); }
function known(p) { const s = new Set(); (p.docs || []).concat(p.layers || []).forEach(d => d.srcHash && s.add(d.srcHash)); return s; }
async function readAndReview(p, uploaded, newFiles, upd) {
  // uploaded: [{id, name, url, file?}] already in /api/upload; newFiles marks which ones are new to the case
  say("दस्तावेज़ पढ़े जा रहे हैं…");
  const r = await api("/api/pv/extract", { method: "POST", json: { ids: uploaded.map(u => u.id) } });
  const have = known(p), byId = Object.fromEntries(r.files.map(f => [f.id, f]));
  const add = [], layers = []; let skipped = 0;
  for (const u of uploaded.filter(u => newFiles)) {
    const f = byId[u.id] || {}; if (f.hash && have.has(f.hash)) { skipped++; continue; }
    if (/\.(kml|kmz|geojson)$/i.test(u.name) && u.file) {
      try { const g = G(), feats = await g.readGeoFile(u.file), stats = g.analyse(feats);
        layers.push({ id: uid(), name: u.name.replace(/\.(kml|kmz|geojson|json)$/i, ""), fileName: u.name, fileUrl: u.url, fileId: u.id, role: /(^|[^a-z])ca([^a-z]|$)|compensat|क्षतिपूर्ति/i.test(u.name) ? "ca" : "proposal", date: isoToday(), stats, geo: g.toGeo(feats, 1500), srcHash: f.hash });
      } catch (e) { add.push({ id: uid(), name: u.name, url: u.url, date: isoToday(), srcHash: f.hash, dcat: "kml" }); }
    } else add.push({ id: uid(), name: u.name, url: u.url, date: isoToday(), srcHash: f.hash, dcat: r.dcats[u.name] || "other" });
  }
  const rows = Object.entries(r.fields).map(([k, f]) => ({ k, v: String(f.v), src: f.src, alt: f.alt || [], old: val(p, k), on: false }))
    .filter(x => LABEL[x.k] && x.v && x.v !== x.old).map(x => ({ ...x, on: !x.old || !fromDocs(p, x.k) }));
  if (r.stage && r.stage !== "draft" && r.stage !== p.stage) rows.push({ k: "_stage", v: r.stage, src: r.stageWhy, old: p.stage, on: p.stage === "draft", alt: [] });
  state.review = { id: p.id, rows, add, layersArr: layers, dcats: r.dcats, newDocs: add.length, layers: layers.length, skipped, scanned: r.files.filter(f => f.scanned).length, kv: r.kv };
  say(""); const m = $("#pv-msg"); if (m) m.hidden = true;
}
function applyReview(p, upd) {
  const R = state.review; if (!R) return;
  upd(p.id, c => {
    R.rows.filter(x => x.on).forEach(x => { if (x.k === "_stage") { c.stage = x.v; (c.timeline = c.timeline || []).push({ id: uid(), date: isoToday(), stage: x.v, note: "चरण दस्तावेज़ों से: " + x.src }); } else setField(c, x.k, x.v, x.src); });
    // keep alternative values the documents disagree on, for the checks
    R.rows.forEach(x => { if (x.alt && x.alt.length && c.pv && c.pv.fields && c.pv.fields[x.k]) c.pv.fields[x.k].alt = x.alt; });
    c.pv = c.pv || { fields: {}, kv: [] };
    const seen = new Set((c.pv.kv || []).map(r => (r[0] + "|" + r[1]).toLowerCase()));
    c.pv.kv = (c.pv.kv || []).concat((R.kv || []).filter(r => !seen.has((r[0] + "|" + r[1]).toLowerCase()))).slice(0, 600);
    c.pv.at = isoToday();
    if (R.dcats) (c.docs || []).forEach(d => { if (!d.dcat && R.dcats[d.name]) d.dcat = R.dcats[d.name]; });
    (c.docs = c.docs || []).push(...R.add); (c.layers = c.layers || []).push(...R.layersArr);
    if (R.add.length || R.layersArr.length) (c.timeline = c.timeline || []).push({ id: uid(), date: isoToday(), stage: c.stage, note: "Parivesh दस्तावेज़ अपलोड: " + R.add.length + " दस्तावेज़" + (R.layersArr.length ? ", " + R.layersArr.length + " नक्शे" : "") });
  }, "जानकारी लागू हुई: " + R.rows.filter(x => x.on).length + " खाने, " + (R.add.length + R.layersArr.length) + " फ़ाइलें");
  state.review = null;
}
async function uploadFiles(p, files, upd, rerender) {
  if (!files.length) return; state.busy = true; const ups = [];
  for (const [i, f] of files.entries()) {
    say("अपलोड: " + (i + 1) + " / " + files.length + " · " + f.name);
    try { const fd = new FormData(); fd.append("file", f); const r = await api("/api/upload", { method: "POST", body: fd }); ups.push({ id: r.id, name: f.name, url: r.url, file: f }); }
    catch (e) { say("“" + f.name + "”: " + (e.message || "अपलोड नहीं हुआ")); }
  }
  try { if (ups.length) await readAndReview(p, ups, true, upd); } catch (e) { say(e.message || "दस्तावेज़ पढ़े नहीं जा सके"); }
  state.busy = false; rerender();
}
const fileId = d => { const m = String(d.url || "").match(/\/files\/([0-9a-f]{32})/); return m ? m[1] : ""; };

function bind(p, box, upd) {
  const rerender = () => { const c = G().projects().find(x => x.id === p.id); if (c) tab(c, box, upd); };
  const inp = $("#pv-file"); inp.onchange = e => { const fs = Array.from(e.target.files); e.target.value = ""; uploadFiles(p, fs, upd, rerender); };
  const up = box.querySelector(".pv-upload");
  up.addEventListener("dragover", e => { e.preventDefault(); up.classList.add("drag"); });
  up.addEventListener("dragleave", () => up.classList.remove("drag"));
  up.addEventListener("drop", e => { e.preventDefault(); up.classList.remove("drag"); uploadFiles(p, Array.from(e.dataTransfer.files || []), upd, rerender); });
  const rr = $("#pv-reread"); if (rr) rr.onclick = async () => {
    const ups = (p.docs || []).map(d => ({ id: fileId(d), name: d.name, url: d.url })).filter(u => u.id);
    if (!ups.length) { say("जुड़े दस्तावेज़ों में पढ़ने लायक फ़ाइल नहीं मिली।"); return; }
    state.busy = true; try { await readAndReview(p, ups, false, upd); } catch (e) { say(e.message || "नहीं पढ़ पाए"); } state.busy = false; rerender(); };
  const aiB = $("#pv-ai"); if (aiB) aiB.onclick = async () => {
    const docs = (p.docs || []).filter(d => fileId(d)); const main = docs.find(d => docCat(d) === "caf") || docs.find(d => /\.pdf$/i.test(d.name));
    if (!main) return; state.busy = true; say("AI “" + main.name + "” पढ़ रहा है… (एक मिनट तक लग सकता है)");
    try { const r = await api("/api/pv/ai", { method: "POST", json: { id: fileId(main) } });
      const rows = Object.entries(r.fields).map(([k, f]) => ({ k, v: String(f.v), src: f.src, alt: [], old: val(p, k) })).filter(x => LABEL[x.k] && x.v !== x.old).map(x => ({ ...x, on: !x.old }));
      state.review = { id: p.id, rows, add: [], layersArr: [], newDocs: 0, layers: 0, skipped: 0, scanned: 0, kv: [] };
    } catch (e) { say(e.message || "AI नहीं पढ़ पाया"); }
    state.busy = false; rerender(); };
  if (state.review) {
    box.querySelectorAll("[data-rv]").forEach(c => c.onchange = () => { state.review.rows[+c.dataset.rv].on = c.checked; });
    const ap = $("#pv-apply"); if (ap) ap.onclick = () => { applyReview(p, upd); };
    const cn = $("#pv-cancel"); if (cn) cn.onclick = () => { state.review = null; rerender(); };
  }
  $("#pv-edit").onclick = () => { state.edit = !state.edit; rerender(); };
  box.querySelectorAll("[data-pv]").forEach(el => el.addEventListener("change", () => { const k = el.dataset.pv, v = el.value.trim(); upd(p.id, c => setField(c, k, v, "हाथ से"), "सहेजा गया"); }));
  const q = $("#pv-q"); if (q) q.oninput = () => { state.q = q.value; const pos = q.selectionStart; rerender(); const n = $("#pv-q"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
}

/* Used by the folder import: merge what the server read from a case folder into a case. */
function merge(c, pv, files) {
  if (!pv) return;
  Object.entries(pv.fields || {}).forEach(([k, f]) => { if (!LABEL[k] || !f.v) return; const cur = c.pv && c.pv.fields && c.pv.fields[k];
    if (!cur || !cur.v) { setField(c, k, String(f.v), f.src); c.pv.fields[k].alt = f.alt || []; } });
  c.pv = c.pv || { fields: {}, kv: [] };
  const seen = new Set((c.pv.kv || []).map(r => (r[0] + "|" + r[1]).toLowerCase()));
  c.pv.kv = (c.pv.kv || []).concat((pv.kv || []).filter(r => !seen.has((r[0] + "|" + r[1]).toLowerCase()))).slice(0, 600);
  c.pv.at = isoToday();
}
const score = p => { const have = new Set((p.docs || []).map(docCat).concat((p.layers || []).length ? ["kml"] : [])); return CHECKLIST.filter(c => have.has(c)).length; };
window.PV = { tab, merge, docCat, score, CHECKLIST, val };
})();

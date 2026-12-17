/* Import documents from a folder path on the server computer (admin only).
   The server lists the folder and reads each file's text; this page shows a review list where every file
   gets a destination (new inward letter, FCA case document / map layer, FRA claim, RTI, bill) with the
   letter number, date, sender and subject filled in. Nothing is saved until "आयात करें" is pressed, and
   files already imported (same content) are recognised by their SHA-1 and left out. */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { $, esc, fmt, isoToday, uid, toast, api, put, ico } = D;
const G = () => window.FCA;
const LS_PATHS = "dm-docs-paths";

const KINDS = [
  ["inward", "नया आवक पत्र"], ["fcp-doc", "FCA प्रकरण में दस्तावेज़"], ["fcp-new", "नया FCA प्रकरण"],
  ["layer", "FCA प्रकरण में नक्शा (KML)"], ["fra-doc", "FRA दावे में दस्तावेज़"], ["fra-new", "नया FRA दावा"],
  ["rti", "नया RTI आवेदन"], ["bill", "नया देयक (बिल)"], ["skip", "आयात न करें"]];
const KIND = Object.fromEntries(KINDS);
const SECS = [["", "— शाखा —"], ["tech", "तकनीकी"], ["exp", "व्यय"], ["estab", "स्थापना"], ["hc", "मुख्य लिपिक"], ["campa", "कैम्पा"],
  ["rev", "राजस्व"], ["audit", "अंकेक्षण"], ["rti", "सूचना का अधिकार"]];
const ICON = { ".pdf": "📕", ".docx": "📘", ".doc": "📘", ".xlsx": "📗", ".xls": "📗", ".csv": "📗", ".txt": "📄", ".kml": "🗺️", ".kmz": "🗺️", ".geojson": "🗺️" };
const EMPTY_F = { from: "", lno: "", ldate: "", subj: "", sec: "", due: "", summary: "", propNo: "", applicant: "", payee: "", amount: "", claimant: "", village: "", role: "proposal" };

const st = { path: "", recursive: true, scanning: false, res: null, rows: [], show: "new", busy: false, msg: "", report: null,
  mode: "files", portal: "p2", cases: null };
const root = () => $("#docs-root");
let current = "";

function recentPaths() { try { return JSON.parse(localStorage.getItem(LS_PATHS) || "[]").slice(0, 5); } catch (e) { return []; } }
function rememberPath(p) { try { localStorage.setItem(LS_PATHS, JSON.stringify([p, ...recentPaths().filter(x => x !== p)].slice(0, 5))); } catch (e) { /* private mode */ } }
function size(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
function nextNo(kind) { const n = D.of(kind).map(x => parseInt(x.no) || 0); return String((n.length ? Math.max(...n) : 0) + 1); }
const projects = () => D.of("fcp"), claims = () => D.of("fra");
const projLabel = p => (p.name || "बिना नाम") + (p.propNo || p.fileNo ? " (" + (p.propNo || p.fileNo) + ")" : "");
const claimLabel = c => (c.name || "बिना नाम") + (c.claimNo ? " (" + c.claimNo + ")" : "") + (c.village ? ", " + c.village : "");

/* Every file already brought in carries srcHash, on its own record or inside an FCA / FRA record's docs and layers. */
function importedHashes() {
  const s = new Set();
  D.items().forEach(it => { if (it.srcHash) s.add(it.srcHash); (it.docs || []).concat(it.layers || []).forEach(d => d && d.srcHash && s.add(d.srcHash)); });
  return s;
}

function lc(s) { return String(s || "").toLowerCase(); }
function matchProject(text, propNo) {
  const t = lc(text); if (!t && !propNo) return "";
  const P = projects();
  const byNo = P.find(p => p.propNo && (lc(propNo) === lc(p.propNo) || t.includes(lc(p.propNo)))) || P.find(p => p.fileNo && p.fileNo.length > 3 && t.includes(lc(p.fileNo)));
  if (byNo) return byNo.id;
  const byName = P.find(p => p.name && p.name.length > 5 && t.includes(lc(p.name)));
  return byName ? byName.id : "";
}
function matchClaim(text, claimant) {
  const t = lc(text) + " " + lc(claimant);
  const C = claims();
  const byNo = C.find(c => c.claimNo && c.claimNo.length > 2 && t.includes(lc(c.claimNo)));
  if (byNo) return byNo.id;
  const byName = C.find(c => c.name && c.name.length > 3 && t.includes(lc(c.name)) && (!c.village || t.includes(lc(c.village))));
  return byName ? byName.id : "";
}

/* Turn the server's (or AI's) reading into a destination for the review list. */
function decide(row, g) {
  const text = row.file.text || "";
  if (row.file.ext && [".kml", ".kmz", ".geojson"].includes(row.file.ext)) {
    row.kind = "layer"; row.target = matchProject(text + " " + row.file.rel, "") || (projects().length === 1 ? projects()[0].id : ""); return;
  }
  if (g.kind === "fcp") { const t = matchProject(text, g.propNo); row.kind = t ? "fcp-doc" : g.propNo ? "fcp-new" : "inward"; row.target = t; }
  else if (g.kind === "fra") { const t = matchClaim(text, g.claimant); row.kind = t ? "fra-doc" : g.claimant ? "fra-new" : "inward"; row.target = t; }
  else if (g.kind === "rti" || g.kind === "bill") { row.kind = g.kind; row.target = ""; }
  else { row.kind = "inward"; row.target = ""; }
}

function makeRows(res) {
  const have = importedHashes();
  return res.files.map((f, i) => {
    const g = f.guess || {};
    const row = { i, file: f, sel: false, kind: "inward", target: "", f: { ...EMPTY_F }, conf: g.conf || "low", state: "", msg: "", link: "", ai: false,
      dup: !!(f.hash && have.has(f.hash)) };
    Object.keys(EMPTY_F).forEach(k => { if (g[k]) row.f[k] = String(g[k]); });
    decide(row, g);
    row.sel = !row.dup && !f.problem;
    if (f.problem) row.kind = "skip";
    return row;
  });
}

/* ------------------------------------------------------------------ render */
function render() {
  const el = root(); if (!el) return;
  const user = D.user();
  if (user && !user.isAdmin) {
    el.innerHTML = head() + '<div class="panel"><div class="empty"><b>यह सुविधा सिर्फ़ व्यवस्थापक (admin) के लिए है</b>फ़ोल्डर उस कंप्यूटर पर होता है जिस पर ऐप चलता है, इसलिए उसे पढ़ने की अनुमति सिर्फ़ admin खाते को है।</div></div>';
    return;
  }
  el.innerHTML = head() + formPanel() + (st.report ? reportPanel() : "") +
    (st.mode === "cases" ? (st.cases ? casesPanel() : caseHelp()) : st.res ? resultPanel() : helpPanel());
  bind();
}
function head() {
  return '<div class="head"><div class="sechead"><span class="chip big c-hc">' + ico("folder", "ic") + '</span><div><div class="label">Folder import</div><h1>फ़ोल्डर से दस्तावेज़ आयात</h1>' +
    '<p class="meta">कंप्यूटर के किसी फ़ोल्डर या फ़ाइल का पता दें। ऐप हर दस्तावेज़ पढ़कर उसका क्रमांक, दिनांक, प्रेषक और विषय निकालेगा और बताएगा कि वो किस रजिस्टर में जाए। आप जाँचकर आयात करें।</p></div></div></div>';
}
function formPanel() {
  const rec = recentPaths();
  const PORT = G() ? G().PORTAL : { p2: [0, "Parivesh-2 FCA Case"] };
  return '<div class="panel dimp-form"><div class="dimp-seg dimp-mode" role="group" aria-label="आयात का तरीका">' +
    '<button class="' + (st.mode === "files" ? "on" : "") + '" data-mode="files">अलग-अलग दस्तावेज़ / पत्र</button>' +
    '<button class="' + (st.mode === "cases" ? "on" : "") + '" data-mode="cases">FCA प्रकरण फ़ोल्डर (हर सब-फ़ोल्डर = एक प्रकरण)</button></div>' +
    '<label class="f" style="flex:1 1 100%">' + (st.mode === "cases" ? "प्रकरणों वाले मुख्य फ़ोल्डर का पता (सर्वर कंप्यूटर पर)" : "फ़ोल्डर या फ़ाइल का पता (सर्वर कंप्यूटर पर)") +
    '<input id="dimp-path" dir="ltr" spellcheck="false" autocomplete="off" placeholder="जैसे: C:\\Users\\DELL\\Documents\\आवक पत्र 2026" value="' + esc(st.path) + '"></label>' +
    '<div class="row" style="align-items:center">' + (st.mode === "cases"
      ? '<label class="f" style="flex:0 1 260px">प्रकरण किस टैब में जाएँ<select id="dimp-portal">' + ["offline", "p1", "p2"].filter(k => PORT[k]).map(k => '<option value="' + k + '"' + (k === st.portal ? " selected" : "") + '>' + esc(PORT[k][1]) + '</option>').join("") + '</select></label>'
      : '<label class="chk" style="flex:0 1 auto"><input type="checkbox" id="dimp-rec"' + (st.recursive ? " checked" : "") + '> अंदर के सब-फ़ोल्डर भी</label>') +
    '<span style="flex:1"></span><button class="primary" id="dimp-scan"' + (st.scanning ? " disabled" : "") + '>' + ico("folder") + (st.scanning ? "पढ़ा जा रहा है…" : "फ़ोल्डर पढ़ें") + '</button></div>' +
    (rec.length ? '<div class="dimp-recent"><span class="meta">हाल के पते:</span>' + rec.map(p => '<button class="dimp-chip" data-path="' + esc(p) + '" dir="ltr">' + esc(p) + '</button>').join("") + '</div>' : "") +
    '<p class="status" id="dimp-msg"' + (st.msg ? "" : " hidden") + '>' + esc(st.msg) + '</p></div>';
}
function helpPanel() {
  return '<div class="panel"><div class="label">' + ico("info") + 'पता कैसे कॉपी करें</div><ol class="dimp-steps">' +
    '<li>उस कंप्यूटर पर जहाँ ऐप चलता है, <b>File Explorer</b> में फ़ोल्डर खोलें।</li>' +
    '<li>ऊपर पता-पट्टी पर क्लिक करें और पता कॉपी करें (Ctrl+C)। या फ़ोल्डर / फ़ाइल पर <b>Shift + Right-click → Copy as path</b>।</li>' +
    '<li>यहाँ ऊपर के खाने में paste करें (Ctrl+V) और <b>फ़ोल्डर पढ़ें</b> दबाएँ।</li></ol>' +
    '<p class="meta">पढ़ी जाने वाली फ़ाइलें: PDF, Word (.docx), Excel (.xlsx), CSV, TXT, फ़ोटो (JPG/PNG) और नक्शे (KML/KMZ/GeoJSON)। पुरानी .doc / .xls फ़ाइलें जुड़ जाती हैं पर उनका टेक्स्ट नहीं पढ़ा जाता। ' +
    'मूल फ़ाइलें अपनी जगह पर वैसी ही रहती हैं, ऐप उनकी कॉपी अपने पास रखता है।</p>' +
    '<p class="meta">iPad या दूसरे कंप्यूटर से भी ये पेज चलता है, पर पता हमेशा <b>सर्वर कंप्यूटर</b> का ही देना है।</p></div>';
}
function reportPanel() {
  const r = st.report;
  if (r.cases) return '<div class="panel dimp-report"><div class="label">' + ico("check") + 'आयात पूरा</div><p><b>' + r.ok + '</b> प्रकरण आयात हुए' + (r.by["fcp-new"] ? " (" + r.by["fcp-new"] + " नए" + (r.by["fcp-doc"] ? ", " + r.by["fcp-doc"] + " पहले से मौजूद में जोड़े" : "") + ")" : "") +
    (r.fail ? ', <b style="color:var(--bad)">' + r.fail + '</b> नहीं हो पाए' : "") + '।</p><p><a class="btn primary" href="#fca/' + esc(st.portal) + '">' + ico("compass") + esc(G().PORTAL[st.portal][1]) + ' टैब खोलें →</a></p></div>';
  return '<div class="panel dimp-report"><div class="label">' + ico("check") + 'आयात पूरा</div><p><b>' + r.ok + '</b> फ़ाइलें आयात हुईं' + (r.fail ? ', <b style="color:var(--bad)">' + r.fail + '</b> नहीं हो पाईं' : "") + '।</p>' +
    '<p class="meta">' + Object.entries(r.by).map(([k, n]) => esc(KIND[k]) + ": " + n).join(" · ") + '</p></div>';
}
function counts() {
  const by = {}; st.rows.forEach(r => { if (!r.dup) by[r.kind] = (by[r.kind] || 0) + 1; }); return by;
}
function resultPanel() {
  const R = st.rows, newN = R.filter(r => !r.dup).length, dupN = R.length - newN, sel = R.filter(r => r.sel && r.kind !== "skip" && r.state !== "done").length;
  const scanned = R.filter(r => r.file.scanned || r.file.kruti || r.file.noText).length;
  const by = counts();
  const ai = st.res.ai;
  const shown = R.filter(r => st.show === "all" || !r.dup);
  return '<div class="panel"><div class="regtools" style="flex-wrap:wrap;gap:8px"><div style="flex:1 1 260px"><div class="label dimp-root-path" dir="ltr">' + ico("folder") + esc(st.res.root) + '</div>' +
    '<p class="meta">' + R.length + ' फ़ाइलें मिलीं' + (dupN ? ' · ' + dupN + ' पहले से आयातित' : "") + (scanned ? ' · ' + scanned + ' स्कैन / Kruti Dev / बिना टेक्स्ट' : "") + ' · ' + st.res.seconds + ' सेकंड' +
    (st.res.more ? ' · <b style="color:var(--warn)">पहली ' + R.length + ' फ़ाइलें ही ली गईं, बाकी के लिए अंदर का फ़ोल्डर अलग से दें</b>' : "") + '</p>' +
    '<div class="dimp-chips">' + Object.entries(by).map(([k, n]) => '<span class="pill">' + esc(KIND[k]) + ' ' + n + '</span>').join("") + '</div></div>' +
    '<div class="dimp-seg" role="group"><button class="' + (st.show === "new" ? "on" : "") + '" data-show="new">नई (' + newN + ')</button><button class="' + (st.show === "all" ? "on" : "") + '" data-show="all">सभी (' + R.length + ')</button></div></div>' +
    '<div class="row dimp-bar"><button class="ghost" id="dimp-all">सब चुनें</button><button class="ghost" id="dimp-none">कोई नहीं</button><span style="flex:1"></span>' +
    (ai ? '<button id="dimp-ai"' + (st.busy ? " disabled" : "") + ' title="स्कैन PDF, फ़ोटो और Kruti Dev वाले पत्र भी पढ़ लेता है">' + ico("spark") + 'चुनी हुई AI से पढ़ें</button>'
      : '<span class="meta" title="सर्वर पर ANTHROPIC_API_KEY सेट करने पर स्कैन PDF भी पढ़े जा सकते हैं">AI बंद है</span>') +
    '<button class="primary" id="dimp-go"' + (st.busy || !sel ? " disabled" : "") + '>' + ico("check") + 'चुनी हुई ' + sel + ' फ़ाइलें आयात करें</button></div>' +
    '<p class="status" id="dimp-bmsg" hidden></p>' +
    (shown.length ? '<div class="dimp-list">' + shown.map(rowHTML).join("") + '</div>' : '<div class="empty"><b>कोई नई फ़ाइल नहीं</b>इस फ़ोल्डर की सब फ़ाइलें पहले ही आयात हो चुकी हैं। "सभी" दबाकर देख सकते हैं।</div>') + '</div>';
}
function opts(list, v) { return list.map(([k, l]) => '<option value="' + esc(k) + '"' + (k === v ? " selected" : "") + '>' + esc(l) + '</option>').join(""); }
function targetSel(r) {
  if (r.kind === "fcp-doc" || r.kind === "layer") {
    const P = projects();
    return '<label class="f" style="flex:2 1 240px">कौन सा FCA प्रकरण<select data-k="target">' + (P.length ? '<option value="">— प्रकरण चुनें —</option>' + P.map(p => '<option value="' + esc(p.id) + '"' + (p.id === r.target ? " selected" : "") + '>' + esc(projLabel(p)) + '</option>').join("") : '<option value="">अभी कोई FCA प्रकरण नहीं है</option>') + '</select></label>';
  }
  if (r.kind === "fra-doc") {
    const C = claims();
    return '<label class="f" style="flex:2 1 240px">कौन सा FRA दावा<select data-k="target">' + (C.length ? '<option value="">— दावा चुनें —</option>' + C.map(c => '<option value="' + esc(c.id) + '"' + (c.id === r.target ? " selected" : "") + '>' + esc(claimLabel(c)) + '</option>').join("") : '<option value="">अभी कोई FRA दावा नहीं है</option>') + '</select></label>';
  }
  return "";
}
function inp(r, k, label, w, type) {
  return '<label class="f" style="flex:' + w + '">' + label + '<input data-k="' + k + '"' + (type ? ' type="' + type + '"' : "") + ' value="' + esc(r.f[k]) + '"></label>';
}
function fieldsHTML(r) {
  const k = r.kind;
  if (k === "skip") return "";
  if (k === "layer") return '<div class="row"><label class="f" style="flex:1 1 200px">परत का प्रकार<select data-k="role">' + opts((G() && G().ROLES || []).map(x => [x[0], x[1]]), r.f.role) + '</select></label></div>';
  const rows = [];
  if (k === "rti") rows.push(inp(r, "applicant", "आवेदक", "2 1 200px"));
  if (k === "bill") rows.push(inp(r, "payee", "भुगतान किसे", "2 1 200px"), inp(r, "amount", "राशि (₹)", "1 1 110px", "number"));
  if (k === "fra-new") rows.push(inp(r, "claimant", "दावेदार", "2 1 180px"), inp(r, "village", "ग्राम", "1 1 130px"));
  if (k === "fcp-new") rows.push(inp(r, "propNo", "प्रस्ताव क्र.", "1 1 180px"));
  if (k !== "rti" && k !== "bill") rows.push(inp(r, "from", "प्रेषक", "2 1 200px"));
  rows.push(inp(r, "lno", "पत्र क्रमांक", "1 1 150px"), inp(r, "ldate", "पत्र दिनांक", "0 1 150px", "date"));
  const second = [inp(r, "subj", k === "fcp-new" ? "प्रकरण / परियोजना का नाम" : k === "bill" ? "विवरण" : "विषय", "3 1 300px")];
  if (k === "inward") second.push('<label class="f" style="flex:1 1 150px">शाखा<select data-k="sec">' + opts(SECS, r.f.sec) + '</select></label>', inp(r, "due", "जवाब की अंतिम तिथि", "0 1 150px", "date"));
  return '<div class="row">' + rows.join("") + '</div><div class="row">' + second.join("") + '</div>' + (r.f.summary ? '<p class="meta dimp-sum">' + ico("spark") + esc(r.f.summary) + '</p>' : "");
}
function badges(r) {
  const f = r.file, b = [];
  if (r.dup) b.push('<span class="pill">पहले से आयातित</span>');
  if (f.problem === "too_large") b.push('<span class="pill high">25 MB से बड़ी</span>');
  else if (f.problem) b.push('<span class="pill high">फ़ाइल नहीं खुली</span>');
  if (f.scanned) b.push('<span class="pill mid" title="PDF में टेक्स्ट नहीं है, ये स्कैन की गई तस्वीर है">स्कैन PDF</span>');
  if (f.kruti) b.push('<span class="pill mid" title="पुराने Kruti Dev फ़ॉन्ट में टाइप किया गया">Kruti Dev</span>');
  if (f.noText) b.push('<span class="pill">टेक्स्ट नहीं पढ़ा गया</span>');
  if (r.ai) b.push('<span class="pill ok">AI ने पढ़ा</span>');
  else if (!f.problem && !f.noText && !f.scanned && !f.kruti && f.ext !== ".kml" && f.ext !== ".kmz" && f.ext !== ".geojson") b.push(r.conf === "high" ? '<span class="pill ok">पहचान: अच्छी</span>' : r.conf === "mid" ? '<span class="pill">पहचान: आंशिक</span>' : '<span class="pill mid">पहचान: कम</span>');
  return b.join("");
}
function rowHTML(r) {
  const f = r.file, done = r.state === "done";
  const need = (r.kind === "fcp-doc" || r.kind === "fra-doc" || r.kind === "layer") && !r.target;
  return '<div class="dimp-row' + (done ? " done" : "") + (r.sel ? " sel" : "") + '" data-i="' + r.i + '">' +
    '<label class="dimp-sel"><input type="checkbox" data-k="sel"' + (r.sel ? " checked" : "") + (done || f.problem === "too_large" ? " disabled" : "") + ' aria-label="चुनें"></label>' +
    '<div class="dimp-main"><div class="dimp-name"><span class="dimp-ic">' + (ICON[f.ext] || "🖼️") + '</span><b dir="auto">' + esc(f.rel) + '</b><span class="meta">' + size(f.size) + (f.mtime ? " · " + esc(fmt(f.mtime)) : "") + '</span>' + badges(r) + '</div>' +
    (done ? '<p class="status ok">✓ ' + esc(r.msg) + (r.link ? ' <a href="#' + esc(r.link) + '">खोलें →</a>' : "") + '</p>' :
      '<div class="row"><label class="f" style="flex:1 1 210px">कहाँ जाए<select data-k="kind">' + opts(KINDS.filter(([k]) => k !== "layer" || [".kml", ".kmz", ".geojson"].includes(f.ext)), r.kind) + '</select></label>' + targetSel(r) + '</div>' +
      fieldsHTML(r) + (need ? '<p class="meta" style="color:var(--warn)">ऊपर से प्रकरण / दावा चुनें, तभी आयात होगा।</p>' : "") +
      (r.msg ? '<p class="status' + (r.state === "err" ? " bad" : "") + '">' + esc(r.msg) + '</p>' : "")) +
    (f.text ? '<details class="dimp-text"><summary>फ़ाइल में पढ़ा गया टेक्स्ट</summary><pre dir="auto">' + esc(f.text.slice(0, 3000)) + (f.text.length > 3000 ? "\n…" : "") + '</pre></details>' : "") + '</div>' +
    (st.res.ai && !done && f.problem !== "too_large" && f.ext !== ".kml" && f.ext !== ".kmz" && f.ext !== ".geojson" ? '<div class="dimp-act"><button class="ghost" data-ai title="AI से पढ़ें">' + ico("spark") + 'AI</button></div>' : "") + '</div>';
}
function rerenderRow(r) {
  const el = root() && root().querySelector('.dimp-row[data-i="' + r.i + '"]'); if (!el) return;
  const tmp = document.createElement("div"); tmp.innerHTML = rowHTML(r); el.replaceWith(tmp.firstChild);
}
function refreshBar() {
  const sel = st.rows.filter(r => r.sel && r.kind !== "skip" && r.state !== "done").length, go = $("#dimp-go");
  if (go) { go.innerHTML = ico("check") + "चुनी हुई " + sel + " फ़ाइलें आयात करें"; go.disabled = st.busy || !sel; }
  const a = $("#dimp-ai"); if (a) a.disabled = st.busy;
}
function bmsg(t) { const m = $("#dimp-bmsg"); if (m) D.say(m, t); }

/* ------------------------------------------------------------------ actions */
async function scan() {
  if (st.mode === "cases") return scanCases();
  const p = ($("#dimp-path").value || "").trim(); st.path = p; st.recursive = $("#dimp-rec").checked;
  if (!p) { st.msg = "पहले फ़ोल्डर या फ़ाइल का पता लिखें।"; render(); return; }
  st.scanning = true; st.msg = "फ़ाइलें पढ़ी जा रही हैं… बड़े फ़ोल्डर में एक-दो मिनट लग सकते हैं।"; st.report = null; render();
  try {
    const res = await api("/api/docs/scan", { method: "POST", json: { path: p, recursive: st.recursive } });
    st.res = res; st.rows = makeRows(res); st.path = res.root; rememberPath(res.root);
    st.show = st.rows.some(r => !r.dup) ? "new" : "all";
    st.msg = res.files.length ? "" : "इस पते पर आयात लायक कोई फ़ाइल नहीं मिली।";
    if (res.files.length && /parivesh|fca|वन संरक्षण/i.test(res.root) && !res.isFile) st.msg = "सुझाव: अगर इस फ़ोल्डर के हर सब-फ़ोल्डर में एक-एक FCA प्रकरण है, तो ऊपर “FCA प्रकरण फ़ोल्डर” चुनें।";
  } catch (e) { st.msg = e.message || "फ़ोल्डर नहीं पढ़ा जा सका।"; }
  st.scanning = false; render();
}

function applyAI(r, d) {
  r.ai = true; r.conf = "high";
  Object.keys(EMPTY_F).forEach(k => { if (k !== "role" && d[k]) r.f[k] = String(d[k]); });
  if (d.sec) r.f.sec = d.sec;
  decide(r, d); if (!r.dup) r.sel = true;
}
async function readAI(rows) {
  if (!rows.length) { bmsg("पहले फ़ाइलें चुनें।"); return; }
  st.busy = true; refreshBar(); let ok = 0, fail = 0;
  for (const [n, r] of rows.entries()) {
    bmsg("AI पढ़ रहा है: " + (n + 1) + " / " + rows.length + " · " + r.file.name);
    r.msg = "AI पढ़ रहा है…"; r.state = ""; rerenderRow(r);
    try { const d = await api("/api/docs/ai", { method: "POST", json: { root: st.res.root, path: r.file.path } }); applyAI(r, d.data); r.msg = ""; ok++; }
    catch (e) { r.msg = "AI: " + (e.message || "नहीं पढ़ पाया"); r.state = "err"; fail++; if (e.code === "off" || e.code === "auth") { rerenderRow(r); break; } }
    rerenderRow(r);
  }
  st.busy = false; refreshBar(); bmsg("AI ने " + ok + " फ़ाइलें पढ़ीं" + (fail ? ", " + fail + " नहीं पढ़ पाया" : "") + "। जाँचकर आयात करें।");
}

function deep(x) { return JSON.parse(JSON.stringify(x)); }
const docEntry = (up, r) => ({ id: uid(), name: up.name, url: up.url, date: isoToday(), srcHash: r.file.hash, srcPath: r.file.rel });
const attFields = (up, r) => ({ attId: up.id, attUrl: up.url, attName: up.name, srcHash: r.file.hash, srcPath: r.file.rel });

async function importOne(r) {
  const F = r.f, k = r.kind, today = isoToday();
  if ((k === "fcp-doc" || k === "fra-doc" || k === "layer") && !r.target) throw { message: "प्रकरण / दावा नहीं चुना" };
  const up = await api("/api/docs/ingest", { method: "POST", json: { root: st.res.root, path: r.file.path } });
  const note = (F.lno ? "पत्र क्र. " + F.lno + " " : "") + (F.ldate ? "दि. " + fmt(F.ldate) + " " : "") + (F.subj || up.name);
  if (k === "inward") {
    const rec = { id: uid(), kind: "inward", no: nextNo("inward"), rdate: today, from: F.from || "—", lno: F.lno, ldate: F.ldate, sec: F.sec, to: "", subj: F.subj || up.name,
      status: "pend", summary: F.summary, createdAt: Date.now(), ...attFields(up, r) };
    await put(rec);
    if (F.due) D.addTask("आवक क्र. " + rec.no + ": " + rec.subj + " (" + rec.from + ")", F.due, "mid", F.sec);
    return ["आवक क्र. " + rec.no + " में दर्ज", "inward"];
  }
  if (k === "rti") {
    const rec = { id: uid(), kind: "rti", no: nextNo("rti"), applicant: F.applicant || F.from || "—", rdate: F.ldate || today, subj: F.subj || up.name, fee: "", replyDate: "", status: "pend", createdAt: Date.now(), ...attFields(up, r) };
    await put(rec); return ["RTI आवेदन क्र. " + rec.no + " बना", "rti"];
  }
  if (k === "bill") {
    const rec = { id: uid(), kind: "bill", no: nextNo("bill"), date: F.ldate || today, payee: F.payee || F.from || "—", head: "", purpose: F.subj || up.name, amount: F.amount || "", token: F.lno, paidOn: "", status: "recv", createdAt: Date.now(), ...attFields(up, r) };
    await put(rec); return ["देयक क्र. " + rec.no + " बना", "bill"];
  }
  if (k === "fcp-new") {
    const portal = G() ? G().portalOf({ propNo: F.propNo }) : "offline";
    const p = { id: uid(), kind: "fcp", portal, name: F.subj || up.name, propNo: F.propNo, fileNo: "", swNo: "", moefNo: "", recvDate: F.ldate || today, agency: F.from, cat: "other", district: "रायगढ़", range: "", villages: "", compartments: "",
      areaForest: "", areaNonForest: "", landType: "rf", stage: "draft", s1No: "", s1Date: "", s2No: "", s2Date: "", nextReport: "", treesCount: "", notes: F.summary || "",
      conditions: [], fin: [], timeline: [{ id: uid(), date: today, stage: "draft", note: "फ़ोल्डर से आयात: " + note }], layers: [], docs: [docEntry(up, r)], createdAt: Date.now() };
    await put(p); return ["नया FCA प्रकरण बना", "fca/" + p.id];
  }
  if (k === "fcp-doc" || k === "layer") {
    const p0 = projects().find(p => p.id === r.target); if (!p0) throw { message: "FCA प्रकरण नहीं मिला" };
    const p = deep(p0);
    if (k === "layer") {
      const g = G(); if (!g) throw { message: "नक्शा मॉड्यूल लोड नहीं हुआ" };
      const blob = await (await fetch(up.url, { credentials: "same-origin" })).blob();
      const feats = await g.readGeoFile(new File([blob], up.name)); const stats = g.analyse(feats);
      (p.layers = p.layers || []).push({ id: uid(), name: up.name.replace(/\.(kml|kmz|geojson|json)$/i, ""), fileName: up.name, fileUrl: up.url, fileId: up.id, role: F.role || "proposal", date: today, stats, geo: g.toGeo(feats, 2500), srcHash: r.file.hash });
      (p.timeline = p.timeline || []).push({ id: uid(), date: today, stage: p.stage, note: "फ़ोल्डर से नक्शा परत जोड़ी: " + up.name });
      await put(p); return ["नक्शा परत जुड़ी: " + stats.areaHa.toFixed(3) + " हे.", "fca/" + p.id];
    }
    (p.docs = p.docs || []).push(docEntry(up, r));
    (p.timeline = p.timeline || []).push({ id: uid(), date: F.ldate || today, stage: p.stage, note: "दस्तावेज़ प्राप्त: " + note });
    await put(p); return ["“" + (p.name || p.propNo) + "” में जुड़ा", "fca/" + p.id];
  }
  if (k === "fra-new") {
    const c = { id: uid(), kind: "fra", type: "ifr", claimNo: "", name: F.claimant || "", relative: "", category: "st", members: "", village: F.village || "", gp: "", tehsil: "", range: "", beat: "", compartment: "", khasra: "",
      areaClaimed: "", areaRecognized: "", since: "", rights: "", facility: "school", agency: "", trees: "", stage: "recv", recvDate: F.ldate || today, jvDate: "", gsDate: "", sdlcDate: "", dlcDate: "",
      titleNo: "", titleDate: "", rejectReason: "", appealDate: "", approvalNo: "", approvalDate: "", notes: F.subj || "", plot: null, docs: [docEntry(up, r)],
      timeline: [{ id: uid(), date: today, stage: "recv", note: "फ़ोल्डर से आयात: " + note }], createdAt: Date.now() };
    await put(c); return ["नया FRA दावा बना", "fra/" + c.id];
  }
  if (k === "fra-doc") {
    const c0 = claims().find(c => c.id === r.target); if (!c0) throw { message: "FRA दावा नहीं मिला" };
    const c = deep(c0); (c.docs = c.docs || []).push(docEntry(up, r));
    (c.timeline = c.timeline || []).push({ id: uid(), date: F.ldate || today, stage: c.stage, note: "दस्तावेज़ प्राप्त: " + note });
    await put(c); return ["“" + (c.name || c.claimNo) + "” में जुड़ा", "fra/" + c.id];
  }
  throw { message: "अज्ञात प्रकार" };
}
async function importSelected() {
  const rows = st.rows.filter(r => r.sel && r.kind !== "skip" && r.state !== "done");
  const missing = rows.filter(r => (r.kind === "fcp-doc" || r.kind === "fra-doc" || r.kind === "layer") && !r.target);
  if (missing.length) { bmsg(missing.length + " फ़ाइलों के लिए प्रकरण / दावा नहीं चुना है। चुनें या उन्हें हटाएँ।"); missing.forEach(r => { r.msg = "प्रकरण / दावा चुनें"; r.state = "err"; rerenderRow(r); }); return; }
  st.busy = true; refreshBar(); const by = {}; let ok = 0, fail = 0;
  for (const [n, r] of rows.entries()) {
    bmsg("आयात हो रहा है: " + (n + 1) + " / " + rows.length + " · " + r.file.name);
    try { const [msg, link] = await importOne(r); r.state = "done"; r.msg = msg; r.link = link; r.sel = false; ok++; by[r.kind] = (by[r.kind] || 0) + 1; }
    catch (e) { r.state = "err"; r.msg = "आयात नहीं हुआ: " + (e.message || "त्रुटि"); fail++; }
    rerenderRow(r);
  }
  st.busy = false; st.report = { ok, fail, by };
  await D.sync();
  render(); toast(ok + " फ़ाइलें आयात हुईं");
}


/* ------------------------------------------------------------------ FCA case folders
   Each sub-folder of the given folder is one FCA case (as kept for PARIVESH). Every case folder is read on its
   own, the server pulls out proposal no., user agency, forest area, villages, category and stage, and on import the
   case is created in (or matched to) the chosen tab with all its documents and KML layers. */
const GEO = [".kml", ".kmz", ".geojson"];
const CASE_KEYS = ["name", "propNo", "swNo", "moefNo", "agency", "areaForest", "cat", "stage", "villages", "range"];
function blankProject(portal) {
  return { id: uid(), kind: "fcp", portal, name: "", propNo: "", fileNo: "", swNo: "", moefNo: "", recvDate: "", agency: "", cat: "other", district: "रायगढ़", range: "", villages: "", compartments: "",
    areaForest: "", areaNonForest: "", landType: "rf", stage: "draft", s1No: "", s1Date: "", s2No: "", s2Date: "", nextReport: "", treesCount: "", notes: "",
    conditions: [], fin: [], timeline: [], layers: [], docs: [], createdAt: Date.now() };
}
function layerRole(rel) { const t = lc(rel); return /(^|[^a-z])ca([^a-z]|$)|compensat|क्षतिपूर्ति|वनीकरण/.test(t) ? "ca" : /safety|सुरक्षा/.test(t) ? "safety" : "proposal"; }
function caseMatch(c) {
  const P = projects(), f = c.f;
  const m = (f.propNo && P.find(p => lc(p.propNo) === lc(f.propNo))) || (f.swNo && P.find(p => p.swNo && lc(p.swNo) === lc(f.swNo))) ||
    P.find(p => p.srcFolder && p.srcFolder === c.name) || (f.name && P.find(p => p.name && lc(p.name) === lc(f.name)));
  return m ? m.id : "";
}
function caseHelp() {
  return '<div class="panel"><div class="label">' + ico("info") + 'FCA प्रकरण फ़ोल्डर कैसे पढ़े जाते हैं</div><ol class="dimp-steps">' +
    '<li>मुख्य फ़ोल्डर (जैसे <b dir="ltr">…\\FCA Cases Data\\Parivesh 2.0</b>) का पता दें। उसके <b>हर सब-फ़ोल्डर को एक प्रकरण</b> माना जाता है, और उसके अंदर की सब फ़ाइलें उसी प्रकरण की होती हैं।</li>' +
    '<li>हर प्रकरण के दस्तावेज़ों से प्रस्ताव क्र. (FP/CG/…), Single Window क्र., उपयोगकर्ता अभिकरण, वन भूमि (हे.), ग्राम, श्रेणी और चरण अपने-आप निकाले जाते हैं।</li>' +
    '<li>KML / KMZ फ़ाइलें प्रकरण के नक्शे में परत बनती हैं (फ़ाइल के नाम में CA हो तो क्षतिपूर्ति वनीकरण भूमि), बाकी सब फ़ाइलें प्रकरण के “दस्तावेज़” में।</li>' +
    '<li>जो प्रकरण ऐप में पहले से है (उसी प्रस्ताव क्र. से), उसमें सिर्फ़ नए दस्तावेज़ जुड़ते हैं और खाली खाने भरते हैं। भरी हुई जानकारी नहीं बदलती।</li></ol></div>';
}
async function scanCases() {
  const p = ($("#dimp-path").value || "").trim(); st.path = p; const ps = $("#dimp-portal"); if (ps) st.portal = ps.value;
  if (!p) { st.msg = "पहले मुख्य फ़ोल्डर का पता लिखें।"; render(); return; }
  st.scanning = true; st.msg = "प्रकरण फ़ोल्डर ढूँढे जा रहे हैं…"; st.report = null; st.cases = null; render();
  let res;
  try { res = await api("/api/docs/cases", { method: "POST", json: { path: p } }); }
  catch (e) { st.scanning = false; st.msg = e.message || "फ़ोल्डर नहीं पढ़ा जा सका।"; render(); return; }
  st.path = res.root; rememberPath(res.root);
  let list = res.cases.filter(c => c.files);
  if (!list.length && res.loose) list = [{ name: res.root.split(/[\\/]/).filter(Boolean).pop(), path: res.root, files: res.loose, size: 0 }];
  st.cases = { root: res.root, loose: res.cases.length ? res.loose : 0, empty: res.cases.filter(c => !c.files).length,
    list: list.map((c, i) => ({ i, name: c.name, path: c.path, nfiles: c.files, size: c.size, state: "wait", files: [], f: {}, why: "", match: "", sel: false, msg: "", link: "", roles: {} })) };
  st.msg = list.length ? "" : "इस फ़ोल्डर में कोई सब-फ़ोल्डर या दस्तावेज़ नहीं मिला।";
  st.busy = true; render();
  const have = importedHashes();
  for (const c of st.cases.list) {
    c.state = "reading"; rerenderCase(c); cmsg("प्रकरण पढ़े जा रहे हैं: " + (c.i + 1) + " / " + st.cases.list.length + " · " + c.name);
    try {
      const r = await api("/api/docs/scan", { method: "POST", json: { path: c.path, recursive: true, case: true } });
      c.files = r.files.map(f => ({ ...f, text: undefined, dup: !!(f.hash && have.has(f.hash)) }));
      CASE_KEYS.forEach(k => c.f[k] = (r.case && r.case[k]) || ""); c.why = (r.case && r.case.stageWhy) || "";
      c.files.filter(f => GEO.includes(f.ext)).forEach(f => c.roles[f.rel] = layerRole(f.rel));
      c.match = caseMatch(c); c.more = r.more; c.pv = r.case && r.case.pv;
      c.state = "read"; c.sel = c.files.some(f => !f.dup && f.problem !== "too_large");
    } catch (e) { c.state = "err"; c.msg = e.message || "फ़ोल्डर नहीं पढ़ा जा सका"; }
    rerenderCase(c); refreshCaseBar();
  }
  st.busy = false; st.scanning = false; render();
}
function cmsg(t) { const m = $("#dimp-cmsg"); if (m) D.say(m, t); }
function caseNew(c) { return c.files.filter(f => !f.dup && f.problem !== "too_large"); }
function casesPanel() {
  const L = st.cases.list, read = L.filter(c => c.state === "read" || c.state === "done").length, files = L.reduce((a, c) => a + c.nfiles, 0);
  const sel = L.filter(c => c.sel && c.state === "read").length, PORT = G().PORTAL;
  const nNew = L.filter(c => c.state === "read" && !c.match).length, nOld = L.filter(c => c.state === "read" && c.match).length;
  return '<div class="panel"><div class="label dimp-root-path" dir="ltr">' + ico("folder") + esc(st.cases.root) + '</div>' +
    '<p class="meta">' + L.length + ' प्रकरण फ़ोल्डर · ' + files + ' फ़ाइलें · पढ़े गए ' + read + ' / ' + L.length +
    (nNew ? ' · <b>' + nNew + ' नए प्रकरण</b>' : "") + (nOld ? ' · ' + nOld + ' ऐप में पहले से' : "") +
    (st.cases.loose ? ' · मुख्य फ़ोल्डर में सीधे रखी ' + st.cases.loose + ' फ़ाइलें किसी प्रकरण में नहीं गिनी गईं' : "") +
    (st.cases.empty ? ' · ' + st.cases.empty + ' खाली फ़ोल्डर छोड़े गए' : "") + '</p>' +
    '<div class="row dimp-bar"><button class="ghost" id="dimp-call">सब चुनें</button><button class="ghost" id="dimp-cnone">कोई नहीं</button><span style="flex:1"></span>' +
    '<button class="primary" id="dimp-cgo"' + (st.busy || !sel ? " disabled" : "") + '>' + ico("check") + 'चुने हुए ' + sel + ' प्रकरण “' + esc(PORT[st.portal][1]) + '” में आयात करें</button></div>' +
    '<p class="status" id="dimp-cmsg" hidden></p><div class="dimp-list cases">' + L.map(caseHTML).join("") + '</div></div>';
}
function cinp(c, k, label, w, type) { return '<label class="f" style="flex:' + w + '">' + label + '<input data-k="' + k + '"' + (type ? ' type="' + type + '" step="any"' : "") + ' value="' + esc(c.f[k]) + '"></label>'; }
function caseHTML(c) {
  const g = G(), P = projects(), done = c.state === "done";
  const newF = c.state === "read" ? caseNew(c) : [], geo = newF.filter(f => GEO.includes(f.ext)).length, dups = c.files.filter(f => f.dup).length;
  const target = c.match ? P.find(p => p.id === c.match) : null;
  let h = '<div class="dimp-row' + (done ? " done" : "") + (c.sel ? " sel" : "") + '" data-c="' + c.i + '">' +
    '<label class="dimp-sel"><input type="checkbox" data-k="sel"' + (c.sel ? " checked" : "") + (c.state !== "read" ? " disabled" : "") + ' aria-label="चुनें"></label><div class="dimp-main">' +
    '<div class="dimp-name"><span class="dimp-ic">📁</span><b dir="auto">' + esc(c.name) + '</b><span class="meta">' + c.nfiles + ' फ़ाइलें' + (c.size ? " · " + size(c.size) : "") + '</span>';
  if (c.state === "wait") return h + '<span class="pill">बाकी</span></div></div></div>';
  if (c.state === "reading") return h + '<span class="pill today">पढ़ा जा रहा है…</span></div></div></div>';
  if (c.state === "err") return h + '<span class="pill high">नहीं पढ़ा गया</span></div><p class="status bad">' + esc(c.msg) + '</p></div></div>';
  h += (target ? '<span class="pill ok">ऐप में पहले से</span>' : '<span class="pill today">नया प्रकरण</span>') + (geo ? '<span class="pill">' + geo + ' नक्शे</span>' : "") +
    (dups ? '<span class="pill">' + dups + ' पहले से आयातित</span>' : "") + '</div>';
  if (done) return h + '<p class="status ok">✓ ' + esc(c.msg) + (c.link ? ' <a href="#' + esc(c.link) + '">प्रकरण खोलें →</a>' : "") + '</p></div></div>';
  h += '<div class="row"><label class="f" style="flex:2 1 260px">किस प्रकरण में<select data-k="match"><option value="">+ नया प्रकरण बनाएँ</option>' +
    P.map(p => '<option value="' + esc(p.id) + '"' + (p.id === c.match ? " selected" : "") + '>' + esc(projLabel(p)) + '</option>').join("") + '</select></label>' +
    cinp(c, "name", "प्रकरण / परियोजना का नाम", "3 1 260px") + '</div>' +
    '<div class="row">' + cinp(c, "propNo", "प्रस्ताव क्र.", "2 1 200px") + cinp(c, "swNo", "Single Window क्र.", "1 1 150px") + cinp(c, "agency", "उपयोगकर्ता अभिकरण", "2 1 220px") + '</div>' +
    '<div class="row">' + cinp(c, "areaForest", "वन भूमि (हे.)", "0 1 120px", "number") +
    '<label class="f" style="flex:1 1 150px">श्रेणी<select data-k="cat">' + opts(g.CATS, c.f.cat) + '</select></label>' +
    '<label class="f" style="flex:1 1 200px">चरण<select data-k="stage">' + opts(g.STAGES.map(x => [x[0], x[1]]), c.f.stage) + '</select></label>' +
    cinp(c, "villages", "ग्राम", "2 1 200px") + '</div>' +
    (c.why ? '<p class="meta">चरण: ' + esc(c.why) + '। जाँच लें।</p>' : "") + (target ? '<p class="meta">“' + esc(projLabel(target)) + '” में सिर्फ़ नए दस्तावेज़ जुड़ेंगे और खाली खाने भरेंगे।</p>' : "") +
    (c.more ? '<p class="meta" style="color:var(--warn)">इस प्रकरण में बहुत फ़ाइलें हैं, पहली 400 ही ली गईं।</p>' : "") +
    '<details class="dimp-text"><summary>फ़ाइलें (' + newF.length + ' नई' + (dups ? ", " + dups + " पहले से" : "") + ')</summary><ul class="dimp-files">' +
    c.files.map(f => '<li' + (f.dup ? ' class="dup"' : "") + '><span dir="auto">' + (ICON[f.ext] || "🖼️") + " " + esc(f.rel) + '</span><span class="meta">' + size(f.size) +
      (f.dup ? " · पहले से आयातित" : f.problem === "too_large" ? " · 25 MB से बड़ी, छोड़ी जाएगी" : f.scanned ? " · स्कैन" : "") + '</span>' +
      (GEO.includes(f.ext) && !f.dup ? '<select data-role="' + esc(f.rel) + '">' + opts(g.ROLES.map(x => [x[0], x[1]]), c.roles[f.rel]) + '</select>' : "") + '</li>').join("") + '</ul></details>' +
    (c.msg ? '<p class="status' + (c.state === "err" ? " bad" : "") + '">' + esc(c.msg) + '</p>' : "") + '</div></div>';
  return h;
}
function rerenderCase(c) {
  const el = root() && root().querySelector('.dimp-row[data-c="' + c.i + '"]'); if (!el) return;
  const tmp = document.createElement("div"); tmp.innerHTML = caseHTML(c); el.replaceWith(tmp.firstChild);
}
function refreshCaseBar() {
  const L = st.cases.list, sel = L.filter(c => c.sel && c.state === "read").length, go = $("#dimp-cgo");
  if (go) { go.innerHTML = ico("check") + "चुने हुए " + sel + " प्रकरण “" + esc(G().PORTAL[st.portal][1]) + "” में आयात करें"; go.disabled = st.busy || !sel; }
}
async function importCase(c, n, total) {
  const today = isoToday(), existing = c.match ? projects().find(p => p.id === c.match) : null;
  const p = existing ? deep(existing) : { ...blankProject(st.portal), recvDate: "" };
  if (window.PV && c.pv) window.PV.merge(p, c.pv);  // first, so the values reviewed on the card win
  CASE_KEYS.forEach(k => { const v = String(c.f[k] || "").trim(); if (!v) return; if (!existing || !p[k] || (k === "stage" && p.stage === "draft") || (k === "cat" && p.cat === "other")) p[k] = v; });
  if (!p.name) p.name = c.name;
  if (p.pv && p.pv.fields) [["propName", "name"], ["agency", "agency"], ["areaForest", "areaForest"], ["propNo", "propNo"], ["swNo", "swNo"], ["villages", "villages"], ["range", "range"]]
    .forEach(([k, pk]) => { const f = p.pv.fields[k]; if (f && p[pk] && String(f.v) !== String(p[pk])) { f.v = p[pk]; f.src = "फ़ोल्डर आयात (जाँचा गया)"; } });
  if (!PROJ_PORTALS.includes(p.portal)) p.portal = st.portal;
  p.srcFolder = c.name;
  const files = caseNew(c); let docs = 0, layers = 0, fail = 0;
  for (const [j, f] of files.entries()) {
    cmsg("प्रकरण " + n + " / " + total + " · " + c.name + " · फ़ाइल " + (j + 1) + " / " + files.length);
    try {
      const up = await api("/api/docs/ingest", { method: "POST", json: { root: c.path, path: f.path } });
      if (GEO.includes(f.ext)) {
        const g = G(), blob = await (await fetch(up.url, { credentials: "same-origin" })).blob();
        const feats = await g.readGeoFile(new File([blob], up.name)), stats = g.analyse(feats);
        (p.layers = p.layers || []).push({ id: uid(), name: f.rel.replace(/\.(kml|kmz|geojson|json)$/i, ""), fileName: up.name, fileUrl: up.url, fileId: up.id, role: c.roles[f.rel] || "proposal", date: today, stats, geo: g.toGeo(feats, 1500), srcHash: f.hash });
        layers++;
      } else { (p.docs = p.docs || []).push({ id: uid(), name: f.rel, url: up.url, date: f.mtime || today, srcHash: f.hash, srcPath: c.name + "/" + f.rel, dcat: (c.pv && c.pv.dcats && c.pv.dcats[f.rel]) || "" }); docs++; }
    } catch (e) { fail++; }
  }
  (p.timeline = p.timeline || []).push({ id: uid(), date: today, stage: p.stage, note: "फ़ोल्डर “" + c.name + "” से आयात: " + docs + " दस्तावेज़" + (layers ? ", " + layers + " नक्शा परत" : "") });
  await put(p);
  return [(existing ? "मौजूदा प्रकरण में जुड़ा: " : "नया प्रकरण बना: ") + docs + " दस्तावेज़" + (layers ? ", " + layers + " नक्शे" : "") + (fail ? " · " + fail + " फ़ाइलें नहीं जुड़ीं" : ""), "fca/" + p.id, !existing];
}
const PROJ_PORTALS = ["offline", "p1", "p2"];
async function importCases() {
  const L = st.cases.list.filter(c => c.sel && c.state === "read");
  st.busy = true; refreshCaseBar(); let made = 0, added = 0, fail = 0;
  for (const [n, c] of L.entries()) {
    try { const [msg, link, isNew] = await importCase(c, n + 1, L.length); c.state = "done"; c.msg = msg; c.link = link; c.sel = false; if (isNew) made++; else added++; }
    catch (e) { c.msg = "आयात नहीं हुआ: " + (e.message || "त्रुटि"); fail++; }
    rerenderCase(c);
  }
  st.busy = false; await D.sync();
  const by = {}; if (made) by["fcp-new"] = made; if (added) by["fcp-doc"] = added;
  st.report = { ok: made + added, fail, by, cases: true }; render(); toast((made + added) + " प्रकरण आयात हुए");
}
function bindCases(el) {
  if (!st.cases) return;
  const a = $("#dimp-call"), z = $("#dimp-cnone"), go = $("#dimp-cgo");
  if (a) a.onclick = () => { st.cases.list.forEach(c => { if (c.state === "read") c.sel = true; }); render(); };
  if (z) z.onclick = () => { st.cases.list.forEach(c => c.sel = false); render(); };
  if (go) go.onclick = importCases;
  const list = el.querySelector(".dimp-list.cases"); if (!list) return;
  const caseOf = t => { const d = t.closest(".dimp-row"); return d ? st.cases.list[+d.dataset.c] : null; };
  list.addEventListener("input", e => { const c = caseOf(e.target), k = e.target.dataset.k; if (c && k && CASE_KEYS.includes(k)) c.f[k] = e.target.value; });
  list.addEventListener("change", e => {
    const c = caseOf(e.target); if (!c) return;
    if (e.target.dataset.role) { c.roles[e.target.dataset.role] = e.target.value; return; }
    const k = e.target.dataset.k; if (!k) return;
    if (k === "sel") { c.sel = e.target.checked; e.target.closest(".dimp-row").classList.toggle("sel", c.sel); refreshCaseBar(); return; }
    if (k === "match") { c.match = e.target.value; rerenderCase(c); return; }
    if (CASE_KEYS.includes(k)) c.f[k] = e.target.value;
  });
}

/* ------------------------------------------------------------------ events */
function bind() {
  const el = root();
  el.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { if (st.busy || st.scanning) return; st.path = $("#dimp-path").value.trim(); st.mode = b.dataset.mode; st.msg = ""; st.report = null;
    if (st.mode === "cases" && /parivesh[\s_-]*1(?!\d)|parivesh[\s_-]*i\b/i.test(st.path)) st.portal = "p1"; else if (st.mode === "cases" && /offline|ऑफ़लाइन/i.test(st.path)) st.portal = "offline";
    render(); });
  const ps = $("#dimp-portal"); if (ps) ps.onchange = () => { st.portal = ps.value; };
  $("#dimp-scan").onclick = scan;
  $("#dimp-path").onkeydown = e => { if (e.key === "Enter") scan(); };
  el.querySelectorAll("[data-path]").forEach(b => b.onclick = () => { $("#dimp-path").value = b.dataset.path; scan(); });
  if (st.mode === "cases") { bindCases(el); return; }
  if (!st.res) return;
  el.querySelectorAll("[data-show]").forEach(b => b.onclick = () => { st.show = b.dataset.show; render(); });
  $("#dimp-all").onclick = () => { st.rows.forEach(r => { if (r.state !== "done" && r.file.problem !== "too_large" && (st.show === "all" || !r.dup)) r.sel = true; }); render(); };
  $("#dimp-none").onclick = () => { st.rows.forEach(r => r.sel = false); render(); };
  $("#dimp-go").onclick = importSelected;
  const a = $("#dimp-ai"); if (a) a.onclick = () => readAI(st.rows.filter(r => r.sel && r.state !== "done" && r.file.problem !== "too_large" && ![".kml", ".kmz", ".geojson"].includes(r.file.ext)));
  const list = el.querySelector(".dimp-list"); if (!list) return;
  const rowOf = t => { const d = t.closest(".dimp-row"); return d ? st.rows[+d.dataset.i] : null; };
  list.addEventListener("input", e => { const r = rowOf(e.target), k = e.target.dataset.k; if (!r || !k || k === "sel" || k === "kind" || k === "target") return; r.f[k] = e.target.value; });
  list.addEventListener("change", e => {
    const r = rowOf(e.target), k = e.target.dataset.k; if (!r || !k) return;
    if (k === "sel") { r.sel = e.target.checked; e.target.closest(".dimp-row").classList.toggle("sel", r.sel); refreshBar(); return; }
    if (k === "kind") { r.kind = e.target.value; if (r.kind === "fcp-doc" || r.kind === "layer") r.target = matchProject(r.file.text, r.f.propNo); else if (r.kind === "fra-doc") r.target = matchClaim(r.file.text, r.f.claimant); else r.target = "";
      if (r.kind === "skip") r.sel = false; else if (!r.dup) r.sel = true; r.msg = ""; r.state = ""; rerenderRow(r); refreshBar(); return; }
    if (k === "target") { r.target = e.target.value; r.msg = ""; r.state = ""; rerenderRow(r); return; }
    r.f[k] = e.target.value;
  });
  list.addEventListener("click", e => { const b = e.target.closest("[data-ai]"); if (!b) return; const r = rowOf(b); if (r && !st.busy) readAI([r]); });
}

D.HOOKS.route.push(v => { const was = current; current = v; if (v === "docs" && was !== "docs") render(); });
D.HOOKS.render.push(() => { if (current === "docs" && !st.res && !st.cases && !st.busy && !st.scanning) render(); });
D.route();
})();

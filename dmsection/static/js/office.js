/* Office documents: a Word-like editor (wdoc) and an Excel-like spreadsheet (wsheet), with a document library.
   Records: wdoc {title, folder, sec, html}, wsheet {title, folder, sec, sheets:[{name, cells:{A1:{v,f,b,i,al,bg}}, rows, cols, widths}]}.
   Files: .docx / .xlsx made and read by the server (dmsection/office.py); formulas stay formulas in .xlsx. */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { $, esc, fmt, isoToday, uid, toast, api, put, del, ico } = D;
const SECS = [["", "— शाखा —"], ["tech", "तकनीकी"], ["exp", "व्यय"], ["estab", "स्थापना"], ["hc", "मुख्य लिपिक"], ["campa", "कैम्पा"], ["rev", "राजस्व"], ["audit", "अंकेक्षण"], ["rti", "सूचना का अधिकार"]];
const SECN = Object.fromEntries(SECS);
const OFFICE = "कार्यालय वनमण्डलाधिकारी, रायगढ़ वनमण्डल, रायगढ़ (छ.ग.)";
let current = "", curId = "";
const lib = { type: "", sec: "", folder: "", q: "" };
const docs = () => D.of("wdoc").concat(D.of("wsheet")).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
const get = id => D.items().find(x => x.id === id);
const when = d => { if (!d) return ""; const t = new Date(d > 1e12 ? d : d * 1000); return t.toLocaleDateString("hi-IN", { day: "numeric", month: "short", year: "numeric" }) + " " + t.toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" }); };
const opts = (list, v) => list.map(([k, l]) => '<option value="' + esc(k) + '"' + (k === v ? " selected" : "") + ">" + esc(l) + "</option>").join("");

/* ------------------------------------------------------------------ templates */
const today = () => fmt(isoToday());
const W_TPL = [
  ["blank", "खाली दस्तावेज़", "note", () => "<p><br></p>"],
  ["letter", "शासकीय पत्र", "mail", () => '<p style="text-align:center"><b><u>' + OFFICE + '</u></b></p><p style="text-align:center">ई-मेल: dforaigarh@gmail.com · दूरभाष: 07762-222xxx</p>' +
    '<p>क्रमांक / तक. / ........ / 2026&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;रायगढ़, दिनांक ' + today() + '</p><p>प्रति,</p><p style="margin-left:40px">........................<br>........................</p>' +
    '<p><b>विषय :- </b>........................ बाबत्।</p><p><b>संदर्भ :- </b>........................</p><p>उपरोक्त विषयांतर्गत लेख है कि ........................</p><p>अतः ........................</p>' +
    '<p style="text-align:right"><br><br><b>वनमण्डलाधिकारी</b><br>रायगढ़ वनमण्डल, रायगढ़</p><p>पृ. क्रमांक / तक. / ........ / 2026&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;रायगढ़, दिनांक ' + today() + '</p><p>प्रतिलिपि :-</p><ol><li>........................ की ओर सूचनार्थ।</li></ol>'],
  ["order", "कार्यालय आदेश", "badge", () => '<p style="text-align:center"><b><u>' + OFFICE + '</u></b></p><p style="text-align:center"><b>// आदेश //</b></p><p>क्रमांक / स्था. / ........ / 2026&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;रायगढ़, दिनांक ' + today() + '</p>' +
    '<p>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;प्रशासकीय कार्य सुविधा की दृष्टि से ........................ को तत्काल प्रभाव से ........................ किया जाता है।</p><p>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;यह आदेश तत्काल प्रभावशील होगा।</p><p style="text-align:right"><br><br><b>वनमण्डलाधिकारी</b><br>रायगढ़ वनमण्डल, रायगढ़</p>'],
  ["memo", "ज्ञापन / परिपत्र", "clip", () => '<p style="text-align:center"><b><u>' + OFFICE + '</u></b></p><p style="text-align:center"><b>// ज्ञापन //</b></p><p>क्रमांक / ........ / 2026&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;रायगढ़, दिनांक ' + today() + '</p><p>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;........................</p><p style="text-align:right"><br><br><b>वनमण्डलाधिकारी</b><br>रायगढ़ वनमण्डल, रायगढ़</p>'],
  ["minutes", "बैठक का कार्यवृत्त", "users", () => '<p style="text-align:center"><b><u>' + OFFICE + '</u></b></p><h2 style="text-align:center">बैठक का कार्यवृत्त</h2><p><b>दिनांक :</b> ' + today() + ' &nbsp;&nbsp; <b>समय :</b> ........ &nbsp;&nbsp; <b>स्थान :</b> ........</p><p><b>अध्यक्षता :</b> वनमण्डलाधिकारी, रायगढ़</p>' +
    '<p><b>उपस्थित अधिकारी / कर्मचारी :</b></p><ol><li>........</li></ol><table><tbody><tr><th>क्र.</th><th>विषय</th><th>निर्णय</th><th>ज़िम्मेदारी</th><th>समय सीमा</th></tr><tr><td>1</td><td></td><td></td><td></td><td></td></tr><tr><td>2</td><td></td><td></td><td></td><td></td></tr></tbody></table><p style="text-align:right"><br><br><b>वनमण्डलाधिकारी</b><br>रायगढ़ वनमण्डल, रायगढ़</p>'],
  ["report", "प्रगति प्रतिवेदन", "grid", () => '<p style="text-align:center"><b><u>' + OFFICE + '</u></b></p><h2 style="text-align:center">मासिक प्रगति प्रतिवेदन – माह ........ 2026</h2><p><b>1. सारांश :</b> ........</p>' +
    '<table><tbody><tr><th>क्र.</th><th>कार्य / गतिविधि</th><th>वार्षिक लक्ष्य</th><th>माह में उपलब्धि</th><th>कुल उपलब्धि</th><th>टिप्पणी</th></tr><tr><td>1</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>2</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>3</td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table><p><b>2. समस्याएँ / सुझाव :</b> ........</p><p style="text-align:right"><br><b>वनमण्डलाधिकारी</b><br>रायगढ़ वनमण्डल, रायगढ़</p>'],
];
const C = (v, o) => Object.assign({ v }, o || {});
function gridSheet(name, head, rows, foot) {
  const cells = {}; const L = i => String.fromCharCode(65 + i);
  head.forEach((h, i) => cells[L(i) + "1"] = C(h, { b: 1, bg: "#DCEDE3", al: "center" }));
  rows.forEach((r, j) => r.forEach((v, i) => { if (v === "" || v == null) return; cells[L(i) + (j + 2)] = String(v).startsWith("=") ? { f: v, v: "" } : C(v); }));
  if (foot) foot.forEach((v, i) => { if (v === "" || v == null) return; const ref = L(i) + (rows.length + 2); cells[ref] = String(v).startsWith("=") ? { f: v, v: "", b: 1 } : C(v, { b: 1 }); });
  return { name, cells, rows: Math.max(40, rows.length + 15), cols: Math.max(12, head.length + 3), widths: { A: 60, B: 260 }, freeze: 1 };
}
const S_TPL = [
  ["blank", "खाली शीट", "grid", () => [{ name: "Sheet1", cells: {}, rows: 50, cols: 15, widths: {} }]],
  ["progress", "मासिक प्रगति", "check", () => [gridSheet("प्रगति", ["क्र.", "कार्य / गतिविधि", "इकाई", "वार्षिक लक्ष्य", "माह में उपलब्धि", "कुल उपलब्धि", "प्रगति %", "टिप्पणी"],
    [1, 2, 3, 4, 5].map(i => [i, "", "", "", "", "", "=IF(D" + (i + 1) + ">0,ROUND(F" + (i + 1) + "/D" + (i + 1) + "*100,1),\"\")", ""]), ["", "योग", "", "=SUM(D2:D6)", "=SUM(E2:E6)", "=SUM(F2:F6)", "=IF(D7>0,ROUND(F7/D7*100,1),\"\")", ""])]],
  ["budget", "बजट / व्यय विवरण", "rupee", () => [gridSheet("व्यय", ["क्र.", "बजट मद", "आवंटन (₹)", "व्यय (₹)", "शेष (₹)", "व्यय %"],
    [1, 2, 3, 4, 5, 6].map(i => [i, "", "", "", "=C" + (i + 1) + "-D" + (i + 1), "=IF(C" + (i + 1) + ">0,ROUND(D" + (i + 1) + "/C" + (i + 1) + "*100,1),\"\")"]), ["", "कुल", "=SUM(C2:C7)", "=SUM(D2:D7)", "=SUM(E2:E7)", "=IF(C8>0,ROUND(D8/C8*100,1),\"\")"])]],
  ["attendance", "उपस्थिति पंजी", "users", () => { const days = Array.from({ length: 15 }, (_, i) => String(i + 1)); const s = gridSheet("उपस्थिति", ["क्र.", "नाम", "पद", ...days, "उपस्थित दिवस"],
    [1, 2, 3, 4, 5, 6, 7, 8].map(i => [i, "", "", ...days.map(() => ""), "=COUNTIF(D" + (i + 1) + ":R" + (i + 1) + ",\"P\")"])); s.widths = { A: 50, B: 200, C: 140 }; return [s]; }],
  ["stock", "भंडार / स्टॉक पंजी", "folder", () => [gridSheet("भंडार", ["क्र.", "सामग्री", "इकाई", "पूर्व शेष", "प्राप्त", "जारी", "वर्तमान शेष", "टिप्पणी"],
    [1, 2, 3, 4, 5].map(i => [i, "", "", "", "", "", "=D" + (i + 1) + "+E" + (i + 1) + "-F" + (i + 1), ""]))]],
  ["vehicle", "वाहन लॉग बुक", "pin", () => [gridSheet("लॉग बुक", ["दिनांक", "यात्रा का उद्देश्य", "से", "तक", "प्रारंभ मीटर", "अंतिम मीटर", "कुल कि.मी.", "डीज़ल (ली.)", "हस्ताक्षर"],
    [2, 3, 4, 5, 6].map(r => ["", "", "", "", "", "", "=IF(F" + r + ">0,F" + r + "-E" + r + ",\"\")", "", ""]), ["", "योग", "", "", "", "", "=SUM(G2:G6)", "=SUM(H2:H6)", ""])]],
];

/* ------------------------------------------------------------------ library */
function libHTML() {
  const all = docs(), folders = [...new Set(all.map(d => d.folder).filter(Boolean))].sort();
  const L = all.filter(d => (!lib.type || d.kind === lib.type) && (!lib.sec || d.sec === lib.sec) && (!lib.folder || d.folder === lib.folder) &&
    (!lib.q || (d.title + " " + (d.folder || "") + " " + (d.kind === "wdoc" ? String(d.html || "").replace(/<[^>]+>/g, " ") : "")).toLowerCase().includes(lib.q.toLowerCase())));
  const nW = all.filter(d => d.kind === "wdoc").length, nS = all.length - nW;
  return '<div class="head"><div class="sechead"><span class="chip big c-hc">' + ico("note", "ic") + '</span><div><div class="label">Office documents · Word & Excel</div><h1>दस्तावेज़ केंद्र</h1>' +
    '<p class="meta">ऐप के अंदर Word जैसे दस्तावेज़ और Excel जैसी शीट बनाएँ, सहेजें, साथियों के साथ इस्तेमाल करें और .docx / .xlsx में डाउनलोड करें। अपनी Word / Excel फ़ाइलें भी यहीं खोलकर बदल सकते हैं।</p></div></div>' +
    '<div class="actions"><button class="primary" data-onew="wdoc:blank">' + ico("plus") + 'नया Word दस्तावेज़</button><button class="primary" data-onew="wsheet:blank">' + ico("plus") + 'नई Excel शीट</button>' +
    '<label class="btn" for="of-up">' + ico("folder") + '.docx / .xlsx फ़ाइल खोलें</label><input type="file" id="of-up" hidden multiple accept=".docx,.xlsx,.xlsm,.csv"></div></div>' +
    '<p class="status" id="of-msg" hidden></p>' +
    '<div class="grid two of-tpls"><div class="panel"><div class="label">' + ico("note") + 'Word templates</div><div class="of-tgrid">' + W_TPL.map(t => '<button class="of-t" data-onew="wdoc:' + t[0] + '">' + ico(t[2]) + '<span>' + esc(t[1]) + '</span></button>').join("") + '</div></div>' +
    '<div class="panel"><div class="label">' + ico("grid") + 'Excel templates</div><div class="of-tgrid">' + S_TPL.map(t => '<button class="of-t xl" data-onew="wsheet:' + t[0] + '">' + ico(t[2]) + '<span>' + esc(t[1]) + '</span></button>').join("") + '</div></div></div>' +
    '<div class="panel" style="margin-top:16px"><div class="regtools" style="flex-wrap:wrap;gap:8px"><div class="label" style="flex:1 1 200px">' + ico("folder") + 'सभी दस्तावेज़ <span class="meta">(' + nW + ' Word · ' + nS + ' Excel)</span></div>' +
    '<select id="of-ft">' + opts([["", "सभी प्रकार"], ["wdoc", "Word"], ["wsheet", "Excel"]], lib.type) + '</select><select id="of-fs">' + opts([["", "सभी शाखाएँ"], ...SECS.slice(1)], lib.sec) + '</select>' +
    '<select id="of-ff">' + opts([["", "सभी फ़ोल्डर"], ...folders.map(f => [f, f])], lib.folder) + '</select><input type="search" id="of-q" placeholder="नाम या लिखे शब्द से खोजें" value="' + esc(lib.q) + '" style="max-width:240px"></div>' +
    (L.length ? '<div class="tablewrap"><table class="reg"><thead><tr><th>दस्तावेज़</th><th>फ़ोल्डर</th><th>शाखा</th><th>अंतिम बदलाव</th><th></th></tr></thead><tbody>' + L.map(d => '<tr data-oid="' + esc(d.id) + '"><td><a href="#' + d.kind + '/' + esc(d.id) + '" class="of-name"><span class="of-ic ' + d.kind + '">' + (d.kind === "wdoc" ? "W" : "X") + '</span><b>' + esc(d.title || "(बिना नाम)") + '</b></a></td>' +
      '<td>' + esc(d.folder || "—") + '</td><td>' + esc(SECN[d.sec || ""] && d.sec ? SECN[d.sec] : "—") + '</td><td class="meta">' + esc(when(d.updatedAt)) + (d.by ? " · " + esc(d.by) : "") + '</td>' +
      '<td class="act"><div class="actions"><a class="btn sm" href="#' + d.kind + '/' + esc(d.id) + '">खोलें</a><button class="sm" data-odl>' + (d.kind === "wdoc" ? ".docx" : ".xlsx") + '</button><button class="sm ghost" data-ocp title="कॉपी बनाएँ">कॉपी</button><button class="sm ghost" data-odel>हटाएँ</button></div></td></tr>').join("") + '</tbody></table></div>'
      : '<div class="empty"><b>' + (all.length ? "इस फ़िल्टर में कोई दस्तावेज़ नहीं" : "अभी कोई दस्तावेज़ नहीं") + '</b>ऊपर से नया दस्तावेज़ या template चुनें, या अपनी .docx / .xlsx फ़ाइल खोलें।</div>') + '</div>';
}
async function createDoc(kind, tpl, extra) {
  const t = (kind === "wdoc" ? W_TPL : S_TPL).find(x => x[0] === tpl) || (kind === "wdoc" ? W_TPL : S_TPL)[0];
  const rec = { id: uid(), kind, title: (extra && extra.title) || (tpl === "blank" ? (kind === "wdoc" ? "नया दस्तावेज़" : "नई शीट") : t[1]) + " " + today(), folder: (extra && extra.folder) || "", sec: (extra && extra.sec) || "",
    by: (D.user() || {}).name || "", createdAt: Date.now() };
  if (kind === "wdoc") rec.html = (extra && extra.html) || t[3](); else rec.sheets = (extra && extra.sheets) || t[3]();
  await put(rec); location.hash = kind + "/" + rec.id; return rec;
}
async function download(d) {
  try {
    const r = await fetch(d.kind === "wdoc" ? "/api/office/docx" : "/api/office/xlsx", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Requested-With": "dm-app" },
      body: JSON.stringify(d.kind === "wdoc" ? { title: d.title, html: d.html } : { title: d.title, sheets: withValues(d.sheets) }) });
    if (!r.ok) { let m = "फ़ाइल नहीं बनी"; try { m = (await r.json()).message || m; } catch (e) { /* not json */ } throw { message: m }; }
    const ascii = String(d.title || "").replace(/[^A-Za-z0-9 _.-]+/g, " ").trim().replace(/\s+/g, "-").slice(0, 60);
    const name = (ascii || (d.kind === "wdoc" ? "Dastavez" : "Sheet")) + "-" + isoToday() + (d.kind === "wdoc" ? ".docx" : ".xlsx");
    D.downloadFile(name, await r.blob()); toast(name + " डाउनलोड हुई");
  } catch (e) { toast(e.message || "फ़ाइल नहीं बनी"); }
}
async function importFiles(files) {
  const msg = $("#of-msg");
  for (const f of files) {
    D.say(msg, "“" + f.name + "” खोली जा रही है…");
    try { const fd = new FormData(); fd.append("file", f); const r = await api("/api/office/import", { method: "POST", body: fd });
      await createDoc(r.kind, "blank", r.kind === "wdoc" ? { title: r.title, html: r.html || "<p><br></p>" } : { title: r.title, sheets: r.sheets });
      D.say(msg, "“" + f.name + "” खुल गई।"); }
    catch (e) { D.say(msg, "“" + f.name + "”: " + (e.message || "नहीं खुली")); }
  }
}
function renderLib() {
  const el = $("#office-root"); if (!el) return;
  el.innerHTML = libHTML();
  el.querySelectorAll("[data-onew]").forEach(b => b.onclick = () => { const [k, t] = b.dataset.onew.split(":"); createDoc(k, t); });
  $("#of-up").onchange = e => { const fs = Array.from(e.target.files); e.target.value = ""; importFiles(fs); };
  [["of-ft", "type"], ["of-fs", "sec"], ["of-ff", "folder"]].forEach(([id, k]) => $("#" + id).onchange = e => { lib[k] = e.target.value; renderLib(); });
  $("#of-q").oninput = e => { lib.q = e.target.value; const pos = e.target.selectionStart; renderLib(); const n = $("#of-q"); n.focus(); n.setSelectionRange(pos, pos); };
  el.querySelectorAll("tr[data-oid]").forEach(tr => { const d = get(tr.dataset.oid); if (!d) return;
    tr.querySelector("[data-odl]").onclick = () => download(d);
    tr.querySelector("[data-ocp]").onclick = async () => { const c = JSON.parse(JSON.stringify(d)); delete c.updatedAt; c.id = uid(); c.title = d.title + " (कॉपी)"; c.createdAt = Date.now(); await put(c); toast("कॉपी बनी"); };
    let arm = false; tr.querySelector("[data-odel]").onclick = e => { if (!arm) { arm = true; e.currentTarget.textContent = "पक्का?"; return; } del(d.id); toast("दस्तावेज़ हटाया गया"); }; });
}

/* ------------------------------------------------------------------ Word editor */
let wTimer = null, wDirty = false;
function metaBar(d) {
  return '<input class="of-title" id="of-title" value="' + esc(d.title || "") + '" aria-label="दस्तावेज़ का नाम">' +
    '<input id="of-folder" list="of-folders" placeholder="फ़ोल्डर (जैसे: पत्र 2026)" value="' + esc(d.folder || "") + '" style="max-width:200px"><datalist id="of-folders">' + [...new Set(docs().map(x => x.folder).filter(Boolean))].map(f => '<option value="' + esc(f) + '">').join("") + '</datalist>' +
    '<select id="of-sec">' + opts(SECS, d.sec || "") + '</select><span class="meta" id="of-save">सहेजा गया</span>';
}
const TB = [
  ["undo", "↶", "पूर्ववत (Ctrl+Z)"], ["redo", "↷", "फिर से (Ctrl+Y)"], "|",
  ["block", null], ["font", null], ["size", null], "|",
  ["bold", "<b>B</b>", "बोल्ड (Ctrl+B)"], ["italic", "<i>I</i>", "इटैलिक (Ctrl+I)"], ["underline", "<u>U</u>", "रेखांकित (Ctrl+U)"], ["strikeThrough", "<s>S</s>", "काटें"],
  ["color", null], ["hilite", null], "|",
  ["justifyLeft", "⇤", "बाएँ"], ["justifyCenter", "≡", "बीच में"], ["justifyRight", "⇥", "दाएँ"], ["justifyFull", "☰", "दोनों ओर"], "|",
  ["insertUnorderedList", "• सूची", "बिंदु सूची"], ["insertOrderedList", "1. सूची", "क्रमांक सूची"], ["outdent", "⇠", "इंडेंट कम"], ["indent", "⇢", "इंडेंट"], "|",
  ["table", "▦ तालिका", "तालिका जोड़ें"], ["hr", "―", "रेखा"], ["pagebreak", "⤓ पेज", "नया पेज"], ["date", "📅 दिनांक", "आज की तारीख"], ["find", "🔍 खोजें / बदलें", "खोजें और बदलें"], ["removeFormat", "⌫ फ़ॉर्मेट", "फ़ॉर्मेटिंग हटाएँ"],
];
function wordHTML(d) {
  const tb = TB.map(t => {
    if (t === "|") return '<span class="of-sep"></span>';
    if (t[0] === "block") return '<select data-wb title="शैली"><option value="P">सामान्य</option><option value="H1">शीर्षक 1</option><option value="H2">शीर्षक 2</option><option value="H3">शीर्षक 3</option></select>';
    if (t[0] === "font") return '<select data-wf title="फ़ॉन्ट"><option value="Mukta">Mukta</option><option value="Tiro Devanagari Hindi">Tiro Devanagari</option><option value="Mangal">Mangal</option><option value="Arial">Arial</option><option value="Times New Roman">Times New Roman</option></select>';
    if (t[0] === "size") return '<select data-ws title="आकार"><option value="">आकार</option><option value="2">10</option><option value="3">12</option><option value="4">14</option><option value="5">18</option><option value="6">24</option></select>';
    if (t[0] === "color") return '<label class="of-col" title="अक्षर का रंग">A<input type="color" data-wc value="#000000"></label>';
    if (t[0] === "hilite") return '<label class="of-col hl" title="हाइलाइट">▇<input type="color" data-wh value="#fff59d"></label>';
    return '<button type="button" class="of-b" data-wcmd="' + t[0] + '" title="' + esc(t[2]) + '">' + t[1] + '</button>';
  }).join("");
  return '<div class="of-top"><a class="btn sm ghost" href="#office">← दस्तावेज़ केंद्र</a>' + metaBar(d) +
    '<span class="sp"></span><button class="sm" id="of-print">' + ico("note") + 'प्रिंट / PDF</button><button class="sm primary" id="of-dl">' + ico("folder") + 'Word (.docx)</button></div>' +
    '<div class="of-tb" role="toolbar">' + tb + '</div>' +
    '<div class="of-find" id="of-find" hidden><input id="of-fq" placeholder="खोजें"><input id="of-fr" placeholder="इससे बदलें"><button class="sm" id="of-fn">अगला</button><button class="sm" id="of-fa">सब बदलें</button><span class="meta" id="of-fm"></span></div>' +
    '<div class="of-desk"><div class="of-page" id="of-page" contenteditable="true" spellcheck="false">' + (d.html || "<p><br></p>") + '</div></div>' +
    '<div class="of-foot"><span id="of-wc"></span><span class="meta">Ctrl+B / I / U · Ctrl+S सहेजें · Ctrl+P प्रिंट</span></div>';
}
function wordCount() { const t = ($("#of-page").innerText || "").trim(); $("#of-wc").textContent = (t ? t.split(/\s+/).length : 0) + " शब्द · " + t.length + " अक्षर"; }
function markDirty(saveFn) { wDirty = true; const s = $("#of-save"); if (s) s.textContent = "बदलाव हो रहे हैं…"; clearTimeout(wTimer); wTimer = setTimeout(saveFn, 1200); }
async function saveWord() {
  clearTimeout(wTimer); const d = get(curId); if (!d || !$("#of-page")) return;
  const c = { ...d, html: $("#of-page").innerHTML, title: $("#of-title").value.trim() || "बिना नाम", folder: $("#of-folder").value.trim(), sec: $("#of-sec").value, by: (D.user() || {}).name || d.by || "" };
  delete c.updatedAt; wDirty = false; await put(c); const s = $("#of-save"); if (s) s.textContent = "सहेजा गया " + new Date().toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" });
}
function renderWord(d) {
  const el = $("#wdoc-root"); el.innerHTML = wordHTML(d); const pg = $("#of-page");
  const cmd = (c, v) => { pg.focus(); document.execCommand(c, false, v); markDirty(saveWord); };
  el.querySelectorAll("[data-wcmd]").forEach(b => b.onmousedown = e => e.preventDefault());
  el.querySelectorAll("[data-wcmd]").forEach(b => b.onclick = () => {
    const c = b.dataset.wcmd;
    if (c === "table") { const r = Math.max(1, Math.min(50, parseInt(prompt("कितनी पंक्तियाँ?", "4")) || 0)), k = Math.max(1, Math.min(12, parseInt(prompt("कितने कॉलम?", "4")) || 0)); if (!r || !k) return;
      cmd("insertHTML", '<table><tbody>' + Array.from({ length: r }, (_, i) => '<tr>' + Array.from({ length: k }, () => i ? "<td><br></td>" : "<th><br></th>").join("") + '</tr>').join("") + '</tbody></table><p><br></p>'); return; }
    if (c === "hr") return cmd("insertHorizontalRule");
    if (c === "pagebreak") return cmd("insertHTML", '<div class="pagebreak" contenteditable="false"></div><p><br></p>');
    if (c === "date") return cmd("insertText", today());
    if (c === "find") { const f = $("#of-find"); f.hidden = !f.hidden; if (!f.hidden) $("#of-fq").focus(); return; }
    cmd(c);
  });
  el.querySelector("[data-wb]").onchange = e => cmd("formatBlock", e.target.value);
  el.querySelector("[data-wf]").onchange = e => cmd("fontName", e.target.value);
  el.querySelector("[data-ws]").onchange = e => { if (e.target.value) cmd("fontSize", e.target.value); e.target.value = ""; };
  el.querySelector("[data-wc]").oninput = e => cmd("foreColor", e.target.value);
  el.querySelector("[data-wh]").oninput = e => cmd("hiliteColor", e.target.value);
  pg.addEventListener("input", () => { markDirty(saveWord); wordCount(); });
  pg.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveWord(); } });
  pg.addEventListener("paste", e => { const h = e.clipboardData && e.clipboardData.getData("text/html"); if (h && /mso-|urn:schemas-microsoft/.test(h)) { e.preventDefault(); document.execCommand("insertHTML", false, cleanWord(h)); } });
  ["of-title", "of-folder", "of-sec"].forEach(id => $("#" + id).addEventListener("change", saveWord));
  $("#of-dl").onclick = async () => { await saveWord(); download(get(curId)); };
  $("#of-print").onclick = () => { saveWord(); window.print(); };
  // find & replace
  $("#of-fn").onclick = () => { const q = $("#of-fq").value; if (!q) return; pg.focus(); if (!window.find || !window.find(q, false, false, true)) $("#of-fm").textContent = "नहीं मिला"; else $("#of-fm").textContent = ""; };
  $("#of-fa").onclick = () => { const q = $("#of-fq").value, r = $("#of-fr").value; if (!q) return; let n = 0;
    const walk = node => { if (node.nodeType === 3) { const parts = node.nodeValue.split(q); if (parts.length > 1) { n += parts.length - 1; node.nodeValue = parts.join(r); } } else node.childNodes.forEach(walk); };
    walk(pg); $("#of-fm").textContent = n + " जगह बदला"; markDirty(saveWord); };
  wordCount();
}
function cleanWord(h) { // text pasted from MS Word: keep structure, drop Office markup
  return h.replace(/<!--[\s\S]*?-->/g, "").replace(/<(\/?)(o|w|v|m):[^>]*>/g, "").replace(/<(meta|link|style|xml)[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<(meta|link)[^>]*>/gi, "")
    .replace(/\s(class|lang|mso-[\w-]+)="[^"]*"/gi, "").replace(/style="[^"]*"/gi, m => { const keep = (m.match(/(text-align|font-weight|font-style|text-decoration)\s*:[^;"]+/gi) || []).join(";"); return keep ? 'style="' + keep + '"' : ""; });
}

/* ------------------------------------------------------------------ spreadsheet engine */
const colName = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const colIdx = s => s.split("").reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const parseRef = r => { const m = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(r); return m ? [colIdx(m[1]), +m[2] - 1] : null; };
const refOf = (c, r) => colName(c) + (r + 1);
class FormulaError extends Error {}
function evaluate(sheet) {
  const cache = {}, stack = new Set(), cells = sheet.cells;
  const raw = ref => cells[ref];
  function val(ref) {
    if (ref in cache) return cache[ref];
    const c = raw(ref); if (!c) return "";
    if (!c.f) { const v = c.v; if (v === "" || v == null) return ""; const n = typeof v === "number" ? v : (/^-?\d+(\.\d+)?$/.test(String(v).trim()) ? +v : v); return n; }
    if (stack.has(ref)) throw new FormulaError("#CYCLE");
    stack.add(ref); let out;
    try { out = run(c.f.slice(1)); } catch (e) { out = e instanceof FormulaError ? e.message : "#ERR"; }
    stack.delete(ref); cache[ref] = out; return out;
  }
  function range(a, b) { const p = parseRef(a), q = parseRef(b); if (!p || !q) throw new FormulaError("#REF");
    const out = []; for (let r = Math.min(p[1], q[1]); r <= Math.max(p[1], q[1]); r++) for (let c = Math.min(p[0], q[0]); c <= Math.max(p[0], q[0]); c++) out.push(val(refOf(c, r))); return out; }
  const num = v => { if (Array.isArray(v)) v = v[0]; if (v === "" || v == null) return 0; if (typeof v === "boolean") return v ? 1 : 0; const n = +v; if (isNaN(n)) throw new FormulaError("#VALUE"); return n; };
  const flat = args => args.flat(Infinity);
  const nums = args => flat(args).filter(v => typeof v === "number" || (v !== "" && v != null && !isNaN(+v) && typeof v !== "boolean")).map(Number);
  const crit = (v, c) => { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)); const op = m[1] || "=", t = m[2]; const a = isNaN(+v) || v === "" ? String(v).toLowerCase() : +v, b = isNaN(+t) || t === "" ? t.toLowerCase() : +t;
    return op === "=" ? a == b : op === "<>" ? a != b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b; };
  const FN = {
    SUM: a => nums(a).reduce((s, x) => s + x, 0), AVERAGE: a => { const n = nums(a); if (!n.length) throw new FormulaError("#DIV/0!"); return n.reduce((s, x) => s + x, 0) / n.length; },
    MIN: a => { const n = nums(a); return n.length ? Math.min(...n) : 0; }, MAX: a => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
    COUNT: a => nums(a).length, COUNTA: a => flat(a).filter(v => v !== "" && v != null).length, COUNTBLANK: a => flat(a).filter(v => v === "" || v == null).length,
    ROUND: a => { const p = Math.pow(10, num(a[1] || 0)); return Math.round(num(a[0]) * p) / p; }, ABS: a => Math.abs(num(a[0])), INT: a => Math.floor(num(a[0])), SQRT: a => Math.sqrt(num(a[0])), POWER: a => Math.pow(num(a[0]), num(a[1])), MOD: a => num(a[0]) % num(a[1]),
    IF: a => (Array.isArray(a[0]) ? a[0][0] : a[0]) ? (a[1] ?? true) : (a[2] ?? false), AND: a => flat(a).every(Boolean), OR: a => flat(a).some(Boolean), NOT: a => !a[0],
    CONCAT: a => flat(a).join(""), CONCATENATE: a => flat(a).join(""), LEN: a => String(a[0] ?? "").length, UPPER: a => String(a[0] ?? "").toUpperCase(), LOWER: a => String(a[0] ?? "").toLowerCase(), TRIM: a => String(a[0] ?? "").trim(),
    LEFT: a => String(a[0] ?? "").slice(0, num(a[1] ?? 1)), RIGHT: a => { const s = String(a[0] ?? ""); return s.slice(Math.max(0, s.length - num(a[1] ?? 1))); },
    TODAY: () => fmt(isoToday()), COUNTIF: a => flat([a[0]]).filter(v => crit(v, a[1])).length,
    SUMIF: a => { const r = flat([a[0]]), s = a[2] !== undefined ? flat([a[2]]) : r; return r.reduce((t, v, i) => t + (crit(v, a[1]) ? num(s[i]) : 0), 0); },
    AVERAGEIF: a => { const r = flat([a[0]]), s = a[2] !== undefined ? flat([a[2]]) : r; const m = r.map((v, i) => crit(v, a[1]) ? num(s[i]) : null).filter(x => x !== null); if (!m.length) throw new FormulaError("#DIV/0!"); return m.reduce((x, y) => x + y, 0) / m.length; },
  };
  function run(src) {
    const toks = []; const re = /\s*(\d+(?:\.\d+)?%?|"(?:[^"]|"")*"|\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|[A-Z][A-Z0-9.]*(?=\()|TRUE|FALSE|<=|>=|<>|[-+*/^&=<>(),:%])/gy;
    let m, i = 0; const s = keepStrings(src); // names upper-case, text in quotes as typed
    while (i < s.length) { re.lastIndex = i; m = re.exec(s); if (!m) { if (/\s/.test(s[i])) { i++; continue; } throw new FormulaError("#ERR"); }
      toks.push(m[1]); i = re.lastIndex; }
    let p = 0; const peek = () => toks[p], next = () => toks[p++];
    const expect = t => { if (next() !== t) throw new FormulaError("#ERR"); };
    function cmp() { let a = cat(); while (["=", "<>", "<", ">", "<=", ">="].includes(peek())) { const op = next(), b = cat(); const x = typeof a === "string" ? a.toLowerCase() : a, y = typeof b === "string" ? b.toLowerCase() : b;
      a = op === "=" ? x == y : op === "<>" ? x != y : op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y; } return a; }
    function cat() { let a = add(); while (peek() === "&") { next(); a = String(a ?? "") + String(add() ?? ""); } return a; }
    function add() { let a = mul(); while (peek() === "+" || peek() === "-") { const op = next(), b = mul(); a = op === "+" ? num(a) + num(b) : num(a) - num(b); } return a; }
    function mul() { let a = pow(); while (peek() === "*" || peek() === "/") { const op = next(), b = pow(); if (op === "/" && num(b) === 0) throw new FormulaError("#DIV/0!"); a = op === "*" ? num(a) * num(b) : num(a) / num(b); } return a; }
    function pow() { let a = unary(); while (peek() === "^") { next(); a = Math.pow(num(a), num(unary())); } return a; }
    function unary() { if (peek() === "-") { next(); return -num(unary()); } if (peek() === "+") { next(); return num(unary()); } return atom(); }
    function atom() {
      const t = next(); if (t === undefined) throw new FormulaError("#ERR");
      if (t === "(") { const v = cmp(); expect(")"); return v; }
      if (/^\d/.test(t)) return t.endsWith("%") ? parseFloat(t) / 100 : parseFloat(t);
      if (t.startsWith('"')) return t.slice(1, -1).replace(/""/g, '"');
      if (t === "TRUE") return true; if (t === "FALSE") return false;
      if (t.includes(":")) { const [a, b] = t.split(":"); return range(a.replace(/\$/g, ""), b.replace(/\$/g, "")); }
      if (/^\$?[A-Z]{1,3}\$?\d+$/.test(t)) { const v = val(t.replace(/\$/g, "")); if (typeof v === "string" && v.startsWith("#")) throw new FormulaError(v); return v; }
      if (/^[A-Z]/.test(t) && peek() === "(") { next(); const args = [], lazy = t === "IF" || t === "IFERROR";
        if (peek() !== ")") { do { if (lazy) { const at = p; try { args.push(cmp()); } catch (e) { args.push({ err: e instanceof FormulaError ? e.message : "#ERR" });
              p = at; let depth = 0; while (p < toks.length) { const tk = toks[p]; if (depth === 0 && (tk === "," || tk === ")")) break; if (tk === "(") depth++; if (tk === ")") depth--; p++; } } } else args.push(cmp()); } while (peek() === "," && next()); } expect(")");
        if (lazy) { const isErr = v => v && typeof v === "object" && "err" in v; const pick = v => { if (isErr(v)) throw new FormulaError(v.err); return v; };
          if (t === "IFERROR") return isErr(args[0]) ? pick(args[1] ?? "") : args[0];
          const c = pick(args[0]); return (Array.isArray(c) ? c[0] : c) ? pick(args[1] ?? true) : pick(args[2] ?? false); }
        const f = FN[t]; if (!f) throw new FormulaError("#NAME?"); return f(args); }
      throw new FormulaError("#ERR");
    }
    const v = cmp(); if (p < toks.length) throw new FormulaError("#ERR"); return Array.isArray(v) ? v[0] : v;
  }
  return val;
}
const show = v => { if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6); if (typeof v === "boolean") return v ? "TRUE" : "FALSE"; return v == null ? "" : String(v); };
function withValues(sheets) { // computed values travel with formulas so the .xlsx shows them before Excel recalculates
  return (sheets || []).map(sh => { const val = evaluate(sh); const cells = {}; Object.entries(sh.cells || {}).forEach(([k, c]) => { cells[k] = c.f ? { ...c, v: val(k) } : c; }); return { ...sh, cells }; });
}

/* ------------------------------------------------------------------ spreadsheet UI */
const ss = { sheet: 0, sel: [0, 0], anchor: null, editing: false, data: null };
function sheetObj() { return ss.data.sheets[ss.sheet]; }
function selBox() { const a = ss.anchor || ss.sel, b = ss.sel; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; }
function sheetHTML(d) {
  return '<div class="of-top"><a class="btn sm ghost" href="#office">← दस्तावेज़ केंद्र</a>' + metaBar(d) +
    '<span class="sp"></span><button class="sm" id="xs-csv">CSV</button><button class="sm" id="xs-print">प्रिंट</button><button class="sm primary" id="of-dl">' + ico("grid") + 'Excel (.xlsx)</button></div>' +
    '<div class="of-tb xl" role="toolbar"><button class="of-b" data-xs="b" title="बोल्ड (Ctrl+B)"><b>B</b></button><button class="of-b" data-xs="i" title="इटैलिक"><i>I</i></button>' +
    '<button class="of-b" data-xs="al:left" title="बाएँ">⇤</button><button class="of-b" data-xs="al:center" title="बीच">≡</button><button class="of-b" data-xs="al:right" title="दाएँ">⇥</button>' +
    '<label class="of-col" title="भराव रंग">▇<input type="color" id="xs-bg" value="#fff59d"></label><button class="of-b" data-xs="nobg" title="रंग हटाएँ">⌀</button><span class="of-sep"></span>' +
    '<button class="of-b" data-xs="sum" title="ऊपर के अंकों का योग">Σ योग</button><button class="of-b" data-xs="sortA" title="चुने कॉलम से क्रम (A→Z), पहली पंक्ति शीर्षक">↓ A–Z</button><button class="of-b" data-xs="sortZ" title="उल्टा क्रम">↑ Z–A</button><span class="of-sep"></span>' +
    '<button class="of-b" data-xs="rowIns" title="ऊपर पंक्ति जोड़ें">+ पंक्ति</button><button class="of-b" data-xs="rowDel" title="पंक्ति हटाएँ">− पंक्ति</button><button class="of-b" data-xs="colIns" title="बाएँ कॉलम जोड़ें">+ कॉलम</button><button class="of-b" data-xs="colDel" title="कॉलम हटाएँ">− कॉलम</button>' +
    '<button class="of-b" data-xs="clear" title="चुने cells खाली करें (Delete)">⌫ खाली</button><button class="of-b" data-xs="freeze" title="पहली पंक्ति स्थिर">📌 शीर्षक पंक्ति</button></div>' +
    '<div class="xs-fbar"><span class="xs-ref" id="xs-ref">A1</span><span class="xs-fx">fx</span><input id="xs-fin" spellcheck="false" placeholder="मान या =SUM(B2:B10) जैसा formula"></div>' +
    '<div class="xs-wrap" id="xs-wrap" tabindex="0"></div>' +
    '<div class="xs-tabs" id="xs-tabs"></div><div class="of-foot"><span id="xs-stat"></span><span class="meta">Enter / Tab / तीर से चलें · Excel से कॉपी करके यहाँ Ctrl+V · formula: SUM, AVERAGE, MIN, MAX, COUNT, COUNTIF, SUMIF, IF, ROUND …</span></div>';
}
function drawGrid() {
  const sh = sheetObj(), val = evaluate(sh), W = sh.widths || {}, [c0, r0, c1, r1] = selBox();
  let h = '<table class="xs-t' + (sh.freeze ? " frz" : "") + '"><thead><tr><th class="xs-corner"></th>' + Array.from({ length: sh.cols }, (_, c) => '<th style="width:' + (W[colName(c)] || 100) + 'px" class="' + (c >= c0 && c <= c1 ? "on" : "") + '">' + colName(c) + '</th>').join("") + '</tr></thead><tbody>';
  for (let r = 0; r < sh.rows; r++) {
    h += '<tr><th class="' + (r >= r0 && r <= r1 ? "on" : "") + '">' + (r + 1) + '</th>';
    for (let c = 0; c < sh.cols; c++) {
      const ref = refOf(c, r), cell = sh.cells[ref], v = cell ? show(val(ref)) : "", isNum = cell && typeof val(ref) === "number";
      const st = cell ? (cell.b ? "font-weight:700;" : "") + (cell.i ? "font-style:italic;" : "") + (cell.al ? "text-align:" + cell.al + ";" : isNum ? "text-align:right;" : "") + (cell.bg ? "background:" + cell.bg + ";" : "") : "";
      const inSel = c >= c0 && c <= c1 && r >= r0 && r <= r1, act = c === ss.sel[0] && r === ss.sel[1];
      h += '<td data-c="' + c + '" data-r="' + r + '" class="' + (act ? "act " : "") + (inSel ? "sel " : "") + (String(v).startsWith("#") && cell && cell.f ? "err" : "") + '"' + (st ? ' style="' + st + '"' : "") + '>' + esc(v) + '</td>';
    }
    h += '</tr>';
  }
  h += '</tbody></table><textarea class="xs-key" id="xs-key" aria-label="cell में लिखें" autocomplete="off" autocorrect="off" spellcheck="false"></textarea><div class="xs-more"><button class="sm" id="xs-addr">+ 20 पंक्तियाँ</button><button class="sm" id="xs-addc">+ 5 कॉलम</button></div>';
  const wrap = $("#xs-wrap"), sx = wrap.scrollLeft, sy = wrap.scrollTop; wrap.innerHTML = h; wrap.scrollLeft = sx; wrap.scrollTop = sy;
  placeKey();
  $("#xs-addr").onclick = () => { sh.rows += 20; changed(); };
  $("#xs-addc").onclick = () => { sh.cols += 5; changed(); };
  syncBar(val);
}
function placeKey() { // keep the hidden input on the active cell so the IME window opens there
  const k = $("#xs-key"), td = $("#xs-wrap") && $("#xs-wrap").querySelector("td.act"); if (!k || !td) return;
  k.style.left = td.offsetLeft + "px"; k.style.top = td.offsetTop + "px"; k.style.width = td.offsetWidth + "px"; k.style.height = td.offsetHeight + "px";
  if (!ss.editing && current === "wsheet" && document.activeElement !== $("#xs-fin") && !(document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.id !== "xs-key")) k.focus({ preventScroll: true });
}
const keyFocus = () => { const k = $("#xs-key"); if (k) k.focus({ preventScroll: true }); };
function syncBar(val) {
  const sh = sheetObj(), ref = refOf(ss.sel[0], ss.sel[1]), c = sh.cells[ref];
  $("#xs-ref").textContent = (() => { const [c0, r0, c1, r1] = selBox(); return c0 === c1 && r0 === r1 ? ref : refOf(c0, r0) + ":" + refOf(c1, r1); })();
  if (document.activeElement !== $("#xs-fin")) $("#xs-fin").value = c ? (c.f || show(c.v)) : "";
  val = val || evaluate(sh); const [c0, r0, c1, r1] = selBox(); const ns = [];
  for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) { const v = sh.cells[refOf(cc, r)] ? val(refOf(cc, r)) : ""; if (typeof v === "number") ns.push(v); }
  $("#xs-stat").textContent = ns.length > 1 ? "योग " + show(ns.reduce((a, b) => a + b, 0)) + " · औसत " + show(ns.reduce((a, b) => a + b, 0) / ns.length) + " · गिनती " + ns.length : "";
}
function drawTabs() {
  $("#xs-tabs").innerHTML = ss.data.sheets.map((s, i) => '<button class="' + (i === ss.sheet ? "on" : "") + '" data-xt="' + i + '" title="दो बार दबाकर नाम बदलें">' + esc(s.name) + '</button>').join("") + '<button data-xt="add" title="नई शीट">＋</button>' + (ss.data.sheets.length > 1 ? '<button data-xt="del" class="ghost" title="यह शीट हटाएँ">✕ शीट</button>' : "");
  $("#xs-tabs").querySelectorAll("[data-xt]").forEach(b => {
    b.onclick = () => { const t = b.dataset.xt; if (t === "add") { ss.data.sheets.push({ name: "Sheet" + (ss.data.sheets.length + 1), cells: {}, rows: 50, cols: 15, widths: {} }); ss.sheet = ss.data.sheets.length - 1; }
      else if (t === "del") { if (!confirm("“" + sheetObj().name + "” शीट हटाएँ?")) return; ss.data.sheets.splice(ss.sheet, 1); ss.sheet = 0; }
      else ss.sheet = +t; ss.sel = [0, 0]; ss.anchor = null; drawTabs(); drawGrid(); if (t === "add" || t === "del") changed(true); };
    if (/^\d+$/.test(b.dataset.xt)) b.ondblclick = () => { const n = prompt("शीट का नया नाम", ss.data.sheets[+b.dataset.xt].name); if (n && n.trim()) { ss.data.sheets[+b.dataset.xt].name = n.trim().slice(0, 31); drawTabs(); changed(true); } };
  });
}
let xTimer = null;
function changed(noDraw) { if (!noDraw) drawGrid(); const s = $("#of-save"); if (s) s.textContent = "बदलाव हो रहे हैं…"; clearTimeout(xTimer); xTimer = setTimeout(saveSheet, 1200); }
async function saveSheet() {
  clearTimeout(xTimer); const d = get(curId); if (!d || !ss.data) return;
  const c = { ...d, sheets: ss.data.sheets, title: $("#of-title").value.trim() || "बिना नाम", folder: $("#of-folder").value.trim(), sec: $("#of-sec").value, by: (D.user() || {}).name || d.by || "" };
  delete c.updatedAt; await put(c); const s = $("#of-save"); if (s) s.textContent = "सहेजा गया " + new Date().toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" });
}
function setCell(ref, text) {
  const sh = sheetObj(), old = sh.cells[ref] || {}, t = String(text ?? ""), st = {};
  ["b", "i", "al", "bg"].forEach(k => { if (old[k]) st[k] = old[k]; });
  if (t === "") { if (Object.keys(st).length) sh.cells[ref] = st; else delete sh.cells[ref]; return; }
  sh.cells[ref] = t.startsWith("=") ? { ...st, f: keepStrings(t), v: "" } : { ...st, v: /^-?\d+(\.\d+)?$/.test(t.trim()) ? +t : t };
}
const keepStrings = t => { let out = "", inS = false; for (const ch of t) { if (ch === '"') inS = !inS; out += inS ? ch : ch.toUpperCase(); } return out; };
function startEdit(initial) {
  const td = $("#xs-wrap").querySelector('td[data-c="' + ss.sel[0] + '"][data-r="' + ss.sel[1] + '"]'); if (!td) return;
  const sh = sheetObj(), ref = refOf(ss.sel[0], ss.sel[1]), c = sh.cells[ref];
  const inp = document.createElement("input"); inp.className = "xs-in"; inp.value = initial !== undefined ? initial : c ? (c.f || show(c.v)) : "";
  td.textContent = ""; td.appendChild(inp); ss.editing = true; inp.focus(); if (initial === undefined) inp.select(); else inp.setSelectionRange(inp.value.length, inp.value.length);
  const done = (move, cancel) => { if (!ss.editing) return; ss.editing = false; if (!cancel) setCell(ref, inp.value); if (move) { ss.sel = [Math.max(0, ss.sel[0] + move[0]), Math.max(0, ss.sel[1] + move[1])]; ss.anchor = null; } if (cancel) drawGrid(); else changed(); keyFocus(); };
  inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); done([0, e.shiftKey ? -1 : 1]); } else if (e.key === "Tab") { e.preventDefault(); done([e.shiftKey ? -1 : 1, 0]); } else if (e.key === "Escape") { e.preventDefault(); done(null, true); } e.stopPropagation(); };
  inp.oninput = () => { $("#xs-fin").value = inp.value; };
  inp.onblur = () => done();
}
function eachSel(fn) { const [c0, r0, c1, r1] = selBox(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(refOf(c, r), c, r); }
function shift(kind, at) { // insert / delete a row or column, moving cells and updating references
  const sh = sheetObj(), out = {};
  const mv = (c, r) => kind === "rowIns" ? (r >= at ? [c, r + 1] : [c, r]) : kind === "rowDel" ? (r === at ? null : r > at ? [c, r - 1] : [c, r]) : kind === "colIns" ? (c >= at ? [c + 1, r] : [c, r]) : (c === at ? null : c > at ? [c - 1, r] : [c, r]);
  const fixRef = f => f.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/g, (m, d1, col, d2, row) => { const p = mv(colIdx(col), +row - 1); return p ? d1 + colName(p[0]) + d2 + (p[1] + 1) : "#REF"; });
  Object.entries(sh.cells).forEach(([ref, c]) => { const p = parseRef(ref), q = mv(p[0], p[1]); if (!q) return; out[refOf(q[0], q[1])] = c.f ? { ...c, f: keepStrings(fixRef(c.f)) } : c; });
  sh.cells = out; if (kind === "rowIns") sh.rows++; if (kind === "colIns") sh.cols++;
}
function sortSel(desc) {
  const sh = sheetObj(), val = evaluate(sh), col = ss.sel[0];
  const used = Object.keys(sh.cells).map(parseRef); const lastR = Math.max(...used.map(p => p[1]), 0), lastC = Math.max(...used.map(p => p[0]), 0);
  const rows = []; for (let r = 1; r <= lastR; r++) { const row = []; for (let c = 0; c <= lastC; c++) row.push(sh.cells[refOf(c, r)]); rows.push({ key: val(refOf(col, r)), row }); }
  rows.sort((a, b) => { const x = a.key, y = b.key; if (x === "" && y !== "") return 1; if (y === "" && x !== "") return -1; const n = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "hi"); return desc ? -n : n; });
  rows.forEach((o, i) => o.row.forEach((c, j) => { const ref = refOf(j, i + 1); if (c) sh.cells[ref] = c; else delete sh.cells[ref]; }));
}
function renderSheet(d) {
  ss.data = { sheets: JSON.parse(JSON.stringify(d.sheets && d.sheets.length ? d.sheets : [{ name: "Sheet1", cells: {}, rows: 50, cols: 15, widths: {} }])) };
  ss.data.sheets.forEach(s => { s.cells = s.cells || {}; s.rows = s.rows || 50; s.cols = s.cols || 15; s.widths = s.widths || {}; });
  ss.sheet = 0; ss.sel = [0, 0]; ss.anchor = null; ss.editing = false;
  const el = $("#wsheet-root"); el.innerHTML = sheetHTML(d); drawTabs(); drawGrid();
  const wrap = $("#xs-wrap");
  wrap.addEventListener("mousedown", e => { const td = e.target.closest("td[data-c]"); if (!td || ss.editing) return; const p = [+td.dataset.c, +td.dataset.r];
    if (e.shiftKey) ss.anchor = ss.anchor || ss.sel; else ss.anchor = null; ss.sel = p; drawGrid(); e.preventDefault(); keyFocus();
    const move = ev => { const t2 = document.elementFromPoint(ev.clientX, ev.clientY); const c2 = t2 && t2.closest && t2.closest("td[data-c]"); if (c2) { ss.anchor = ss.anchor || p; ss.sel = [+c2.dataset.c, +c2.dataset.r]; drawGrid(); } };
    const up = () => { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); }; document.addEventListener("mousemove", move); document.addEventListener("mouseup", up); });
  wrap.addEventListener("dblclick", e => { if (e.target.closest("td[data-c]")) startEdit(); });
  wrap.addEventListener("keydown", e => {
    if (ss.editing) return; const k = e.key, sh = sheetObj();
    const mv = (dc, dr) => { e.preventDefault(); if (e.shiftKey) ss.anchor = ss.anchor || ss.sel.slice(); else ss.anchor = null; ss.sel = [Math.max(0, Math.min(sh.cols - 1, ss.sel[0] + dc)), Math.max(0, Math.min(sh.rows - 1, ss.sel[1] + dr))]; drawGrid();
      const td = wrap.querySelector("td.act"); if (td) td.scrollIntoView({ block: "nearest", inline: "nearest" }); };
    if (k === "ArrowDown") return mv(0, 1); if (k === "ArrowUp") return mv(0, -1); if (k === "ArrowRight") return mv(1, 0); if (k === "ArrowLeft") return mv(-1, 0);
    if (k === "Enter") { e.preventDefault(); return startEdit(); } if (k === "Tab") return mv(e.shiftKey ? -1 : 1, 0) || (ss.anchor = null);
    if (k === "Delete" || k === "Backspace") { e.preventDefault(); eachSel(ref => setCell(ref, "")); return changed(); }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "b") { e.preventDefault(); return fmtSel("b"); }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "s") { e.preventDefault(); return saveSheet(); }
    // printable keys go into the hidden #xs-key; its input event starts editing (works with Hindi IME too)
  });
  wrap.addEventListener("input", e => { if (e.target.id !== "xs-key" || e.isComposing || ss.editing) return; const v = e.target.value; e.target.value = ""; if (v) startEdit(v); });
  wrap.addEventListener("compositionend", e => { if (e.target.id !== "xs-key" || ss.editing) return; const v = e.target.value; e.target.value = ""; if (v) startEdit(v); });
  wrap.addEventListener("copy", e => { if (ss.editing) return; const sh = sheetObj(), val = evaluate(sh), [c0, r0, c1, r1] = selBox(); const lines = [];
    for (let r = r0; r <= r1; r++) { const row = []; for (let c = c0; c <= c1; c++) row.push(sh.cells[refOf(c, r)] ? show(val(refOf(c, r))) : ""); lines.push(row.join("\t")); }
    e.clipboardData.setData("text/plain", lines.join("\n")); e.preventDefault(); toast("कॉपी हुआ"); });
  wrap.addEventListener("paste", e => { if (ss.editing) return; const t = e.clipboardData.getData("text/plain"); if (!t) return; e.preventDefault(); const sh = sheetObj();
    const rows = t.replace(/\r/g, "").replace(/\n$/, "").split("\n").map(l => l.split("\t")); rows.forEach((row, i) => row.forEach((v, j) => setCell(refOf(ss.sel[0] + j, ss.sel[1] + i), v)));
    sh.rows = Math.max(sh.rows, ss.sel[1] + rows.length + 5); sh.cols = Math.max(sh.cols, ss.sel[0] + Math.max(...rows.map(r => r.length)) + 1); changed(); toast(rows.length + " पंक्तियाँ चिपकाई गईं"); });
  const fin = $("#xs-fin");
  fin.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); setCell(refOf(ss.sel[0], ss.sel[1]), fin.value); ss.sel[1]++; fin.blur(); changed(); keyFocus(); } if (e.key === "Escape") { syncBar(); fin.blur(); keyFocus(); } });
  function fmtSel(kind) { const sh = sheetObj(); let all = true; eachSel(ref => { if (!(sh.cells[ref] && sh.cells[ref][kind])) all = false; }); eachSel(ref => { sh.cells[ref] = { ...(sh.cells[ref] || {}), [kind]: all ? 0 : 1 }; }); changed(); }
  el.querySelectorAll("[data-xs]").forEach(b => b.onclick = () => {
    const a = b.dataset.xs, sh = sheetObj();
    if (a === "b" || a === "i") return fmtSel(a);
    if (a.startsWith("al:")) { eachSel(ref => { sh.cells[ref] = { ...(sh.cells[ref] || {}), al: a.slice(3) }; }); return changed(); }
    if (a === "nobg") { eachSel(ref => { if (sh.cells[ref]) delete sh.cells[ref].bg; }); return changed(); }
    if (a === "clear") { eachSel(ref => delete sh.cells[ref]); return changed(); }
    if (a === "freeze") { sh.freeze = sh.freeze ? 0 : 1; return changed(); }
    if (a === "sum") { const c = ss.sel[0], r = ss.sel[1]; let top = r - 1; const val = evaluate(sh); while (top >= 0 && typeof val(refOf(c, top)) === "number") top--; if (top === r - 1) { toast("ऊपर अंक नहीं मिले"); return; }
      setCell(refOf(c, r), "=SUM(" + refOf(c, top + 1) + ":" + refOf(c, r - 1) + ")"); return changed(); }
    if (a === "sortA" || a === "sortZ") { sortSel(a === "sortZ"); return changed(); }
    if (a === "rowIns") { shift("rowIns", ss.sel[1]); return changed(); } if (a === "rowDel") { shift("rowDel", ss.sel[1]); return changed(); }
    if (a === "colIns") { shift("colIns", ss.sel[0]); return changed(); } if (a === "colDel") { shift("colDel", ss.sel[0]); return changed(); }
  });
  $("#xs-bg").oninput = e => { const sh = sheetObj(); eachSel(ref => { sh.cells[ref] = { ...(sh.cells[ref] || {}), bg: e.target.value }; }); changed(); };
  ["of-title", "of-folder", "of-sec"].forEach(id => $("#" + id).addEventListener("change", saveSheet));
  $("#of-dl").onclick = async () => { await saveSheet(); download(get(curId)); };
  $("#xs-csv").onclick = () => { const sh = sheetObj(), val = evaluate(sh); const used = Object.keys(sh.cells).map(parseRef); if (!used.length) return toast("शीट खाली है");
    const R = Math.max(...used.map(p => p[1])), Cc = Math.max(...used.map(p => p[0])); const rows = [];
    for (let r = 1; r <= R; r++) { const row = []; for (let c = 0; c <= Cc; c++) row.push(sh.cells[refOf(c, r)] ? show(val(refOf(c, r))) : ""); rows.push(row); }
    const head = []; for (let c = 0; c <= Cc; c++) head.push(sh.cells[refOf(c, 0)] ? show(val(refOf(c, 0))) : ""); D.saveCSV(($("#of-title").value || "sheet").replace(/\s+/g, "-"), head, rows); };
  $("#xs-print").onclick = () => window.print();
  keyFocus();
}

/* ------------------------------------------------------------------ routing */
const setHdr = () => { const h = document.querySelector("header.bar"); if (h) document.documentElement.style.setProperty("--hdr", h.offsetHeight + "px"); };
addEventListener("resize", setHdr);
D.HOOKS.route.push((v, param) => {
  setHdr();
  const prev = current + "/" + curId;
  if ((current === "wdoc" && wDirty) && (v !== "wdoc" || param !== curId)) saveWord();
  if (current === "wsheet" && xTimer && (v !== "wsheet" || param !== curId)) saveSheet();
  current = v; curId = (v === "wdoc" || v === "wsheet") ? param : "";
  // only one editor may live in the page: both use the same element ids (of-title, of-dl, …)
  ["wdoc", "wsheet"].forEach(k => { if (k !== v) { const r = $("#" + k + "-root"); if (r && r.firstChild) r.innerHTML = ""; } });
  if (v === "office") renderLib();
  if (v === "wdoc" || v === "wsheet") {
    if (prev === v + "/" + param) return;
    const d = get(param); const root = $("#" + v + "-root");
    if (!d) { root.innerHTML = '<div class="empty"><b>दस्तावेज़ नहीं मिला</b><a href="#office">दस्तावेज़ केंद्र पर जाएँ</a></div>'; return; }
    v === "wdoc" ? renderWord(d) : renderSheet(d);
  }
});
D.HOOKS.render.push(() => {
  if (current === "office") { const a = document.activeElement; if (!a || a.id !== "of-q") renderLib(); }
  if ((current === "wdoc" || current === "wsheet") && curId && !get(curId) && D.mode() === "db") { const root = $("#" + current + "-root"); if (root && !root.querySelector(".empty")) D.route(); }
});
window.addEventListener("beforeunload", () => { if (current === "wdoc" && wDirty) saveWord(); if (current === "wsheet" && xTimer) saveSheet(); });
window.OFFICE = { createDoc, evaluate, docs };
D.route();
})();

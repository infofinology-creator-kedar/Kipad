/* Professional dashboard on the home page: KPIs from every module, charts, quick actions and recent documents. */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { $, esc, isoToday, addDays, daysBetween, ico } = D;
const SEC = [["tech", "तकनीकी"], ["exp", "व्यय"], ["estab", "स्थापना"], ["hc", "मुख्य लिपिक"], ["campa", "कैम्पा"], ["rev", "राजस्व"], ["audit", "अंकेक्षण"], ["rti", "RTI"]];
const MONTHS = ["जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुला", "अग", "सित", "अक्टू", "नव", "दिस"];
let current = "home";
const n0 = v => (+v || 0);
const fmtN = v => n0(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function hbars(rows, max) { // [label, value, value2?, href]
  max = max || Math.max(1, ...rows.map(r => n0(r[1]) + n0(r[2])));
  return '<div class="db-hb">' + rows.map(r => '<a class="db-hr" href="#' + esc(r[3] || "home") + '"><span class="nm">' + esc(r[0]) + '</span><span class="bar"><i style="width:' + (n0(r[1]) / max * 100) + '%"></i>' +
    (r[2] ? '<i class="b2" style="width:' + (n0(r[2]) / max * 100) + '%"></i>' : "") + '</span><span class="v">' + n0(r[1]) + (r[2] ? ' <small>+' + n0(r[2]) + '</small>' : "") + '</span></a>').join("") + '</div>';
}
function cols(rows) { // [label, a, b]
  const max = Math.max(1, ...rows.map(r => Math.max(n0(r[1]), n0(r[2])))), H = 120, w = 100 / rows.length;
  return '<svg class="db-cols" viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label="माह-वार आवक">' + rows.map((r, i) => {
    const x = i * 600 / rows.length + 600 / rows.length * 0.18, bw = 600 / rows.length * 0.3, ha = n0(r[1]) / max * H, hb = n0(r[2]) / max * H;
    return '<rect x="' + x + '" y="' + (130 - ha) + '" width="' + bw + '" height="' + ha + '" rx="3" class="ca"><title>' + esc(r[0]) + ': ' + n0(r[1]) + ' प्राप्त</title></rect>' +
      '<rect x="' + (x + bw + 4) + '" y="' + (130 - hb) + '" width="' + bw + '" height="' + hb + '" rx="3" class="cb"><title>' + esc(r[0]) + ': ' + n0(r[2]) + ' निराकृत</title></rect>' +
      '<text x="' + (x + bw) + '" y="' + (125 - Math.max(ha, hb)) + '" class="cv">' + n0(r[1]) + '</text><text x="' + (x + bw) + '" y="152" class="cl">' + esc(r[0]) + '</text>';
  }).join("") + '<line x1="0" y1="130" x2="600" y2="130" class="ax"/></svg><div class="db-leg"><span><i class="ca"></i>प्राप्त</span><span><i class="cb"></i>निराकृत</span></div>';
}
function ring(pct, label, sub) {
  const L = 2 * Math.PI * 34, p = Math.max(0, Math.min(100, n0(pct)));
  return '<div class="db-ring"><svg viewBox="0 0 84 84" width="96" height="96"><circle cx="42" cy="42" r="34" class="rb"/><circle cx="42" cy="42" r="34" class="rf" stroke-dasharray="' + (p / 100 * L).toFixed(1) + ' ' + L.toFixed(1) + '" transform="rotate(-90 42 42)"/>' +
    '<text x="42" y="47" text-anchor="middle">' + p.toFixed(p < 10 ? 1 : 0) + '%</text></svg><div><b>' + esc(label) + '</b><span class="meta">' + sub + '</span></div></div>';
}
function data() {
  const td = isoToday(), inw = D.of("inward"), pend = inw.filter(x => x.status !== "done"), late = pend.filter(x => x.rdate && daysBetween(x.rdate, td) > 7);
  const tasks = D.of("task").filter(t => !t.done), tOver = tasks.filter(t => t.due && t.due < td);
  const rti = D.of("rti").filter(x => x.status !== "sent"), rtiLate = rti.filter(x => x.rdate && daysBetween(x.rdate, td) > 25);
  const fcp = D.of("fcp"), fcpActive = fcp.filter(p => !["closed", "rejected"].includes(p.stage));
  const docs = D.of("wdoc").concat(D.of("wsheet"));
  const apo = window.APO && window.APO.stats ? window.APO.stats() : null, ntpc = window.NTPC && window.NTPC.stats ? window.NTPC.stats() : null;
  const secOf = r => r.sec || "";
  const bySec = SEC.map(([k, h]) => [h, pend.filter(r => secOf(r) === k).length, tasks.filter(t => t.sec === k).length, "s-" + k]);
  const months = []; const now = new Date(); for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push([d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), MONTHS[d.getMonth()]]); }
  const mrows = months.map(([ym, l]) => [l, inw.filter(x => String(x.rdate || "").startsWith(ym)).length, inw.filter(x => String(x.doneOn || "").startsWith(ym)).length]);
  const STG = [["draft", "प्रस्ताव"], ["dfo", "DFO परीक्षण"], ["forward", "अग्रेषित"], ["state", "शासन / MoEFCC"], ["s1", "Stage-I"], ["s1c", "Stage-I पालन"], ["s2", "Stage-II"], ["work", "कार्य प्रगति"]];
  const fstg = STG.map(([k, l]) => [l, fcp.filter(p => p.stage === k).length, 0, "fca"]);
  const forest = fcpActive.reduce((s, p) => s + n0(p.areaForest), 0);
  return { td, pend, late, tasks, tOver, rti, rtiLate, fcp, fcpActive, forest, docs, apo, ntpc, bySec, mrows, fstg };
}
function html() {
  const d = data();
  const k = (cls, icon, val, label, sub, href) => '<a class="db-k ' + cls + '" href="#' + href + '"><span class="chip">' + ico(icon) + '</span><b>' + val + '</b><span class="l">' + label + '</span><span class="meta">' + sub + '</span></a>';
  const recent = d.docs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6);
  return '<div class="db-kpis">' +
    k(d.late.length ? "bad" : "", "inbox", d.pend.length, "लंबित आवक पत्र", d.late.length + " पत्र 7 दिन से ज़्यादा पुराने", "inward") +
    k(d.tOver.length ? "bad" : "", "check", d.tasks.length, "लंबित कार्य", d.tOver.length + " की समय सीमा निकल गई", "tasks") +
    k(d.rtiLate.length ? "warn" : "", "info", d.rti.length, "लंबित RTI", d.rtiLate.length + " की 30 दिन की सीमा पास", "rti") +
    k("", "tree", d.fcpActive.length, "सक्रिय FCA प्रकरण", fmtN(d.forest) + " हे. वन भूमि", "fca") +
    (d.apo ? k("", "sprout", d.apo.pct.toFixed(1) + "%", "कैम्पा APO व्यय", "₹" + fmtN(d.apo.sp) + " / " + fmtN(d.apo.fin) + " लाख · पूर्ण " + d.apo.dn, "apo") : "") +
    (d.ntpc ? k("", "pin", d.ntpc.pct.toFixed(1) + "%", "NTPC हस्तांतरण", fmtN(d.ntpc.h) + " / " + fmtN(d.ntpc.t) + " हे.", "ntpc") : "") +
    k("", "note", d.docs.length, "Word / Excel दस्तावेज़", D.of("wdoc").length + " Word · " + D.of("wsheet").length + " Excel", "office") +
    k("", "send", D.of("letter").length, "जावक पत्र", "पत्र / आदेश / ज्ञापन", "register") + '</div>' +
    '<div class="db-quick"><span class="label">' + ico("spark") + 'जल्दी करें</span>' +
    [["office", "note", "नया Word दस्तावेज़", "wdoc"], ["office", "grid", "नई Excel शीट", "wsheet"], ["letter", "mail", "नया पत्र", ""], ["note", "note", "नोटशीट", ""], ["inward", "inbox", "आवक दर्ज करें", ""], ["tasks", "check", "कार्य जोड़ें", ""], ["docs", "folder", "फ़ोल्डर से आयात", ""]]
      .map(q => '<button class="db-qb" data-dbgo="' + q[0] + '"' + (q[3] ? ' data-dbnew="' + q[3] + '"' : "") + '>' + ico(q[1]) + '<span>' + q[2] + '</span></button>').join("") + '</div>' +
    '<div class="db-grid">' +
    '<div class="panel db-card"><div class="label">' + ico("grid") + 'शाखा-वार लंबित <span class="meta db-h">आवक पत्र + कार्य</span></div>' + hbars(d.bySec) + '</div>' +
    '<div class="panel db-card"><div class="label">' + ico("inbox") + 'आवक पत्र – पिछले 6 माह</div>' + cols(d.mrows) + '</div>' +
    '<div class="panel db-card"><div class="label">' + ico("tree") + 'FCA प्रकरण – चरण-वार <span class="meta db-h">' + d.fcp.length + ' प्रकरण</span></div>' + (d.fcp.length ? hbars(d.fstg) : '<p class="meta">अभी कोई FCA प्रकरण नहीं। <a href="#fca">FCA खोलें</a></p>') + '</div>' +
    '<div class="panel db-card"><div class="label">' + ico("sprout") + 'प्रमुख परियोजनाएँ</div><div class="db-rings">' +
      (d.apo ? ring(d.apo.pct, "कैम्पा APO 2026-27", "व्यय ₹" + fmtN(d.apo.sp) + " लाख · " + d.apo.dn + " / " + d.apo.n + " कार्य पूर्ण") : "") +
      (d.ntpc ? ring(d.ntpc.pct, "NTPC तलाईपाली", "हस्तांतरित " + fmtN(d.ntpc.h) + " हे. · शेष " + fmtN(d.ntpc.rem) + " हे.") : "") + '</div></div>' +
    '<div class="panel db-card db-wide"><div class="label">' + ico("note") + 'हाल के दस्तावेज़ <a class="meta" href="#office" style="margin-left:auto">सभी देखें →</a></div>' +
      (recent.length ? '<ul class="db-docs">' + recent.map(x => '<li><a href="#' + x.kind + '/' + esc(x.id) + '"><span class="of-ic ' + x.kind + '">' + (x.kind === "wdoc" ? "W" : "X") + '</span><span class="t">' + esc(x.title || "(बिना नाम)") + '</span><span class="meta">' + esc(x.folder || "") + '</span></a></li>').join("") + '</ul>'
        : '<p class="meta">अभी कोई दस्तावेज़ नहीं। ऊपर “नया Word दस्तावेज़” या “नई Excel शीट” दबाएँ।</p>') + '</div>' +
    '</div>';
}
function render() {
  if (current !== "home") return;
  const home = $("#v-home"); if (!home) return;
  let box = $("#dash-pro");
  if (!box) { box = document.createElement("div"); box.id = "dash-pro"; const hero = home.querySelector(".hero"); if (hero) hero.after(box); else home.prepend(box);
    const old = home.querySelector(".grid.stats"); if (old) old.hidden = true;
    box.addEventListener("click", e => { const b = e.target.closest("[data-dbgo]"); if (!b) return; if (b.dataset.dbnew && window.OFFICE) window.OFFICE.createDoc(b.dataset.dbnew, "blank"); else location.hash = b.dataset.dbgo; }); }
  box.innerHTML = html();
}
D.HOOKS.route.push(v => { current = v; if (v === "home") render(); });
D.HOOKS.render.push(render);
render();
})();

/* FCA workspace (Forest Conservation Act / वन (संरक्षण एवं संवर्धन) अधिनियम, 1980) for तकनीकी शाखा.
   Projects are stored as items of kind "fcp". Map layers come from KML / KMZ / GeoJSON files that are
   analysed in the browser (area, perimeter, centroid, checks, overlaps) and kept, simplified, on the project.
   Also renders the FRA and Working Plan tabs (planned). Depends on window.DM from app.js. */
(function () {
"use strict";
const D = window.DM; if (!D) return;
const { $, esc, fmt, isoToday, addDays, daysBetween, uid, toast, api, put, del, ico, rs } = D;

/* ------------------------------------------------------------------ vocabularies */
const STAGES = [
  ["draft", "प्रस्ताव / Parivesh पर प्रस्तुत", "प्रस्ताव"],
  ["dfo", "वनमण्डल स्तर पर परीक्षण (स्थल निरीक्षण, Part-II)", "DFO परीक्षण"],
  ["forward", "वृत्त / नोडल अधिकारी को अग्रेषित", "अग्रेषित"],
  ["state", "राज्य शासन / MoEFCC विचाराधीन", "शासन / MoEFCC"],
  ["s1", "Stage-I स्वीकृत (सैद्धांतिक)", "Stage-I"],
  ["s1c", "Stage-I शर्तों का पालन", "Stage-I पालन"],
  ["s2", "Stage-II स्वीकृत (अंतिम)", "Stage-II"],
  ["work", "कार्य अनुमति / कार्य प्रगति पर", "कार्य प्रगति"],
  ["closed", "पूर्ण / बंद", "बंद"],
  ["rejected", "अस्वीकृत / वापस", "अस्वीकृत"],
];
const ACTIVE_STEPS = STAGES.slice(0, 8);
const STAGE = Object.fromEntries(STAGES.map(s => [s[0], s]));
const PRE_S1 = ["draft", "dfo", "forward", "state"];
const CATS = [["mining", "खनन"], ["road", "सड़क"], ["rail", "रेल"], ["irrigation", "सिंचाई / बाँध"], ["power", "विद्युत पारेषण लाइन"],
  ["pipeline", "पाइपलाइन"], ["water", "पेयजल"], ["ofc", "ऑप्टिकल फाइबर"], ["industry", "उद्योग"], ["defence", "रक्षा / सुरक्षा"], ["other", "अन्य"]];
const LAND = [["rf", "आरक्षित वन"], ["pf", "संरक्षित वन"], ["orange", "नारंगी क्षेत्र / अवर्गीकृत वन"], ["revenue", "राजस्व वन (बड़े/छोटे झाड़ का जंगल)"], ["mixed", "मिश्रित"], ["other", "अन्य"]];
const COND_STATUS = [["pend", "लंबित", "pend"], ["part", "आंशिक", "neutral"], ["done", "पालन हुआ", "done"], ["na", "लागू नहीं", "neutral"]];
const COND_STAGE = [["s1", "Stage-I"], ["s2", "Stage-II"], ["ongoing", "निरंतर / वार्षिक"]];
const RESP = [["agency", "उपयोगकर्ता एजेंसी"], ["forest", "वन विभाग"], ["both", "दोनों"]];
const FIN_HEADS = [["npv", "NPV (शुद्ध वर्तमान मूल्य)"], ["ca", "क्षतिपूर्ति वनीकरण (CA)"], ["aca", "अतिरिक्त CA"], ["safety", "सुरक्षा क्षेत्र वृक्षारोपण"],
  ["cat", "जलग्रहण क्षेत्र उपचार (CAT)"], ["wl", "वन्यप्राणी प्रबंधन योजना"], ["smc", "मृदा एवं नमी संरक्षण"], ["other", "अन्य"]];
const ROLES = [["proposal", "प्रस्तावित वन भूमि", "#D9480F"], ["ca", "क्षतिपूर्ति वनीकरण भूमि", "#2B8A3E"], ["safety", "सुरक्षा क्षेत्र", "#E8A200"], ["other", "अन्य परत", "#3B5BDB"]];
const ROLE = Object.fromEntries(ROLES.map(r => [r[0], r]));
/* Where the proposal was filed: physical file (before online filing), old Parivesh, or PARIVESH 2.0 */
const PORTALS = [["offline", "Offline FCA Case", "ऑफ़लाइन (भौतिक नस्ती) से आए प्रकरण", "folder"],
  ["p1", "Parivesh-1 FCA Case", "पुराने Parivesh पोर्टल पर प्रस्तुत प्रकरण", "send"],
  ["p2", "Parivesh-2 FCA Case", "PARIVESH 2.0 (अगस्त 2022 से) पर प्रस्तुत प्रकरण", "refresh"]];
const PORTAL = Object.fromEntries(PORTALS.map(x => [x[0], x]));
function portalOf(p) { // older records have no portal: guess from the proposal number
  if (PORTAL[p.portal]) return p.portal; if (!p.propNo) return "offline";
  const y = String(p.propNo).match(/\/(20\d\d)\b/); return y && +y[1] >= 2023 ? "p2" : "p1";
}
const caseNo = p => p.propNo || p.fileNo || p.moefNo || "";
const LS_PORTAL = "dm-fca-portal";
function lastPortal() { try { const v = localStorage.getItem(LS_PORTAL); return PORTAL[v] ? v : "p2"; } catch (e) { return "p2"; } }
const STD_CONDITIONS = [
  ["s1", "agency", "क्षतिपूर्ति वनीकरण हेतु गैर-वन भूमि चिन्हित कर वन विभाग के नाम हस्तांतरण एवं नामांतरण"],
  ["s1", "agency", "क्षतिपूर्ति वनीकरण (CA) की राशि CAMPA खाते में जमा"],
  ["s1", "agency", "NPV (शुद्ध वर्तमान मूल्य) की राशि CAMPA खाते में जमा"],
  ["s1", "agency", "सुरक्षा क्षेत्र (Safety Zone) वृक्षारोपण की राशि जमा"],
  ["s1", "agency", "प्रस्तावित क्षेत्र का सीमांकन, RCC सीमा स्तंभ (क्रमांकित) एवं DGPS सर्वेक्षण"],
  ["s1", "forest", "वन्यप्राणी प्रबंधन योजना की स्वीकृति एवं राशि जमा (यदि लागू)"],
  ["s1", "forest", "जलग्रहण क्षेत्र उपचार (CAT) योजना की स्वीकृति (यदि लागू)"],
  ["s1", "agency", "उपयोगकर्ता एजेंसी का शपथ-पत्र / वचन-पत्र (Undertaking)"],
  ["ongoing", "forest", "वृक्षों की कटाई वन विभाग की देखरेख में, न्यूनतम आवश्यक संख्या तक"],
  ["ongoing", "agency", "मृदा एवं नमी संरक्षण कार्य एवं मलबा प्रबंधन"],
  ["ongoing", "agency", "स्वीकृत क्षेत्र के बाहर कोई गतिविधि नहीं; लेबर कैंप / ईंधन लकड़ी का उपयोग नहीं"],
  ["ongoing", "agency", "वार्षिक पालन प्रतिवेदन (Annual Compliance Report) प्रस्तुत"],
];
const label = (list, v) => (list.find(x => x[0] === v) || [, ""])[1];
const opts = (list, v, blank) => (blank ? '<option value="">' + blank + "</option>" : "") +
  list.map(o => '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const ha = v => (Math.round(num(v) * 1000) / 1000).toLocaleString("en-IN", { maximumFractionDigits: 3 });
const projects = () => D.of("fcp").sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const active = p => !["closed", "rejected"].includes(p.stage);
const condOverdue = c => (c.status === "pend" || c.status === "part") && c.due && c.due < isoToday();

/* ------------------------------------------------------------------ geometry */
const R = 6378137, rad = d => d * Math.PI / 180;
function openRing(c) { const r = c.filter(p => isFinite(p[0]) && isFinite(p[1])); if (r.length > 1) { const a = r[0], b = r[r.length - 1]; if (a[0] === b[0] && a[1] === b[1]) r.pop(); } return r; }
function ringArea(c) { // m², spherical excess approximation as used by Google/turf
  const r = openRing(c), n = r.length; if (n < 3) return 0; let s = 0;
  for (let i = 0; i < n; i++) { const p1 = r[i], p2 = r[(i + 1) % n], p3 = r[(i + 2) % n]; s += (rad(p3[0]) - rad(p1[0])) * Math.sin(rad(p2[1])); }
  return Math.abs(s * R * R / 2);
}
function hav(a, b) { const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); }
function pathLen(c, closed) { let s = 0; for (let i = 1; i < c.length; i++) s += hav(c[i - 1], c[i]); if (closed && c.length > 2) { const a = c[0], b = c[c.length - 1]; if (a[0] !== b[0] || a[1] !== b[1]) s += hav(b, a); } return s; }
function ringCentroid(c) { const r = openRing(c); let a = 0, x = 0, y = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; const f = p[0] * q[1] - q[0] * p[1]; a += f; x += (p[0] + q[0]) * f; y += (p[1] + q[1]) * f; } if (!a) { const m = r.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]); return [m[0] / r.length, m[1] / r.length, 0]; } return [x / (3 * a), y / (3 * a), Math.abs(a / 2)]; }
function segX(a, b, c, d) { // proper intersection of segments ab and cd
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function selfIntersections(c) { const r = openRing(c), n = r.length; if (n < 4 || n > 4000) return n > 4000 ? -1 : 0; let k = 0;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (segX(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) { k++; if (k > 20) return k; } } return k; }
function inRing(pt, r) { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins; } return ins; }
function inPoly(pt, rings) { if (!inRing(pt, rings[0])) return false; for (let h = 1; h < rings.length; h++) if (inRing(pt, rings[h])) return false; return true; }
function dms(v, pos, neg) { const s = v < 0 ? neg : pos; v = Math.abs(v); const d = Math.floor(v), mf = (v - d) * 60, m = Math.floor(mf), sec = (mf - m) * 60; return d + "°" + String(m).padStart(2, "0") + "'" + sec.toFixed(2).padStart(5, "0") + '"' + s; }
const latlon = c => c ? dms(c[1], "N", "S") + ", " + dms(c[0], "E", "W") : "—";
function simplifyLine(pts, tol) { // Douglas–Peucker (degrees)
  if (pts.length < 5) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [s, e] = st.pop(); let md = 0, mi = -1; const [x1, y1] = pts[s], [x2, y2] = pts[e]; const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    for (let i = s + 1; i < e; i++) { const [x, y] = pts[i]; let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); const ddx = x - (x1 + t * dx), ddy = y - (y1 + t * dy), dd = ddx * ddx + ddy * ddy; if (dd > md) { md = dd; mi = i; } }
    if (mi > 0 && md > tol * tol) { keep[mi] = 1; st.push([s, mi], [mi, e]); } }
  return pts.filter((_, i) => keep[i]);
}
const round6 = c => [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6];

/* Features: {name, props, polys:[[outer, hole...]], lines:[[...]], points:[[lon,lat]]} */
function parseKML(text) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("KML फ़ाइल पढ़ी नहीं जा सकी (XML में गलती)।");
  const all = (el, tag) => Array.from(el.getElementsByTagNameNS("*", tag));
  const child = (el, tag) => Array.from(el.children).find(c => c.localName === tag);
  const coords = el => { const c = el && all(el, "coordinates")[0]; return c ? c.textContent.trim().split(/\s+/).map(t => t.split(",").map(Number)).filter(p => p.length >= 2 && isFinite(p[0]) && isFinite(p[1])) : []; };
  const feats = [];
  for (const pm of all(doc, "Placemark")) {
    const nm = child(pm, "name"); const props = {};
    all(pm, "Data").forEach(d => { const v = child(d, "value"); if (d.getAttribute("name")) props[d.getAttribute("name")] = v ? v.textContent.trim() : ""; });
    all(pm, "SimpleData").forEach(d => { if (d.getAttribute("name")) props[d.getAttribute("name")] = d.textContent.trim(); });
    const f = { name: nm ? nm.textContent.trim() : "", props, polys: [], lines: [], points: [] };
    for (const pg of all(pm, "Polygon")) { const outer = coords(all(pg, "outerBoundaryIs")[0]); if (outer.length < 3) continue; f.polys.push([outer, ...all(pg, "innerBoundaryIs").map(coords).filter(h => h.length >= 3)]); }
    for (const ls of all(pm, "LineString")) { const c = coords(ls); if (c.length > 1) f.lines.push(c); }
    for (const pt of all(pm, "Point")) { const c = coords(pt); if (c.length) f.points.push(c[0]); }
    if (f.polys.length || f.lines.length || f.points.length) feats.push(f);
  }
  return feats;
}
function parseGeoJSON(text) {
  const g = JSON.parse(text); const list = g.type === "FeatureCollection" ? g.features : g.type === "Feature" ? [g] : [{ type: "Feature", properties: {}, geometry: g }];
  return list.filter(f => f && f.geometry).map(f => {
    const o = { name: String((f.properties || {}).name || (f.properties || {}).Name || ""), props: f.properties || {}, polys: [], lines: [], points: [] };
    const add = (t, c) => { if (t === "Polygon") o.polys.push(c); else if (t === "MultiPolygon") c.forEach(p => o.polys.push(p)); else if (t === "LineString") o.lines.push(c); else if (t === "MultiLineString") c.forEach(l => o.lines.push(l)); else if (t === "Point") o.points.push(c); else if (t === "MultiPoint") c.forEach(p => o.points.push(p)); };
    const g2 = f.geometry; if (g2.type === "GeometryCollection") g2.geometries.forEach(x => add(x.type, x.coordinates)); else add(g2.type, g2.coordinates);
    return o;
  });
}
async function unzipKml(buf) { // first .kml inside a .kmz (zip), using the browser's own inflate
  const dv = new DataView(buf), u8 = new Uint8Array(buf); let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("KMZ फ़ाइल खुल नहीं पाई।");
  const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    if (/\.kml$/i.test(name)) {
      const start = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true); const data = u8.subarray(start, start + csize);
      if (method === 0) return new TextDecoder().decode(data);
      if (method === 8) { if (typeof DecompressionStream === "undefined") throw new Error("यह ब्राउज़र KMZ नहीं खोल सकता, KML फ़ाइल दें।");
        const s = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")); return await new Response(s).text(); }
      throw new Error("KMZ का यह संपीड़न प्रकार समर्थित नहीं है।");
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error("KMZ के अंदर कोई .kml फ़ाइल नहीं मिली।");
}
async function readGeoFile(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith(".kmz")) return parseKML(await unzipKml(await file.arrayBuffer()));
  const text = await file.text();
  if (n.endsWith(".geojson") || n.endsWith(".json") || text.trim().startsWith("{")) return parseGeoJSON(text);
  return parseKML(text);
}

/* Analyse features → stats + checks; geometry for storage is simplified to stay small. */
const CG = { s: 17.7, n: 24.2, w: 80.2, e: 84.5 }; // Chhattisgarh bounding box
function analyse(feats) {
  const st = { polygons: 0, lines: 0, points: 0, areaHa: 0, perimKm: 0, lineKm: 0, vertices: 0, holes: 0, bbox: null, centroid: null, placemarks: [], issues: [] };
  let cx = 0, cy = 0, cw = 0; const bb = [180, 90, -180, -90];
  const grow = c => { bb[0] = Math.min(bb[0], c[0]); bb[1] = Math.min(bb[1], c[1]); bb[2] = Math.max(bb[2], c[0]); bb[3] = Math.max(bb[3], c[1]); };
  let dup = 0, outside = 0, swapped = 0, crossing = 0, tiny = 0, unclosed = 0, z = 0;
  feats.forEach((f, fi) => {
    let fa = 0, fp = 0, fv = 0, fc = null;
    f.polys.forEach(rings => {
      st.polygons++; st.holes += rings.length - 1;
      const outerA = ringArea(rings[0]), holesA = rings.slice(1).reduce((s, h) => s + ringArea(h), 0), a = Math.max(0, outerA - holesA);
      fa += a; fp += pathLen(rings[0], true);
      const ctr = ringCentroid(rings[0]); cx += ctr[0] * a; cy += ctr[1] * a; cw += a; if (!fc) fc = ctr;
      rings.forEach(r => { fv += r.length; r.forEach(c => { grow(c); if (c.length > 2 && c[2]) z++; });
        for (let i = 1; i < r.length; i++) if (r[i][0] === r[i - 1][0] && r[i][1] === r[i - 1][1]) dup++;
        const a0 = r[0], b0 = r[r.length - 1]; if (a0[0] !== b0[0] || a0[1] !== b0[1]) unclosed++; });
      const x = selfIntersections(rings[0]); if (x > 0) crossing++;
      if (a < 100) tiny++;
    });
    f.lines.forEach(l => { st.lines++; st.lineKm += pathLen(l) / 1000; fv += l.length; l.forEach(grow); if (!fc) fc = l[Math.floor(l.length / 2)]; });
    f.points.forEach(p => { st.points++; fv++; grow(p); if (!fc) fc = p; });
    const all = [...f.polys.flat(2), ...f.lines.flat(), ...f.points];
    all.forEach(c => { if (c[1] < CG.s || c[1] > CG.n || c[0] < CG.w || c[0] > CG.e) { outside++; if (c[0] >= CG.s && c[0] <= CG.n && c[1] >= CG.w && c[1] <= CG.e) swapped++; } });
    st.areaHa += fa / 1e4; st.perimKm += fp / 1000; st.vertices += fv;
    st.placemarks.push({ name: f.name || ("आकृति " + (fi + 1)), areaHa: fa / 1e4, perimKm: fp / 1000, vertices: fv, centroid: fc ? round6(fc) : null,
      kind: f.polys.length ? "बहुभुज" : f.lines.length ? "रेखा" : "बिंदु", props: Object.fromEntries(Object.entries(f.props || {}).slice(0, 8)) });
  });
  st.bbox = bb[0] <= bb[2] ? bb.map(v => Math.round(v * 1e6) / 1e6) : null;
  st.centroid = cw ? round6([cx / cw, cy / cw]) : (st.placemarks[0] || {}).centroid || null;
  const I = st.issues, add = (lvl, msg) => I.push({ lvl, msg });
  if (!feats.length) add("bad", "फ़ाइल में कोई आकृति (Polygon / Line / Point) नहीं मिली।");
  if (feats.length && !st.polygons) add("warn", "इसमें कोई बहुभुज (Polygon) नहीं है, इसलिए क्षेत्रफल नहीं निकला। सीमा रेखा (LineString) हो तो उसे Polygon में बदलकर दें।");
  if (crossing) add("bad", crossing + " बहुभुज की सीमा खुद को काटती है (self-intersection)। क्षेत्रफल गलत आ सकता है, सीमा ठीक कराएँ।");
  if (swapped) add("bad", "कुछ निर्देशांकों में अक्षांश और देशांतर उलटे लगते हैं (lat/lon swap)।");
  else if (outside) add("warn", outside + " बिंदु छत्तीसगढ़ की सीमा से बाहर हैं। निर्देशांक जाँचें।");
  if (dup) add("warn", dup + " लगातार दोहराए गए बिंदु (duplicate vertices) मिले।");
  if (unclosed) add("warn", unclosed + " सीमा बंद नहीं है (पहला और आखिरी बिंदु अलग)। गणना में अपने-आप बंद मानी गई।");
  if (tiny) add("warn", tiny + " बहुत छोटे बहुभुज (100 वर्ग मी. से कम) मिले। गलती से बने टुकड़े (sliver) हो सकते हैं।");
  if (st.holes) add("info", st.holes + " अंदरूनी छेद (inner boundary) घटाकर क्षेत्रफल निकाला गया।");
  if (z) add("info", "फ़ाइल में ऊँचाई (altitude) भी है; क्षेत्रफल समतल (2D) पर निकाला गया।");
  if (!I.some(i => i.lvl !== "info") && feats.length) add("ok", "ज्यामिति की जाँच में कोई गलती नहीं मिली।");
  return st;
}
function toGeo(feats, maxPts) { // simplified GeoJSON FeatureCollection for storage and maps
  const total = feats.reduce((s, f) => s + f.polys.flat(2).length + f.lines.flat().length, 0);
  let tol = 0; if (total > maxPts) { tol = 0.000005; for (let k = 0; k < 14; k++) { const n = feats.reduce((s, f) => s + f.polys.reduce((a, p) => a + p.reduce((b, r) => b + simplifyLine(r, tol).length, 0), 0) + f.lines.reduce((a, l) => a + simplifyLine(l, tol).length, 0), 0); if (n <= maxPts) break; tol *= 2; } }
  const sl = r => (tol ? simplifyLine(r, tol) : r).map(round6);
  return { type: "FeatureCollection", features: feats.map(f => {
    const geoms = [...f.polys.map(p => ({ type: "Polygon", coordinates: p.map(sl).filter(r => r.length >= 3) })), ...f.lines.map(l => ({ type: "LineString", coordinates: sl(l) })), ...f.points.map(p => ({ type: "Point", coordinates: round6(p) }))];
    return { type: "Feature", properties: { name: f.name }, geometry: geoms.length === 1 ? geoms[0] : { type: "GeometryCollection", geometries: geoms } };
  }) };
}
function geoPolys(fc) { const out = []; (fc && fc.features || []).forEach(f => { const g = f.geometry; const gs = g.type === "GeometryCollection" ? g.geometries : [g]; gs.forEach(x => { if (x.type === "Polygon") out.push(x.coordinates); if (x.type === "MultiPolygon") out.push(...x.coordinates); }); }); return out; }
function overlapHa(a, b) { // approximate overlap of two polygon sets by grid sampling
  const A = geoPolys(a), B = geoPolys(b); if (!A.length || !B.length) return 0;
  const box = ps => ps.flat(2).reduce((m, c) => [Math.min(m[0], c[0]), Math.min(m[1], c[1]), Math.max(m[2], c[0]), Math.max(m[3], c[1])], [180, 90, -180, -90]);
  const ba = box(A), bb = box(B); const w = Math.max(ba[0], bb[0]), s = Math.max(ba[1], bb[1]), e = Math.min(ba[2], bb[2]), n = Math.min(ba[3], bb[3]);
  if (w >= e || s >= n) return 0; const N = 180, dx = (e - w) / N, dy = (n - s) / N; let hit = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const pt = [w + (i + .5) * dx, s + (j + .5) * dy]; if (A.some(p => inPoly(pt, p)) && B.some(p => inPoly(pt, p))) hit++; }
  const cell = dx * 111320 * Math.cos(rad((s + n) / 2)) * dy * 110574; return hit * cell / 1e4;
}

/* ------------------------------------------------------------------ state + saving */
let view = { id: "", tab: "summary", q: "", stage: "", cat: "", portal: lastPortal() };
let maps = []; let pendingRender = false;
function killMaps() { maps.forEach(m => { try { m.stop(); m.off(); m.remove(); } catch (e) { /* already gone */ } }); maps = []; }
const root = () => $("#fca-root");
const getP = id => projects().find(p => p.id === id);
function save(p, msg) { put({ ...p, kind: "fcp" }); if (msg) toast(msg); }
function upd(id, fn, msg) { const p = getP(id); if (!p) return; const c = JSON.parse(JSON.stringify(p)); fn(c); save(c, msg); }
function newProject() {
  const p = { id: uid(), kind: "fcp", portal: view.portal, name: "", propNo: "", fileNo: "", swNo: "", moefNo: "", recvDate: "", agency: "", cat: "mining", district: "रायगढ़", range: "", villages: "", compartments: "",
    areaForest: "", areaNonForest: "", landType: "rf", stage: "draft", s1No: "", s1Date: "", s2No: "", s2Date: "", nextReport: "", treesCount: "", notes: "",
    conditions: [], fin: [], timeline: [{ id: uid(), date: isoToday(), stage: "draft", note: "प्रकरण दर्ज किया गया" }], layers: [], docs: [], createdAt: Date.now() };
  save(p, "नया " + PORTAL[view.portal][1] + " बना: विवरण भरें"); location.hash = "fca/" + p.id; view.tab = "summary";
}

/* ------------------------------------------------------------------ list view */
function kpis(P) {
  const act = P.filter(active); const conds = P.flatMap(p => (p.conditions || []).map(c => ({ c, p })));
  const pend = conds.filter(x => x.c.status === "pend" || x.c.status === "part"), over = conds.filter(x => condOverdue(x.c));
  const td = isoToday(), rep = P.filter(p => active(p) && p.nextReport && p.nextReport <= addDays(td, 30));
  return [
    ["grid", "c-blue", P.length, "कुल FCA प्रकरण", act.length + " सक्रिय"],
    ["tree", "c-green", ha(P.reduce((s, p) => s + num(p.areaForest), 0)) + " हे.", "कुल वन भूमि (प्रस्तावित)", "सक्रिय: " + ha(act.reduce((s, p) => s + num(p.areaForest), 0)) + " हे."],
    ["clock", "c-amber", P.filter(p => PRE_S1.includes(p.stage)).length, "Stage-I से पहले लंबित", P.filter(p => p.stage === "s1" || p.stage === "s1c").length + " Stage-I पालन में"],
    ["shield", "c-tech", P.filter(p => p.stage === "s2" || p.stage === "work").length, "Stage-II स्वीकृत", "कार्य प्रगति: " + P.filter(p => p.stage === "work").length],
    ["check", over.length ? "c-red" : "c-green", pend.length, "लंबित शर्तें", over.length + " समय-सीमा पार"],
    ["note", rep.some(p => p.nextReport < td) ? "c-red" : "c-blue", rep.length, "पालन प्रतिवेदन (30 दिन में)", rep.filter(p => p.nextReport < td).length + " देर से"],
  ];
}
function renderList() {
  const ALL = projects(), P = ALL.filter(p => portalOf(p) === view.portal), PT = PORTAL[view.portal]; const q = view.q.toLowerCase();
  const L = P.filter(p => (!view.stage || p.stage === view.stage) && (!view.cat || p.cat === view.cat) &&
    (!q || [p.name, p.propNo, p.fileNo, p.swNo, p.moefNo, p.agency, p.villages, p.range, p.compartments].join(" ").toLowerCase().includes(q)));
  const oldFc = D.of("fc").filter(r => !r.migrated);
  const maxN = Math.max(1, ...ACTIVE_STEPS.map(s => P.filter(p => p.stage === s[0]).length));
  let h = D.subtabsHTML("tech", "fca") +
    '<div class="head"><div class="sechead"><span class="chip big c-campa">' + ico("tree", "ic") + '</span><div><div class="label">Forest Conservation Act · वन (संरक्षण एवं संवर्धन) अधिनियम, 1980</div><h1>FCA प्रकरण निगरानी</h1>' +
    '<p class="sub">वन भूमि व्यपवर्तन के प्रस्ताव, Stage-I/II, शर्तों का पालन, राशि और KML नक्शे एक जगह।</p></div></div>' +
    '<div class="actions"><button class="primary" id="fca-new">' + ico("plus") + 'नया ' + esc(PT[1]) + '</button><button id="fca-csv">Excel (.csv)</button><button id="fca-geo">नक्शे (GeoJSON)</button></div></div>' +
    '<nav class="ptabs portal-tabs" aria-label="FCA प्रकरण का प्रकार">' + PORTALS.map(t => '<a href="#fca/' + t[0] + '"' + (view.portal === t[0] ? ' aria-current="page"' : "") + '>' + ico(t[3]) + '<span>' + esc(t[1]) + '</span><span class="pc">' + ALL.filter(p => portalOf(p) === t[0]).length + '</span></a>').join("") + '</nav>' +
    '<p class="sub portal-sub">' + esc(PT[2]) + '</p>';
  if (oldFc.length && view.portal === "offline") h += '<div class="note-box fca-note">पुराने “FC प्रकरण” रजिस्टर में ' + oldFc.length + ' प्रविष्टियाँ हैं। <button class="sm" id="fca-import">उन्हें यहाँ लाएँ</button></div>';
  h += '<div class="fca-kpis">' + kpis(P).map(k => '<div class="panel stat"><span class="chip ' + k[1] + '">' + ico(k[0]) + '</span><b>' + esc(String(k[2])) + '</b><span>' + esc(k[3]) + '<span class="meta" style="display:block">' + esc(k[4]) + '</span></span></div>').join("") + '</div>';
  h += '<div class="fca-grid2"><div class="panel"><div class="label">' + ico("grid") + 'चरण-वार स्थिति (Pipeline)</div><div class="pipeline">' +
    ACTIVE_STEPS.map(s => { const ps = P.filter(p => p.stage === s[0]); const a = ps.reduce((t, p) => t + num(p.areaForest), 0);
      return '<button class="pl-row' + (view.stage === s[0] ? " on" : "") + '" data-stage="' + s[0] + '"><span class="pl-name">' + esc(s[2]) + '</span><span class="pl-bar"><i style="width:' + (ps.length / maxN * 100) + '%"></i></span><span class="pl-n">' + ps.length + '</span><span class="pl-a">' + (a ? ha(a) + " हे." : "") + '</span></button>'; }).join("") +
    '</div></div><div class="panel"><div class="label">' + ico("pin") + 'सभी प्रकरणों का नक्शा</div><div class="fca-map" id="fca-map-all"></div><p class="meta" id="fca-map-note"></p></div></div>';
  h += '<div class="panel"><div class="regtools"><div class="filters"><select id="fca-fstage" aria-label="चरण">' + opts(STAGES.map(s => [s[0], s[2]]), view.stage, "सभी चरण") + '</select><select id="fca-fcat" aria-label="श्रेणी">' + opts(CATS, view.cat, "सभी श्रेणी") + '</select></div><input id="fca-q" placeholder="नाम, प्रस्ताव क्र., एजेंसी, गाँव से खोजें" value="' + esc(view.q) + '"></div>';
  if (!P.length) h += '<div class="empty"><b>अभी कोई ' + esc(PT[1]) + ' नहीं</b>“नया ' + esc(PT[1]) + '” दबाकर पहला प्रकरण दर्ज करें, फिर उसके KML नक्शे जोड़ें।</div>';
  else if (!L.length) h += '<div class="empty"><b>इस फ़िल्टर में कोई प्रकरण नहीं</b>फ़िल्टर बदलें।</div>';
  else h += '<div class="tablewrap"><table class="reg"><thead><tr><th>प्रकरण</th><th>उपयोगकर्ता एजेंसी</th><th>श्रेणी</th><th>वन भूमि</th><th>चरण</th><th>शर्तें</th><th>अगला प्रतिवेदन</th><th></th></tr></thead><tbody>' +
    L.map(p => { const C = (p.conditions || []).filter(c => c.status !== "na"); const done = C.filter(c => c.status === "done").length; const over = C.filter(condOverdue).length;
      return '<tr><td><a href="#fca/' + esc(p.id) + '"><b>' + esc(p.name || "(बिना नाम)") + '</b></a><span class="meta">' + esc(caseNo(p)) + ((p.layers || []).length ? " · " + ico("pin", "ic xs") + (p.layers || []).length + " नक्शे" : "") + '</span></td><td>' + esc(p.agency) + '</td><td>' + esc(label(CATS, p.cat)) +
        '</td><td class="amt">' + ha(p.areaForest) + ' हे.</td><td><span class="pill stg stg-' + esc(p.stage) + '">' + esc((STAGE[p.stage] || ["", "", p.stage])[2]) + '</span></td><td>' +
        (C.length ? '<div class="bar2" title="' + done + '/' + C.length + '"><i style="width:' + (done / C.length * 100) + '%"></i></div><span class="meta">' + done + '/' + C.length + (over ? ' · <b style="color:var(--bad)">' + over + ' देर</b>' : "") + '</span>' : '<span class="meta">—</span>') +
        '</td><td>' + (p.nextReport && active(p) ? D.dueBadgeISO(p.nextReport) : '<span class="meta">—</span>') + '</td><td class="act"><a class="btn sm" href="#fca/' + esc(p.id) + '">खोलें</a></td></tr>'; }).join("") + '</tbody></table></div>';
  h += '</div>';
  root().innerHTML = h;
  $("#fca-new").onclick = newProject;
  $("#fca-q").oninput = e => { view.q = e.target.value; renderKeepFocus("#fca-q"); };
  $("#fca-fstage").onchange = e => { view.stage = e.target.value; render(); };
  $("#fca-fcat").onchange = e => { view.cat = e.target.value; render(); };
  root().querySelectorAll(".pl-row").forEach(b => b.onclick = () => { view.stage = view.stage === b.dataset.stage ? "" : b.dataset.stage; render(); });
  $("#fca-csv").onclick = () => exportCSV(P, view.portal); $("#fca-geo").onclick = () => exportGeo(P);
  if ($("#fca-import")) $("#fca-import").onclick = importOld;
  drawMap("fca-map-all", P.flatMap(p => (p.layers || []).filter(l => l.role === "proposal" || l.role === "ca").map(l => ({ l, p }))), P);
}
function renderKeepFocus(sel) { const el = $(sel), pos = el && el.selectionStart; render(); const n = $(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* not a text field */ } } }

/* ------------------------------------------------------------------ maps */
function drawMap(elId, entries, P, opt) {
  const el = document.getElementById(elId); if (!el) return;
  const note = opt && opt.note ? document.getElementById(opt.note) : document.getElementById("fca-map-note");
  if (typeof L === "undefined") { el.innerHTML = svgPreview(entries); if (note) note.textContent = "नक्शे की लाइब्रेरी लोड नहीं हुई; सादा रेखाचित्र दिखाया गया।"; return; }
  // No zoom/fade animations: the view is re-drawn often and an animation must never outlive its map.
  const m = L.map(el, { scrollWheelZoom: false, zoomControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }); maps.push(m);
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" });
  const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri" });
  (opt && opt.sat ? sat : osm).addTo(m); L.control.layers({ "सड़क नक्शा": osm, "उपग्रह चित्र": sat }, null, { position: "topright" }).addTo(m);
  L.control.scale({ imperial: false }).addTo(m);
  const group = L.featureGroup().addTo(m);
  entries.forEach(({ l, p }) => {
    const color = (ROLE[l.role] || ROLE.other)[2];
    const g = L.geoJSON(l.geo, { style: { color, weight: 2, fillColor: color, fillOpacity: .22 }, pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 6, color, fillOpacity: .8 }) });
    const html = (p ? '<b>' + esc(p.name || "") + '</b><br>' : "") + esc(l.name) + '<br>' + esc(label(ROLES, l.role)) + (l.stats ? ': ' + ha(l.stats.areaHa) + ' हे.' : "") + (p && !opt ? '<br><a href="#fca/' + esc(p.id) + '">प्रकरण खोलें</a>' : "");
    g.bindPopup(html); g.addTo(group);
  });
  if (P && !opt) P.filter(p => !(p.layers || []).some(l => l.role === "proposal" || l.role === "ca")).forEach(p => {
    const c = (p.layers || [])[0] && (p.layers || [])[0].stats && p.layers[0].stats.centroid; if (c) L.marker([c[1], c[0]]).bindPopup('<a href="#fca/' + esc(p.id) + '">' + esc(p.name) + '</a>').addTo(group); });
  const b = group.getBounds(); if (b.isValid()) m.fitBounds(b.pad(0.15), { animate: false }); else m.setView([22.1, 83.4], 8, { animate: false }); // Raigarh
  if (note) note.textContent = entries.length ? "नारंगी: प्रस्तावित वन भूमि · हरा: क्षतिपूर्ति वनीकरण भूमि · पीला: सुरक्षा क्षेत्र। आकृति पर क्लिक करें।" : "अभी कोई नक्शा नहीं। प्रकरण खोलकर “नक्शा व KML” में फ़ाइल जोड़ें।";
  setTimeout(() => { if (maps.includes(m) && el.isConnected) m.invalidateSize(false); }, 60);
}
function svgPreview(entries) {
  const polys = entries.flatMap(({ l }) => geoPolys(l.geo).map(p => ({ p, c: (ROLE[l.role] || ROLE.other)[2] }))); if (!polys.length) return '<div class="empty">कोई नक्शा नहीं</div>';
  const pts = polys.flatMap(x => x.p[0]); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const w = Math.min(...xs), e = Math.max(...xs), s = Math.min(...ys), n = Math.max(...ys);
  const k = 300 / Math.max(e - w, (n - s) || 1e-9); const P = c => ((c[0] - w) * k + 10).toFixed(1) + "," + ((n - c[1]) * k + 10).toFixed(1);
  return '<svg viewBox="0 0 ' + ((e - w) * k + 20) + ' ' + ((n - s) * k + 20) + '" style="width:100%;height:100%">' + polys.map(x => '<polygon points="' + x.p[0].map(P).join(" ") + '" fill="' + x.c + '" fill-opacity=".25" stroke="' + x.c + '" stroke-width="1.5"/>').join("") + '</svg>';
}

/* ------------------------------------------------------------------ project view */
const TABS = [["summary", "सारांश", "note"], ["map", "नक्शा व KML", "pin"], ["cond", "शर्तें व पालन", "check"], ["fin", "राशि", "rupee"], ["time", "समयरेखा", "clock"], ["docs", "दस्तावेज़", "folder"]];
function field(p, k, lab, type, extra) {
  const v = p[k] ?? ""; const id = "fp-" + k;
  if (type === "select") return '<label class="f">' + lab + '<select id="' + id + '" data-k="' + k + '">' + opts(extra, v) + '</select></label>';
  if (type === "textarea") return '<label class="f" style="flex:1 1 100%">' + lab + '<textarea id="' + id + '" data-k="' + k + '" rows="3">' + esc(v) + '</textarea></label>';
  return '<label class="f"' + (extra ? ' style="flex:' + extra + '"' : "") + '>' + lab + '<input id="' + id + '" data-k="' + k + '" type="' + (type || "text") + '"' + (type === "number" ? ' step="any" min="0"' : "") + ' value="' + esc(v) + '"></label>';
}
function stepper(p) {
  const i = ACTIVE_STEPS.findIndex(s => s[0] === p.stage);
  if (i < 0) return '<div class="stepper-off"><span class="pill stg stg-' + esc(p.stage) + '">' + esc(STAGE[p.stage][1]) + '</span></div>';
  return '<ol class="stepper">' + ACTIVE_STEPS.map((s, j) => '<li class="' + (j < i ? "done" : j === i ? "now" : "") + '"><span class="dot">' + (j < i ? "✓" : j + 1) + '</span><span class="st-l">' + esc(s[2]) + '</span></li>').join("") + '</ol>';
}
function renderProject(p) {
  const C = (p.conditions || []), Cn = C.filter(c => c.status !== "na"), done = Cn.filter(c => c.status === "done").length, over = C.filter(condOverdue).length;
  const dem = (p.fin || []).reduce((s, f) => s + num(f.demand), 0), paid = (p.fin || []).reduce((s, f) => s + num(f.paid), 0);
  const kmlA = (p.layers || []).filter(l => l.role === "proposal").reduce((s, l) => s + num(l.stats && l.stats.areaHa), 0);
  const pt = portalOf(p);
  let h = D.subtabsHTML("tech", "fca") + '<div class="fca-crumb"><a href="#fca/' + pt + '">← ' + esc(PORTAL[pt][1]) + '</a></div>' +
    '<div class="panel fca-title"><div class="ft-top"><div><div class="label"><span class="pill portal-pill p-' + pt + '">' + esc(PORTAL[pt][1]) + '</span> ' + esc(caseNo(p) || "क्रमांक —") + ' · ' + esc(label(CATS, p.cat)) + '</div><h1>' + esc(p.name || "(बिना नाम का प्रकरण)") + '</h1>' +
    '<p class="sub">' + esc(p.agency || "उपयोगकर्ता एजेंसी —") + ' · वन भूमि <b>' + ha(p.areaForest) + ' हे.</b>' + (kmlA ? ' · KML: ' + ha(kmlA) + ' हे.' : "") + '</p></div>' +
    '<div class="ft-stage"><label class="f">चरण बदलें<select id="fp-stage">' + opts(STAGES.map(s => [s[0], s[1]]), p.stage) + '</select></label></div></div>' + stepper(p) +
    '<div class="ft-mini"><span><b>' + done + '/' + Cn.length + '</b> शर्तें पूर्ण' + (over ? ' · <b style="color:var(--bad)">' + over + ' देर</b>' : "") + '</span><span>राशि जमा <b>' + rs(paid) + '</b> / ' + rs(dem) + '</span><span>अगला पालन प्रतिवेदन <b>' + (p.nextReport ? fmt(p.nextReport) : "—") + '</b></span><span>' + (p.layers || []).length + ' नक्शा परतें</span></div></div>' +
    '<nav class="ptabs">' + TABS.map(t => '<button data-tab="' + t[0] + '"' + (view.tab === t[0] ? ' aria-current="page"' : "") + '>' + ico(t[2]) + '<span>' + t[1] + '</span></button>').join("") + '</nav><div id="fp-body"></div>';
  root().innerHTML = h;
  root().querySelectorAll(".ptabs button").forEach(b => b.onclick = () => { view.tab = b.dataset.tab; render(); });
  $("#fp-stage").onchange = e => { const v = e.target.value; upd(p.id, c => { c.stage = v; (c.timeline = c.timeline || []).push({ id: uid(), date: isoToday(), stage: v, note: "चरण बदला: " + STAGE[v][1] }); }, "चरण बदला, समयरेखा में दर्ज"); };
  ({ summary: tabSummary, map: tabMap, cond: tabCond, fin: tabFin, time: tabTime, docs: tabDocs })[view.tab](p, $("#fp-body"));
}
function bindAutosave(p, box) { box.querySelectorAll("[data-k]").forEach(el => el.addEventListener("change", () => upd(p.id, c => { c[el.dataset.k] = el.value; }, "सहेजा गया"))); }

function tabSummary(p, box) {
  box.innerHTML = '<div class="panel"><div class="label">' + ico("note") + 'प्रकरण का विवरण <span class="meta">(हर बदलाव अपने-आप सहेजा जाता है)</span></div><div class="row fp-form">' +
    field(p, "name", "परियोजना / प्रकरण का नाम", "text", "2 1 300px") + field({ ...p, portal: portalOf(p) }, "portal", "प्रकरण का प्रकार", "select", PORTALS.map(x => [x[0], x[1]])) +
    (portalOf(p) === "offline"
      ? field(p, "fileNo", "नस्ती क्रमांक (वनमण्डल)") + field(p, "moefNo", "शासन / MoEFCC फ़ाइल क्र. (जैसे 8-12/2015-FC)") + field(p, "recvDate", "प्रस्ताव प्राप्ति दिनांक", "date")
      : portalOf(p) === "p1"
        ? field(p, "propNo", "प्रस्ताव क्र. (Parivesh-1, जैसे FP/CG/MIN/12345/2019)") + field(p, "moefNo", "MoEFCC / IRO फ़ाइल क्र.") + field(p, "recvDate", "ऑनलाइन प्रस्तुति दिनांक", "date") + field(p, "fileNo", "नस्ती क्रमांक (वनमण्डल)")
        : field(p, "propNo", "प्रस्ताव क्र. (PARIVESH 2.0, जैसे FP/CG/MIN/456789/2024)") + field(p, "swNo", "Single Window क्र. (SW/…)") + field(p, "moefNo", "MoEFCC / IRO फ़ाइल क्र.") + field(p, "recvDate", "ऑनलाइन प्रस्तुति दिनांक", "date") + field(p, "fileNo", "नस्ती क्रमांक (वनमण्डल)")) +
    field(p, "agency", "उपयोगकर्ता एजेंसी", "text", "2 1 240px") +
    field(p, "cat", "श्रेणी", "select", CATS) + field(p, "landType", "वन भूमि का प्रकार", "select", LAND) + field(p, "areaForest", "वन भूमि (हे.)", "number") + field(p, "areaNonForest", "गैर-वन भूमि (हे.)", "number") +
    field(p, "district", "जिला") + field(p, "range", "परिक्षेत्र") + field(p, "compartments", "कक्ष क्रमांक") + field(p, "villages", "ग्राम", "text", "2 1 240px") +
    field(p, "treesCount", "काटे जाने वाले वृक्ष (संख्या)", "number") + field(p, "s1No", "Stage-I पत्र क्र.") + field(p, "s1Date", "Stage-I दिनांक", "date") + field(p, "s2No", "Stage-II पत्र क्र.") + field(p, "s2Date", "Stage-II दिनांक", "date") +
    field(p, "nextReport", "अगला वार्षिक पालन प्रतिवेदन देय", "date") + field(p, "notes", "टिप्पणी", "textarea") + '</div></div>' +
    '<div class="panel"><div class="label">' + ico("spark") + 'इस प्रकरण से</div><div class="actions" style="margin-top:8px">' +
    '<button id="fp-letter">' + ico("mail") + 'पालन प्रतिवेदन का पत्र</button><button id="fp-note">' + ico("note") + 'नोटशीट</button><button id="fp-task">' + ico("check") + 'प्रतिवेदन को कार्य सूची में</button>' +
    '<button id="fp-report">' + ico("folder") + 'प्रकरण रिपोर्ट (Word)</button><button class="ghost" id="fp-del">प्रकरण हटाएँ</button></div><p class="status" id="fp-msg" hidden></p></div>';
  bindAutosave(p, box);
  $("#fp-letter").onclick = () => D.openLetter({ type: "पत्र", to: "मुख्य वन संरक्षक,\nबिलासपुर वृत्त,\nबिलासपुर (छ.ग.)",
    subj: "Submission of yearly compliance report of Stage-II forest clearance – " + (p.name || ""), refs: [p.s2No ? "भारत सरकार / राज्य शासन का Stage-II स्वीकृति पत्र क्रमांक " + p.s2No + (p.s2Date ? " दिनांक " + fmt(p.s2Date).replace(/\//g, ".") : "") : "", p.propNo ? "प्रस्ताव क्रमांक " + p.propNo : ""].filter(Boolean).join("\n"),
    body: "उपरोक्त विषयांतर्गत " + (p.agency || "आवेदक संस्थान") + " द्वारा " + (p.name || "") + " हेतु " + ha(p.areaForest) + " हे. वन भूमि के व्यपवर्तन की अंतिम चरण (Stage-II) स्वीकृति की शर्तों का वार्षिक पालन प्रतिवेदन मौका निरीक्षण के आधार पर सत्यापित कर सादर संप्रेषित है।\n\nस्वीकृति की कुल " + Cn.length + " शर्तों में से " + done + " शर्तों का पालन पूर्ण पाया गया है।", encl: "सत्यापित पालन प्रतिवेदन।", cc: "" });
  $("#fp-note").onclick = () => D.openNote({ subj: (p.name || "") + " (" + ha(p.areaForest) + " हे. वन भूमि) के वन भूमि व्यपवर्तन प्रस्ताव बाबत्।",
    paras: (p.agency || "उपयोगकर्ता एजेंसी") + " का प्रस्ताव क्रमांक " + (p.propNo || "—") + " पत्राचार पृष्ठ पर अवलोकनीय है, जिसमें " + (p.name || "") + " हेतु ग्राम " + (p.villages || "—") + ", कक्ष क्रमांक " + (p.compartments || "—") + " की " + ha(p.areaForest) + " हे. " + label(LAND, p.landType) + " भूमि के व्यपवर्तन का प्रस्ताव है।\n\nप्रकरण वर्तमान में “" + STAGE[p.stage][1] + "” चरण में है।", margin: "पृ.    /प." });
  $("#fp-task").onclick = () => { if (!p.nextReport) { toast("पहले “अगला पालन प्रतिवेदन देय” की तारीख भरें"); return; } D.addTask("FCA पालन प्रतिवेदन: " + (p.name || ""), addDays(p.nextReport, -7), "high", "tech"); toast("कार्य जोड़ा: देय तिथि से 7 दिन पहले"); };
  $("#fp-report").onclick = () => wordReport(p);
  let delArm = false; $("#fp-del").onclick = e => { if (!delArm) { delArm = true; e.currentTarget.textContent = "पक्का? फिर से दबाएँ"; return; } del(p.id); location.hash = "fca"; toast("प्रकरण हटाया गया"); };
}

function tabMap(p, box) {
  const layers = p.layers || [];
  const prop = layers.filter(l => l.role === "proposal"), ca = layers.filter(l => l.role === "ca");
  const kmlA = prop.reduce((s, l) => s + num(l.stats.areaHa), 0), caA = ca.reduce((s, l) => s + num(l.stats.areaHa), 0), want = num(p.areaForest);
  let cmp = "";
  if (prop.length && want) { const d = kmlA - want, pc = d / want * 100; const lvl = Math.abs(pc) > 5 ? "bad" : Math.abs(pc) > 1 ? "warn" : "ok";
    cmp += '<li class="ckl ' + lvl + '">प्रस्तावित वन भूमि: KML में <b>' + ha(kmlA) + ' हे.</b>, प्रस्ताव में <b>' + ha(want) + ' हे.</b> · अंतर ' + (d >= 0 ? "+" : "") + ha(d) + ' हे. (' + pc.toFixed(2) + '%)' + (lvl === "ok" ? " · मेल खाता है" : " · जाँचें") + '</li>'; }
  if (ca.length) cmp += '<li class="ckl info">क्षतिपूर्ति वनीकरण भूमि: <b>' + ha(caA) + ' हे.</b>' + (want ? ' (वन भूमि का ' + (caA / want).toFixed(2) + ' गुना)' : "") + '</li>';
  if (prop.length && ca.length) { const ov = prop.reduce((s, a) => s + ca.reduce((t, b) => t + overlapHa(a.geo, b.geo), 0), 0);
    cmp += '<li class="ckl ' + (ov > 0.01 ? "bad" : "ok") + '">' + (ov > 0.01 ? "प्रस्तावित भूमि और CA भूमि आपस में लगभग <b>" + ha(ov) + " हे.</b> ओवरलैप करती हैं। CA भूमि अलग होनी चाहिए।" : "प्रस्तावित भूमि और CA भूमि आपस में ओवरलैप नहीं करतीं।") + '</li>'; }
  box.innerHTML = '<div class="fca-grid2 map-first"><div class="panel"><div class="label">' + ico("pin") + 'नक्शा</div><div class="fca-map tall" id="fca-map-p"></div><p class="meta" id="fca-map-pnote"></p></div>' +
    '<div class="panel"><div class="label">' + ico("plus") + 'KML / KMZ / GeoJSON जोड़ें</div>' +
    '<label class="drop" id="fp-drop"><input type="file" id="fp-file" accept=".kml,.kmz,.geojson,.json" multiple hidden>' + ico("folder") + '<b>फ़ाइल चुनें या यहाँ छोड़ें</b><span class="meta">Google Earth की .kml / .kmz, या .geojson</span></label>' +
    '<label class="f" style="margin-top:10px">यह परत क्या है<select id="fp-role">' + opts(ROLES, prop.length ? "ca" : "proposal") + '</select></label><p class="status" id="fp-kmsg" hidden></p>' +
    (cmp ? '<div class="label" style="margin-top:14px">' + ico("audit") + 'तुलना</div><ul class="checks">' + cmp + '</ul>' : "") + '</div></div>';
  box.innerHTML += layers.length ? layers.map(l => layerCard(l)).join("") : '<div class="panel empty"><b>अभी कोई नक्शा नहीं</b>ऊपर प्रस्तावित वन भूमि की KML फ़ाइल जोड़ें। क्षेत्रफल, परिधि, केन्द्र बिंदु और गलतियों की जाँच अपने-आप होगी।</div>';
  drawMap("fca-map-p", layers.map(l => ({ l, p })), null, { note: "fca-map-pnote", sat: true });
  const fileIn = $("#fp-file"), drop = $("#fp-drop");
  fileIn.onchange = () => addLayers(p.id, Array.from(fileIn.files), $("#fp-role").value);
  ["dragover", "dragenter"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => addLayers(p.id, Array.from(e.dataTransfer.files || []), $("#fp-role").value));
  box.querySelectorAll("[data-lrole]").forEach(s => s.onchange = () => upd(p.id, c => { c.layers.find(x => x.id === s.dataset.lrole).role = s.value; }, "परत का प्रकार बदला"));
  box.querySelectorAll("[data-ldel]").forEach(b => { let arm = false; b.onclick = () => { if (!arm) { arm = true; b.textContent = "पक्का?"; return; } upd(p.id, c => { c.layers = c.layers.filter(x => x.id !== b.dataset.ldel); }, "परत हटाई गई"); }; });
  box.querySelectorAll("[data-lcsv]").forEach(b => b.onclick = () => vertexCSV(p, (p.layers || []).find(x => x.id === b.dataset.lcsv), b));
  box.querySelectorAll("[data-lgeo]").forEach(b => b.onclick = () => { const l = (p.layers || []).find(x => x.id === b.dataset.lgeo); D.downloadFile(safeName(l.name) + ".geojson", JSON.stringify(l.geo), "application/geo+json"); });
}
function layerCard(l) {
  const s = l.stats || {}; const rc = (ROLE[l.role] || ROLE.other)[2];
  const pm = (s.placemarks || []).slice(0, 60);
  return '<div class="panel layer"><div class="layer-head"><span class="swatch" style="background:' + rc + '"></span><div style="min-width:0;flex:1"><b>' + esc(l.name) + '</b><span class="meta" style="display:block">' + esc(l.fileName || "") + ' · ' + fmt(l.date || "") + '</span></div>' +
    '<select data-lrole="' + esc(l.id) + '" aria-label="परत का प्रकार">' + opts(ROLES, l.role) + '</select>' +
    (l.fileUrl ? '<a class="btn sm" href="' + esc(l.fileUrl) + '" target="_blank" rel="noopener">मूल फ़ाइल</a>' : "") +
    '<button class="sm" data-lcsv="' + esc(l.id) + '">निर्देशांक सूची (CSV)</button><button class="sm" data-lgeo="' + esc(l.id) + '">GeoJSON</button><button class="ghost" data-ldel="' + esc(l.id) + '">हटाएँ</button></div>' +
    '<div class="layer-stats">' + [["क्षेत्रफल", ha(s.areaHa) + " हे.", "= " + (num(s.areaHa) * 2.4711).toFixed(3) + " एकड़"], ["परिधि", num(s.perimKm).toFixed(3) + " कि.मी.", s.lineKm ? "रेखा: " + num(s.lineKm).toFixed(3) + " कि.मी." : ""],
      ["आकृतियाँ", (s.polygons || 0) + " बहुभुज", (s.lines || 0) + " रेखा · " + (s.points || 0) + " बिंदु"], ["शीर्ष बिंदु", String(s.vertices || 0), s.holes ? s.holes + " छेद" : ""],
      ["केन्द्र बिंदु", s.centroid ? s.centroid[1].toFixed(6) + ", " + s.centroid[0].toFixed(6) : "—", s.centroid ? latlon(s.centroid) : ""],
      ["सीमा (BBox)", s.bbox ? s.bbox[1].toFixed(4) + "–" + s.bbox[3].toFixed(4) + " N" : "—", s.bbox ? s.bbox[0].toFixed(4) + "–" + s.bbox[2].toFixed(4) + " E" : ""]]
      .map(x => '<div class="ls"><span class="label">' + x[0] + '</span><b>' + esc(x[1]) + '</b><span class="meta">' + esc(x[2]) + '</span></div>').join("") + '</div>' +
    '<ul class="checks">' + (s.issues || []).map(i => '<li class="ckl ' + i.lvl + '">' + esc(i.msg) + '</li>').join("") + '</ul>' +
    (pm.length > 1 ? '<details class="pm"><summary>' + (s.placemarks || []).length + ' आकृतियों का विवरण</summary><div class="tablewrap"><table class="reg"><thead><tr><th>नाम</th><th>प्रकार</th><th>क्षेत्रफल (हे.)</th><th>परिधि (कि.मी.)</th><th>केन्द्र बिंदु</th></tr></thead><tbody>' +
      pm.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.kind) + '</td><td class="amt">' + ha(x.areaHa) + '</td><td class="amt">' + num(x.perimKm).toFixed(3) + '</td><td>' + esc(x.centroid ? latlon(x.centroid) : "—") + '</td></tr>').join("") + '</tbody></table></div></details>' : "") + '</div>';
}
async function addLayers(id, files, role) {
  const msg = $("#fp-kmsg"); if (!files.length) return; const out = [];
  for (const f of files) {
    D.say(msg, "“" + f.name + "” पढ़ी जा रही है…");
    try {
      const feats = await readGeoFile(f); const stats = analyse(feats); const geo = toGeo(feats, 2500);
      let fileUrl = "", fileId = "";
      try { const fd = new FormData(); fd.append("file", f); const r = await api("/api/upload", { method: "POST", body: fd }); fileUrl = r.url; fileId = r.id; } catch (e) { /* analysis still useful without the stored copy */ }
      out.push({ id: uid(), name: f.name.replace(/\.(kml|kmz|geojson|json)$/i, ""), fileName: f.name, fileUrl, fileId, role, date: isoToday(), stats, geo });
    } catch (e) { D.say(msg, "“" + f.name + "”: " + (e.message || "फ़ाइल नहीं पढ़ी जा सकी")); return; }
  }
  upd(id, c => { (c.layers = c.layers || []).push(...out); (c.timeline = c.timeline || []).push({ id: uid(), date: isoToday(), stage: c.stage, note: out.length + " नक्शा परत जोड़ी: " + out.map(x => x.name).join(", ") }); },
    out.length + " परत जोड़ी, विश्लेषण पूरा: " + out.map(x => ha(x.stats.areaHa) + " हे.").join(", "));
}
async function vertexCSV(p, l, btn) {
  let feats = null;
  if (l.fileUrl) { try { const r = await fetch(l.fileUrl, { credentials: "same-origin" }); const blob = await r.blob(); feats = await readGeoFile(new File([blob], l.fileName || "layer.kml")); } catch (e) { feats = null; } }
  const rows = [["आकृति", "रिंग", "बिंदु क्र.", "अक्षांश (Lat)", "देशांतर (Lon)", "अक्षांश (DMS)", "देशांतर (DMS)"]];
  const push = (name, ring, pts) => openRing(pts).forEach((c, i) => rows.push([name, ring, i + 1, c[1].toFixed(6), c[0].toFixed(6), dms(c[1], "N", "S"), dms(c[0], "E", "W")]));
  if (feats) feats.forEach((f, fi) => { const n = f.name || "आकृति " + (fi + 1); f.polys.forEach((rg, pi) => rg.forEach((r, ri) => push(n + (f.polys.length > 1 ? " / " + (pi + 1) : ""), ri ? "छेद " + ri : "बाहरी", r))); f.lines.forEach(ln => ln.forEach((c, i) => rows.push([n, "रेखा", i + 1, c[1].toFixed(6), c[0].toFixed(6), dms(c[1], "N", "S"), dms(c[0], "E", "W")]))); f.points.forEach(c => rows.push([n, "बिंदु", 1, c[1].toFixed(6), c[0].toFixed(6), dms(c[1], "N", "S"), dms(c[0], "E", "W")])); });
  else geoPolys(l.geo).forEach((rg, pi) => rg.forEach((r, ri) => push("आकृति " + (pi + 1), ri ? "छेद " + ri : "बाहरी (सरलीकृत)", r)));
  const q = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  D.downloadFile(safeName(l.name) + "-nirdeshank.csv", "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n"), "text/csv;charset=utf-8");
  toast((rows.length - 1) + " बिंदुओं की सूची डाउनलोड हुई" + (feats ? "" : " (सरलीकृत नक्शे से)"));
}
const safeName = s => String(s || "layer").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) || "layer";

function tabCond(p, box) {
  const C = p.conditions || [];
  const cnt = s => C.filter(c => c.status === s).length;
  box.innerHTML = '<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("check") + 'शर्तें: ' + cnt("done") + ' पालन, ' + cnt("part") + ' आंशिक, ' + cnt("pend") + ' लंबित' + (C.filter(condOverdue).length ? ' · <b style="color:var(--bad)">' + C.filter(condOverdue).length + ' समय-सीमा पार</b>' : "") + '</div>' +
    '<button id="fc-std">' + ico("plus") + 'मानक शर्तें जोड़ें</button><button class="primary" id="fc-add">' + ico("plus") + 'नई शर्त</button></div>' +
    (C.length ? '<div class="tablewrap"><table class="reg cond"><thead><tr><th>#</th><th>शर्त</th><th>चरण</th><th>ज़िम्मेदारी</th><th>अंतिम तिथि</th><th>स्थिति</th><th>प्रमाण / टिप्पणी</th><th></th></tr></thead><tbody>' +
      C.map((c, i) => '<tr data-cid="' + esc(c.id) + '"' + (condOverdue(c) ? ' class="late"' : "") + '><td class="num">' + (i + 1) + '</td><td><textarea data-ck="text" rows="2" aria-label="शर्त">' + esc(c.text) + '</textarea></td>' +
        '<td><select data-ck="stage" aria-label="चरण">' + opts(COND_STAGE, c.stage) + '</select></td><td><select data-ck="resp" aria-label="ज़िम्मेदारी">' + opts(RESP, c.resp) + '</select></td>' +
        '<td><input type="date" data-ck="due" value="' + esc(c.due || "") + '" aria-label="अंतिम तिथि">' + (condOverdue(c) ? '<span class="meta" style="color:var(--bad)">' + daysBetween(c.due, isoToday()) + ' दिन देर</span>' : "") + '</td>' +
        '<td><select data-ck="status" class="cs cs-' + esc(c.status) + '" aria-label="स्थिति">' + opts(COND_STATUS, c.status) + '</select></td>' +
        '<td><input data-ck="remarks" value="' + esc(c.remarks || "") + '" placeholder="पत्र क्र., दिनांक, टिप्पणी" aria-label="टिप्पणी">' + (c.attUrl ? '<a class="att" href="' + esc(c.attUrl) + '" target="_blank" rel="noopener">📎 ' + esc(c.attName || "प्रमाण") + '</a>' : "") +
        '<label class="att-up">+ प्रमाण<input type="file" data-cup hidden accept="image/*,application/pdf,.doc,.docx"></label></td>' +
        '<td class="act"><button class="ghost" data-cdel aria-label="हटाएँ">✕</button></td></tr>').join("") + '</tbody></table></div>'
      : '<div class="empty"><b>अभी कोई शर्त नहीं</b>Stage-I / Stage-II स्वीकृति पत्र की शर्तें “नई शर्त” से जोड़ें, या “मानक शर्तें जोड़ें” से सामान्य शर्तों की सूची लेकर बदलें।</div>') + '</div>';
  const save1 = (cid, k, v, m) => upd(p.id, c => { const x = c.conditions.find(y => y.id === cid); if (x) x[k] = v; }, m);
  box.querySelectorAll("tr[data-cid]").forEach(tr => {
    const cid = tr.dataset.cid;
    tr.querySelectorAll("[data-ck]").forEach(el => el.addEventListener("change", () => save1(cid, el.dataset.ck, el.value, el.dataset.ck === "status" ? "स्थिति: " + label(COND_STATUS, el.value) : "सहेजा गया")));
    tr.querySelector("[data-cdel]").onclick = () => upd(p.id, c => { c.conditions = c.conditions.filter(y => y.id !== cid); }, "शर्त हटाई गई");
    tr.querySelector("[data-cup]").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const fd = new FormData(); fd.append("file", f); const r = await api("/api/upload", { method: "POST", body: fd });
      upd(p.id, c => { const x = c.conditions.find(y => y.id === cid); x.attUrl = r.url; x.attName = f.name; }, "प्रमाण जुड़ गया"); } catch (err) { toast("अपलोड नहीं हुआ: " + (err.message || "")); } };
  });
  $("#fc-add").onclick = () => upd(p.id, c => { (c.conditions = c.conditions || []).push({ id: uid(), text: "", stage: "s1", resp: "agency", due: "", status: "pend", remarks: "" }); }, "नई शर्त जोड़ी: विवरण भरें");
  $("#fc-std").onclick = () => upd(p.id, c => { const have = new Set((c.conditions || []).map(x => x.text)); STD_CONDITIONS.forEach(s => { if (!have.has(s[2])) (c.conditions = c.conditions || []).push({ id: uid(), text: s[2], stage: s[0], resp: s[1], due: "", status: "pend", remarks: "" }); }); }, "मानक शर्तें जोड़ी गईं: स्वीकृति पत्र के अनुसार बदलें");
}

function tabFin(p, box) {
  const F = p.fin || []; const dem = F.reduce((s, f) => s + num(f.demand), 0), paid = F.reduce((s, f) => s + num(f.paid), 0);
  box.innerHTML = '<div class="fca-kpis three">' + [["rupee", "c-amber", rs(dem), "माँग की गई राशि"], ["check", "c-green", rs(paid), "जमा राशि (CAMPA)"], ["alert", dem - paid > 0 ? "c-red" : "c-green", rs(Math.max(0, dem - paid)), "शेष"]]
    .map(k => '<div class="panel stat"><span class="chip ' + k[1] + '">' + ico(k[0]) + '</span><b style="font-size:1.4rem">' + esc(k[2]) + '</b><span>' + k[3] + '</span></div>').join("") + '</div>' +
    '<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("rupee") + 'मद-वार राशि</div><button class="primary" id="ff-add">' + ico("plus") + 'नई पंक्ति</button></div>' +
    (F.length ? '<div class="tablewrap"><table class="reg"><thead><tr><th>मद</th><th>माँग (₹)</th><th>जमा (₹)</th><th>शेष</th><th>चालान / UTR क्र.</th><th>जमा दिनांक</th><th></th></tr></thead><tbody>' +
      F.map(f => '<tr data-fid="' + esc(f.id) + '"><td><select data-fk="head" aria-label="मद">' + opts(FIN_HEADS, f.head) + '</select></td><td><input type="number" step="any" min="0" data-fk="demand" value="' + esc(f.demand || "") + '" aria-label="माँग"></td>' +
        '<td><input type="number" step="any" min="0" data-fk="paid" value="' + esc(f.paid || "") + '" aria-label="जमा"></td><td class="amt">' + rs(Math.max(0, num(f.demand) - num(f.paid))) + '</td>' +
        '<td><input data-fk="ref" value="' + esc(f.ref || "") + '" aria-label="चालान क्र."></td><td><input type="date" data-fk="date" value="' + esc(f.date || "") + '" aria-label="जमा दिनांक"></td><td class="act"><button class="ghost" data-fdel aria-label="हटाएँ">✕</button></td></tr>').join("") +
      '</tbody><tfoot><tr><th>कुल</th><th class="amt">' + rs(dem) + '</th><th class="amt">' + rs(paid) + '</th><th class="amt">' + rs(Math.max(0, dem - paid)) + '</th><th colspan="3"></th></tr></tfoot></table></div>'
      : '<div class="empty"><b>अभी कोई राशि दर्ज नहीं</b>NPV, CA, सुरक्षा क्षेत्र आदि की माँग और जमा राशि जोड़ें।</div>') + '</div>';
  box.querySelectorAll("tr[data-fid]").forEach(tr => { const fid = tr.dataset.fid;
    tr.querySelectorAll("[data-fk]").forEach(el => el.addEventListener("change", () => upd(p.id, c => { const x = c.fin.find(y => y.id === fid); if (x) x[el.dataset.fk] = el.value; }, "सहेजा गया")));
    tr.querySelector("[data-fdel]").onclick = () => upd(p.id, c => { c.fin = c.fin.filter(y => y.id !== fid); }, "पंक्ति हटाई गई"); });
  $("#ff-add").onclick = () => upd(p.id, c => { const used = new Set((c.fin || []).map(f => f.head)); const head = (FIN_HEADS.find(h => !used.has(h[0])) || FIN_HEADS[FIN_HEADS.length - 1])[0]; (c.fin = c.fin || []).push({ id: uid(), head, demand: "", paid: "", ref: "", date: "" }); }, "नई पंक्ति जोड़ी");
}

function tabTime(p, box) {
  const T = (p.timeline || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  box.innerHTML = '<div class="panel"><div class="label">' + ico("plus") + 'घटना जोड़ें</div><form class="row" id="ft-form" style="margin-top:8px"><label class="f" style="flex:0 1 170px">दिनांक<input type="date" id="ft-date" value="' + isoToday() + '"></label>' +
    '<label class="f" style="flex:3 1 300px">क्या हुआ<input id="ft-note" placeholder="जैसे: स्थल निरीक्षण किया, Part-II भेजा, MoEFCC से EDS प्राप्त" required></label><div style="flex:0 0 auto"><button class="primary" type="submit">जोड़ें</button></div></form></div>' +
    '<div class="panel"><ol class="timeline">' + (T.length ? T.map(t => '<li data-tid="' + esc(t.id) + '"><span class="tl-dot"></span><div><b>' + esc(fmt(t.date)) + '</b> <span class="pill stg stg-' + esc(t.stage || "") + '">' + esc((STAGE[t.stage] || ["", "", ""])[2]) + '</span><p>' + esc(t.note) + '</p></div><button class="ghost" data-tdel aria-label="हटाएँ">✕</button></li>').join("") : '<li class="meta">अभी कोई घटना नहीं।</li>') + '</ol></div>';
  $("#ft-form").onsubmit = e => { e.preventDefault(); const note = $("#ft-note").value.trim(); if (!note) return; upd(p.id, c => { (c.timeline = c.timeline || []).push({ id: uid(), date: $("#ft-date").value || isoToday(), stage: c.stage, note }); }, "समयरेखा में जोड़ा"); };
  box.querySelectorAll("[data-tdel]").forEach(b => b.onclick = () => { const tid = b.closest("li").dataset.tid; upd(p.id, c => { c.timeline = c.timeline.filter(t => t.id !== tid); }, "घटना हटाई गई"); });
}

function tabDocs(p, box) {
  const Dc = p.docs || [];
  box.innerHTML = '<div class="panel"><div class="regtools"><div class="label" style="flex:1">' + ico("folder") + 'दस्तावेज़ (प्रस्ताव, Part-II, स्वीकृति पत्र, फ़ोटो)</div><label class="btn primary" for="fd-file">' + ico("plus") + 'फ़ाइल जोड़ें</label><input type="file" id="fd-file" hidden multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"></div>' +
    '<p class="status" id="fd-msg" hidden></p>' + (Dc.length ? '<ul class="mini">' + Dc.map(d => '<li data-did="' + esc(d.id) + '"><a class="t" href="' + esc(d.url) + '" target="_blank" rel="noopener">📎 ' + esc(d.name) + '<span class="meta">' + esc(fmt(d.date)) + '</span></a><button class="ghost" data-ddel aria-label="हटाएँ">✕</button></li>').join("") + '</ul>'
      : '<div class="empty"><b>अभी कोई दस्तावेज़ नहीं</b>प्रस्ताव, स्थल निरीक्षण प्रतिवेदन, Stage-I/II पत्र और फ़ोटो यहाँ रखें।</div>') + '</div>';
  $("#fd-file").onchange = async e => { const fs = Array.from(e.target.files); const add = [];
    for (const f of fs) { D.say($("#fd-msg"), "“" + f.name + "” अपलोड हो रही है…"); try { const fd = new FormData(); fd.append("file", f); const r = await api("/api/upload", { method: "POST", body: fd }); add.push({ id: uid(), name: f.name, url: r.url, date: isoToday() }); } catch (err) { D.say($("#fd-msg"), "“" + f.name + "”: " + (err.message || "अपलोड नहीं हुआ")); } }
    if (add.length) upd(p.id, c => { (c.docs = c.docs || []).push(...add); }, add.length + " दस्तावेज़ जुड़े"); };
  box.querySelectorAll("[data-ddel]").forEach(b => b.onclick = () => { const did = b.closest("li").dataset.did; upd(p.id, c => { c.docs = c.docs.filter(d => d.id !== did); }, "दस्तावेज़ हटाया गया"); });
}

/* ------------------------------------------------------------------ exports */
function exportCSV(P, portal) {
  P = P || projects(); const q = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [["प्रकरण का प्रकार", "प्रकरण", "प्रस्ताव क्र.", "नस्ती क्र.", "SW क्र.", "MoEFCC फ़ाइल क्र.", "उपयोगकर्ता एजेंसी", "श्रेणी", "वन भूमि (हे.)", "KML क्षेत्रफल (हे.)", "भूमि प्रकार", "ग्राम", "कक्ष", "चरण", "Stage-I", "Stage-II", "शर्तें पूर्ण/कुल", "माँग (₹)", "जमा (₹)", "अगला प्रतिवेदन"]];
  P.forEach(p => { const C = (p.conditions || []).filter(c => c.status !== "na"); rows.push([PORTAL[portalOf(p)][1], p.name, p.propNo, p.fileNo || "", p.swNo || "", p.moefNo || "", p.agency, label(CATS, p.cat), p.areaForest, (p.layers || []).filter(l => l.role === "proposal").reduce((s, l) => s + num(l.stats.areaHa), 0).toFixed(3),
    label(LAND, p.landType), p.villages, p.compartments, STAGE[p.stage] ? STAGE[p.stage][1] : p.stage, [p.s1No, fmt(p.s1Date)].filter(Boolean).join(" "), [p.s2No, fmt(p.s2Date)].filter(Boolean).join(" "),
    C.filter(c => c.status === "done").length + "/" + C.length, (p.fin || []).reduce((s, f) => s + num(f.demand), 0), (p.fin || []).reduce((s, f) => s + num(f.paid), 0), fmt(p.nextReport)]); });
  D.downloadFile("fca-" + (portal || "sabhi") + "-" + isoToday() + ".csv", "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n"), "text/csv;charset=utf-8"); toast("FCA प्रकरणों की सूची डाउनलोड हुई");
}
function exportGeo(P) {
  const feats = P.flatMap(p => (p.layers || []).flatMap(l => (l.geo.features || []).map(f => ({ ...f, properties: { ...(f.properties || {}), project: p.name, proposal: p.propNo, layer: l.name, role: label(ROLES, l.role) } }))));
  if (!feats.length) { toast("अभी कोई नक्शा नहीं"); return; }
  D.downloadFile("fca-naksha-" + isoToday() + ".geojson", JSON.stringify({ type: "FeatureCollection", features: feats }), "application/geo+json"); toast(feats.length + " आकृतियों का GeoJSON डाउनलोड हुआ (QGIS / Google Earth में खुलेगा)");
}
function wordReport(p) {
  const C = p.conditions || [], F = p.fin || [];
  const tr = cells => "<tr>" + cells.map(c => '<td style="border:1px solid #999;padding:4px 6px;vertical-align:top">' + c + "</td>").join("") + "</tr>";
  const th = cells => "<tr>" + cells.map(c => '<th style="border:1px solid #999;padding:4px 6px;background:#eef5f0;text-align:left">' + c + "</th>").join("") + "</tr>";
  const T = rows => '<table style="border-collapse:collapse;width:100%;font-size:11pt">' + rows + "</table>";
  let h = '<p style="text-align:center;font-size:15pt"><b><u>' + esc(document.body.dataset.office || "") + '</u></b></p><p style="text-align:center;font-size:13pt"><b>FCA प्रकरण प्रतिवेदन</b> (दिनांक ' + esc(fmt(isoToday())) + ')</p>';
  h += T([["परियोजना", p.name], ["प्रस्ताव क्र.", p.propNo], ["उपयोगकर्ता एजेंसी", p.agency], ["श्रेणी", label(CATS, p.cat)], ["वन भूमि", ha(p.areaForest) + " हे. (" + label(LAND, p.landType) + ")"], ["गैर-वन भूमि", ha(p.areaNonForest) + " हे."],
    ["ग्राम / कक्ष / परिक्षेत्र", [p.villages, p.compartments, p.range].filter(Boolean).join(" / ")], ["वर्तमान चरण", STAGE[p.stage][1]], ["Stage-I", [p.s1No, fmt(p.s1Date)].filter(Boolean).join(" दिनांक ")], ["Stage-II", [p.s2No, fmt(p.s2Date)].filter(Boolean).join(" दिनांक ")],
    ["काटे जाने वाले वृक्ष", p.treesCount || "—"], ["अगला पालन प्रतिवेदन", fmt(p.nextReport) || "—"]].map(r => tr(["<b>" + esc(r[0]) + "</b>", esc(r[1] || "—")])).join(""));
  if ((p.layers || []).length) { h += "<p><b>नक्शा विश्लेषण (KML)</b></p>" + T(th(["परत", "प्रकार", "क्षेत्रफल (हे.)", "परिधि (कि.मी.)", "केन्द्र बिंदु", "जाँच"]) + p.layers.map(l => tr([esc(l.name), esc(label(ROLES, l.role)), ha(l.stats.areaHa), num(l.stats.perimKm).toFixed(3), esc(l.stats.centroid ? latlon(l.stats.centroid) : "—"), esc((l.stats.issues || []).filter(i => i.lvl !== "info").map(i => i.msg).join("; "))])).join("")); }
  if (C.length) h += "<p><b>शर्तों के पालन की स्थिति</b></p>" + T(th(["क्र.", "शर्त", "चरण", "ज़िम्मेदारी", "अंतिम तिथि", "स्थिति", "टिप्पणी"]) + C.map((c, i) => tr([i + 1, esc(c.text), esc(label(COND_STAGE, c.stage)), esc(label(RESP, c.resp)), esc(fmt(c.due)), esc(label(COND_STATUS, c.status)), esc(c.remarks || "")])).join(""));
  if (F.length) h += "<p><b>राशि</b></p>" + T(th(["मद", "माँग (₹)", "जमा (₹)", "चालान / UTR", "दिनांक"]) + F.map(f => tr([esc(label(FIN_HEADS, f.head)), rs(f.demand), rs(f.paid), esc(f.ref || ""), esc(fmt(f.date))])).join(""));
  D.makeWord("FCA प्रतिवेदन " + (p.propNo || "") + " " + (p.name || ""), '<div style="font-family:Arial;font-size:11pt">' + h + "</div>", $("#fp-msg"));
}
function importOld() {
  const old = D.of("fc").filter(r => !r.migrated); const stageMap = { proc: "dfo", s1: "s1", s2: "s2" };
  old.forEach(r => { const p = { id: uid(), kind: "fcp", portal: "offline", name: r.name || "", propNo: "", agency: r.agency || "", cat: "other", district: "रायगढ़", range: "", villages: "", compartments: "", areaForest: r.area || "", areaNonForest: "", landType: "rf",
      stage: r.status === "closed" ? "closed" : (stageMap[r.stage] || "draft"), s1No: r.stage === "s1" ? r.apNo || "" : "", s1Date: r.stage === "s1" ? r.apDate || "" : "", s2No: r.stage === "s2" ? r.apNo || "" : "", s2Date: r.stage === "s2" ? r.apDate || "" : "",
      nextReport: r.nextReport || "", treesCount: "", notes: "पुराने FC रजिस्टर से लाया गया",
      conditions: D.lines(r.cond).map(t => ({ id: uid(), text: t, stage: "s1", resp: "agency", due: "", status: "pend", remarks: "" })), fin: [], timeline: [{ id: uid(), date: isoToday(), stage: "draft", note: "पुराने FC रजिस्टर से लाया गया" }], layers: [], docs: [], createdAt: Date.now() };
    put(p); put({ ...r, migrated: true }); });
  toast(old.length + " पुराने प्रकरण FCA में लाए गए");
}

/* ------------------------------------------------------------------ FRA + Working Plan (planned) */
function planned(rootSel, tab, title, kicker, icon, items) {
  const el = $(rootSel); if (!el) return;
  el.innerHTML = D.subtabsHTML("tech", tab) + '<div class="head"><div class="sechead"><span class="chip big c-estab">' + ico(icon) + '</span><div><div class="label">' + esc(kicker) + '</div><h1>' + esc(title) + '</h1><p class="sub">यह हिस्सा अगले चरण में बनेगा। नीचे योजना है, बदलाव के लिए Claude से कहें।</p></div></div></div>' +
    '<div class="planned">' + items.map(i => '<div class="panel"><span class="chip c-blue">' + ico(i[0]) + '</span><b>' + esc(i[1]) + '</b><p class="meta">' + esc(i[2]) + '</p></div>').join("") + '</div>';
}

/* ------------------------------------------------------------------ hooks */
let current = "", curParam = "";
function render() {
  const el = root(); if (!el || current !== "fca") return;
  killMaps();
  if (curParam) { const p = getP(curParam); if (p) { renderProject(p); return; } if (D.mode() === "loading") { el.innerHTML = '<div class="empty">लोड हो रहा है…</div>'; return; }
    el.innerHTML = D.subtabsHTML("tech", "fca") + '<div class="empty"><b>यह प्रकरण नहीं मिला</b><a href="#fca">सभी प्रकरण देखें</a></div>'; return; }
  renderList();
}
D.HOOKS.route.push((v, param) => {
  const was = current + "/" + curParam; current = v; curParam = v === "fca" ? param : "";
  if (v === "fca" && PORTAL[curParam]) { if (view.portal !== curParam) { view.stage = ""; view.cat = ""; } view.portal = curParam; curParam = ""; try { localStorage.setItem(LS_PORTAL, view.portal); } catch (e) { /* private mode */ } }
  if (v === "fca") { if (was !== current + "/" + curParam && curParam) view.tab = view.tab || "summary"; render(); }
  else killMaps();
  if (v === "fra") planned("#fra-root", "fra", "FRA – वन अधिकार अधिनियम, 2006", "Forest Rights Act", "users", [
    ["users", "व्यक्तिगत दावे (IFR)", "दावेदार, ग्राम, कक्ष, रकबा, ग्राम सभा → उपखण्ड → जिला स्तर समिति की स्थिति"], ["grid", "सामुदायिक अधिकार (CR / CFR)", "सामुदायिक वन संसाधन, निस्तार, लघु वनोपज अधिकार"],
    ["pin", "दावे का नक्शा", "GPS / KML से दावा क्षेत्र, वन सीमा से तुलना और ओवरलैप"], ["clip", "पत्रक और रिपोर्ट", "मासिक प्रगति प्रतिवेदन, अस्वीकृत दावों की समीक्षा, अपील"]]);
  if (v === "wp") planned("#wp-root", "wp", "कार्य आयोजना (Working Plan)", "Working Plan", "book", [
    ["book", "कार्य वृत्त (Working Circles)", "प्रत्येक कार्य वृत्त, कक्ष, उपचार और निर्धारित वर्ष"], ["tree", "कूप / वार्षिक कार्य", "कूप पातन, विरलन, वृक्षारोपण का वार्षिक लक्ष्य और उपलब्धि"],
    ["grid", "कक्ष इतिहास (Compartment History)", "कक्ष-वार वनावरण, घनत्व, पिछले कार्य और फ़ोटो"], ["audit", "विचलन (Deviation) पंजी", "कार्य आयोजना से विचलन, कारण और स्वीकृति"]]);
});
D.HOOKS.render.push(() => {
  // Don't redraw under the user's cursor; catch up when they leave the field.
  const el = root(); if (el && el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.id !== "fca-q") { pendingRender = true; return; }
  render();
  const bad = projects().filter(active).reduce((s, p) => s + (p.conditions || []).filter(condOverdue).length + (p.nextReport && p.nextReport < isoToday() ? 1 : 0), 0);
  const n = document.getElementById("n-fca"); if (n) n.textContent = bad ? String(bad) : "";
});
document.addEventListener("focusout", e => { const el = root(); if (pendingRender && el && el.contains(e.target)) setTimeout(() => { if (!el.contains(document.activeElement) || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { pendingRender = false; render(); } }, 120); });
D.HOOKS.dated.push(() => projects().filter(active).flatMap(p => [
  ...(p.nextReport ? [{ d: p.nextReport, label: "FCA पालन प्रतिवेदन: " + (p.name || p.propNo), where: "fca/" + p.id, tag: "FCA" }] : []),
  ...(p.conditions || []).filter(c => (c.status === "pend" || c.status === "part") && c.due).map(c => ({ d: c.due, label: "FCA शर्त (" + (p.name || "") + "): " + String(c.text).slice(0, 60), where: "fca/" + p.id, tag: "FCA शर्त" }))]));
D.HOOKS.attn.push(() => projects().filter(active).filter(p => (p.conditions || []).some(condOverdue)).map(p => ["FCA: " + (p.name || p.propNo) + " की " + (p.conditions || []).filter(condOverdue).length + " शर्तें समय-सीमा पार", "fca/" + p.id]));
D.route();
window.FCA = { analyse, parseKML, parseGeoJSON, ringArea, overlapHa, toGeo }; // for tests and the console
})();

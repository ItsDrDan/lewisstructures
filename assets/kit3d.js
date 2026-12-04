/* kit3d.js · Dr. Dan's virtual model kit engine · v1 (2026-12-02)
   One file, no dependencies, no network. Shared by copying (never load it from another repo at run time):
     github/lewisstructures/assets/kit3d.js   Lewis Structure Studio (kit view, change-your-model mode, VSEPR shape viewers)
     github/aminoacids                       Peptide Party! (Zwitterion & pH mode) copies this file
   It grew out of the CHEM 3A Exp 6a kit (chem3alabs/labs/6a): the same kit colors, hole limits, ideal angles and ball-and-stick look.
   The organic kit (CHEM 3B labs): black C 4 holes, white H 1, red O 2, blue N 4 (the 4th hole holds the lone pair, or the H⁺ of an
   ammonium ion), yellow S 2, green Cl, orange Br, purple I 1, and (2026-12-03, CHEM 3B Exp 15) phosphorus: purple, as the CHEM 3B
   manual's kit table (Exp 1 Table 3) colors it, a lighter violet than iodine, with 5 holes so a phosphate (one P=O on 2 long
   connectors plus three P–O) fits, as on the 5-hole phosphorus of organic kits. Dr. Dan (2026-12-03): "it needs to be 5 for phosphodiester
   linkages... maybe make a note that it can violate the octet rule": EL.P.note (expanded octet) shows under the tray when the kit has a P ball,
   as the P button's tooltip, and when a P ball is picked. Short rigid connectors make single bonds; a double
   bond takes 2 long flexible connectors and a triple bond 3.

   ============================================== API ==============================================
   Graph   g = {a: [{el, lp, q, id, p}], b: [{i, j, o}]}
             el 'C' 'H' ...; lp lone pairs (Lewis drawing, not kit pieces); q formal-charge mark; id the host page's atom id
             (kept through every op); p = [x, y, z] model position, kept between layouts; b: atom indexes i, j and bond order o 1|2|3.
   Kit3D.EL[el]          {name, color (word), c (hex), tx (label color), holes, lp (hidden lone-pair domains), r, cov}
                         EL.R is a pink one-hole 'R group' ball for a generic side chain (2026-12-03).
   Kit3D.KITS            organic (CHEM 3B) and vsepr3a (CHEM 3A Exp 6a: N has 3 holes): {name, supply: {el: n}, short, long, holes?, lp?}
   Kit3D.kitFor(g, base) copy of kit base (default organic), grown so graph g fits (never a smaller supply than base)
   Kit3D.cp(g) · nbrs(g, i) → [{k, o}] · bsum(g, i) · holesLeft(g, i, kit) · conn(g) → {short, long} · counts(g) · name(g, i) → 'C2'
   Kit3D.op.*            pure builder operations. Each returns {g, msg} (new graph) or {msg, warn: true} (refused, with the reason):
     add(g, el, kit, at)       new ball; at = {i, d}: snap it into the hole of atom i that points along d (or at = null: loose ball)
     bond(g, i, j, kit)        connect two atoms (if already bonded: cycle single → double → triple → single)
     cycle(g, bi, kit)         cycle bond bi
     rmAtom(g, i) · rmBond(g, bi)
     addHplus(g, i, kit, d)    an H⁺ bonds to atom i (into hole d); a lone pair of i, if drawn, becomes the bond
     rmHplus(g, h)             H atom h leaves as H⁺; its bonding pair stays behind as a lone pair
     moveH(g, h, to, kit, d)   rmHplus(h), then addHplus(to)
     swapHtoOH(g, h, kit)      the H atom h becomes an –OH group
   Kit3D.layout(g, kit)  → geo {P, HD, LPD, rad}: 3-D coordinates with ideal angles (180°, 120°, 109.5°) that keep every atom's old p,
                           so the hole a ball snapped into and cis/trans at a C=C stay where the student put them. One ring is drawn as a
                           flat polygon. HD[i] open-hole directions, LPD[i] hidden lone-pair directions.
   Kit3D.svg(g, geo, view, o) → SVG string. view {yaw, pitch}; o {w, h, holes, sel, hole, lp, sf, label, fit, noSym}
   Kit3D.project(geo, view, w, h) → [{x, y, z}] screen points (px) for each atom, matching svg()
   Kit3D.bestView(g, geo, lp) → {yaw, pitch} that keeps the balls (and lone-pair lobes, if lp) apart
   Kit3D.stereo(g, P)    → [[x, A, B, y, 'cis'|'trans']] (atom indexes) for each C=C with two groups on each carbon: x and y are the
                           first non-H group on A and on B
   Kit3D.VECTORS · Kit3D.vsepr(centerEl, ligands [{el, o}], slots {bonds, pairs}) → {g, geo}: a local VSEPR model (2–6 domains)
   Kit3D.viewer(host, g, o)   turnable picture: drag sideways, ↺ ↻ ⤒ ⤓ buttons, arrow keys. o {geo, lp, label, onAtom(i), w, h}.
                              Returns {set(g, geo), setLP(on), view, el}. With onAtom, each ball is a 44 px button.
   Kit3D.builder(host, o)     the hands-on kit: tray of balls, 3-D stage with open holes, kit limits, undo.
                              o {g, kit, tools: ['addH', 'rmH', 'moveH', 'swapOH', 'mark'], onChange(g, info), label, note}
                              'mark' (2026-12-03): tap a ball to mark it (atom.mk = 1) or unmark it; the graph is otherwise unchanged.
                              Returns {load(g), get(), el, say(msg)}. onChange gets the new graph (with p) after every change.
   =================================================================================================== */
(function (root) {
'use strict';
if (root.Kit3D) return;

/* ---------------- elements and kits ---------------- */
const EL = {
  H: {name: 'Hydrogen', color: 'white', c: '#f4f4f1', tx: '#1e293b', holes: 1, lp: 0, r: .30, cov: .37},
  C: {name: 'Carbon', color: 'black', c: '#2a2e33', tx: '#ffffff', holes: 4, lp: 0, r: .42, cov: .77},
  N: {name: 'Nitrogen', color: 'blue', c: '#2f62d0', tx: '#ffffff', holes: 4, lp: 0, r: .42, cov: .73},
  O: {name: 'Oxygen', color: 'red', c: '#cf2f2b', tx: '#ffffff', holes: 2, lp: 2, r: .42, cov: .73},
  S: {name: 'Sulfur', color: 'yellow', c: '#e3bd1c', tx: '#2a2000', holes: 2, lp: 2, r: .52, cov: 1.02},
  F: {name: 'Fluorine', color: 'light green', c: '#9bd77a', tx: '#10230a', holes: 1, lp: 3, r: .38, cov: .71},
  Cl: {name: 'Chlorine', color: 'green', c: '#46ad4f', tx: '#0b1f10', holes: 1, lp: 3, r: .50, cov: .99},
  Br: {name: 'Bromine', color: 'orange', c: '#ef8d2c', tx: '#2a1600', holes: 1, lp: 3, r: .54, cov: 1.14},
  I: {name: 'Iodine', color: 'purple', c: '#7d47b8', tx: '#ffffff', holes: 1, lp: 3, r: .58, cov: 1.33},
  P: {name: 'Phosphorus', color: 'purple', c: '#9a55d8', tx: '#ffffff', holes: 5, lp: 0, r: .52, cov: 1.07,
    note: 'Phosphorus has 5 holes in this kit: in phosphate it makes 5 bonds (P=O plus three P–O), so it goes past the octet rule. Elements in period 3 and below can do this.'},
  /* R (2026-12-03): a generic side chain or carbon group, one hole, drawn as a pink ball labeled R (no real element uses pink here) */
  R: {name: 'R group', color: 'pink', c: '#d63d8f', tx: '#ffffff', holes: 1, lp: 0, r: .46, cov: .77}};
/* other elements (VSEPR viewers only): CPK-like colors, gray when unknown */
const MORE = {B: '#f2a7a0', Be: '#8fd68a', Si: '#c9b48f', Xe: '#3fb4c8', Kr: '#5cc8d8', Ar: '#80d1e3', Ne: '#b3e3f5', He: '#d9ffff',
  Se: '#d79a33', Te: '#b5793a', As: '#b07fd0', Sb: '#9e7bc2', Ge: '#8fa3a8', Sn: '#8a9aa0', Al: '#b9a3a3', Ga: '#c29898', Li: '#c58af0',
  Na: '#ab7ef2', K: '#8f5fe0', Mg: '#7fdc4f', Ca: '#4fd14f'};
const elOf = el => EL[el] || (() => { const c = MORE[el] || '#9aa3ad'; return {name: el, color: 'gray', c, tx: lum(c) > .55 ? '#1e293b' : '#ffffff', holes: 4, lp: 0, r: .5, cov: 1.1}; })();
const KITS = {
  organic: {name: 'organic model kit', supply: {C: 10, H: 24, O: 4, N: 2}, short: 36, long: 10},
  vsepr3a: {name: 'CHEM 3A model kit', supply: {H: 4, C: 3, O: 2, Cl: 2, Br: 2, I: 2, N: 2}, short: 5, long: 4, holes: {N: 3}, lp: {N: 1}}};
const holesOf = (el, kit) => (kit && kit.holes && kit.holes[el] != null) ? kit.holes[el] : elOf(el).holes;
const lpOf = (el, kit) => (kit && kit.lp && kit.lp[el] != null) ? kit.lp[el] : elOf(el).lp;

/* ---------------- small helpers ---------------- */
const hx = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16));
const toHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (c, t, w) => toHex(hx(c).map((v, k) => v + (t[k] - v) * w));
const light = (c, w) => mix(c, [255, 255, 255], w), dark = (c, w) => mix(c, [0, 0, 0], w);
function lum(c){ const [r, g, b] = hx(c); return (.299 * r + .587 * g + .114 * b) / 255; }
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const f1 = v => (+v).toFixed(1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const V = {add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(a[0], a[1], a[2])};
const unit = a => V.mul(a, 1 / (V.len(a) || 1));
const perpOf = a => unit(V.cross(a, Math.abs(a[0]) < .9 ? [1, 0, 0] : [0, 1, 0]));
const projPerp = (v, ax) => V.sub(v, V.mul(ax, V.dot(v, ax)));
const mean = L => L.reduce((t, p) => V.add(t, p), [0, 0, 0]).map(v => v / Math.max(1, L.length));
function rotAxis(k, th){ const [x, y, z] = k, c = Math.cos(th), s = Math.sin(th), t = 1 - c;
  return [[c + x * x * t, x * y * t - z * s, x * z * t + y * s], [y * x * t + z * s, c + y * y * t, y * z * t - x * s], [z * x * t - y * s, z * y * t + x * s, c + z * z * t]]; }
const mulM = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
function rotBetween(u, v){ const k = V.cross(u, v), sn = V.len(k), c = V.dot(u, v);
  if (sn < 1e-6){ if (c > 0) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; const p = perpOf(u); return [0, 1, 2].map(r => [0, 1, 2].map(q => 2 * p[r] * p[q] - (r === q ? 1 : 0))); }
  return rotAxis(V.mul(k, 1 / sn), Math.atan2(sn, c)); }

/* ---------------- graph ---------------- */
const cp = g => ({a: g.a.map(x => { const y = Object.assign({}, x); if (x.p) y.p = x.p.slice(); return y; }), b: g.b.map(x => ({i: x.i, j: x.j, o: x.o}))});
const nbrs = (g, i) => g.b.filter(x => x.i === i || x.j === i).map(x => ({k: x.i === i ? x.j : x.i, o: x.o}));
const bsum = (g, i) => g.b.reduce((s, x) => s + (x.i === i || x.j === i ? x.o : 0), 0);
const findB = (g, i, j) => g.b.findIndex(x => (x.i === i && x.j === j) || (x.i === j && x.j === i));
const conn = g => ({short: g.b.filter(x => x.o === 1).length, long: g.b.reduce((s, x) => s + (x.o > 1 ? x.o : 0), 0)});
const counts = g => { const m = {}; g.a.forEach(x => { m[x.el] = (m[x.el] || 0) + 1; }); return m; };
const holesLeft = (g, i, kit) => holesOf(g.a[i].el, kit) - bsum(g, i);
function name(g, i){ const el = g.a[i].el; let k = 0, tot = 0; g.a.forEach((x, j) => { if (x.el === el){ tot++; if (j <= i) k++; } }); return el + (tot > 1 ? k : ''); }
function kitFor(g, base){ const k = JSON.parse(JSON.stringify(base || KITS.organic)), c = counts(g || {a: []}); k.supply = k.supply || {};
  for (const el in c) k.supply[el] = Math.max(k.supply[el] || 0, c[el]);
  if (g){ const cn = conn(g); k.short = Math.max(k.short || 0, cn.short); k.long = Math.max(k.long || 0, cn.long); }
  return k; }

/* ---------------- geometry ---------------- */
const ALPHA = {2: Math.PI, 3: 2 * Math.PI / 3, 4: Math.acos(-1 / 3)};
const BR = el => elOf(el).r * 1.3;
const blen = (g, i, j, o) => (elOf(g.a[i].el).cov + elOf(g.a[j].el).cov) * [1, .87, .78][(o || 1) - 1] * 1.45;
const t3 = 1 / Math.sqrt(3), s3 = Math.sqrt(3);
const VECTORS = {2: [[1, 0, 0], [-1, 0, 0]], 3: [[1, 0, 0], [-.5, s3 / 2, 0], [-.5, -s3 / 2, 0]], 4: [[t3, t3, t3], [t3, -t3, -t3], [-t3, t3, -t3], [-t3, -t3, t3]],
  5: [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-.5, s3 / 2, 0], [-.5, -s3 / 2, 0]], 6: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]};
/* k electron domains: the first along a, the rest at the ideal angle from it, spread around a starting at azimuth th from u */
function idealSet(k, a, u, th){ if (k < 2) return [a];
  if (k > 4){ const R = rotBetween(VECTORS[k][0], a), R2 = rotAxis(a, th); return VECTORS[k].map(v => unit(mulM(R2, mulM(R, v)))); }
  const w = V.cross(a, u), out = [a], al = ALPHA[k];
  for (let j = 0; j < k - 1; j++){ const ph = th + j * 2 * Math.PI / (k - 1);
    out.push(unit(V.add(V.mul(a, Math.cos(al)), V.mul(V.add(V.mul(u, Math.cos(ph)), V.mul(w, Math.sin(ph))), Math.sin(al))))); }
  return out; }
/* all orders of picking m items from n slots (small: at most 6 slots) */
function perms(n, m){ const out = [], cur = [], used = new Array(n).fill(false);
  (function rec(){ if (cur.length === m){ out.push(cur.slice()); return; } for (let s = 0; s < n; s++){ if (used[s]) continue; used[s] = true; cur.push(s); rec(); cur.pop(); used[s] = false; } })();
  return out; }
/* smallest simple cycle (3–8 atoms) in a component, as an ordered list, or null */
function findRing(g, comp){ let best = null; const inC = new Set(comp);
  g.b.forEach(e => { if (!inC.has(e.i)) return; /* shortest path from e.i to e.j without the edge e */
    const prev = new Map([[e.i, -1]]), q = [e.i];
    while (q.length){ const v = q.shift(); if (v === e.j) break; nbrs(g, v).forEach(x => { if (prev.has(x.k) || (v === e.i && x.k === e.j)) return; prev.set(x.k, v); q.push(x.k); }); }
    if (!prev.has(e.j)) return; const path = []; for (let v = e.j; v !== -1; v = prev.get(v)) path.push(v);
    if (path.length >= 3 && path.length <= 8 && (!best || path.length < best.length)) best = path.reverse(); });
  return best; }

function layout(g, kit){ const n = g.a.length, P = new Array(n).fill(null), D = new Array(n).fill(null), HD = g.a.map(() => []), LPD = g.a.map(() => []), U = new Array(n).fill(null);
  if (!n) return {P: [], HD, LPD, rad: 2};
  const old = g.a.map(x => Array.isArray(x.p) && x.p.length === 3 && x.p.every(Number.isFinite) ? x.p : null);
  const NB = g.a.map((_, i) => nbrs(g, i)), heavy = i => g.a[i].el !== 'H';
  const free = i => Math.max(0, holesOf(g.a[i].el, kit) - bsum(g, i));
  const K = i => Math.max(NB[i].length, Math.min(4, NB[i].length + free(i) + lpOf(g.a[i].el, kit)), 1);
  const oldDir = (i, k) => old[i] && old[k] ? unit(V.sub(old[k], old[i])) : null;
  const ord = i => NB[i].slice().sort((x, y) => heavy(y.k) - heavy(x.k) || x.k - y.k);
  /* put the kids of atom i into free directions. cands = [{dirs, all, pen}]: choose the candidate and the order that keeps kids nearest
     their old directions (pen breaks ties toward the default turn). Sets P, D, HD, LPD for i and returns [{k, d, o}] for the queue */
  function assign(i, kids, cands){ let best = null;
    for (const c of cands){ const m = Math.min(kids.length, c.dirs.length);
      for (const pm of perms(c.dirs.length, m)){ let cost = c.pen;
        for (let t = 0; t < m; t++){ const od = oldDir(i, kids[t].k); if (od){ const dd = V.sub(c.dirs[pm[t]], od); cost += V.dot(dd, dd); } }
        if (!best || cost < best.cost - 1e-9) best = {cost, c, pm}; } }
    const out = []; if (!best){ D[i] = D[i] || []; return out; }
    const {c, pm} = best, used = new Set(pm);
    kids.forEach((x, t) => { let d = t < pm.length ? c.dirs[pm[t]] : unit(V.add(c.dirs[0] || [1, 0, 0], V.mul(perpOf(c.dirs[0] || [1, 0, 0]), .6 + .3 * t)));
      P[x.k] = V.add(P[i], V.mul(d, blen(g, i, x.k, x.o))); out.push({k: x.k, d, o: x.o}); });
    const rest = c.dirs.filter((_, s) => !used.has(s)), nf = Math.min(free(i), rest.length);
    HD[i] = rest.slice(0, nf); LPD[i] = rest.slice(nf, nf + lpOf(g.a[i].el, kit)); D[i] = c.all; return out; }
  const turns = (def, many) => { const out = [{th: def, pen: 0}]; if (many) for (let k = 1; k < 24; k++) out.push({th: def + k * Math.PI / 12, pen: 1e-4 * Math.min(k, 24 - k)}); return out; };
  const seen = new Array(n).fill(false); let maxX = -Infinity; const comps = [];
  for (let s = 0; s < n; s++){ if (seen[s]) continue; const comp = [], st = [s]; seen[s] = true; while (st.length){ const v = st.pop(); comp.push(v); NB[v].forEach(x => { if (!seen[x.k]){ seen[x.k] = true; st.push(x.k); } }); } comps.push(comp); }
  comps.sort((A, B) => (B.some(i => old[i]) ? 1 : 0) - (A.some(i => old[i]) ? 1 : 0));
  for (const comp of comps){ const hasOld = comp.some(i => old[i]), Q = [];
    const ring = findRing(g, comp), inRing = new Set(ring || []);
    if (ring){ const m = ring.length, L = ring.reduce((s, v, t) => s + blen(g, v, ring[(t + 1) % m], NB[v].find(x => x.k === ring[(t + 1) % m]).o), 0) / m, R = L / (2 * Math.sin(Math.PI / m));
      const ro = ring.filter(v => old[v]); let c0 = [0, 0, 0], nrm = [0, 0, 1], e1 = [1, 0, 0];
      if (ro.length >= 3){ c0 = mean(ro.map(v => old[v])); let N0 = [0, 0, 0]; for (let t = 0; t < ro.length; t++){ const a = old[ro[t]], b = old[ro[(t + 1) % ro.length]]; N0 = V.add(N0, V.cross(V.sub(a, c0), V.sub(b, c0))); }
        if (V.len(N0) > 1e-6) nrm = unit(N0); const pr = projPerp(V.sub(old[ring[0]] || old[ro[0]], c0), nrm); if (V.len(pr) > 1e-6) e1 = unit(pr);
        if (!old[ring[0]]){ /* turn e1 back to where ring[0] should be */ const k0 = ring.indexOf(ro[0]); e1 = unit(mulM(rotAxis(nrm, -k0 * 2 * Math.PI / m), e1)); } }
      const e2 = V.cross(nrm, e1);
      ring.forEach((v, t) => { const ph = t * 2 * Math.PI / m; P[v] = V.add(c0, V.add(V.mul(e1, R * Math.cos(ph)), V.mul(e2, R * Math.sin(ph)))); });
      ring.forEach((v, t) => { const pv = ring[(t + m - 1) % m], nx = ring[(t + 1) % m], a1 = unit(V.sub(P[pv], P[v])), a2 = unit(V.sub(P[nx], P[v]));
        let bis = V.mul(V.add(a1, a2), -1); bis = V.len(bis) > 1e-6 ? unit(bis) : perpOf(a1); const e = K(v) - 2, h = Math.acos(-1 / 3) / 2;
        const dirs = e <= 0 ? [] : e === 1 ? [bis] : [unit(V.add(V.mul(bis, Math.cos(h)), V.mul(nrm, Math.sin(h)))), unit(V.sub(V.mul(bis, Math.cos(h)), V.mul(nrm, Math.sin(h))))];
        U[v] = nrm; const kids = ord(v).filter(x => !inRing.has(x.k) && !P[x.k]);
        const out = assign(v, kids, [{dirs, all: [a1, a2, ...dirs], pen: 0}]); out.forEach(x => Q.push({c: x.k, p: v, d: x.d, o: x.o})); }); }
    else { /* root: the atom with the most placed neighbors, then the most bonds */
      let r = comp[0]; const sc = i => (old[i] ? 100 : 0) + NB[i].filter(x => old[x.k]).length * 10 + NB[i].length + (heavy(i) ? .5 : 0); comp.forEach(i => { if (sc(i) > sc(r)) r = i; });
      P[r] = old[r] ? old[r].slice() : [0, 0, 0]; const k = K(r), nb = ord(r);
      const anc = nb.find(x => oldDir(r, x.k)) || nb[0];
      if (!anc){ const set = idealSet(k, [1, 0, 0], [0, 1, 0], 0); HD[r] = set.slice(0, free(r)); LPD[r] = set.slice(free(r), free(r) + lpOf(g.a[r].el, kit)); D[r] = set; }
      else { const a = oldDir(r, anc.k) || [1, 0, 0]; let u = null;
        for (const x of nb){ if (x === anc) continue; const od = oldDir(r, x.k); if (od){ const pr = projPerp(od, a); if (V.len(pr) > .2){ u = unit(pr); break; } } }
        if (!u){ const pr = projPerp([0, 1, 0], a); u = V.len(pr) > .2 ? unit(pr) : perpOf(a); }
        P[anc.k] = V.add(P[r], V.mul(a, blen(g, r, anc.k, anc.o)));
        const kids = nb.filter(x => x !== anc), cands = turns(0, k >= 3).map(t => { const set = idealSet(k, a, u, t.th); return {dirs: set.slice(1), all: set, pen: t.pen}; });
        U[r] = u; const out = assign(r, kids, cands); Q.push({c: anc.k, p: r, d: a, o: anc.o}); out.forEach(x => Q.push({c: x.k, p: r, d: x.d, o: x.o})); } }
    while (Q.length){ const {c, p, d, o} = Q.shift(), ax = V.mul(d, -1), k = K(c), kids = ord(c).filter(x => x.k !== p && !P[x.k]);
      /* reference: another domain of the parent, seen across the bond */
      let u = null; for (const v of (D[p] || [])){ const pr = projPerp(v, d); if (V.len(pr) > .2 && V.dot(unit(v), d) < .99){ u = unit(pr); break; } }
      const lin = !u; if (!u){ const pr = U[p] ? projPerp(U[p], d) : [0, 0, 0]; u = V.len(pr) > .2 ? unit(pr) : perpOf(d); }
      U[c] = u;
      let cands;
      if (k < 2){ cands = [{dirs: [], all: [ax], pen: 0}]; }
      else if (o >= 2 && k === 3){ /* C=C and C=O: planar with the parent's other groups; the order of the kids is cis or trans */
        const th = Math.PI + (lin && (D[p] || []).length === 2 ? Math.PI / 2 : 0), set = idealSet(3, ax, u, th); cands = [{dirs: set.slice(1), all: set, pen: 0}]; }
      else { cands = turns(Math.PI, k >= 3).map(t => { const set = idealSet(k, ax, u, t.th); return {dirs: set.slice(1), all: set, pen: t.pen}; }); }
      const out = assign(c, kids, cands); out.forEach(x => Q.push({c: x.k, p: c, d: x.d, o: x.o})); }
    comp.forEach(i => { if (!P[i]) P[i] = [0, 0, 0]; });
    if (!hasOld && maxX > -Infinity){ const mn = Math.min(...comp.map(i => P[i][0])), cy = mean(comp.map(i => P[i])); comp.forEach(i => { P[i] = V.add(P[i], [maxX + 2.6 - mn, -cy[1], -cy[2]]); }); }
    comp.forEach(i => { maxX = Math.max(maxX, P[i][0]); }); }
  const c = mean(P), Pc = P.map(p => V.sub(p, c)); let rad = 1.9;
  Pc.forEach((p, i) => { rad = Math.max(rad, V.len(p) + BR(g.a[i].el) + (HD[i].length ? .85 : .25)); });
  return {P: Pc, HD, LPD, rad}; }

function stereo(g, P){ const out = [];
  g.b.forEach(b => { if (b.o !== 2) return; const A = b.i, B = b.j; if (g.a[A].el !== 'C' || g.a[B].el !== 'C') return;
    const na = nbrs(g, A).filter(x => x.k !== B), nz = nbrs(g, B).filter(x => x.k !== A); if (na.length !== 2 || nz.length !== 2) return;
    const pick = l => l.map(x => x.k).filter(k => g.a[k].el !== 'H').sort((x, y) => x - y)[0], x = pick(na), y = pick(nz); if (x == null || y == null || !P[x] || !P[y]) return;
    const ax = unit(V.sub(P[B], P[A])), vx = projPerp(V.sub(P[x], P[A]), ax), vy = projPerp(V.sub(P[y], P[B]), ax);
    if (V.len(vx) < 1e-6 || V.len(vy) < 1e-6) return; out.push([x, A, B, y, V.dot(vx, vy) > 0 ? 'cis' : 'trans']); });
  return out; }

/* local VSEPR model: center at the origin, ligands on the ideal slots, lone pairs as lobes */
function vsepr(centerEl, ligands, slots){ const g = {a: [{el: centerEl, lp: (slots.pairs || []).length}, ...ligands.map(x => ({el: x.el, lp: 0}))], b: ligands.map((x, k) => ({i: 0, j: k + 1, o: x.o || 1}))};
  const P = [[0, 0, 0]]; ligands.forEach((x, k) => { const d = unit(slots.bonds[k] || [1, 0, 0]); P.push(V.mul(d, blen(g, 0, k + 1, 1) * 1.08)); });
  const LPD = g.a.map((_, i) => i ? [] : (slots.pairs || []).map(unit)), HD = g.a.map(() => []);
  let rad = 1.9; P.forEach((p, i) => { rad = Math.max(rad, V.len(p) + BR(g.a[i].el) + (i ? .2 : .9)); });
  return {g, geo: {P, HD, LPD, rad}}; }

/* ---------------- builder operations (pure) ---------------- */
const refuse = msg => ({msg, warn: true});
const BW = ['', 'single', 'double', 'triple'];
function canAdd(g, i, add, kit){ const x = g.a[i], E = elOf(x.el), h = holesOf(x.el, kit), have = bsum(g, i);
  if (have + add > h) return refuse(`${name(g, i)} is a ${E.color} ball with only ${plural(h, 'hole')}${have ? `, and ${have === h ? 'every one is' : have + (have === 1 ? ' is' : ' are')} filled` : ''}.`);
  return null; }
const supplyLeft = (g, el, kit) => ((kit.supply || {})[el] || 0) - (counts(g)[el] || 0);
function shortLeft(g, kit){ return (kit.short == null ? 99 : kit.short) - conn(g).short; }
const op = {
  add(g, el, kit, at){ const E = elOf(el);
    if (supplyLeft(g, el, kit) <= 0) return refuse(`No more ${E.color} balls: the kit has ${(kit.supply || {})[el] || 0}.`);
    const h = cp(g); h.a.push({el, lp: 0}); const n = h.a.length - 1;
    if (at && at.i != null && at.i < g.a.length){ const x = canAdd(g, at.i, 1, kit); if (x) return x;
      if (shortLeft(g, kit) <= 0) return refuse(`No short connectors left: the kit has ${kit.short}.`);
      h.b.push({i: at.i, j: n, o: 1}); const pi = g.a[at.i].p;
      if (pi && at.d) h.a[n].p = V.add(pi, V.mul(unit(at.d), blen(h, at.i, n, 1)));
      return {g: h, msg: `Added ${name(h, n)} (${E.color}) to ${name(h, at.i)}.`, added: n}; }
    return {g: h, msg: `Added ${name(h, n)} (${E.color} ball) on its own. Tap it, then tap another ball to bond them.`, added: n, loose: true}; },
  bond(g, i, j, kit){ if (i === j) return refuse('Tap a different ball to bond to it.');
    const bi = findB(g, i, j); if (bi >= 0) return op.cycle(g, bi, kit);
    const x = canAdd(g, i, 1, kit) || canAdd(g, j, 1, kit); if (x) return x;
    if (shortLeft(g, kit) <= 0) return refuse(`No short connectors left: the kit has ${kit.short}.`);
    const h = cp(g); h.b.push({i, j, o: 1}); return {g: h, msg: `Bonded ${name(h, i)} and ${name(h, j)} with a single bond (one short connector).`}; },
  cycle(g, bi, kit){ const b = g.b[bi], o = b.o, o2 = o % 3 + 1, h = cp(g), lab = `${name(g, b.i)}–${name(g, b.j)}`;
    const toSingle = pre => { if (o > 1 && shortLeft(g, kit) <= 0) return refuse(pre + 'No short connector is free for a single bond. Remove a bond first.'); h.b[bi].o = 1; return {g: h, msg: pre + `${lab} is a single bond again.`}; };
    if (o2 === 1) return toSingle('');
    let z = canAdd(g, b.i, o2 - o, kit) || canAdd(g, b.j, o2 - o, kit);
    if (!z){ const longNow = conn(g).long - (o > 1 ? o : 0), lim = kit.long == null ? 99 : kit.long;
      if (longNow + o2 > lim){ const left = lim - longNow; z = refuse(`A ${BW[o2]} bond needs ${o2} long flexible connectors, but only ${left} ${left === 1 ? 'is' : 'are'} left (the kit has ${lim}).`); } }
    if (!z){ h.b[bi].o = o2; return {g: h, msg: `${lab} is now a ${BW[o2]} bond (${o2} long flexible connectors).`}; }
    if (o === 1) return refuse(z.msg + ' It stays single.');
    return toSingle(z.msg + ' '); },
  rmAtom(g, i){ const lab = name(g, i), h = {a: g.a.filter((_, k) => k !== i).map(x => { const y = Object.assign({}, x); if (x.p) y.p = x.p.slice(); return y; }),
      b: g.b.filter(x => x.i !== i && x.j !== i).map(x => ({i: x.i > i ? x.i - 1 : x.i, j: x.j > i ? x.j - 1 : x.j, o: x.o}))};
    return {g: h, msg: `Removed ${lab} and its bonds.`}; },
  rmBond(g, bi){ const b = g.b[bi], h = cp(g); h.b.splice(bi, 1); return {g: h, msg: `Removed the ${name(g, b.i)}–${name(g, b.j)} bond.`}; },
  addHplus(g, i, kit, d){ const x = g.a[i]; if (!x) return refuse('Tap an atom.');
    if (x.el === 'H') return refuse('An H⁺ bonds to an atom that has a lone pair (an N or an O), not to another H.');
    if (holesLeft(g, i, kit) <= 0) return refuse(`${name(g, i)} has no open hole for another bond.`);
    const r = op.add(g, 'H', kit, {i, d}); if (!r.g) return r; const y = r.g.a[i], used = (y.lp || 0) > 0; if (used) y.lp--;
    return {g: r.g, msg: `H⁺ bonded to ${name(r.g, i)}.${used ? ` One of its lone pairs became the new ${name(r.g, i)}–H bond.` : ''}`, added: r.added}; },
  rmHplus(g, h){ const x = g.a[h]; if (!x || x.el !== 'H') return refuse('Tap an H atom: it leaves as H⁺.');
    const nb = nbrs(g, h); if (nb.length !== 1 || nb[0].o !== 1) return refuse('This H is not bonded to one atom by a single bond.');
    const k = nb[0].k, r = op.rmAtom(g, h), k2 = k > h ? k - 1 : k, y = r.g.a[k2]; y.lp = (y.lp || 0) + 1;
    return {g: r.g, msg: `H⁺ left ${name(r.g, k2)}. The bond's electron pair stayed on ${name(r.g, k2)} as a lone pair.`, from: k2}; },
  moveH(g, h, to, kit, d){ if (h === to) return refuse('Tap the atom the H should move to.');
    const x = g.a[h]; if (!x || x.el !== 'H') return refuse('First tap the H that moves.');
    const t = g.a[to]; if (!t) return refuse('Tap the atom the H should move to.'); if (t.el === 'H') return refuse('An H⁺ moves to an atom with a lone pair, not to another H.');
    if (findB(g, h, to) >= 0) return refuse(`That H is already on ${name(g, to)}.`);
    if (holesLeft(g, to, kit) <= 0) return refuse(`${name(g, to)} has no open hole for another bond.`);
    const r1 = op.rmHplus(g, h); if (!r1.g) return r1; const to2 = to > h ? to - 1 : to, r2 = op.addHplus(r1.g, to2, kit, d); if (!r2.g) return r2;
    const from = r1.from; return {g: r2.g, msg: `The H⁺ moved from ${name(r2.g, from)} to ${name(r2.g, to2)}. ${name(r2.g, from)} kept the bond's electron pair as a lone pair${r2.msg.includes('lone pairs became') ? `, and a lone pair of ${name(r2.g, to2)} became the new bond` : ''}.`}; },
  swapHtoOH(g, h, kit){ const x = g.a[h]; if (!x || x.el !== 'H') return refuse('Tap the H that becomes –OH.');
    const nb = nbrs(g, h); if (nb.length !== 1) return refuse('This H is not bonded to anything yet.');
    if (supplyLeft(g, 'O', kit) <= 0) return refuse(`No more red balls: the kit has ${(kit.supply || {}).O || 0}.`);
    const k = nb[0].k, hh = cp(g); hh.a[h] = {el: 'O', lp: 2, id: x.id, p: x.p ? x.p.slice() : undefined}; if (!hh.a[h].p) delete hh.a[h].p;
    const r = op.add(hh, 'H', Object.assign({}, kit, {supply: Object.assign({}, kit.supply, {H: 99})}), {i: h, d: null}); if (!r.g) return r;
    return {g: r.g, msg: `The H on ${name(r.g, k)} is now an –OH group: a red O ball with a new H.`}; }};

/* ---------------- drawing ---------------- */
let GID = 0;
const rotP = (yaw, pitch) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp2 = Math.cos(pitch), sp = Math.sin(pitch);
  return p => { const x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, y = p[1]; return [x, y * cp2 - z * sp, y * sp + z * cp2]; }; };
function gradDefs(p, els){ return [...new Set(els)].map(el => { const c = elOf(el).c, hi = el === 'H' ? '#ffffff' : light(c, .55), lo = el === 'H' ? '#a3a89f' : dark(c, .45);
  return `<radialGradient id="${p}${el}" cx=".36" cy=".32" r=".72"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${lo}"/></radialGradient>`; }).join(''); }
const lineS = (x1, y1, x2, y2, c, w) => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
function frameOf(geo, view, W, H, fit, g){ const R = rotP(view.yaw, view.pitch), Q = geo.P.map(R); let s = Math.min(W, H) * .49 / geo.rad, ox = 0, oy = 0;
  if (fit && g){ let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; Q.forEach((q, i) => { const r = BR(g.a[i].el); x0 = Math.min(x0, q[0] - r); x1 = Math.max(x1, q[0] + r); y0 = Math.min(y0, q[1] - r); y1 = Math.max(y1, q[1] + r); });
    s = Math.min(W * .9 / (x1 - x0), H * .9 / (y1 - y0), Math.min(W, H) * .49 / 2.3); ox = -(x0 + x1) / 2; oy = -(y0 + y1) / 2; }
  return {R, Q, s, X: q => W / 2 + s * (q[0] + ox), Y: q => H / 2 - s * (q[1] + oy)}; }
function project(geo, view, W, H){ const F = frameOf(geo, view, W, H); return F.Q.map(q => ({x: F.X(q), y: F.Y(q), z: q[2], s: F.s})); }
function holeTips(g, geo, view, W, H, i, kit){ const F = frameOf(geo, view, W, H), n = Math.max(0, holesLeft(g, i, kit)), rr = BR(g.a[i].el);
  return (geo.HD[i] || []).slice(0, n).map(d => { const q2 = F.R(d), t = V.add(F.Q[i], V.mul(q2, rr + .62)); return {x: F.X(t), y: F.Y(t), z: q2[2], d}; }); }
/* ball-and-stick: shaded balls with their symbols, gray connectors (1 short rigid, or 2–3 long flexible), open holes as sockets */
function svg(g, geo, view, o = {}){ const W = o.w || 360, H = o.h || 270, p = 'k' + (++GID) + '_', items = [], F = frameOf(geo, view, W, H, o.fit, g), {R, Q, s, X, Y} = F;
  if (o.sf) return svgSF(g, geo, Q, W, H, p, o);
  g.a.forEach((x, i) => { const q = Q[i], r = BR(x.el) * s, cx = X(q), cy = Y(q), E = elOf(x.el);
    let d = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="url(#${p}${x.el})" stroke="${x.el === 'H' ? '#868b83' : dark(E.c, .55)}" stroke-width="1.2"/><ellipse cx="${f1(cx - r * .33)}" cy="${f1(cy - r * .38)}" rx="${f1(r * .3)}" ry="${f1(r * .2)}" fill="#fff" opacity=".45"/>`;
    if (!o.noSym) d += `<text x="${f1(cx)}" y="${f1(cy + r * .34)}" text-anchor="middle" font-size="${f1(r * .95)}" font-weight="800" fill="${E.tx}" font-family="system-ui,sans-serif">${esc(x.el)}</text>`;
    if (x.q && o.charges !== false){ const t = x.q > 0 ? '+' : '−', bx = cx + r * .78, by = cy - r * .78; d += `<circle cx="${f1(bx)}" cy="${f1(by)}" r="${f1(Math.max(7, r * .36))}" fill="#fff" stroke="${x.q > 0 ? '#1d4ed8' : '#b91c1c'}" stroke-width="1.6"/><text x="${f1(bx)}" y="${f1(by + Math.max(7, r * .36) * .45)}" text-anchor="middle" font-size="${f1(Math.max(11, r * .55))}" font-weight="900" fill="${x.q > 0 ? '#1d4ed8' : '#b91c1c'}" font-family="system-ui,sans-serif">${t}</text>`; }
    if (o.sel === i) d = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r + 4)}" fill="none" stroke="#f59e0b" stroke-width="3.5"/>` + d;
    if (o.mark && o.mark.includes(i)) d = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r + 4)}" fill="none" stroke="#7c3aed" stroke-width="3" stroke-dasharray="5 3"/>` + d;
    items.push({z: q[2], d});
    if (o.lp) (geo.LPD[i] || []).forEach(dv => { const q2 = R(dv), lc = V.add(q, V.mul(q2, BR(x.el) + .36)), ex = X(lc), ey = Y(lc), sxy = Math.hypot(q2[0], q2[1]);
      const rot = Math.atan2(-q2[1], q2[0]) * 180 / Math.PI, rx = .42 * s * (.42 + .58 * sxy), ry = .27 * s;
      items.push({z: q[2] + q2[2] * .6, d: `<g transform="translate(${f1(ex)} ${f1(ey)}) rotate(${f1(rot)})"><ellipse rx="${f1(rx)}" ry="${f1(ry)}" fill="#8b5cf6" fill-opacity=".22" stroke="#7c3aed" stroke-opacity=".55" stroke-width="1.2" stroke-dasharray="4 3"/><circle cx="${f1(rx * .25)}" cy="-4" r="2.6" fill="#5b21b6" opacity=".7"/><circle cx="${f1(rx * .25)}" cy="4" r="2.6" fill="#5b21b6" opacity=".7"/></g>`}); }); });
  if (o.holes) g.a.forEach((x, i) => { const n = holesLeft(g, i, o.kit); if (n <= 0) return; const rr = BR(x.el);
    (geo.HD[i] || []).slice(0, n).forEach((dv, hk) => { const on = o.sel === i && o.hole === hk, q2 = R(dv), a = V.add(Q[i], V.mul(q2, rr * .92)), t = V.add(Q[i], V.mul(q2, rr + .62)), hr = (on ? .17 : .13) * s;
      const col = on ? '#d97706' : o.sel === i ? '#e0a25a' : '#64748b', face = Math.max(.35, Math.abs(q2[2])), rot = Math.atan2(-q2[1], q2[0]) * 180 / Math.PI;
      items.push({z: (a[2] + t[2]) / 2 + 2e-3, d: `<line x1="${f1(X(a))}" y1="${f1(Y(a))}" x2="${f1(X(t))}" y2="${f1(Y(t))}" stroke="${col}" stroke-width="${f1((on ? .07 : .05) * s)}" stroke-dasharray="${f1(.09 * s)} ${f1(.07 * s)}" stroke-linecap="round" opacity="${q2[2] < -.3 ? .5 : .95}"/><g transform="translate(${f1(X(t))} ${f1(Y(t))}) rotate(${f1(rot)})"><ellipse rx="${f1(hr * face)}" ry="${f1(hr)}" fill="${on ? '#fde68a' : '#fff'}" stroke="${col}" stroke-width="${on ? 2.4 : 1.6}" opacity="${q2[2] < -.3 ? .6 : 1}"/></g>`}); }); });
  g.b.forEach(b => { const qa = Q[b.i], qb = Q[b.j], ax = X(qa), ay = Y(qa), bx = X(qb), by = Y(qb), mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
    let nx = 0, ny = 1; if (l > 1e-3){ nx = -dy / l; ny = dx / l; }
    const half = (x1, y1, x2, y2) => { if (b.o === 1) return lineS(x1, y1, x2, y2, '#4b5563', f1(.17 * s)) + lineS(x1, y1, x2, y2, '#a9b1ba', f1(.11 * s)) + lineS(x1 + nx * .03 * s, y1 + ny * .03 * s, x2 + nx * .03 * s, y2 + ny * .03 * s, '#e8ecef', f1(.025 * s));
      return (b.o === 2 ? [-1, 1] : [-1, 0, 1]).map(k => { const off = k * .12 * s, c1x = x1 + nx * off * .5, c1y = y1 + ny * off * .5, ex = x2 + nx * off * 1.5, ey = y2 + ny * off * 1.5, kx = (x1 + x2) / 2 + nx * off * 1.25, ky = (y1 + y2) / 2 + ny * off * 1.25;
        const d = `M${f1(c1x)} ${f1(c1y)} Q${f1(kx)} ${f1(ky)} ${f1(ex)} ${f1(ey)}`; return `<path d="${d}" stroke="#4b5563" stroke-width="${f1(.09 * s)}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#bcc3ca" stroke-width="${f1(.05 * s)}" fill="none" stroke-linecap="round"/>`; }).join(''); };
    items.push({z: qa[2] - 1e-3, d: half(ax, ay, mx, my)}); items.push({z: qb[2] - 1e-3, d: half(bx, by, mx, my)}); });
  items.sort((a, b) => a.z - b.z);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Ball-and-stick model')}" style="display:block;width:100%;height:100%"><defs>${gradDefs(p, g.a.map(x => x.el))}</defs>${items.map(x => x.d).join('')}</svg>`; }
const VDW = {H: 1.20, C: 1.70, N: 1.55, O: 1.52, S: 1.80, F: 1.47, Cl: 1.75, Br: 1.85, I: 1.98};
const SFR = el => (VDW[el] || 1.8) * 1.45 * .8;
function svgSF(g, geo, Q, W, H, p, o){ let rad = 2.3; Q.forEach((q, i) => { rad = Math.max(rad, Math.hypot(q[0], q[1]) + SFR(g.a[i].el)); });
  const s = Math.min(W, H) * .49 / rad, X = q => W / 2 + s * q[0], Y = q => H / 2 - s * q[1];
  const items = g.a.map((x, i) => { const q = Q[i], r = SFR(x.el) * s, E = elOf(x.el);
    return {z: q[2], d: `<circle cx="${f1(X(q))}" cy="${f1(Y(q))}" r="${f1(r)}" fill="url(#${p}${x.el})" stroke="${x.el === 'H' ? '#8d928a' : dark(E.c, .6)}" stroke-width="1.1"/>`}; });
  items.sort((a, b) => a.z - b.z);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc((o.label || 'Model') + ', space-filling view')}" style="display:block;width:100%;height:100%"><defs>${gradDefs(p, g.a.map(x => x.el))}</defs>${items.map(x => x.d).join('')}</svg>`; }
/* a view that keeps the balls (and, with lp, the lone-pair lobes) apart */
function bestView(g, geo, lp){ let best = {yaw: .6, pitch: .35}, bs = -1; const pts = geo.P.map((p, i) => ({p, r: BR(g.a[i].el)}));
  if (lp) geo.P.forEach((p, i) => (geo.LPD[i] || []).forEach(d => pts.push({p: V.add(p, V.mul(d, BR(g.a[i].el) + .36)), r: .4})));
  [.3, .65, 1.0, 1.35, 1.9, 2.5].forEach(yaw => [.3, .55, -.35, .85].forEach(pitch => { const R = rotP(yaw, pitch), Q = pts.map(x => R(x.p)); let m = 9;
    for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++){ const d = Math.hypot(Q[i][0] - Q[j][0], Q[i][1] - Q[j][1]) / (pts[i].r + pts[j].r); m = Math.min(m, d); }
    if (m > bs + .02){ bs = m; best = {yaw, pitch}; } }));
  return best; }

/* ---------------- styles (injected once) ---------------- */
const CSS = `.k3{font:inherit;color:#14232f;position:relative;min-width:0}
.k3 button.k3b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:44px;min-width:44px;padding:4px 9px;border:1.5px solid #94a3b8;border-radius:10px;background:#fff;font-weight:700;font-size:14px;color:#14232f;line-height:1.1;touch-action:manipulation;-webkit-user-select:none;user-select:none}
.k3 button.k3b:focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}
.k3 button.k3b[aria-pressed="true"]{background:#e3eef8;border-color:#1e3a8a;box-shadow:inset 0 0 0 2px #1e3a8a}
.k3 button.k3b:disabled{opacity:.45;cursor:default}
.k3-tray{position:relative;display:flex;gap:6px;overflow-x:auto;padding:2px 2px 4px;scrollbar-width:thin}
.k3-tray button.k3b{flex:0 0 auto;padding:3px 9px 3px 4px}
.k3-tray button.k3b.out{border-style:dashed;background:#f1f5f9}
.k3-tray small{font-weight:600;color:#475569;font-size:12px}
.k3-note{margin:2px 0 4px;font-size:13px;line-height:1.35;color:#4c1d95;background:#f5f0ff;border:1px solid #d8c7f5;border-radius:8px;padding:4px 8px}
.k3-ball{width:30px;height:30px;border-radius:50%;display:inline-grid;place-items:center;font-size:13px;font-weight:800;border:1px solid #64748b;flex:none}
.k3-tools{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}.k3-tools button.k3b{flex:1 1 auto;padding:4px 6px;font-size:13.5px}
.k3-stat{font-size:13px;color:#334155;margin:6px 0 0}
.k3-msg{min-height:1.3em;font-size:14px;margin:3px 0 0}.k3-msg.warn{color:#9a3412;font-weight:600}
.k3-stage{position:relative;margin:6px auto 0;width:100%;aspect-ratio:4/3;max-width:520px;max-height:62vh;background:radial-gradient(ellipse at 50% 35%,#ffffff,#eef3f7 70%,#e2e9ef);border:1px solid #cfd9e2;border-radius:12px;overflow:hidden;touch-action:pan-y;cursor:grab}
.k3-stage:focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}
.k3-svg{position:absolute;inset:0;pointer-events:none}
.k3-empty{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:12px;color:#475569;font-size:14.5px}
.k3 button.k3-ab,.k3 button.k3-bh,.k3 button.k3-hl{all:unset;box-sizing:border-box;position:absolute;transform:translate(-50%,-50%)!important;border-radius:50%;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none}
.k3 button.k3-ab{aspect-ratio:1/1;min-width:40px;min-height:40px}
.k3 button.k3-ab:hover{box-shadow:0 0 0 2px #94a3b8aa}
.k3 button.k3-ab:focus-visible,.k3 button.k3-bh:focus-visible,.k3 button.k3-hl:focus-visible{outline:3px solid #1d4ed8;outline-offset:1px}
.k3 button.k3-bh{width:22px;height:22px;background:rgba(255,255,255,.72);border:1.5px solid #94a3b8;font-size:12px;font-weight:800;color:#475569;display:grid;place-items:center;z-index:1}
.k3 button.k3-bh::before,.k3 button.k3-hl::before{content:"";position:absolute;inset:-11px;border-radius:50%}
.k3 button.k3-hl{width:26px;height:26px;z-index:60;border:2px dashed #d97706;background:rgba(253,230,138,.25)}
.k3 button.k3-hl[aria-pressed="true"]{border-style:solid;background:rgba(253,230,138,.55)}
.k3-turn{display:flex;gap:5px;justify-content:center;margin-top:5px}.k3-turn button.k3b{flex:0 1 auto;padding:4px 10px;font-size:14px}
.k3 .sr{position:absolute!important;left:0;top:0;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.k3v .k3-stage{max-width:440px}
@media(max-width:420px){.k3-tools button.k3b{font-size:12.5px;padding:3px 4px}.k3-turn button.k3b{padding:3px 8px}}`;
function injectCSS(){ if (typeof document === 'undefined' || document.getElementById('kit3d-css')) return; const s = document.createElement('style'); s.id = 'kit3d-css'; s.textContent = CSS; document.head.appendChild(s); }
const ballCSS = el => { const c = elOf(el).c; return `background:${el === 'H' ? 'radial-gradient(circle at 35% 30%,#ffffff,#eceee9 55%,#a9aea6)' : `radial-gradient(circle at 35% 30%,${light(c, .5)},${c} 55%,${dark(c, .38)})`};color:${elOf(el).tx}`; };
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const TURN = `<div class="k3-turn" role="group" aria-label="Turn the model"><button type="button" class="k3b" data-r3="l" aria-label="Turn left">↺</button><button type="button" class="k3b" data-r3="r" aria-label="Turn right">↻</button><button type="button" class="k3b" data-r3="u" aria-label="Tilt the top away">⤒</button><button type="button" class="k3b" data-r3="d" aria-label="Tilt the top toward you">⤓</button></div>`;
function wireTurn(wrap, stage, V0, redraw, onBlank){ const turn = (dy, dp) => { V0.yaw += dy; V0.pitch = clamp(V0.pitch + dp, -1.45, 1.45); redraw(); };
  wrap.querySelectorAll('[data-r3]').forEach(b => b.onclick = () => { const r = b.dataset.r3; turn(r === 'l' ? -.4 : r === 'r' ? .4 : 0, r === 'u' ? -.35 : r === 'd' ? .35 : 0); });
  stage.addEventListener('keydown', e => { if (e.target !== stage) return; const m = {ArrowLeft: [-.3, 0], ArrowRight: [.3, 0], ArrowUp: [0, -.3], ArrowDown: [0, .3]}[e.key]; if (m){ e.preventDefault(); turn(m[0], m[1]); } });
  let dr = null, raf = 0;
  stage.addEventListener('pointerdown', e => { if (e.button > 0 || (e.target.closest && e.target.closest('button'))) return; dr = {x: e.clientX, y: e.clientY, yaw: V0.yaw, pitch: V0.pitch, t: e.pointerType, moved: false}; try { stage.setPointerCapture(e.pointerId); } catch (_) {} });
  /* a tap on an empty spot (no drag) lets go of the picked ball */
  stage.addEventListener('pointerup', () => { if (dr && !dr.moved && onBlank) onBlank(); });
  stage.addEventListener('pointermove', e => { if (!dr) return; if (Math.hypot(e.clientX - dr.x, e.clientY - dr.y) > 6) dr.moved = true; V0.yaw = dr.yaw + (e.clientX - dr.x) * .012; if (dr.t !== 'touch') V0.pitch = clamp(dr.pitch + (e.clientY - dr.y) * .012, -1.45, 1.45); if (!raf) raf = requestAnimationFrame(() => { raf = 0; redraw(); }); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => stage.addEventListener(t, () => { dr = null; })); }
const SW = 360, SH = 270;

/* ---------------- viewer ---------------- */
function viewer(host, g, o = {}){ injectCSS(); const st = {g, geo: o.geo || layout(g, o.kit), lp: !!o.lp}; const V0 = Object.assign({}, o.view || bestView(st.g, st.geo, st.lp));
  host.innerHTML = `<div class="k3 k3v"><div class="k3-stage" tabindex="0" role="group" aria-label="${esc(o.label || '3-D model')}. Drag sideways, use the turn buttons, or press the arrow keys to turn it."><div class="k3-svg"></div></div>${TURN}</div>`;
  const wrap = host.firstElementChild, stage = wrap.querySelector('.k3-stage'), pic = wrap.querySelector('.k3-svg');
  const draw = () => { pic.innerHTML = svg(st.g, st.geo, V0, {lp: st.lp, label: o.label || '3-D model'});
    if (o.onAtom){ const pos = project(st.geo, V0, SW, SH); stage.querySelectorAll('.k3-ab').forEach(b => { const i = +b.dataset.a, p = pos[i]; if (!p) return; b.style.left = (p.x / SW * 100).toFixed(2) + '%'; b.style.top = (p.y / SH * 100).toFixed(2) + '%'; b.style.zIndex = 3 + Math.round((p.z + 20) * 10); }); } };
  const build = () => { stage.querySelectorAll('.k3-ab').forEach(b => b.remove());
    if (o.onAtom){ const pos = project(st.geo, V0, SW, SH); stage.insertAdjacentHTML('beforeend', st.g.a.map((x, i) => `<button type="button" class="k3-ab" data-a="${i}" style="width:max(44px,${(2 * BR(x.el) * pos[i].s / SW * 100).toFixed(2)}%)" aria-label="${esc((o.atomLabel ? o.atomLabel(i) : name(st.g, i)))}"></button>`).join(''));
      stage.querySelectorAll('.k3-ab').forEach(b => b.onclick = () => o.onAtom(+b.dataset.a)); }
    draw(); };
  wireTurn(wrap, stage, V0, draw); build();
  return {el: wrap, view: V0, set(g2, geo2){ st.g = g2; st.geo = geo2 || layout(g2, o.kit); build(); }, setLP(on){ st.lp = !!on; draw(); }, redraw: draw}; }

/* ---------------- builder ---------------- */
const TOOLS = {build: ['🔗', 'Build'], rm: ['✕', 'Remove'], addH: ['+', 'Add H⁺'], rmH: ['−', 'Take H⁺'], moveH: ['⇢', 'Move H⁺'], swapOH: ['⇄', 'H → OH'], mark: ['🔍', 'Mark']};
const TIP = {build: 'Tap a ball in the model to pick it: its open holes show. Tap a hole (or turn the model) to choose where the next ball goes, then tap a ball in the kit. Tap two balls in the model to bond them; tap a bond to make it double, then triple.',
  rm: 'Tap a ball or a bond to take it off.', addH: 'Tap the atom that takes the H⁺.', rmH: 'Tap the H that leaves as H⁺.', moveH: 'Tap the H that moves, then tap the atom it moves to.', swapOH: 'Tap the H that becomes –OH.', mark: 'Tap a ball to mark it. Tap it again to take the mark off.'};
function builder(host, o = {}){ injectCSS(); const kit = o.kit || KITS.organic, tools = ['build', 'rm', ...(o.tools || [])];
  const S = {g: {a: [], b: []}, geo: null, sel: null, hole: null, tool: 'build', moveFrom: null, hist: [], msg: o.note || '', warn: false, V: {yaw: .55, pitch: .32}};
  const relayout = () => { S.geo = layout(S.g, kit); S.g.a.forEach((x, i) => { x.p = S.geo.P[i].slice(); }); };
  const frontHole = i => { if (i == null || !S.g.a[i] || holesLeft(S.g, i, kit) <= 0) return null; const R = rotP(S.V.yaw, S.V.pitch), H = (S.geo.HD[i] || []).slice(0, holesLeft(S.g, i, kit)); let b = null, bz = -9; H.forEach((d, k) => { const q = R(d), z = Math.hypot(q[0], q[1]) + .35 * q[2]; if (z > bz + 1e-6){ bz = z; b = k; } }); return b; }; /* the marked hole: the one most across the screen (a new ball there is easy to see), a little toward you */
  const lab = i => { const x = S.g.a[i], E = elOf(x.el), n = Math.max(0, holesLeft(S.g, i, kit)); return `${name(S.g, i)}, ${E.color} ball, ${bsum(S.g, i)} of ${plural(holesOf(x.el, kit), 'hole')} filled${n ? '' : ''}${x.q ? `, charge mark ${x.q > 0 ? '+' : '−'}` : ''}${S.sel === i ? ', picked' : ''}${S.moveFrom === i ? ', moving' : ''}${x.mk ? ', marked' : ''}`; };
  function html(){ const g = S.g, c = counts(g), cn = conn(g), els = Object.keys(kit.supply || {}).filter(e => kit.supply[e] > 0);
    const tray = `<div class="k3-tray" role="group" aria-label="Model kit balls">${els.map(e => { const left = kit.supply[e] - (c[e] || 0), E = elOf(e);
      return `<button type="button" class="k3b ${left > 0 ? '' : 'out'}" data-add="${e}"${E.note ? ` title="${esc(E.note)}"` : ''}><span class="k3-ball" style="${ballCSS(e)}" aria-hidden="true">${e}</span><span><span class="sr">Add a ${E.color} ${E.name.toLowerCase()} ball, ${plural(holesOf(e, kit), 'hole')}: </span><small>${left} left</small></span></button>`; }).join('')}</div>`
      + els.filter(e => elOf(e).note).map(e => `<p class="k3-note"><b>${e}:</b> ${esc(elOf(e).note)}</p>`).join('');
    const tl = `<div class="k3-tools" role="group" aria-label="Kit tools">${tools.map(t => `<button type="button" class="k3b" data-tool="${t}" aria-pressed="${S.tool === t}"><span aria-hidden="true">${TOOLS[t][0]}</span> ${TOOLS[t][1]}</button>`).join('')}<button type="button" class="k3b" data-undo="1" ${S.hist.length ? '' : 'disabled'} aria-label="Undo">↶</button></div>`;
    const holes = g.a.reduce((s, _, i) => s + Math.max(0, holesLeft(g, i, kit)), 0);
    const stat = `<p class="k3-stat">Open holes: <b>${holes}</b> · Short connectors left: ${(kit.short == null ? 99 : kit.short) - cn.short} · Long flexible: ${(kit.long == null ? 99 : kit.long) - cn.long}</p>`;
    return `<div class="k3">${o.readOnly ? '' : tray + tl + stat}<p class="k3-msg${S.warn ? ' warn' : ''}" role="status" aria-live="polite">${esc(S.msg)}</p>
      <div class="k3-stage" tabindex="0" role="group" aria-label="${esc(o.label || 'Your model')}: drag an empty spot or press the arrow keys to turn it."><div class="k3-svg" aria-hidden="true"></div>${g.a.length ? '' : `<div class="k3-empty">Tap a ball in the kit to start your model.</div>`}</div>${TURN}
      <p class="k3-stat sr">${esc(TIP[S.tool] || '')}</p></div>`; }
  function place(){ const st = host.querySelector('.k3-stage'); if (!st) return; const g = S.g, geo = S.geo, pos = project(geo, S.V, SW, SH);
    if (S.sel != null && S.hole == null) S.hole = frontHole(S.sel);
    st.querySelector('.k3-svg').innerHTML = g.a.length ? svg(g, geo, S.V, {holes: !o.readOnly, kit, sel: S.sel, hole: S.hole, mark: (() => { const m = g.a.map((x, i) => x.mk ? i : -1).filter(i => i >= 0); if (S.moveFrom != null) m.push(S.moveFrom); return m.length ? m : null; })(), label: o.label || 'Your model'}) : '';
    const zi = []; pos.map((p, i) => i).sort((a, b) => pos[a].z - pos[b].z).forEach((i, r) => { zi[i] = 3 + r; });
    st.querySelectorAll('.k3-ab').forEach(b => { const i = +b.dataset.a, p = pos[i]; if (!p) return; b.style.left = (p.x / SW * 100).toFixed(2) + '%'; b.style.top = (p.y / SH * 100).toFixed(2) + '%'; b.style.zIndex = (i === S.sel || i === S.moveFrom) ? 50 : zi[i]; });
    st.querySelectorAll('.k3-bh').forEach(b => { const x = g.b[+b.dataset.b]; if (!x) return; const A = pos[x.i], B = pos[x.j]; b.style.left = ((A.x + B.x) / 2 / SW * 100).toFixed(2) + '%'; b.style.top = ((A.y + B.y) / 2 / SH * 100).toFixed(2) + '%'; });
    if (S.sel != null){ const T = holeTips(g, geo, S.V, SW, SH, S.sel, kit); st.querySelectorAll('.k3-hl').forEach(b => { const t = T[+b.dataset.h]; if (!t) return; b.style.left = (t.x / SW * 100).toFixed(2) + '%'; b.style.top = (t.y / SH * 100).toFixed(2) + '%'; b.setAttribute('aria-pressed', String(+b.dataset.h === S.hole)); b.style.opacity = t.z < -.3 ? '.55' : '1'; }); } }
  function render(focus){ if (!S.geo) relayout(); host.innerHTML = html(); const st = host.querySelector('.k3-stage'), g = S.g, pos = project(S.geo, S.V, SW, SH);
    if (g.a.length){ const bond = S.tool === 'build' || S.tool === 'rm';
      st.insertAdjacentHTML('beforeend', (bond ? g.b.map((b, bi) => `<button type="button" class="k3-bh" data-b="${bi}" aria-label="Bond ${name(g, b.i)} to ${name(g, b.j)}, ${BW[b.o]}. ${S.tool === 'rm' ? 'Tap to remove it.' : 'Tap to change it.'}">${['', '–', '=', '≡'][b.o]}</button>`).join('') : '')
        + g.a.map((x, i) => `<button type="button" class="k3-ab" data-a="${i}" style="width:max(40px,${(2 * BR(x.el) * pos[i].s / SW * 100).toFixed(2)}%)" aria-pressed="${S.sel === i || S.moveFrom === i}" aria-label="${esc(lab(i))}"></button>`).join('')
        + (S.sel != null && S.tool === 'build' ? (S.geo.HD[S.sel] || []).slice(0, Math.max(0, holesLeft(g, S.sel, kit))).map((_, k) => `<button type="button" class="k3-hl" data-h="${k}" aria-label="Open hole ${k + 1} on ${name(g, S.sel)}: the next ball goes here" aria-pressed="false"></button>`).join('') : '')); }
    place(); wire();
    if (focus){ const el = host.querySelector(focus); if (el) el.focus({preventScroll: true}); } }
  function apply(r, info, focus){ if (!r.g){ S.msg = r.msg || ''; S.warn = !!r.warn; render(focus); return; }
    S.hist.push(cp(S.g)); if (S.hist.length > 60) S.hist.shift(); S.g = r.g; relayout(); S.msg = r.msg || ''; S.warn = false;
    render(focus); if (o.onChange) o.onChange(cp(S.g), Object.assign({msg: r.msg}, info || {})); }
  function wire(){ const st = host.querySelector('.k3-stage');
    host.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const el = b.dataset.add; let at = null;
      if (S.sel != null && S.g.a[S.sel] && holesLeft(S.g, S.sel, kit) > 0){ const h = S.hole != null ? S.hole : frontHole(S.sel); at = {i: S.sel, d: (S.geo.HD[S.sel] || [])[h]}; }
      else if (S.sel != null){ S.msg = `${name(S.g, S.sel)} has no open hole left. Tap it again to let go, or tap another ball in the model.`; S.warn = true; return render(`[data-add="${el}"]`); }
      if (S.tool !== 'build') S.tool = 'build';
      const r = op.add(S.g, el, kit, at); if (r.g){ if (r.loose) S.sel = r.added; S.hole = null; } apply(r, {op: 'add'}, `[data-add="${el}"]`); });
    host.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { S.tool = b.dataset.tool; S.sel = null; S.hole = null; S.moveFrom = null; S.msg = TIP[S.tool]; S.warn = false; render(`[data-tool="${S.tool}"]`); });
    const ub = host.querySelector('[data-undo]'); if (ub) ub.onclick = () => { if (!S.hist.length) return; S.g = S.hist.pop(); relayout(); S.sel = null; S.hole = null; S.moveFrom = null; S.msg = 'Undone.'; S.warn = false; render('[data-undo]'); if (o.onChange) o.onChange(cp(S.g), {op: 'undo'}); };
    host.querySelectorAll('.k3-hl').forEach(b => b.onclick = () => { S.hole = +b.dataset.h; S.msg = `Hole ${S.hole + 1} on ${name(S.g, S.sel)} is marked. Tap a ball in the kit to put it there.`; S.warn = false; render(`.k3-hl[data-h="${S.hole}"]`); });
    host.querySelectorAll('.k3-ab').forEach(b => b.onclick = () => { const i = +b.dataset.a, f = `.k3-ab[data-a="${i}"]`, g = S.g;
      if (o.readOnly){ if (o.onAtom) o.onAtom(i); return; }
      if (S.tool === 'rm'){ S.sel = null; return apply(op.rmAtom(g, i), {op: 'rmAtom'}); }
      if (S.tool === 'mark'){ const h = cp(g); if (h.a[i].mk) delete h.a[i].mk; else h.a[i].mk = 1; return apply({g: h, msg: `${name(h, i)} ${h.a[i].mk ? 'marked' : 'unmarked'}.`}, {op: 'mark'}, f); }
      if (S.tool === 'addH') return apply(op.addHplus(g, i, kit, (S.geo.HD[i] || [])[frontHole(i) || 0]), {op: 'addH'}, f);
      if (S.tool === 'rmH') return apply(op.rmHplus(g, i), {op: 'rmH'});
      if (S.tool === 'swapOH') return apply(op.swapHtoOH(g, i, kit), {op: 'swapOH'}, f);
      if (S.tool === 'moveH'){ if (S.moveFrom == null){ if (g.a[i].el !== 'H'){ S.msg = 'First tap the H that moves.'; S.warn = true; return render(f); } S.moveFrom = i; S.msg = `${name(g, i)} picked. Now tap the atom it moves to.`; S.warn = false; return render(f); }
        if (S.moveFrom === i){ S.moveFrom = null; S.msg = 'Let go of the H.'; S.warn = false; return render(f); }
        const from = S.moveFrom; S.moveFrom = null; return apply(op.moveH(g, from, i, kit, (S.geo.HD[i] || [])[frontHole(i) || 0]), {op: 'moveH'}); }
      if (S.sel == null || S.sel >= g.a.length){ S.sel = i; S.hole = null; S.msg = holesLeft(g, i, kit) > 0 ? `${name(g, i)} picked: its open holes show. Tap a ball in the kit to add it, or tap another ball in the model to bond them.` : `${name(g, i)} picked. It has no open holes. Tap another ball in the model to bond them, or tap ${name(g, i)} again to let go.` + (elOf(g.a[i].el).note ? ' ' + elOf(g.a[i].el).note : ''); S.warn = false; return render(f); }
      if (S.sel === i){ S.sel = null; S.hole = null; S.msg = `Let go of ${name(g, i)}.`; S.warn = false; return render(f); }
      const a = S.sel; S.sel = null; S.hole = null; apply(op.bond(g, a, i, kit), {op: 'bond'}, f); });
    host.querySelectorAll('.k3-bh').forEach(b => b.onclick = () => { const bi = +b.dataset.b; S.sel = null; S.hole = null;
      if (S.tool === 'rm') return apply(op.rmBond(S.g, bi), {op: 'rmBond'}); apply(op.cycle(S.g, bi, kit), {op: 'cycle'}, `.k3-bh[data-b="${bi}"]`); });
    if (st) wireTurn(host, st, S.V, place, () => { if (S.sel == null && S.moveFrom == null) return; S.sel = null; S.hole = null; S.moveFrom = null; S.msg = 'Nothing picked.'; S.warn = false; render(); }); }
  const api = {load(g){ S.g = cp(g || {a: [], b: []}); S.hist = []; S.sel = null; S.hole = null; S.moveFrom = null; relayout(); if (S.g.a.length && !S.viewSet){ Object.assign(S.V, bestView(S.g, S.geo)); S.viewSet = 1; } render(); },
    get: () => cp(S.g), say(msg, warn){ S.msg = msg; S.warn = !!warn; const m = host.querySelector('.k3-msg'); if (m){ m.textContent = msg; m.classList.toggle('warn', !!warn); } },
    get el(){ return host.firstElementChild; }, state: S};
  api.load(o.g); return api; }

root.Kit3D = {version: 1, EL, KITS, elOf, kitFor, cp, nbrs, bsum, holesLeft, holesOf, conn, counts, name, op, layout, svg, project, bestView, stereo, VECTORS, vsepr, viewer, builder, idealSet, ballCSS};
})(typeof window !== 'undefined' ? window : globalThis);

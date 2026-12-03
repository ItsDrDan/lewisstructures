#!/usr/bin/env node
/* Kit view + change-your-model checks (round D, 2026-12-02), in Chromium at a 375 px phone frame inside a parent page:
   1. engine (assets/kit3d.js): ideal angles (180, 120, 109.5) in kit layouts; real kit limits (a 5th bond on C, a 3rd on O and a 2nd on H
      are refused; a double bond takes 2 long flexible connectors and a triple 3; the kit's connector count runs out); the hole a ball
      snaps into decides cis or trans and it stays put as more balls go on.
   2. every lab molecule opens in the 🧊 Model kit view (kit colors: black C, white H, red O, blue N), toggles with ✏️ Draw it (one work
      area at a time), stays inside 375 px, and the page posts its height. The kit view and the view choice survive a reload.
   3. building by taps: ethene in the kit passes Check Answer with no drawing (it has no lone pairs) and posts done; glycine built in the
      kit is sent to Draw it ("add every lone pair"), not marked wrong; cis- and trans-2-butene built by choosing holes pass or fail.
   4. change your model (?from=): glycine → zwitterion (Move H⁺), glycine → base and acid forms (Take/Add H⁺), alanine → serine
      (H → OH; the wrong H fails), methylamine → methylammonium (Add H⁺), and a chain that starts from the student's own zwitterion.
      Charges must be marked; the done message carries charge and from.
   5. no giveaway: charged or changed targets show no formula, no atom counts and no word about the net charge, before or after a wrong try.
   6. normal play: the 3B builder offers the kit as a choice (Draw it first), 3A shows no kit, and VSEPR shape models are kit-engine SVG
      (no canvas) with a lone-pair toggle.
   Needs Playwright: NODE_PATH=/path/to/node_modules node tools/check-kit.js */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.json': 'application/json'};
const PARENT = `<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe id="f" title="game" style="width:375px;height:900px;border:0"></iframe>
<script>window.msgs=[];addEventListener('message',e=>{if(e.data&&e.data.source==='drdan-game')msgs.push(e.data)});document.getElementById('f').src='index.html'+location.search;</script>`;
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/parent.html') { r.writeHead(200, {'content-type': 'text/html'}); return r.end(PARENT); }
  if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const LAB = ['ethene', 'propene', 'cis-2-butene', 'cyclobutene', 'ethyne', 'ethanol', '2-propanol', 't-butyl-alcohol', 'salicylic-acid', '1-butanol', '2-butanol', '2-methyl-1-propanol', 'glycine', 'alanine', 'serine',
  'trans-2-butene', 'ammonia', 'methylamine', 'dimethylamine', 'trimethylamine', 'aniline', 'isopropylamine', 'propylamine', 'ethylmethylamine', 'methylammonium',
  'glycine-zwitterion', 'glycine-anion', 'glycine-cation', 'valine', 'leucine', 'threonine', 'cysteine', 'methionine', 'aspartic-acid', 'asparagine', 'lysine', 'phenylalanine', 'tyrosine',
  /* 2026-12-03 */ 'propanal', 'propanone', 'acetic-acid', 'acetamide', 'methyl-acetate', 'deoxyribose', 'ribose', 'phosphoric-acid', 'nucleotide', 'propanone-try'];
/* in-page drivers (element.click(): the logic, not the hit test; real taps are on the iPhone list) */
const DRV = `window.T={kb:()=>window.__kit.kb,S:()=>window.__kit.kb.state,
  c:s=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.click();},
  atom:i=>T.c('.k3-ab[data-a="'+i+'"]'),add:el=>T.c('[data-add="'+el+'"]'),hole:h=>T.c('.k3-hl[data-h="'+h+'"]'),bond:b=>T.c('.k3-bh[data-b="'+b+'"]'),tool:t=>T.c('.k3 [data-tool="'+t+'"]'),
  kv:v=>T.c('[data-kv="'+v+'"]'),msg:()=>document.querySelector('.k3-msg').textContent,fb:()=>document.getElementById('feedback').textContent,
  idx:(el,pred)=>T.S().g.a.findIndex((x,i)=>x.el===el&&(!pred||pred(i))),
  nb:i=>Kit3D.nbrs(T.S().g,i).map(x=>x.k),
  fill:i=>{T.atom(i);let n=0;while(Kit3D.holesLeft(T.S().g,i,window.__kit.kit)>0&&n++<6)T.add('H');if(T.S().sel===i)T.atom(i);},
  mark:()=>{T.kv('draw');document.querySelector('[data-tool="charge"]').click();const g=currentGraph();g.atoms.filter(a=>formal(g,a)).forEach(a=>{const f=formal(g,a);atomClick(a.id);if(f<0)atomClick(a.id);});}};`;
(async () => { await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch(); let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
  const heights = [];
  const open = async (qs, o = {}) => { const ctx = o.ctx || await b.newContext({viewport: {width: 400, height: 900}}), pg = o.pg || await ctx.newPage(), errs = [];
    if (!o.pg){ await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort()); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errs.push(m.text()); }); }
    await pg.goto(`${base}/parent.html${qs}`); await pg.waitForTimeout(800); const fr = pg.frame({url: /index\.html/}); await fr.evaluate(DRV);
    return {ctx, pg, fr, errs, msgs: () => pg.evaluate(() => msgs)}; };

  /* ---------- 1. engine ---------- */
  { const {ctx, fr, errs} = await open('?embed=1&mol=ethene');
    const r = await fr.evaluate(() => { const K = Kit3D, kit = K.KITS.organic, out = {};
      const ang = (P, i, j, k) => { const u = P[j].map((v, t) => v - P[i][t]), w = P[k].map((v, t) => v - P[i][t]); return Math.acos((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / Math.hypot(...u) / Math.hypot(...w)) * 180 / Math.PI; };
      const G = (els, bs) => ({a: els.split(' ').map(el => ({el})), b: bs.map(([i, j, o]) => ({i, j, o: o || 1}))});
      let P = K.layout(G('C C H H', [[0, 1, 3], [0, 2], [1, 3]]), kit).P; out.lin = ang(P, 0, 1, 2);
      P = K.layout(G('C C H H H H', [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]]), kit).P; out.tri = [ang(P, 0, 1, 2), ang(P, 0, 2, 3)];
      P = K.layout(G('C H H H H', [[0, 1], [0, 2], [0, 3], [0, 4]]), kit).P; out.tet = [ang(P, 0, 1, 2), ang(P, 0, 3, 4)];
      /* limits */
      let g = G('C H H H H', [[0, 1], [0, 2], [0, 3], [0, 4]]); out.c5 = K.op.add(g, 'H', kit, {i: 0, d: [1, 0, 0]});
      g = G('O H H', [[0, 1], [0, 2]]); out.o3 = K.op.add(g, 'C', kit, {i: 0, d: [1, 0, 0]});
      g = G('H H', [[0, 1]]); g.a.push({el: 'H'}); out.h2 = K.op.bond(g, 0, 2, kit);
      g = G('C C', [[0, 1]]); const d = K.op.cycle(g, 0, kit); out.dbl = d.g && K.conn(d.g); const t = K.op.cycle(d.g, 0, kit); out.tpl = t.g && K.conn(t.g);
      out.longOut = K.op.cycle(G('C C', [[0, 1]]), 0, Object.assign({}, kit, {long: 1}));
      out.shortOut = K.op.bond(G('C C', []), 0, 1, Object.assign({}, kit, {short: 0}));
      out.supply = K.op.add(G('N N', []), 'N', kit, null);
      /* hole choice decides cis/trans, and it stays as H atoms go on */
      const build = hk => { let g = {a: [], b: []}; const lay = () => { const geo = K.layout(g, kit); g.a.forEach((x, i) => { x.p = geo.P[i]; }); return geo; }; let geo;
        const st = r => { g = r.g; geo = lay(); }; st(K.op.add(g, 'C', kit, null)); st(K.op.add(g, 'C', kit, {i: 0, d: geo.HD[0][0]})); st(K.op.cycle(g, 0, kit));
        st(K.op.add(g, 'C', kit, {i: 0, d: geo.HD[0][0]})); st(K.op.add(g, 'C', kit, {i: 1, d: geo.HD[1][hk]})); [0, 1].forEach(i => st(K.op.add(g, 'H', kit, {i, d: geo.HD[i][0]})));
        const s0 = K.stereo(g, g.a.map(x => x.p)).map(x => x[4]).join();
        [2, 3].forEach(i => { while (K.holesLeft(g, i, kit) > 0) st(K.op.add(g, 'H', kit, {i, d: geo.HD[i][0]})); });
        return [s0, K.stereo(g, g.a.map(x => x.p)).map(x => x[4]).join()]; };
      out.st0 = build(0); out.st1 = build(1);
      return out; });
    const near = (a, w) => Math.abs(a - w) < 0.6;
    ok(near(r.lin, 180), 'ethyne not linear: ' + r.lin); ok(r.tri.every(x => near(x, 120)), 'C=C not 120°: ' + r.tri); ok(r.tet.every(x => near(x, 109.47)), 'CH4 not 109.5°: ' + r.tet);
    ok(r.c5.warn && /only 4 holes/.test(r.c5.msg), 'a 5th bond on C was not refused: ' + JSON.stringify(r.c5));
    ok(r.o3.warn && /only 2 holes/.test(r.o3.msg), 'a 3rd bond on O was not refused: ' + JSON.stringify(r.o3));
    ok(r.h2.warn && /only 1 hole/.test(r.h2.msg), 'a 2nd bond on H was not refused: ' + JSON.stringify(r.h2));
    ok(r.dbl && r.dbl.long === 2 && r.dbl.short === 0, 'a double bond does not take 2 long connectors: ' + JSON.stringify(r.dbl));
    ok(r.tpl && r.tpl.long === 3, 'a triple bond does not take 3 long connectors: ' + JSON.stringify(r.tpl));
    ok(r.longOut.warn && /long flexible connectors/.test(r.longOut.msg), 'running out of long connectors was not refused: ' + JSON.stringify(r.longOut));
    ok(r.shortOut.warn && /No short connectors/.test(r.shortOut.msg), 'running out of short connectors was not refused');
    ok(r.supply.warn && /No more blue balls/.test(r.supply.msg), 'the kit supply of N balls did not run out: ' + JSON.stringify(r.supply));
    ok(r.st0[1] && r.st1[1] && r.st0[1] !== r.st1[1], 'the two holes did not give cis and trans: ' + JSON.stringify([r.st0, r.st1]));
    ok(r.st0[0] === r.st0[1] && r.st1[0] === r.st1[1], 'cis/trans changed as H atoms went on: ' + JSON.stringify([r.st0, r.st1]));
    errs.forEach(e => ok(false, 'engine console: ' + e)); await ctx.close(); }

  /* ---------- 2. every lab molecule opens in the kit view ---------- */
  for (const id of LAB){ const {ctx, pg, fr, errs, msgs} = await open('?embed=1&mol=' + id);
    const s = await fr.evaluate(() => ({on: document.getElementById('exercise').classList.contains('kit-on'), kit: !!document.querySelector('#kitPanel .k3-stage'), seg: document.querySelectorAll('.kv-seg button').length,
      canvas: getComputedStyle(document.querySelector('.canvas-wrap')).display, wide: document.documentElement.scrollWidth,
      colors: [...document.querySelectorAll('.k3-tray [data-add]')].map(b => b.dataset.add + ':' + getComputedStyle(b.querySelector('.k3-ball')).backgroundImage.match(/rgb\([^)]*\)/g)[1]).join(' ')}));
    ok(s.on && s.kit && s.seg === 2, id + ': did not open in the kit view ' + JSON.stringify(s));
    ok(s.canvas === 'none', id + ': the Lewis canvas shows under the kit (stacked)');
    ok(s.wide <= 376, id + ': wider than 375 px in the kit view: ' + s.wide);
    ok(/C:rgb\(42, 46, 51\)/.test(s.colors) && /H:rgb\(23[0-9], 2[34][0-9], 2[34][0-9]\)/.test(s.colors) && /O:rgb\(207, 47, 43\)/.test(s.colors) && /N:rgb\(47, 98, 208\)/.test(s.colors), id + ': kit colors wrong: ' + s.colors);
    const hk = (await fr.evaluate(() => Math.ceil(document.querySelector('.app').getBoundingClientRect().height)));
    await fr.evaluate(() => T.kv('draw')); const d = await fr.evaluate(() => ({canvas: getComputedStyle(document.querySelector('.canvas-wrap')).display, kit: getComputedStyle(document.getElementById('kitPanel')).display, h: Math.ceil(document.querySelector('.app').getBoundingClientRect().height), wide: document.documentElement.scrollWidth}));
    ok(d.canvas !== 'none' && d.kit === 'none', id + ': Draw it did not swap the work area ' + JSON.stringify(d)); ok(d.wide <= 376, id + ': wider than 375 px in Draw it');
    heights.push([id, hk, d.h]);
    await pg.waitForTimeout(150); const m = await msgs(); ok(m.some(x => x.height > 200), id + ': no height message');
    errs.forEach(e => ok(false, id + ' console: ' + e)); await ctx.close(); }

  /* ---------- 3. building by taps ---------- */
  { const {ctx, pg, fr, errs, msgs} = await open('?embed=1&mol=ethene');
    await fr.evaluate(() => { T.add('C'); T.add('C'); T.bond(0); T.fill(0); T.fill(1); });
    const g = await fr.evaluate(() => ({n: atoms.length, b: bonds.map(b => b.order).sort().join(''), lewisAtoms: atoms.every(a => a.x >= 65 && a.x <= 735)}));
    ok(g.n === 6 && g.b === '11112', 'ethene kit build did not reach the page: ' + JSON.stringify(g)); ok(g.lewisAtoms, 'kit atoms have no Lewis positions');
    await fr.click('#check'); await pg.waitForTimeout(150); let m = await msgs(); ok(m.some(x => x.done && x.id === 'ethene' && !x.assisted && x.charge === 0), 'ethene built in the kit did not post done: ' + JSON.stringify(m.filter(x => x.done)));
    /* reload: kit view and the model come back, with the same model positions */
    const kp = await fr.evaluate(() => JSON.stringify(atoms.map(a => a.kp))); await fr.evaluate(() => location.reload()); await pg.waitForTimeout(900);
    const fr2 = pg.frame({url: /index\.html/}); await fr2.evaluate(DRV);
    const s = await fr2.evaluate(() => ({on: document.getElementById('exercise').classList.contains('kit-on'), n: window.__kit.kb.state.g.a.length, kp: JSON.stringify(atoms.map(a => a.kp))}));
    ok(s.on && s.n === 6 && s.kp === kp, 'kit model or view lost on reload: ' + JSON.stringify(s).slice(0, 200));
    errs.forEach(e => ok(false, 'ethene console: ' + e)); await ctx.close(); }
  { const {ctx, pg, fr, errs, msgs} = await open('?embed=1&mol=glycine'); /* N–C–C(=O)–O, all in the kit */
    await fr.evaluate(() => { T.add('N'); T.add('C'); T.atom(0); T.atom(1); T.add('C'); T.atom(1); T.atom(2); T.add('O'); T.add('O'); T.atom(2);
      const o = T.S().g.a.findIndex(x => x.el === 'O'); T.bond(T.S().g.b.findIndex(b => (b.i === 2 && b.j === o) || (b.j === 2 && b.i === o)));
      [0, 1, 2, 3, 4].forEach(i => { if (Kit3D.holesLeft(T.S().g, i, window.__kit.kit) > 0 && T.S().g.a[i].el !== 'N') T.fill(i); }); T.atom(0); T.add('H'); T.add('H'); });
    const st = await fr.evaluate(() => ({n: atoms.length, f: Kit3D.counts(window.__kit.kb.state.g)}));
    ok(st.n === 10, 'glycine kit build has the wrong atoms: ' + JSON.stringify(st));
    await fr.click('#check'); const t = await fr.evaluate(() => ({fb: T.fb(), on: document.getElementById('exercise').classList.contains('kit-on')}));
    ok(/model is right/.test(t.fb) && /lone pair/.test(t.fb) && !t.on, 'a right kit model without lone pairs was not sent to Draw it: ' + JSON.stringify(t));
    ok(!(await msgs()).some(x => x.done), 'glycine without lone pairs posted done');
    await fr.evaluate(() => { const g = currentGraph(); atoms.forEach(a => { a.lp = a.s === 'N' ? 1 : a.s === 'O' ? 2 : 0; }); draw(); });
    await fr.click('#check'); await pg.waitForTimeout(100); ok((await msgs()).some(x => x.done && x.id === 'glycine'), 'glycine with lone pairs did not pass');
    errs.forEach(e => ok(false, 'glycine console: ' + e)); await ctx.close(); }
  for (const [id, want] of [['cis-2-butene', 'cis'], ['trans-2-butene', 'trans']]) for (const hk of [0, 1]) {
    const {ctx, pg, fr, errs, msgs} = await open('?embed=1&mol=' + id);
    const rel = await fr.evaluate(hk => { T.add('C'); T.add('C'); T.bond(0); T.atom(0); T.add('C'); T.atom(0); T.atom(1); T.hole(hk); T.add('C'); T.atom(1);
      [2, 3, 0, 1].forEach(i => T.fill(i)); return Kit3D.stereo(T.S().g, T.S().g.a.map(x => x.p))[0][4]; }, hk);
    await fr.click('#check'); await pg.waitForTimeout(100); const t = await fr.evaluate(() => T.fb()), done = (await msgs()).some(x => x.done);
    if (rel === want) ok(done, `${id} built ${rel} in the kit did not pass: ${t}`);
    else ok(!done && new RegExp('not ' + want).test(t), `${id} built ${rel} in the kit was not refused with the side hint: ${t}`);
    errs.forEach(e => ok(false, id + ' console: ' + e)); await ctx.close(); }

  /* ---------- 4 + 5. change your model, no giveaway ---------- */
  const visible = fr => fr.evaluate(() => document.querySelector('#practice').innerText);
  const formulaOf = fr => fr.evaluate(() => { const d = document.createElement('div'); d.innerHTML = displayPracticeFormula(); return d.textContent; });
  const noGive = async (fr, id) => { const t = await visible(fr), f = await formulaOf(fr);
    ok(!t.includes(f), id + ': the target formula shows: ' + f); ok(!/Need \d/.test(t), id + ': atom counts show');
    ok(!/neutral|net charge|anion|cation|\b[+−-]1\b/i.test(t.replace(/H⁺/g, '')), id + ': the charge is given away: ' + t.slice(0, 400)); };
  const change = async (qs, id, steps, o = {}) => { const ctx = o.ctx || await b.newContext({viewport: {width: 400, height: 900}}), pg = o.pg || await ctx.newPage(), errs = [];
    if (!o.pg) await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort()); pg.on('pageerror', e => errs.push(e.message));
    const {fr, msgs} = await open(qs, {ctx, pg}); const start = await fr.evaluate(() => ({atoms: atoms.length, prompt: document.getElementById('prompt').textContent, tools: [...document.querySelectorAll('.k3 [data-tool]')].map(b => b.dataset.tool)}));
    await noGive(fr, id);
    const out = await steps(fr, pg); await pg.waitForTimeout(150); out.msgs = await msgs(); out.start = start; errs.forEach(e => ok(false, id + ' console: ' + e)); if (!o.ctx) await ctx.close(); else if (!o.keep) await pg.close(); return out; };
  /* glycine → zwitterion: Move H⁺ from the O–H to the N */
  { const ctx = await b.newContext({viewport: {width: 400, height: 900}}), tab = await ctx.newPage(); await tab.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort());
    const r = await change('?embed=1&mol=glycine-zwitterion&from=glycine', 'zwitterion', async (fr, pg) => {
      const o = {}; await fr.evaluate(() => T.tool('moveH'));
      o.bad = await fr.evaluate(() => { const co = T.S().g.a.findIndex((x, i) => x.el === 'O' && T.nb(i).length === 1); const h = T.S().g.a.findIndex((x, i) => x.el === 'H' && T.S().g.a[T.nb(i)[0]].el === 'O'); T.atom(h); T.atom(co); return T.msg(); });
      o.move = await fr.evaluate(() => { const h = T.S().g.a.findIndex((x, i) => x.el === 'H' && T.S().g.a[T.nb(i)[0]].el === 'O'), n = T.idx('N'); T.atom(h); T.atom(n); return {msg: T.msg(), nlp: atoms.find(a => a.s === 'N').lp, olp: atoms.filter(a => a.s === 'O').map(a => a.lp).sort().join()}; });
      await fr.click('#check'); o.unmarked = await fr.evaluate(() => T.fb()); o.unmarkedNG = await visible(fr);
      await fr.evaluate(() => T.mark()); await fr.click('#check'); return o; }, {ctx, pg: tab, keep: true});
    ok(r.start.atoms === 10 && /remove the H from the –COOH group/.test(r.start.prompt) && r.start.tools.includes('moveH'), 'zwitterion did not start from glycine with the manual step: ' + JSON.stringify(r.start));
    ok(/no open hole/.test(r.bad), 'moving the H onto the C=O oxygen was not refused: ' + r.bad);
    ok(r.move.nlp === 0 && r.move.olp === '2,3', 'the H⁺ move did not shift the electron pairs: ' + JSON.stringify(r.move));
    ok(/mark the formal charges/.test(r.unmarked), 'the zwitterion passed with no charge marks: ' + r.unmarked);
    const d = r.msgs.find(x => x.done); ok(d && d.id === 'glycine-zwitterion' && d.charge === 0 && d.from === 'glycine', 'zwitterion did not post done with charge 0 and from: ' + JSON.stringify(d));
    /* chain: the base form from the student's own zwitterion (same tab): take the H⁺ off the N, then fix the marks */
    const r2 = await change('?embed=1&mol=glycine-anion&from=glycine-zwitterion', 'anion-from-zw', async fr => { const o = {};
      o.begin = await fr.evaluate(() => ({mine: /Your model from the last step/.test(document.getElementById('prompt').textContent), nq: atoms.find(a => a.s === 'N').q}));
      await fr.evaluate(() => { T.tool('rmH'); const h = T.S().g.a.findIndex((x, i) => x.el === 'H' && T.S().g.a[T.nb(i)[0]].el === 'N'); T.atom(h); });
      await fr.click('#check'); o.stale = await fr.evaluate(() => T.fb());
      await fr.evaluate(() => { atoms.forEach(a => delete a.q); draw(); T.mark(); }); await fr.click('#check'); return o; }, {ctx, pg: tab, keep: true});
    ok(r2.begin.mine && r2.begin.nq === 1, 'the base form did not start from the student\'s zwitterion: ' + JSON.stringify(r2.begin));
    ok(/charge mark does not match/.test(r2.stale), 'a stale + mark on N passed: ' + r2.stale);
    const d2 = r2.msgs.find(x => x.done); ok(d2 && d2.charge === -1 && d2.from === 'glycine-zwitterion', 'base form from the zwitterion did not post charge −1: ' + JSON.stringify(d2));
    await ctx.close(); }
  /* glycine → acid and base forms, rebuilt from glycine (fresh tab) */
  for (const [id, tool, el, want] of [['glycine-cation', 'addH', 'N', 1], ['glycine-anion', 'rmH', 'O', -1]]) {
    const r = await change(`?embed=1&mol=${id}&from=glycine`, id, async fr => { await fr.evaluate(([tool, el]) => { T.tool(tool);
        const i = tool === 'addH' ? T.idx('N') : T.S().g.a.findIndex((x, k) => x.el === 'H' && T.S().g.a[T.nb(k)[0]].el === 'O'); T.atom(i); }, [tool, el]);
      await fr.evaluate(() => T.mark()); await fr.click('#check'); return {fb: await fr.evaluate(() => T.fb())}; });
    ok(/set out for you/.test(r.start.prompt) && r.start.tools.join() === 'build,rm,addH,rmH', id + ': wrong start ' + JSON.stringify(r.start));
    const d = r.msgs.find(x => x.done); ok(d && d.charge === want, id + ': did not pass with charge ' + want + ': ' + r.fb + ' ' + JSON.stringify(d)); }
  /* the wrong way: adding H⁺ for a basic solution fails, and the hint gives no counts */
  { const r = await change('?embed=1&mol=glycine-anion&from=glycine', 'anion-wrong', async fr => { await fr.evaluate(() => { T.tool('addH'); T.atom(T.idx('N')); }); await fr.click('#check'); await fr.click('#hint'); return {fb: await fr.evaluate(() => T.fb()), t: await visible(fr)}; });
    ok(!r.msgs.some(x => x.done), 'adding H⁺ passed for a basic solution'); ok(/do not match this step/.test(r.fb) && !/\d+ [CHON]\b/.test(r.fb), 'the wrong-atoms hint gives counts or is missing: ' + r.fb);
    ok(!/neutral|net charge/i.test(r.t), 'a wrong try shows the net charge'); }
  /* alanine → serine: H → OH on the CH3 (right), on the α carbon (wrong) */
  for (const [where, good] of [['ch3', true], ['alpha', false]]) {
    const r = await change('?embed=1&mol=serine&from=alanine', 'serine-' + where, async fr => { await fr.evaluate(where => { T.tool('swapOH'); const g = T.S().g;
        const c = g.a.findIndex((x, i) => x.el === 'C' && T.nb(i).filter(k => g.a[k].el === 'H').length === (where === 'ch3' ? 3 : 1)); T.atom(T.nb(c).find(k => g.a[k].el === 'H')); }, where);
      await fr.click('#check'); return {fb: await fr.evaluate(() => T.fb())}; });
    ok(r.start.tools.includes('swapOH') && /replace one H on the –CH₃ group with –OH/.test(r.start.prompt), 'serine: wrong start ' + JSON.stringify(r.start));
    ok(r.msgs.some(x => x.done && x.from === 'alanine') === good, `serine: H → OH on the ${where} carbon ${good ? 'did not pass' : 'passed'}: ${r.fb}`); }
  /* methylamine → methylammonium */
  { const r = await change('?embed=1&mol=methylammonium&from=methylamine', 'methylammonium', async fr => { await fr.evaluate(() => { T.tool('addH'); T.atom(T.idx('N')); T.mark(); }); await fr.click('#check'); return {}; });
    ok(/bond it to the nitrogen where the lone pair is/.test(r.start.prompt), 'methylammonium: manual step missing'); ok(r.msgs.some(x => x.done && x.charge === 1), 'methylammonium did not pass with charge +1'); }
  /* 2026-12-03: the instructor-check model steps, changed by taps in the kit (rm, build, bond, H → OH), then the lone pairs drawn */
  const LP = () => { atoms.forEach(a => { a.lp = a.s === 'O' ? 2 : a.s === 'N' ? 1 : 0; a.u = 0; }); draw(); };
  const carbonyl = 'T.S().g.a.findIndex((x, i) => x.el === "C" && T.S().g.b.some(b => b.o === 2 && (b.i === i || b.j === i)))';
  { const r = await change('?embed=1&mol=acetamide&from=acetic-acid', 'acetamide-from-acid', async fr => { await fr.evaluate(c => { const g = () => T.S().g, C = (0, eval)(c);
      T.tool('rm'); const oh = g().a.findIndex((x, i) => x.el === 'O' && T.nb(i).length === 2); T.atom(T.nb(oh).find(k => g().a[k].el === 'H'));
      T.atom(g().a.findIndex((x, i) => x.el === 'O' && T.nb(i).length === 1 && !g().b.some(b => b.o === 2 && (b.i === i || b.j === i))));
      T.tool('build'); const cc = (0, eval)(c); T.atom(cc); T.add('N'); T.atom(cc); const n = T.idx('N'); T.atom(n); T.add('H'); T.add('H'); T.atom(n); }, carbonyl);
      await fr.click('#check'); const kitMsg = await fr.evaluate(() => T.fb()); await fr.evaluate(LP); await fr.click('#check'); return {kitMsg, fb: await fr.evaluate(() => T.fb())}; });
    ok(/Remove the –OH from the acid and one H from the ammonia/.test(r.start.prompt) && r.start.atoms === 8, 'acetamide: wrong start ' + JSON.stringify(r.start));
    ok(r.msgs.some(x => x.done && x.id === 'acetamide' && x.from === 'acetic-acid'), 'acetamide from acetic acid (–OH off, N on, H filled) did not pass: ' + r.kitMsg + ' | ' + r.fb); }
  { const r = await change('?embed=1&mol=acetic-acid&from=acetamide', 'acid-from-amide', async fr => { await fr.evaluate(c => { const g = () => T.S().g;
      T.tool('rm'); for (let k = 0; k < 2; k++){ const n = T.idx('N'); T.atom(T.nb(n).find(j => g().a[j].el === 'H')); } T.atom(T.idx('N'));
      T.tool('build'); const cc = (0, eval)(c); T.atom(cc); T.add('O'); T.atom(cc); const o = g().a.findIndex((x, i) => x.el === 'O' && Kit3D.holesLeft(g(), i, window.__kit.kit) > 0); T.fill(o); }, carbonyl);
      await fr.evaluate(LP); await fr.click('#check'); return {fb: await fr.evaluate(() => T.fb())}; });
    ok(/break the C–N bond, add –OH to the carbonyl carbon/.test(r.start.prompt), 'acid from amide: manual step missing: ' + r.start.prompt);
    ok(r.msgs.some(x => x.done && x.id === 'acetic-acid' && x.from === 'acetamide'), 'acetic acid from acetamide did not pass: ' + r.fb); }
  /* Exp 5 A.6 (2026-12-03, NUCLEIC-2026-12-03.md): look at the propanone model. The kit refuses an O on the carbonyl C (no hole); no marks and a
     changed model are prompts, not tries; a wrong set of marks is a try; the three atoms bonded to the C of C=O pass (from propanone). */
  { const r = await change('?embed=1&mol=propanone-try&from=propanone', 'propanone-look', async (fr, pg) => { const o = {};
      o.full = await fr.evaluate(c => { const cc = (0, eval)(c); T.atom(cc); T.add('O'); const m = T.msg(); T.atom(cc); return m; }, carbonyl);
      await fr.click('#check'); o.none = await fr.evaluate(() => ({fb: T.fb(), sa: document.getElementById('reveal').hidden}));
      await fr.evaluate(c => { T.tool('mark'); T.atom((0, eval)(c)); }, carbonyl); await fr.click('#check'); o.self = await fr.evaluate(() => T.fb());
      await fr.evaluate(c => { const cc = (0, eval)(c); T.atom(cc); T.nb(cc).filter(k => T.S().g.a[k].el === 'C').forEach(k => T.atom(k)); }, carbonyl); await fr.click('#check'); o.two = await fr.evaluate(() => T.fb());
      o.mid = (await pg.evaluate(() => msgs)).some(x => x.done);
      await fr.evaluate(c => { const cc = (0, eval)(c); T.atom(T.nb(cc).find(k => T.S().g.a[k].el === 'O')); }, carbonyl);
      o.marks = await fr.evaluate(() => atoms.filter(a => a.mk).map(a => a.s).sort().join(''));
      o.sa = await fr.evaluate(() => !document.getElementById('reveal').hidden); await fr.click('#check'); o.fb = await fr.evaluate(() => T.fb()); return o; });
    ok(/Look at the atoms bonded to the carbonyl carbon/.test(r.start.prompt) && r.start.tools.includes('mark') && r.start.atoms === 10, 'A.6 look: wrong start ' + JSON.stringify(r.start));
    ok(/no open hole/.test(r.full), 'A.6 look: an O on the carbonyl C was not refused: ' + r.full);
    ok(/Tap 🔍 Mark/.test(r.none.fb) && r.none.sa, 'A.6 look: an unmarked check was not a prompt: ' + JSON.stringify(r.none));
    ok(/carbonyl carbon itself/.test(r.self) && /more atoms than you marked/.test(r.two) && !r.mid, 'A.6 look: wrong marks were not refused: ' + r.self + ' | ' + r.two);
    ok(!r.sa && r.marks === 'CCO', 'A.6 look: Show Answer offered before 3 tries, or marks wrong: ' + JSON.stringify([r.sa, r.marks]));
    ok(r.msgs.some(x => x.done && x.id === 'propanone-try' && x.from === 'propanone' && !x.assisted), 'A.6 look: the three atoms bonded to the carbonyl C did not pass: ' + r.fb); }
  { const r = await change('?embed=1&mol=propanone-try&from=propanone', 'propanone-look-show', async fr => { for (let k = 0; k < 3; k++){ await fr.evaluate(c => { T.tool('mark'); const cc = (0, eval)(c); if (!T.S().g.a[cc].mk) T.atom(cc); }, carbonyl); await fr.click('#check'); }
      await fr.click('#reveal'); const m = await fr.evaluate(() => atoms.filter(a => a.mk).map(a => a.s).sort().join('')); await fr.click('#check'); return {m}; });
    ok(r.m === 'CCO' && r.msgs.some(x => x.done && x.assisted), 'A.6 look: Show Answer did not mark the three atoms and post assisted: ' + r.m); }
  /* Exp 15 A.2 (2026-12-03): the nucleotide from the student's ribose, with a phosphoric acid model (5-hole purple P) and an NH₃ model beside it.
     Changed by taps: back to deoxyribose, two condensations, two waters built from the removed atoms, then the lone pairs drawn. */
  const NUC = `window.N = { g: () => T.S().g, el: i => N.g().a[i].el, nb: i => T.nb(i),
    hOn: i => T.nb(i).find(k => N.g().a[k].el === 'H'),
    ringO: () => N.g().a.findIndex((x, i) => x.el === 'O' && T.nb(i).length === 2 && T.nb(i).every(k => N.g().a[k].el === 'C')),
    c1: () => T.nb(N.ringO()).find(k => T.nb(k).some(j => N.g().a[j].el === 'O' && j !== N.ringO())),
    c4: () => T.nb(N.ringO()).find(k => k !== N.c1()),
    c5: () => T.nb(N.c4()).find(k => N.g().a[k].el === 'C' && k !== N.ringO() && !T.nb(k).includes(N.ringO()) && T.nb(k).filter(j => N.g().a[j].el === 'H').length === 2),
    c2: () => T.nb(N.c1()).find(k => N.g().a[k].el === 'C'),
    oOn: i => T.nb(i).find(k => N.g().a[k].el === 'O' && k !== N.ringO()),
    P: () => N.g().a.findIndex(x => x.el === 'P'), N: () => N.g().a.findIndex(x => x.el === 'N'),
    rmOH: c => { T.tool('rm'); const o = N.oOn(c); T.atom(N.hOn(o)); T.atom(N.oOn(c)); },
    water: () => { T.tool('build'); T.add('O'); T.add('H'); T.add('H'); T.atom(N.g().a.length - 3); } };`;
  for (const waters of [false, true]) {
    const r = await change('?embed=1&mol=nucleotide&from=ribose', 'nucleotide' + (waters ? '' : '-no-water'), async fr => { await fr.evaluate(NUC);
      const o = {}; o.p = await fr.evaluate(() => ({holes: Kit3D.holesOf('P'), color: Kit3D.EL.P.color, ball: getComputedStyle(document.querySelector('.k3-tray [data-add="P"] .k3-ball') || document.body).backgroundImage}));
      /* the expanded-octet note for P (Dr. Dan 2026-12-03): under the tray, as the P button's tooltip, in the A.2 step, and when the P ball is picked */
      o.note = await fr.evaluate(() => { const nt = document.querySelector('.k3-note'), pb = document.querySelector('.k3-tray [data-add="P"]'); T.atom(N.P()); const pick = T.msg(); T.atom(N.P());
        return {tray: nt ? nt.textContent : '', title: pb ? pb.title : '', prompt: document.getElementById('prompt').textContent, pick}; });
      o.err = await fr.evaluate(waters => { try {
        N.rmOH(N.c2()); T.tool('build'); T.atom(N.c2()); T.add('H'); T.atom(N.c2());                     /* back to deoxyribose */
        T.tool('rm'); T.atom(N.hOn(N.oOn(N.c5())));                                                       /* the H of the C5′ –OH */
        const poh = T.nb(N.P()).find(k => N.g().a[k].el === 'O' && T.nb(k).length === 2); T.atom(N.hOn(poh)); /* an –OH of phosphoric acid */
        T.atom(T.nb(N.P()).find(k => N.g().a[k].el === 'O' && T.nb(k).length === 1 && Kit3D.bsum(N.g(), k) === 1));
        T.tool('build'); T.atom(N.oOn(N.c5())); T.atom(N.P());                                            /* O5′–P */
        const id1 = N.g().a[N.c1()].id, at = id => N.g().a.findIndex(x => x.id === id); N.rmOH(at(id1)); T.tool('rm'); T.atom(N.hOn(N.N())); T.tool('build'); T.atom(N.N()); T.atom(at(id1)); /* N–C1′ */
        if (waters){ N.water(); N.water(); } return ''; } catch (e) { return e.message; } }, waters);
      o.counts = await fr.evaluate(() => JSON.stringify(Kit3D.counts(N.g())));
      await fr.evaluate(LP); await fr.click('#check'); o.fb = await fr.evaluate(() => T.fb()); o.wide = await fr.evaluate(() => document.documentElement.scrollWidth);
      /* a 5-bond P is not marked wrong: its audit row reads 5 of 5 (expanded octet), every atom meets its trend, and no P bond-count message */
      o.audit = await fr.evaluate(() => { const g = currentGraph(), P = g.atoms.find(a => a.s === 'P'); renderOrganicBondAudit(g);
        return {bonds: bondOrder(g, P.id), usual: usualBonds(P).b, row: [...document.querySelectorAll('#audit tr')].map(tr => tr.textContent).find(t => /^P #/.test(t)) || '', budget: document.getElementById('budget').textContent, diag: diagnoseOrganicBonds()}; });
      /* the same model with P–O in place of P=O (4 bonds on P): the bond-count message names 5 for P and gives the note */
      o.four = await fr.evaluate(() => { const g = currentGraph(), P = g.atoms.find(a => a.s === 'P'), d = bonds.find(x => (x.a === P.id || x.b === P.id) && x.order === 2); d.order = 1; const r = diagnoseOrganicBonds(); d.order = 2; return r; });
      return o; });
    const OCT = /Phosphorus has 5 holes in this kit: in phosphate it makes 5 bonds \(P=O plus three P–O\), so it goes past the octet rule\. Elements in period 3 and below can do this\./;
    ok(OCT.test(r.note.tray) && OCT.test(r.note.title) && OCT.test(r.note.prompt) && OCT.test(r.note.pick), 'P note: missing from the tray, tooltip, A.2 step or pick message: ' + JSON.stringify([OCT.test(r.note.tray), OCT.test(r.note.title), OCT.test(r.note.prompt), r.note.pick]));
    if (waters) ok(r.audit.bonds === 5 && r.audit.usual === 5 && /5 \(expanded octet\)/.test(r.audit.row) && /P 5 \(past the octet\)/.test(r.audit.budget) && OCT.test(r.audit.budget) && !/^P #/.test(r.audit.diag), 'P with 5 bonds was flagged: ' + JSON.stringify(r.audit));
    if (waters) ok(/^P #\d+ currently has a total bond order of 4, but its usual neutral pattern is 5/.test(r.four) && OCT.test(r.four), 'P with 4 bonds: no expanded-octet message: ' + r.four);
    ok(/form a nucleotide/.test(r.start.prompt) && /other models beside it/.test(r.start.prompt) && r.start.atoms === 32, 'nucleotide: wrong start ' + JSON.stringify(r.start));
    ok(r.p.holes === 5 && r.p.color === 'purple' && /154, 85, 216/.test(r.p.ball), 'the P ball is not a purple 5-hole ball: ' + JSON.stringify(r.p));
    ok(!r.err, 'nucleotide: a kit step failed: ' + r.err + ' ' + r.counts);
    ok(r.msgs.some(x => x.done && x.id === 'nucleotide' && x.from === 'ribose') === waters, `nucleotide ${waters ? 'with' : 'without'} the two waters ${waters ? 'did not pass' : 'passed'}: ${r.fb} ${r.counts}`);
    ok(r.wide <= 376, 'nucleotide: wider than 375 px'); }
  { const r = await change('?embed=1&mol=trans-2-butene&from=cis-2-butene', 'trans-from-cis', async fr => { await fr.evaluate(() => T.kv('draw')); await fr.click('#check'); return {fb: await fr.evaluate(() => T.fb())}; });
    ok(!r.msgs.some(x => x.done), 'trans-2-butene: the unchanged cis model passed'); ok(/opposite sides/.test(r.start.prompt) && r.start.atoms === 12, 'trans: wrong start ' + JSON.stringify(r.start)); }
  for (const [where, good] of [['c2', true], ['c5', false]]) {
    const r = await change('?embed=1&mol=ribose&from=deoxyribose', 'ribose-' + where, async fr => { await fr.evaluate(where => { const g = T.S().g; T.tool('swapOH');
        const c = g.a.findIndex((x, i) => x.el === 'C' && T.nb(i).filter(k => g.a[k].el === 'H').length === 2 && T.nb(i).some(k => g.a[k].el === 'O') === (where === 'c5')); T.atom(T.nb(c).find(k => g.a[k].el === 'H')); }, where);
      await fr.evaluate(LP); await fr.click('#check'); return {fb: await fr.evaluate(() => T.fb())}; });
    ok(r.start.tools.includes('swapOH') && /C2′/.test(r.start.prompt), 'ribose: wrong start ' + JSON.stringify(r.start));
    ok(r.msgs.some(x => x.done && x.from === 'deoxyribose') === good, `ribose: H → OH on ${where} ${good ? 'did not pass' : 'passed'}: ${r.fb}`); }
  /* charged targets without from: no giveaway either */
  for (const id of ['glycine-zwitterion', 'glycine-anion', 'glycine-cation', 'methylammonium']) { const {ctx, fr} = await open('?embed=1&mol=' + id); await noGive(fr, id);
    await fr.evaluate(() => T.kv('draw')); await noGive(fr, id + ' (draw)'); await ctx.close(); }

  /* ---------- 6. normal play ---------- */
  { const ctx = await b.newContext({viewport: {width: 390, height: 844}}), pg = await ctx.newPage(), errs = []; await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort()); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(`${base}/index.html?course=3B&mode=expanded`); await pg.waitForTimeout(700);
    let s = await pg.evaluate(() => ({seg: !!document.querySelector('.kv-seg'), on: document.getElementById('exercise').classList.contains('kit-on'), stage}));
    if (s.stage === 0) { await pg.evaluate(() => { reveal(); }); await pg.click('#check'); await pg.waitForTimeout(200); s = await pg.evaluate(() => ({seg: !!document.querySelector('.kv-seg'), on: document.getElementById('exercise').classList.contains('kit-on'), stage})); }
    ok(s.seg && !s.on, '3B builder: the kit choice is missing or not second: ' + JSON.stringify(s));
    await pg.click('[data-kv="kit"]'); ok(await pg.evaluate(() => !!document.querySelector('#kitPanel .k3-stage') && document.getElementById('exercise').classList.contains('kit-on')), '3B builder: the kit view does not open');
    await pg.goto(`${base}/index.html`); await pg.waitForTimeout(600); ok(await pg.evaluate(() => !document.querySelector('.kv-seg')), '3A Lewis builder shows the kit');
    await pg.goto(`${base}/index.html?mode=geometry`); await pg.waitForTimeout(600);
    await pg.evaluate(() => reveal()); await pg.waitForTimeout(200);
    s = await pg.evaluate(() => ({canvas: document.querySelectorAll('#models canvas').length, svg: document.querySelectorAll('#models .k3-stage svg').length, lobes: document.querySelector('#models .k3-stage svg') ? document.querySelector('#models .k3-stage svg').innerHTML.split('stroke-dasharray="4 3"').length - 1 : -1, wide: document.documentElement.scrollWidth}));
    ok(!s.canvas && s.svg >= 1, 'VSEPR models are not kit-engine SVG: ' + JSON.stringify(s)); ok(s.wide <= 391, 'VSEPR models wider than the phone');
    const lpN = await pg.evaluate(() => q.g.atoms.find(a => a.id === q.centers[0]).lp);
    if (lpN){ ok(s.lobes > 0, 'lone pairs not drawn on the VSEPR model'); await pg.click(`[data-pairs="${await pg.evaluate(() => q.centers[0])}"]`);
      ok(await pg.evaluate(() => document.querySelector('#models .k3-stage svg').innerHTML.split('stroke-dasharray="4 3"').length - 1) === 0, 'Hide lone pairs did not hide them'); }
    await pg.click('#models [data-r3="r"]'); ok(true, '');
    errs.forEach(e => ok(false, 'normal play console: ' + e)); await ctx.close(); }

  console.log('phone heights (px, 375 frame): id kit-view draw-view');
  heights.forEach(h => console.log('  ' + h.join(' ')));
  await b.close(); srv.close(); console.log(n + ' kit checks: ' + (fails ? fails + ' FAILED' : 'all passed')); process.exit(fails ? 1 : 0); })();

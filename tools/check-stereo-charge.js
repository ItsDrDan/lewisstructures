#!/usr/bin/env node
/* Cis/trans and formal-charge checks for the lab builder (round C, 2026-12-02), in Chromium at a 375 px phone width:
   - cis-2-butene and trans-2-butene: the answer drawing (organicLayout) has the right geometry and passes; the mirror-image
     drawing (same atoms, bonds and lone pairs) fails with a hint that names the CH₃ groups and the double bond, and the hint
     never says where to put them; a drawing with the CH₃ groups in line with the C=C fails; Clean Up never flips a drawn
     arrangement (cis stays cis, trans stays trans).
   - charged species (zwitterion, anion, cation, methylammonium): the ± Charge tool shows; a right build with no charge marks
     fails; a wrong mark fails; the right marks pass; a neutral target shows no Charge tool.
   - every lab-only molecule (tag 'embed') stays out of every practice pool.
   Needs Playwright: NODE_PATH=/path/to/node_modules node tools/check-stereo-charge.js */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'};
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
(async () => { await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch(); let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
  const open = async id => { const ctx = await b.newContext({viewport: {width: 375, height: 760}}), pg = await ctx.newPage(), errs = [];
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort()); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(`${base}/index.html?embed=1&mol=${id}`); await pg.waitForTimeout(600);
    /* round D: the lab embed opens in the 🧊 Model kit view; these checks use the ✏️ Draw it tools */
    if (await pg.$('[data-kv="draw"]')) await pg.click('[data-kv="draw"]'); return {ctx, pg, errs}; };
  const fb = pg => pg.evaluate(() => document.getElementById('feedback').textContent);
  /* side of the second CH3 relative to the first, across the C=C: +1 same side (cis), -1 opposite (trans), 0 in line */
  const REL = `(()=>{const g=currentGraph(),m=matchGraph(g,q.g,null),[s1,c1,c2,s2]=q.g.stereo[0],P=i=>g.atoms.find(a=>a.id===m[i]),A=P(c1),B=P(c2),dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy),sd=p=>(dx*(p.y-A.y)-dy*(p.x-A.x))/L,x=sd(P(s1)),y=sd(P(s2));return Math.abs(x)<12||Math.abs(y)<12?0:Math.sign(x*y);})()`;
  for (const [id, want] of [['cis-2-butene', 1], ['trans-2-butene', -1]]) {
    const {ctx, pg, errs} = await open(id);
    await pg.evaluate(() => { const g = organicLayout(q.g, true); atoms = g.atoms; bonds = copy(q.g.bonds); draw(); });
    ok(await pg.evaluate(REL) === want, id + ': the answer drawing has the wrong geometry');
    await pg.click('#check'); ok(/correct/i.test(await fb(pg)), id + ': the right drawing did not pass: ' + await fb(pg));
    /* mirror image: reflect the C2 side across the C=C line */
    await pg.evaluate(() => { awarded = false; const g = organicLayout(Object.assign(copy(q.g), {stereo: [[...q.g.stereo[0].slice(0, 4), q.g.stereo[0][4] === 'cis' ? 'trans' : 'cis']]}), true); atoms = g.atoms; bonds = copy(q.g.bonds); draw(); });
    ok(await pg.evaluate(REL) === -want, id + ': could not make the wrong drawing');
    await pg.click('#check'); let t = await fb(pg);
    ok(/not (cis|trans)/.test(t) && /which side of the double bond each CH₃ is on/.test(t), id + ': wrong stereo did not fail with the side hint: ' + t);
    ok(!/same side|opposite/.test(t), id + ': the hint gives the answer away: ' + t);
    /* Clean Up keeps the wrong arrangement wrong (never flips a drawing) and the right one right */
    await pg.evaluate(() => cleanupDrawing()); ok(await pg.evaluate(REL) === -want, id + ': Clean Up flipped the wrong drawing');
    await pg.evaluate(() => { const g = organicLayout(q.g, true); atoms = g.atoms; bonds = copy(q.g.bonds); draw(); cleanupDrawing(); });
    ok(await pg.evaluate(REL) === want, id + ': Clean Up flipped the right drawing');
    /* in line with the C=C: no side, so it fails */
    await pg.evaluate(() => { const g = organicLayout(q.g, true); atoms = g.atoms; bonds = copy(q.g.bonds); const [s1, c1, c2, s2] = q.g.stereo[0], by = i => atoms.find(a => a.id === i), A = by(c1), B = by(c2);
      by(s1).x = A.x - (B.x - A.x); by(s1).y = A.y - (B.y - A.y); by(s2).x = B.x + (B.x - A.x); by(s2).y = B.y + (B.y - A.y); draw(); });
    await pg.click('#check'); t = await fb(pg); ok(/above or below the line of the double bond/.test(t), id + ': in-line drawing did not fail: ' + t);
    /* the hint button says the same, and Show Answer draws the right geometry */
    for (let i = 0; i < 2; i++) await pg.click('#check');
    await pg.click('#reveal'); ok(await pg.evaluate(REL) === want, id + ': Show Answer drew the wrong geometry');
    errs.forEach(e => ok(false, id + ' console: ' + e)); await ctx.close(); }
  for (const [id, charges] of [['glycine-zwitterion', {N: 1, O: -1}], ['glycine-anion', {O: -1}], ['glycine-cation', {N: 1}], ['methylammonium', {N: 1}]]) {
    const {ctx, pg, errs} = await open(id);
    ok(await pg.evaluate(() => !!document.querySelector('[data-tool="charge"]')), id + ': no Charge tool');
    await pg.evaluate(() => { const g = organicLayout(q.g, true); atoms = g.atoms.map(a => { const c = {...a}; delete c.q; return c; }); bonds = copy(q.g.bonds); draw(); });
    await pg.click('#check'); let t = await fb(pg); ok(/mark the formal charges/.test(t), id + ': unmarked charges passed: ' + t);
    /* wrong mark: put the charges on the wrong element (a C) */
    await pg.evaluate(() => { atoms.find(a => a.s === 'C').q = 1; draw(); });
    await pg.click('#check'); t = await fb(pg); ok(/charge mark does not match/.test(t), id + ': a wrong mark passed: ' + t);
    /* mark with the tool, by tapping: + once, − twice */
    await pg.evaluate(() => { atoms.forEach(a => delete a.q); draw(); });
    await pg.click('[data-tool="charge"]');
    const targets = await pg.evaluate(() => { const g = currentGraph(); return g.atoms.filter(a => formal(g, a)).map(a => [a.id, formal(g, a)]); });
    for (const [aid, c] of targets) for (let k = 0; k < (c > 0 ? 1 : 2); k++) await pg.evaluate(i => atomClick(i), aid);
    ok(targets.length === Object.values(charges).length, id + ': unexpected charged atoms ' + JSON.stringify(targets));
    await pg.click('#check'); t = await fb(pg); ok(/correct/i.test(t), id + ': right marks did not pass: ' + t);
    ok(await pg.evaluate(() => /[+−]/.test(document.getElementById('workspace').textContent)), id + ': no charge mark drawn');
    errs.forEach(e => ok(false, id + ' console: ' + e)); await ctx.close(); }
  { const {ctx, pg} = await open('glycine'); ok(await pg.evaluate(() => !document.querySelector('[data-tool="charge"]')), 'glycine: Charge tool shows for a neutral molecule');
    await ctx.close(); }
  { const ctx = await b.newContext(), pg = await ctx.newPage(); await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort()); await pg.goto(`${base}/index.html`); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const lab = ORGANIC_BANK.filter(x => x.embedOnly); const ids = new Set(lab.map(x => x.id)); const leaks = [];
      for (const m of ['lewis', 'geometry', 'polarity', 'expanded', 'condensed', 'skeletal']) { mode = m; course = '3B'; for (const f of Object.keys(ORGANIC_FAMILIES)) { organicFilters[m] = f; basePool().forEach(x => { if (ids.has(x.id)) leaks.push(m + ':' + x.name); }); } }
      return {n: lab.length, missing: Object.values(EMBED_MOLS).filter(nm => !ORGANIC_BANK.some(x => x.name === nm)), leaks: [...new Set(leaks)]}; });
    ok(r.n >= 23, 'expected at least 23 lab-only molecules, found ' + r.n); ok(!r.missing.length, 'EMBED_MOLS names not in the bank: ' + r.missing); ok(!r.leaks.length, 'lab-only molecules in practice pools: ' + r.leaks);
    await ctx.close(); }
  await b.close(); srv.close(); console.log(n + ' stereo/charge checks: ' + (fails ? fails + ' FAILED' : 'all passed')); process.exit(fails ? 1 : 0); })();

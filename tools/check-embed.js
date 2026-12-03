#!/usr/bin/env node
/* Lab embed checks (?embed=1&mol=<id>, used by the CHEM 3B virtual labs): for every lab molecule, in Chromium at a 375 px phone
   frame inside a parent page: the frame opens straight to that molecule's builder (no menus, scores or other modes, nothing wider
   than the frame), a wrong build posts no done message, Show Answer stays hidden until 3 tries, a correct build posts
   {source:'drdan-game',game:'lewisstructures',id,done:true}, the drawing survives a reload, and the page posts its height.
   The plain page (no embed) still opens the normal Lewis builder.
   Needs Playwright: NODE_PATH=/path/to/node_modules node tools/check-embed.js */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.json': 'application/json'};
const PARENT = `<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe id="f" title="game" style="width:375px;height:900px;border:0"></iframe>
<script>window.msgs=[];addEventListener('message',e=>{if(e.data&&e.data.source==='drdan-game')msgs.push(e.data)});document.getElementById('f').src='index.html'+location.search;</script>`;
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/parent.html') { r.writeHead(200, {'content-type': 'text/html'}); return r.end(PARENT); }
  if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const IDS = ['ethene', 'propene', 'cis-2-butene', 'cyclobutene', 'ethyne', 'ethanol', '2-propanol', 't-butyl-alcohol', 'salicylic-acid', '1-butanol', '2-butanol', '2-methyl-1-propanol', 'glycine', 'alanine', 'serine',
  /* round C (2026-12-02) */ 'trans-2-butene', 'ammonia', 'methylamine', 'dimethylamine', 'trimethylamine', 'aniline', 'isopropylamine', 'propylamine', 'ethylmethylamine', 'methylammonium',
  'glycine-zwitterion', 'glycine-anion', 'glycine-cation', 'valine', 'leucine', 'threonine', 'cysteine', 'methionine', 'aspartic-acid', 'asparagine', 'lysine', 'phenylalanine', 'tyrosine',
  /* 2026-12-03: instructor-check model steps */ 'propanal', 'propanone', 'acetic-acid', 'acetamide', 'methyl-acetate', 'deoxyribose', 'ribose', 'phosphoric-acid', 'nucleotide', 'propanone-try'];
(async () => { await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch(); let fails = 0, n = 0;
  const fail = (id, m) => { fails++; console.log('FAIL', id, m); };
  for (const id of IDS) { n++;
    const ctx = await b.newContext({viewport: {width: 400, height: 900}}), pg = await ctx.newPage(), errs = [];
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort());
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await pg.goto(`${base}/parent.html?embed=1&mol=${id}`); await pg.waitForTimeout(900);
    const fr = pg.frame({url: /index\.html/}); const msgs = () => pg.evaluate(() => msgs);
    const s = await fr.evaluate(() => ({cls: document.documentElement.className, course, mode, stage, hero: getComputedStyle(document.querySelector('.hero')).display, modes: getComputedStyle(document.getElementById('modePicker')).display,
      reveal: getComputedStyle(document.getElementById('reveal')).display==='none', title: document.getElementById('questionTitle').textContent, ws: !!document.getElementById('workspace'), wide: document.documentElement.scrollWidth}));
    if (s.cls !== 'embed' || s.course !== '3B' || s.mode !== 'expanded' || s.stage !== 1 || !s.ws) fail(id, 'did not open the builder: ' + JSON.stringify(s));
    if (s.hero !== 'none' || s.modes !== 'none') fail(id, 'menus still show');
    if (!s.reveal) fail(id, 'Show Answer visible before 3 tries');
    if (s.wide > 376) fail(id, 'frame content wider than 375 px: ' + s.wide);
    let m = await msgs(); if (!m.some(x => x.ready && x.id === id)) fail(id, 'no ready message'); if (!m.some(x => x.height > 200)) fail(id, 'no height message');
    /* wrong build: only the carbons */
    await fr.evaluate(() => { const g = organicLayout(q.g, true); atoms = g.atoms.filter(a => a.s === 'C'); bonds = g.bonds.filter(b => atoms.some(a => a.id === b.a) && atoms.some(a => a.id === b.b)); draw(); });
    for (let i = 0; i < 3; i++) await fr.click('#check');
    if ((await msgs()).some(x => x.done)) fail(id, 'a wrong build posted done');
    if (await fr.evaluate(() => getComputedStyle(document.getElementById('reveal')).display==='none')) fail(id, 'Show Answer still hidden after 3 tries');
    /* the drawing survives a reload */
    const before = await fr.evaluate(() => atoms.length); await fr.evaluate(() => location.reload()); await pg.waitForTimeout(900);
    const fr2 = pg.frame({url: /index\.html/}); if (await fr2.evaluate(() => atoms.length) !== before) fail(id, 'drawing lost on reload');
    /* correct build */
    await fr2.evaluate(() => { const g = organicLayout(q.g, true); atoms = g.atoms; bonds = copy(q.g.bonds); draw(); }); await fr2.click('#check'); await pg.waitForTimeout(100);
    m = await msgs(); const d = m.find(x => x.done);
    if (!d || d.id !== id || d.game !== 'lewisstructures' || d.assisted) fail(id, 'correct build did not post done: ' + JSON.stringify(d));
    errs.forEach(e => fail(id, 'console: ' + e)); await ctx.close(); }
  /* salicylic acid: the other alternating-bond ring is accepted too */
  { const ctx = await b.newContext(), pg = await ctx.newPage(); await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort());
    await pg.goto(`${base}/index.html?embed=1&mol=salicylic-acid`); await pg.waitForTimeout(700);
    if (!await pg.evaluate(() => { const g = q.alternatives[0]; atoms = organicLayout(g, true).atoms; bonds = copy(g.bonds); return !!validGraph(currentGraph()); })) fail('salicylic-acid', 'other Kekulé ring rejected'); n++; await ctx.close(); }
  /* normal players: no embed */
  { const ctx = await b.newContext(), pg = await ctx.newPage(); await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort());
    for (const qs of ['', '?mol=ethene', '?embed=1&mol=nonsense']) { n++; await pg.goto(`${base}/index.html${qs}`); await pg.waitForTimeout(600);
      const s = await pg.evaluate(() => ({cls: document.documentElement.className, mode, hero: getComputedStyle(document.querySelector('.hero')).display, lab: ORGANIC_BANK.filter(x => x.tags.includes('expanded') && x.embedOnly).length}));
      if (s.cls === 'embed' || s.hero === 'none' || s.mode !== 'lewis' || s.lab) fail('plain' + qs, JSON.stringify(s)); }
    await ctx.close(); }
  await b.close(); srv.close(); console.log(n + ' embed checks: ' + (fails ? fails + ' FAILED' : 'all passed')); process.exit(fails ? 1 : 0); })();

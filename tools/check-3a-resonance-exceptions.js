#!/usr/bin/env node
/* CHEM 3A resonance and octet exceptions (class-method alignment, batch 3, 2026-12-09).
   Opens the page in Chromium (Playwright) and checks, against an independent calculation written here:
   1. Pools: the 3A Resonance skill has exactly O3, NO2⁻, NO3⁻, CO3²⁻, SO2, SO3 and the 3A Octet Exceptions skill exactly BH3, BF3, NO,
      PCl5, SF6. Only Multiple Centers stays off in 3A. CHEM 1A pools are what they were (every tagged item except the 3A-only ones).
   2. Resonance: for each 3A species, the number of octet resonance structures is worked out here from the valence electrons (how many
      double bonds the octets need, and how many equivalent outer atoms can hold them) and must equal the Ch 6 KEY count
      (NO2⁻ 2, CO3²⁻ 3, SO3 3) and the game's answer. Every accepted form has the right electron total and an octet on every atom;
      the forms are all different. The game's check rejects a wrong count (with a why) and accepts the right one.
   3. Exceptions: each species is classified here from its electrons (odd total = radical; center below 8 = deficient octet;
      center above 8 = expanded octet) and must match the game's answer; the game's check rejects a wrong pick with that reason and
      accepts the right one.
   Needs Playwright: NODE_PATH=/path/to/node_modules node tools/check-3a-resonance-exceptions.js */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json'};
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
(async () => { await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), pg = await b.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.abort());
  await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html?course=3A`); await pg.waitForTimeout(800);
  const out = await pg.evaluate(() => {
    const fails = [], bad = m => { if (fails.length < 40) fails.push(m); }; let n = 0;
    const V = {H: 1, B: 3, C: 4, N: 5, O: 6, F: 7, P: 5, S: 6, Cl: 7};                      // valence electrons, written here
    const total = x => x.g.atoms.reduce((s, a) => s + V[a.s], 0) - (x.charge || 0);
    const placedE = g => g.bonds.reduce((s, b) => s + 2 * b.order, 0) + g.atoms.reduce((s, a) => s + 2 * a.lp + (a.u || 0), 0);
    const aroundE = (g, a) => g.bonds.filter(b => b.a === a.id || b.b === a.id).reduce((s, b) => s + 2 * b.order, 0) + 2 * a.lp + (a.u || 0);
    const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
    const sig = g => g.bonds.map(b => [Math.min(b.a, b.b), Math.max(b.a, b.b), b.order].join(':')).sort().join('|') + ';' + g.atoms.map(a => a.id + ':' + a.lp).join('|');
    const ids = (c, m) => { course = c; mode = m; return basePool().map(x => x.id).sort().join(','); };
    /* 1. pools */
    const RES = ['carbonate', 'nitrate', 'nitrite', 'ozone', 'so2-3a', 'so3-3a'], EXC = ['bf3', 'bh3', 'no', 'pcl5', 'sf6'];
    if (ids('3A', 'resonance') !== RES.join(',')) bad('3A resonance pool: ' + ids('3A', 'resonance'));
    if (ids('3A', 'exceptions') !== EXC.join(',')) bad('3A exceptions pool: ' + ids('3A', 'exceptions'));
    if (ids('3A', 'large')) bad('3A Multiple Centers pool is not empty');
    for (const m of ['lewis', 'geometry', 'polarity', 'large', 'exceptions', 'resonance']) {
      const want = BANK.filter(x => !x.organic && x.tags.includes(m) && !x.only3A).map(x => x.id).sort().join(',');
      if (ids('1A', m) !== want) bad('1A ' + m + ' pool changed');
      if (ids('1A', m).split(',').some(i => ['so2-3a', 'so3-3a', 'bh3'].includes(i))) bad('1A ' + m + ' pool has a 3A-only item'); }
    course = '3A'; renderModes();
    for (const [id, on] of [['large', false], ['exceptions', true], ['resonance', true]]) { const btn = document.querySelector(`#modes [data-mode="${id}"]`);
      if (!btn || btn.disabled === on) bad(`3A ${id} button ${on ? 'disabled' : 'enabled'}`); if (btn && on && /CHEM 1A/.test(btn.textContent)) bad(`3A ${id} button still says CHEM 1A`); }
    /* 2. resonance */
    const KEY = {nitrite: 2, carbonate: 3, 'so3-3a': 3};                                   // Chapter 6 KEY
    const WL = () => { const W = win, L = lose; let last = null; win = t => { last = ['win', t]; }; lose = t => { last = ['lose', t]; }; return {get: () => last, done: () => { win = W; lose = L; }}; };
    course = '3A'; mode = 'resonance';
    for (const x of basePool()) { n++;
      const T = total(x), c = x.g.atoms[0], term = x.g.atoms.slice(1);
      if (term.some(a => a.s !== term[0].s)) { bad(x.id + ': outer atoms differ, count not computed'); continue; }
      let k = -1; for (let d = 0; d <= term.length; d++) { const bondE = 2 * (term.length + d), termLone = d * 4 + (term.length - d) * 6, cLone = 8 - bondE; if (cLone >= 0 && bondE + termLone + cLone === T) k = d; }
      const count = k > 0 ? choose(term.length, k) : 1;
      if (KEY[x.id] && KEY[x.id] !== count) bad(`${x.formula}: worked-out count ${count}, key ${KEY[x.id]}`);
      q = x; if (resCount3A() !== count) bad(`${x.formula}: game count ${resCount3A()}, worked-out ${count}`);
      const forms = [x.g, ...(x.alternatives || [])];
      if (forms.length !== count) bad(`${x.formula}: ${forms.length} accepted forms, ${count} structures`);
      if (new Set(forms.map(sig)).size !== forms.length) bad(`${x.formula}: two accepted forms are the same`);
      for (const g of forms) { if (placedE(g) !== T) bad(`${x.formula}: a form places ${placedE(g)} e⁻, total is ${T}`);
        for (const a of g.atoms) if (aroundE(g, a) !== 8) bad(`${x.formula}: ${a.s}#${a.id} has ${aroundE(g, a)} e⁻ in a form`);
        resMap = null; if (!validGraph(g)) bad(`${x.formula}: the game rejects one of its own forms`); }
      /* the check, as a student: two saved forms, then the count */
      stage = 1; renderQuestion(); const sel = document.getElementById('resCount'); if (!sel) { bad(x.formula + ': no count question in 3A'); continue; }
      saved = [forms[0], forms[1]]; const t = WL();
      for (const v of ['1', '2', '3', '4']) { sel.value = v; check(); const r = t.get(); n++;
        if (v === String(count) ? r[0] !== 'win' || !r[1].includes('Yes, ' + count) : r[0] !== 'lose' || !r[1]) bad(`${x.formula}: count ${v} gave ${r && r[0]}`); }
      t.done(); }
    course = '1A'; q = BANK.find(x => x.id === 'nitrate'); mode = 'resonance'; stage = 1; renderQuestion(); if (document.getElementById('resCount')) bad('1A resonance shows the 3A count question');
    /* 3. exceptions */
    course = '3A'; mode = 'exceptions';
    for (const x of basePool()) { n++;
      const T = total(x), cen = x.g.atoms.find(a => a.s !== 'O') || x.g.atoms[0], ce = aroundE(x.g, cen);
      const want = T % 2 ? 'Odd-electron radical' : ce < 8 ? 'Electron-deficient' : ce > 8 ? 'Expanded valence' : null;
      if (x.exception !== want) bad(`${x.formula}: game ${x.exception}, worked-out ${want} (${T} e⁻, ${ce} around ${cen.s})`);
      if (placedE(x.g) !== T) bad(`${x.formula}: answer places ${placedE(x.g)} e⁻, total is ${T}`);
      q = x; stage = 1; resMap = null; atoms = arrange(x.g).atoms; bonds = JSON.parse(JSON.stringify(x.g.bonds)); renderQuestion();
      const sel = document.getElementById('exceptionChoice'), t = WL();
      /* 2026-12-10: a blank or first wrong pick only says to count (no answer leak); the second wrong pick names the exception */
      excMiss = 0; let wrongs = 0;
      const word = {'Electron-deficient': 'deficient octet', 'Odd-electron radical': 'radical', 'Expanded valence': 'expanded octet'}[want];
      sel.value = ''; check(); { const r = t.get(); n++; if (r[0] !== 'lose' || r[1].includes(word) || !/count the electrons/.test(r[1])) bad(`${x.formula}: blank pick gave ${r && r[0]}: ${r && r[1]}`); }
      for (const v of ['Electron-deficient', 'Odd-electron radical', 'Expanded valence'].filter(v => v !== want).concat([want])) { sel.value = v; check(); const r = t.get(); n++;
        if (v !== want) wrongs++;
        const ok = v === want ? r[0] === 'win' && r[1].includes(word) : wrongs === 1 ? r[0] === 'lose' && !r[1].includes(word) && /count the electrons/.test(r[1]) : r[0] === 'lose' && r[1].includes(word);
        if (!ok) bad(`${x.formula}: pick ${v} (wrong #${wrongs}) gave ${r && r[0]}: ${r && r[1]}`); }
      t.done();
      if (![...sel.options].some(o => /Deficient octet/.test(o.textContent))) bad('3A exception choices are not in class words'); }
    course = '3A'; mode = 'lewis';
    return {fails, n};
  });
  errs.forEach(e => out.fails.push('page error: ' + e));
  await b.close(); srv.close();
  out.fails.forEach(m => console.log('FAIL', m));
  console.log(out.fails.length ? out.fails.length + ' failure(s)' : `OK: ${out.n} 3A resonance and octet-exception answers match the worked-out counts and the Ch 6 key; 1A pools unchanged`);
  process.exit(out.fails.length ? 1 : 0); })();

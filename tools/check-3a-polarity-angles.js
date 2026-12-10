#!/usr/bin/env node
/* CHEM 3A bond categories and ideal bond angles (batch 2, 2026-12-09).
   Opens the page in Chromium (Playwright) and checks, against an independent calculation written here:
   1. Polarity Lab, every bank molecule in CHEM 3A, 1A and 3B: each bond's category. 3A uses three categories with the class
      cutoffs (0.4 or less nonpolar covalent, more than 0.4 up to 2.0 polar covalent, more than 2.0 ionic; C–H = 0.4 is nonpolar);
      1A and 3B keep two (0.4 or less nonpolar, else polar). Spot checks: 3A Si–F (2.2) Ionic, P–F (2.0) Polar, C–H Nonpolar;
      1A Be–F (2.5) Polar. The 3A dropdown offers Ionic; 1A does not. A 3A molecule with an ionic bond explains it (polarReason).
   2. Periodic-trend "Nonpolar, polar or ionic bond?" (3A): 600 questions; the answer matches the independent cutoffs, there are
      three choices, and every wrong choice has its own why-not.
   3. VSEPR Shapes (3A): every center's ideal bond angle matches the class chart from its shape (linear 180°, trigonal planar 120°,
      tetrahedral 109.5°, trigonal pyramidal < 109.5°, bent < 109.5° from 4 groups / < 120° from 3); the choices never hold "107°"
      next to "< 109.5°"; every wrong choice has a why-not; 1A shows no angle field.
   Needs Playwright: NODE_PATH=/path/to/node_modules node tools/check-3a-polarity-angles.js */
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
    const fails = []; let n = 0; const bad = m => { if (fails.length < 30) fails.push(m); };
    const cat = (c, d) => d <= 0.4 + 1e-9 ? 'Nonpolar covalent' : (c === '3A' && d > 2.0 + 1e-9 ? 'Ionic' : 'Polar covalent');
    const spot = {'3A': {'F-Si': 'Ionic', 'F-P': 'Polar covalent', 'C-H': 'Nonpolar covalent'}, '1A': {'Be-F': 'Polar covalent', 'C-H': 'Nonpolar covalent'}};
    const seen = {};
    for (const c of ['3A', '1A', '3B']) { course = c; applyCourseEN(); mode = 'polarity';
      for (const x of basePool()) { q = x; n++;
        for (const bt of bondTypes()) { const d = +Math.abs(ELEMENTS[bt.a].en - ELEMENTS[bt.b].en).toFixed(1), want = cat(c, d), got = bondCategory(bt.delta), key = [bt.a, bt.b].sort().join('-');
          if (got !== want) bad(`${c} ${x.formula} ${key}: game ${got}, cutoffs give ${want} (ΔEN ${d})`);
          if (spot[c] && spot[c][key]) { seen[c + key] = 1; if (got !== spot[c][key]) bad(`${c} ${key} should be ${spot[c][key]}, got ${got}`); }
          if (c === '3A' && got === 'Ionic' && !/ionic/.test(polarReason())) bad(`3A ${x.formula}: the reason never explains the ionic bond`); } }
      if (c === '3B') continue;
      const opts = BOND_CATS(); if (c === '3A' ? !opts.includes('Ionic') || opts.length !== 3 : opts.includes('Ionic')) bad(`${c} bond-category choices: ${opts}`); }
    for (const k of ['3AF-Si', '3AF-P', '3AC-H', '1ABe-F']) if (!seen[k]) bad('spot check never met: ' + k);
    /* 3A bond-category why-nots */
    course = '3A'; applyCourseEN();
    for (const d of [0, 0.4, 0.5, 1.9, 2.0, 2.1, 2.2, 3.1]) { const w = bondCategory(d); for (const p of BOND_CATS()) if (p !== w) { const t = bondCatWhy3A(p, w, d); if (!t || !t.includes('ΔEN = ' + d.toFixed(1))) bad(`bond-category why-not ${p} vs ${w} at ${d}: ${t}`); } }
    /* 2. periodic-trend three-way question */
    let ion = 0;
    for (let i = 0; i < 600; i++) { const t = genClass(); n++;
      const [a, c2] = t.marks.length === 2 ? t.marks : [t.marks[0], t.marks[0]], d = +Math.abs(ELEMENTS[a].en - ELEMENTS[c2].en).toFixed(1), want = {'Nonpolar covalent': 'nonpolar', 'Polar covalent': 'polar', 'Ionic': 'ionic'}[cat('3A', d)];
      if (t.answer !== want) bad(`trend ${a}–${c2}: answer ${t.answer}, cutoffs give ${want} (ΔEN ${d})`);
      if (t.options.length !== 3) bad(`trend ${a}–${c2}: ${t.options.length} choices`);
      if (t.answer === 'ionic') ion++;
      for (const [v] of t.options) if (v !== t.answer) { const w = classWhy3A(v, t); if (!w || !w.includes('ΔEN = ')) bad(`trend ${a}–${c2} why-not for ${v}: ${w}`); } }
    if (ion < 60) bad(`only ${ion} ionic trend questions in 600`);
    /* 3. ideal bond angles */
    const chart = (shape, groups) => ({'Linear': '180°', 'Trigonal planar': '120°', 'Tetrahedral': '109.5°', 'Trigonal pyramidal': '< 109.5°', 'Bent': groups === 4 ? '< 109.5°' : '< 120°'})[shape];
    if (ANGLE_OPTS_3A.some(o => /107/.test(o))) bad('angle choices include 107°');
    if (!ANGLE_OPTS_3A.includes('< 109.5°')) bad('angle choices are missing < 109.5°');
    course = '3A'; applyCourseEN(); mode = 'geometry'; let centers = 0;
    for (const x of basePool()) { q = x; for (const id of x.centers) { const v = geometryFor(x.g, id), want = chart(v.shape[1], v.domains); centers++; n++;
      if (!want) { bad(`${x.formula} #${id}: shape ${v.shape[1]} (${v.domains} groups) is not on the 3A chart`); continue; }
      if (angleWant(v) !== want) bad(`${x.formula} #${id} ${v.shape[1]}: game ${angleWant(v)}, chart ${want}`);
      for (const o of ANGLE_OPTS_3A) if (o !== want) { const w = angleWhy3A(o, v); if (!w || !w.includes(want)) bad(`${x.formula} #${id} why-not for ${o}: ${w}`); } } }
    q = basePool()[0]; renderGeometry(); if (!document.querySelector('[id^="ang-"]')) bad('3A VSEPR Shapes shows no ideal bond angle field');
    course = '1A'; applyCourseEN(); q = basePool()[0]; renderGeometry(); if (document.querySelector('[id^="ang-"]')) bad('1A VSEPR Shapes shows the 3A angle field');
    course = '3A'; applyCourseEN();
    return {fails, n, centers};
  });
  errs.forEach(e => out.fails.push('page error: ' + e));
  await b.close(); srv.close();
  out.fails.forEach(m => console.log('FAIL', m));
  console.log(out.fails.length ? out.fails.length + ' failure(s)' : `OK: ${out.n} bond/angle answers match the class cutoffs and chart (${out.centers} 3A centers; 1A/3B keep two bond categories)`);
  process.exit(out.fails.length ? 1 : 0); })();

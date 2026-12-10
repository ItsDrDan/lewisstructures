#!/usr/bin/env node
/* Nothing covers Check Answer or Help (2026-12-02, found on a real iPhone at 402 px: the site-wide floating 💬 Feedback button
   from games/brand/feedback.js sat on the right end of "💡 Help" in the pinned bar).
   Opens the page top-level (not framed, so feedback.js adds its floating button) at 375 and 402 px, in normal play (3A Lewis,
   3B Expanded) and in the lab embed (?embed=1&mol=cis-2-butene), with the real brand/embed.js + feedback.js served from
   github/games. For #check and #hint it probes a grid of points across each button: the top element there must be the button.
   In embed mode the floating button must not show at all.
   Since games commit f9c2735 (2026-12-09) the floating Feedback pill is turned off site-wide, so it is no longer required:
   when it is absent the Check Answer / Help probe still runs; if it ever comes back, it must stay on screen and clear of the bar.
   Needs Playwright: NODE_PATH=/path/to/node_modules node tools/check-overlap.js */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BRAND = path.join(ROOT, '..', 'games', 'brand');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json'};
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const CASES = [['3A Lewis', '', false], ['3B Expanded', '?course=3B', false], ['embed cis-2-butene', '?embed=1&mol=cis-2-butene', true]];
(async () => { await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  if (!fs.existsSync(path.join(BRAND, 'feedback.js'))) { console.log('FAIL: github/games/brand/feedback.js not found'); process.exit(1); }
  const b = await chromium.launch(); let fails = 0, n = 0; const fail = (c, m) => { fails++; console.log('FAIL', c, m); };
  for (const w of [375, 402]) for (const [name, qs, embed] of CASES) { n++; const tag = `${name} @${w}px`;
    const ctx = await b.newContext({viewport: {width: w, height: 760}, hasTouch: true, isMobile: true}), pg = await ctx.newPage();
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => { const m = /itsdrdan\.github\.io\/games\/brand\/(embed|feedback)\.js/.exec(rt.request().url());
      if (m) return rt.fulfill({status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(BRAND, m[1] + '.js'))}); return rt.abort(); });
    await pg.goto(base + '/index.html' + qs); await pg.waitForTimeout(1200);
    if (!embed && qs) { /* 3B Expanded: pick the expanded builder */ await pg.evaluate(() => { const x = document.querySelector('[data-mode=expanded]'); if (x) x.click(); }); await pg.waitForTimeout(400); }
    const flt = await pg.evaluate(() => { const f = document.querySelector('.ddfb-float'); return f ? getComputedStyle(f).display !== 'none' && !f.classList.contains('gone') : false; });
    if (embed && flt) fail(tag, 'the floating Feedback button shows in the lab embed');
    const hasPill = !embed && !!await pg.$('.ddfb-float'); /* optional now: the pill is off site-wide (games f9c2735) */
    /* put the pinned bar at the bottom of the screen: scroll so the builder runs past the bottom edge */
    await pg.evaluate(() => { const c = document.getElementById('check'), p = document.getElementById('practice'); scrollTo(0, Math.max(0, p.getBoundingClientRect().top + scrollY + 40)); });
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => { const out = [];
      for (const id of ['check', 'hint']) { const el = document.getElementById(id); if (!el || !el.offsetParent) { out.push(id + ' not shown'); continue; }
        const r = el.getBoundingClientRect(); if (r.bottom > innerHeight + 1 || r.top < 0) { out.push(`${id} off screen (${Math.round(r.top)}–${Math.round(r.bottom)})`); continue; }
        for (const fx of [.04, .25, .5, .75, .96]) for (const fy of [.15, .5, .85]) { const x = r.left + r.width * fx, y = r.top + r.height * fy, t = document.elementFromPoint(x, y);
          if (!t || !(t === el || el.contains(t))) { out.push(`${id} covered at (${Math.round(x)},${Math.round(y)}) by ${t ? t.tagName + '.' + (t.className && t.className.baseVal !== undefined ? t.className.baseVal : t.className) : 'nothing'}`); break; } } }
      return out; });
    bad.forEach(m => fail(tag, m));
    /* the floating button itself stays fully on screen and clear of the bar in normal play */
    /* feedback.js moves the pill 120 ms after a scroll; on a busy machine (all checks running at once) that can land
       after a single look, so keep looking for up to 3 s and judge the last look */
    if (hasPill) { let o; for (let t = 0; t < 15; t++) { o = await pg.evaluate(() => { const f = document.querySelector('.ddfb-float').getBoundingClientRect(), a = document.querySelector('#practice .actions').getBoundingClientRect();
      return {inView: f.top >= 0 && f.bottom <= innerHeight, overlap: !(f.bottom <= a.top || f.top >= a.bottom || f.right <= a.left || f.left >= a.right)}; });
      if (o.inView && !o.overlap) break; await pg.waitForTimeout(200); }
      if (!o.inView) fail(tag, 'floating Feedback button off screen'); if (o.overlap) fail(tag, 'floating Feedback button overlaps the pinned Check Answer / Help bar'); }
    await ctx.close(); }
  await b.close(); srv.close(); console.log(n + ' overlap checks: ' + (fails ? fails + ' FAILED' : 'all passed')); process.exit(fails ? 1 : 0); })();

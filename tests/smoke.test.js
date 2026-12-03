const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'),
  path = require('path');
const { start, open, fixture, load, state, ROOT } = require('./helpers');

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});

test('a blank start loads with no errors and shows the empty hint', async () => {
  const p = await open(env);
  const s = await state(p);
  assert.equal(s.nodes, 0);
  assert.equal(await p.evaluate(() => !document.querySelector('#tEmpty').hidden), true, 'empty hint is shown');
  assert.deepEqual(p.errs, []);
});

test('it works offline: nothing is requested from outside the site', async () => {
  const p = await open(env);
  await p.waitForTimeout(400);
  assert.deepEqual(p.external, []);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(
    !/fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs|unpkg|jsdelivr/.test(html),
    'index.html links nothing external'
  );
});

test('the Bible example loads in both views and switches between them', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  assert.equal((await state(p)).nodes, 711);
  await p.click('#tabTl');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__gtm.UI.view), 'timeline');
  assert.ok((await p.evaluate(() => document.querySelectorAll('#gchart .it').length)) > 0, 'timeline draws bars');
  await p.click('#tabTree');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__gtm.UI.view), 'tree');
  assert.ok((await p.evaluate(() => document.querySelectorAll('#gNodes .nd').length)) > 0, 'tree draws people');
  assert.deepEqual(p.errs, []);
});

test('install files are consistent', () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.ok(man.name && man.start_url !== undefined && man.icons.length);
  for (const i of man.icons) assert.ok(fs.existsSync(path.join(ROOT, i.src)), 'missing icon ' + i.src);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /const V='gtm-[0-9a-f]{10}';/, 'sw cache name is the build hash');
  for (const f of sw
    .match(/'\.\/[^']*'/g)
    .map(s => s.slice(3, -1))
    .filter(Boolean))
    assert.ok(fs.existsSync(path.join(ROOT, f)), 'sw lists a missing file ' + f);
});

test('the left panel lists Groups, then Circles, then Tags, then Lines', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  const order = await p.evaluate(() =>
    ['secFams', 'secCircles', 'secTags', 'legend'].map(id =>
      Math.round(document.getElementById(id).getBoundingClientRect().top)
    )
  );
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
    'top positions run down the panel in that order: ' + order
  );
  assert.equal(new Set(order).size, 4);
  const heads = await p.evaluate(() =>
    [...document.querySelectorAll('#secFams h2, #secCircles h2, #secTags h2, #legend')].map(
      e => e.id || e.textContent.trim().toLowerCase()
    )
  );
  assert.match(heads[0], /group/);
  assert.match(heads[1], /circle/);
  assert.deepEqual(p.errs, []);
});

test('the left panel scrolls with the wheel or touchpad wherever the pointer is: groups, circles, tags and lines', async () => {
  const p = await open(env, { w: 1300, h: 800 });
  await load(p, fixture('bible-current.json'));
  await p.waitForTimeout(300);
  const range = await p.evaluate(() => {
    const s = document.querySelector('#rail .scroll');
    return s.scrollHeight - s.clientHeight;
  });
  assert.ok(range > 250, 'set-up: the panel is longer than the screen (' + range + 'px)');
  const stuck = [];
  for (const from of [0, Math.floor(range / 3)])
    for (let y = 60; y < 780; y += 40) {
      await p.evaluate(s => {
        document.querySelector('#rail .scroll').scrollTop = s;
        document.querySelector('#famList').scrollTop = 0;
      }, from);
      // Work out what is under the pointer before wheeling, because the panel moves afterwards.
      const where = await p.evaluate(
        ([x, yy]) => {
          const e = document.elementFromPoint(x, yy),
            sec = e && e.closest('.sec');
          return { inList: !!(e && e.closest('#famList')), name: ((sec && sec.id) || 'panel') + ' at ' + yy };
        },
        [110, y]
      );
      await p.mouse.move(110, y);
      await p.mouse.wheel(0, 120);
      await p.waitForTimeout(100);
      // Over the groups list the list itself scrolls first; everywhere else the panel does.
      const moved = await p.evaluate(
        ([inList, f]) =>
          inList
            ? document.querySelector('#famList').scrollTop > 0
            : document.querySelector('#rail .scroll').scrollTop > f,
        [where.inList, from]
      );
      if (!moved) stuck.push(where.name + ' (from ' + from + ')');
    }
  assert.deepEqual(stuck, [], 'the wheel did nothing over: ' + stuck.join('; '));
  assert.deepEqual(p.errs, []);
});

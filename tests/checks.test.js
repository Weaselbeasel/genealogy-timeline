/* Date checks and lineage order. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, open, load, node, blankData } = require('./helpers');

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});

const family = () =>
  blankData(
    [
      node('p', 'Parent', 1800, 1870),
      node('k1', 'Early Child', 1790, 1850),
      node('k2', 'Fine Child', 1830, 1890),
      node('g', 'Grandchild', 1860, 1930),
    ],
    [
      { id: 'e1', a: 'p', b: 'k1', type: 'child' },
      { id: 'e2', a: 'p', b: 'k2', type: 'child' },
      { id: 'e3', a: 'k2', b: 'g', type: 'child' },
    ]
  );

test('a child dated before their parent is flagged, and the flag clears when the date is fixed', async () => {
  const p = await open(env);
  await load(p, family());
  await p.waitForTimeout(200);
  const text = () => p.evaluate(() => document.querySelector('#secChecks').innerText);
  assert.match(await text(), /Early Child/, 'the early child is listed');
  assert.doesNotMatch(await text(), /Fine Child/, 'a correct pair is not listed');
  await p.evaluate(() => {
    window.__gtm.S().nodes.find(n => n.id === 'k1').s = 1810;
    window.__gtm.load(JSON.parse(JSON.stringify(window.__gtm.S())));
  });
  await p.waitForTimeout(200);
  assert.doesNotMatch(await text(), /Early Child/, 'the flag clears');
  assert.deepEqual(p.errs, []);
});

test('lineage order puts each parent above their children, and children under the right parent', async () => {
  const p = await open(env);
  await load(p, family());
  await p.click('#tabTl');
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    const s = document.querySelector('#grp');
    s.value = 'lineage';
    s.dispatchEvent(new Event('change'));
  });
  await p.waitForTimeout(250);
  const y = await p.evaluate(() => {
    const o = {};
    document.querySelectorAll('#gchart .it').forEach(g => {
      const b = g.querySelector('rect.bar,polygon').getBBox();
      o[g.dataset.id] = b.y;
    });
    return o;
  });
  assert.ok(y.p < y.k1 && y.p < y.k2, 'the parent is above both children');
  assert.ok(y.k2 < y.g, 'the grandchild sits below their parent');
  assert.deepEqual(p.errs, []);
});

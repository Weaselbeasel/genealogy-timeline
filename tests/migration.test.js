/* Old saved files must keep loading. Each fixture is a file shape an earlier version wrote. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, open, fixture, load, state, node, blankData } = require('./helpers');

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});
const HEX = /^#[0-9a-f]{6}$/i;
const model = p => p.evaluate(() => JSON.parse(JSON.stringify(window.__gtm.S())));

test('v30 file with family nodes, group nodes and fixed lineage fields', async () => {
  const raw = fixture('saved-v30-with-family-nodes.json');
  const kinds = raw.nodes.reduce((a, n) => ((a[n.kind] = (a[n.kind] || 0) + 1), a), {});
  assert.equal(kinds.family, 1);
  assert.equal(kinds.group, 44);
  const p = await open(env);
  await load(p, raw);
  const S = await model(p);
  assert.ok(
    S.nodes.every(n => n.kind === 'individual'),
    'every node is an ordinary person now'
  );
  assert.equal(S.nodes.length, raw.nodes.length - 1, 'only the family node is removed');
  assert.equal(S.families.length, 45, 'one group per old family or group node');
  for (const f of S.families) {
    assert.ok(HEX.test(f.color), 'group colour ' + f.color);
    assert.ok(f.origins.length >= 0);
  }
  const ids = new Set(S.nodes.map(n => n.id));
  assert.ok(
    S.edges.every(e => ids.has(e.a) && ids.has(e.b)),
    'no connection points at a removed node'
  );
  const groupNodes = raw.nodes.filter(n => n.kind === 'group');
  for (const g of groupNodes) {
    const f = S.families.find(x => x.name === g.name && x.origins.length === 1 && x.origins[0] === g.id);
    assert.ok(f, 'group node "' + g.name + '" stays in the tree and starts a same-named group');
  }
  assert.deepEqual(
    S.lineTypes.map(l => l.name).sort(),
    ['Blood line', 'Legal line'],
    'fixed lineage fields become two named lines'
  );
  assert.equal(S.edges.filter(e => e.lineage).length, 0, 'the old lineage field is gone');
  assert.equal(
    S.edges.filter(e => e.line).length,
    raw.edges.filter(e => e.lineage).length,
    'each coloured connection keeps its line'
  );
  assert.ok(
    S.edges.filter(e => e.line).every(e => S.lineTypes.some(l => l.id === e.line)),
    'every line a connection uses exists'
  );
  assert.deepEqual(p.errs, []);
});

test('loading, saving and loading again changes nothing', async () => {
  for (const name of ['saved-v30-with-family-nodes.json', 'bible-current.json']) {
    const p = await open(env);
    await load(p, fixture(name));
    const a = await model(p);
    delete a.collapsed;
    await load(p, JSON.parse(JSON.stringify(await model(p))));
    const b = await model(p);
    delete b.collapsed;
    assert.equal(b.nodes.length, a.nodes.length, name + ' nodes');
    assert.equal(b.edges.length, a.edges.length, name + ' edges');
    assert.deepEqual(
      b.families.map(f => [f.name, f.origins, f.manual]),
      a.families.map(f => [f.name, f.origins, f.manual]),
      name + ' groups'
    );
    assert.deepEqual(p.errs, []);
  }
});

test('colours from a file are only accepted as #rrggbb', async () => {
  const p = await open(env);
  await load(
    p,
    blankData([node('a', 'A'), node('b', 'B')], [{ id: 'e1', a: 'a', b: 'b', type: 'child', line: 'L1' }], {
      circles: [
        { id: 'c1', name: 'Bad', color: 'red;background:url(//x)' },
        { id: 'c2', name: 'Good', color: '#112233' },
      ],
      families: [{ id: 'f1', name: 'G', color: 'url(javascript:1)', origins: ['a'], manual: [], excl: [], notes: '' }],
      lineTypes: [{ id: 'L1', name: 'Line', color: '"><x>', dash: 'solid', w: 2 }],
    })
  );
  const S = await model(p);
  assert.ok(S.circles.every(c => HEX.test(c.color)));
  assert.equal(S.circles[1].color, '#112233');
  assert.ok(S.families.every(f => HEX.test(f.color)));
  assert.ok(S.lineTypes.every(l => HEX.test(l.color)));
});

test('a v1 file gets its known fixes (Adah and Elon, Esau as spouse)', async () => {
  const p = await open(env);
  const d = blankData(
    [node('ad', 'Adah (Basemath)'), node('el', 'Elon'), node('es', 'Esau (Edom)')],
    [
      { id: 'x', a: 'ad', b: 'el', type: 'child' },
      { id: 'y', a: 'es', b: 'ad', type: 'child' },
    ]
  );
  delete d.v;
  await load(p, d);
  const S = await model(p);
  assert.equal(S.v, 3, 'brought up to the current file format');
  assert.deepEqual(
    S.edges.find(e => e.id === 'x') && [S.edges.find(e => e.id === 'x').a, S.edges.find(e => e.id === 'x').b],
    ['el', 'ad']
  );
  assert.equal(S.edges.find(e => e.id === 'y').type, 'spouse');
});

test('a bare minimum file loads, and a wrong file is refused without damage', async () => {
  const p = await open(env);
  await load(p, { nodes: [{ id: 'a', name: 'Solo' }], edges: [] });
  const S = await model(p);
  assert.equal(S.nodes[0].kind, 'individual');
  assert.deepEqual(S.nodes[0].tags, []);
  assert.equal(S.nodes[0].s, null);
  assert.ok(Array.isArray(S.families) && Array.isArray(S.lineTypes) && Array.isArray(S.events));
  const msg = await p.evaluate(() => {
    try {
      window.__gtm.load({ hello: 1 });
      return '';
    } catch (e) {
      return e.message;
    }
  });
  assert.match(msg, /does not look like/);
  assert.equal((await state(p)).nodes, 1, 'the open tree is untouched');
  assert.deepEqual(p.errs, []);
});

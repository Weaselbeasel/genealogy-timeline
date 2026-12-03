/* The group editor and the group controls. A change in v21 silently killed the editor's listeners; these tests use the real buttons and fields. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, open, fixture, load, node, blankData } = require('./helpers');

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});

const bible = async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  return p;
};
const typeInto = (p, sel, v) =>
  p.evaluate(
    ([s, val]) => {
      const i = document.querySelector(s);
      i.value = val;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    },
    [sel, v]
  );
const groups = p =>
  p.evaluate(() =>
    window.__gtm
      .S()
      .families.map(f => ({ id: f.id, name: f.name, origins: f.origins, manual: f.manual, color: f.color }))
  );
const centreOff = (p, fid) =>
  p.evaluate(id => {
    const S = window.__gtm.S(),
      f = S.families.find(x => x.id === id),
      o = window.__gtm.layout().pos.get(f.origins[0]),
      t = window.__gtm.UI.tree;
    const r = document.querySelector('#treeSvg').getBoundingClientRect();
    return {
      dx: Math.round((o.x + o.w / 2) * t.k + t.x - r.width / 2),
      dy: Math.round(o.y * t.k + t.y - r.height / 2),
    };
  }, fid);

test('create a group from a person, rename it, and nest a second group with census people', async () => {
  const p = await bible();
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.click('[data-act=fam-from]');
  await typeInto(p, '#famName', 'Israelite'); // v21 broke this: the name field did nothing
  await p.click('[data-act=fam-done]');
  assert.ok(
    (await groups(p)).some(g => g.name === 'Israelite'),
    'the new name is kept'
  );

  await p.evaluate(() => window.__gtm.select('node', 'n513', true));
  await p.click('[data-act=fam-from]');
  await typeInto(p, '#famName', 'Ephraimites');
  await typeInto(p, '#fdText', 'Elishama\nAmmihud\nGamaliel'); // v21 broke this too: pasted census names
  await p.fill('#fdAQ', 'Manasseh');
  await p.click('[data-act=fd-add-along] >> nth=0');
  await p.click('[data-act=fam-add-people]');
  await p.click('[data-act=fam-done]');
  const g = await groups(p),
    eph = g.find(x => x.name === 'Ephraimites'),
    isr = g.find(x => x.name === 'Israelite');
  assert.equal(eph.manual.length, 3, 'three census people were added');
  const placed = await p.evaluate(
    ids =>
      ids.map(i => {
        const n = window.__gtm.S().nodes.find(x => x.id === i);
        return { name: n.name, gen: n.gen };
      }),
    eph.manual
  );
  assert.deepEqual(
    placed.map(x => x.name),
    ['Elishama', 'Ammihud', 'Gamaliel']
  );
  assert.ok(
    placed.every(x => typeof x.gen === 'number'),
    'census people are placed in a generation'
  );
  assert.equal(
    await p.evaluate(([a]) => window.__gtm.famParent(a), [eph.id]),
    isr.id,
    'Ephraimites sit inside Israelite'
  );
  assert.deepEqual(p.errs, []);
});

test('fold, unfold and show-only keep the group start in the middle of the screen', async () => {
  const p = await bible();
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.click('[data-act=fam-from]');
  await p.click('[data-act=fam-done]');
  const g = (await groups(p)).find(x => x.name === 'Descendants of Jacob');
  assert.ok(g);
  await p.evaluate(() => window.__gtm.act('expand-all', document.body, {})); // open every branch so the whole tree is laid out
  const shown = () => p.evaluate(() => window.__gtm.layout().pos.size);
  const all = await shown();
  assert.ok(all > 400, 'the whole example is laid out, not just ' + all);
  const near = async what => {
    const c = await centreOff(p, g.id);
    assert.ok(Math.abs(c.dx) < 120 && Math.abs(c.dy) < 160, what + ' is off-centre by ' + JSON.stringify(c));
  };

  await p.click('[data-act=fam-col][data-id="' + g.id + '"]');
  await p.waitForTimeout(150);
  assert.ok((await shown()) < all, 'folding hides people');
  await near('folded group');
  await p.click('[data-act=fam-col][data-id="' + g.id + '"]');
  await p.waitForTimeout(150);
  assert.equal(await shown(), all, 'unfolding brings them back');
  await near('unfolded group');
  await p.click('[data-act=fam-focus][data-id="' + g.id + '"]');
  await p.waitForTimeout(150);
  assert.ok((await shown()) < all, 'show-only hides everyone else');
  assert.equal(await p.evaluate(() => !document.querySelector('#famBanner').hidden), true, 'banner explains it');
  const inView = await p.evaluate(id => {
    const f = window.__gtm.S().families.find(x => x.id === id),
      o = window.__gtm.layout().pos.get(f.origins[0]),
      t = window.__gtm.UI.tree,
      r = document.querySelector('#treeSvg').getBoundingClientRect();
    const x = (o.x + o.w / 2) * t.k + t.x,
      y = o.y * t.k + t.y;
    return x >= 0 && x <= r.width && y >= 0 && y <= r.height;
  }, g.id);
  assert.ok(inView, 'show-only fits the group on screen');
  await p.click('#famBanner [data-act=fam-focus]');
  await p.waitForTimeout(150);
  assert.equal(await shown(), all, 'show everyone restores the tree');
  await near('show everyone');
  assert.deepEqual(p.errs, []);
});

test('clicking the +N on a folded group opens it and keeps it in view', async () => {
  const p = await bible();
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.click('[data-act=fam-from]');
  await p.click('[data-act=fam-done]');
  const g = (await groups(p)).find(x => x.name === 'Descendants of Jacob');
  await p.click('[data-act=fam-col][data-id="' + g.id + '"]');
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => window.__gtm.S().famCollapsed.length), 1);
  const at = await p.evaluate(() => {
    const gEl = document.querySelector('.nd.fb');
    const r = document.querySelector('[data-tg="' + gEl.dataset.id + '"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await p.mouse.click(at.x, at.y);
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__gtm.S().famCollapsed.length), 0, 'the fold toggle turns off');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.nd.fb').length), 0, 'no folded bubble is left');
  const c = await centreOff(p, g.id);
  assert.ok(Math.abs(c.dx) < 120 && Math.abs(c.dy) < 160, 'off-centre ' + JSON.stringify(c));
  assert.deepEqual(p.errs, []);
});

test('selecting a person hidden inside a folded group opens the group and centres them', async () => {
  const p = await bible();
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.click('[data-act=fam-from]');
  await p.click('[data-act=fam-done]');
  const g = (await groups(p)).find(x => x.name === 'Descendants of Jacob');
  await p.click('[data-act=fam-col][data-id="' + g.id + '"]');
  await p.waitForTimeout(150);
  const target = await p.evaluate(id => {
    const f = window.__gtm.S().families.find(x => x.id === id);
    return [...window.__gtm.fam(id)].find(n => n !== f.origins[0]);
  }, g.id);
  await p.evaluate(id => window.__gtm.select('node', id, true), target);
  await p.waitForTimeout(300);
  assert.equal(
    await p.evaluate(id => !!window.__gtm.layout().pos.get(id), target),
    true,
    'the person is on the tree again'
  );
  const c = await p.evaluate(id => {
    const o = window.__gtm.layout().pos.get(id),
      t = window.__gtm.UI.tree,
      r = document.querySelector('#treeSvg').getBoundingClientRect();
    return {
      dx: Math.round((o.x + o.w / 2) * t.k + t.x - r.width / 2),
      dy: Math.round(o.y * t.k + t.y - r.height / 2),
    };
  }, target);
  assert.ok(Math.abs(c.dx) < 120 && Math.abs(c.dy) < 160, 'off-centre ' + JSON.stringify(c));
  assert.deepEqual(p.errs, []);
});

test('clicking a group in the left panel brings its people on screen, and clicking again leaves the view alone', async () => {
  const p = await open(env, { w: 1300, h: 800 });
  await load(p, fixture('bible-current.json'));
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.click('[data-act=fam-from]');
  await p.click('[data-act=fam-done]');
  const g = (await groups(p)).find(x => x.name === 'Descendants of Jacob');
  await p.evaluate(() => window.__gtm.act('expand-all', document.body, {}));
  const where = () =>
    p.evaluate(id => {
      const a = window.__gtm,
        t = a.UI.tree,
        L = a.layout(),
        r = document.querySelector('#treeSvg').getBoundingClientRect();
      const boxes = [...a.fam(id)]
        .map(i => L.pos.get(i))
        .filter(Boolean)
        .map(o => ({
          x0: o.x * t.k + t.x,
          x1: (o.x + o.w) * t.k + t.x,
          y0: o.y * t.k + t.y,
          y1: (o.y + L.h) * t.k + t.y,
        }));
      return {
        k: +t.k.toFixed(3),
        t: [Math.round(t.x), Math.round(t.y)],
        n: boxes.length,
        W: r.width,
        H: r.height,
        inside: boxes.every(b => b.x0 >= -1 && b.x1 <= r.width + 1 && b.y0 >= -1 && b.y1 <= r.height + 1),
      };
    }, g.id);
  // look at a far corner, zoomed in, so the group is nowhere near the screen
  await p.evaluate(() => {
    window.__gtm.UI.tree = { k: 1, x: -6000, y: -3000 };
    window.__gtm.drawTree();
  });
  const lost = await where();
  assert.equal(lost.inside, false, 'set-up: the group starts off screen');
  await p.click('[data-act=fam-hl][data-id="' + g.id + '"]');
  await p.waitForTimeout(150);
  const fit = await where();
  assert.ok(fit.n > 100, 'the group has many people showing: ' + fit.n);
  assert.equal(fit.inside, true, 'everyone showing in the group is on screen');
  assert.ok(fit.k <= 1 && fit.k >= 0.06);
  await p.click('[data-act=fam-hl][data-id="' + g.id + '"]');
  await p.waitForTimeout(150); // highlight off
  const off = await where();
  assert.deepEqual([off.k, off.t], [fit.k, fit.t], 'switching the highlight off does not move the view');
  assert.deepEqual(p.errs, []);
});

test('highlighting a group whose people were folded away opens them up and brings them on screen', async () => {
  const p = await open(env);
  await load(
    p,
    blankData(
      [node('p', 'Parent'), node('c', 'Child'), node('d', 'Other')],
      [{ id: 'e', a: 'p', b: 'c', type: 'child' }],
      {
        families: [
          { id: 'f1', name: 'Hidden group', color: '#2f8fd8', origins: ['c'], manual: [], excl: [], notes: '' },
        ],
      }
    )
  );
  await p.evaluate(() => {
    window.__gtm.toggleCOL('p');
    window.__gtm.drawTree();
  });
  assert.equal(await p.evaluate(() => !!window.__gtm.layout().pos.get('c')), false, 'set-up: the child is folded away');
  await p.click('[data-act=fam-hl][data-id="f1"]');
  await p.waitForTimeout(200);
  const r = await p.evaluate(() => {
    const a = window.__gtm,
      o = a.layout().pos.get('c'),
      t = a.UI.tree,
      v = document.querySelector('#treeSvg').getBoundingClientRect();
    return { shown: !!o, x: o && o.x * t.k + t.x, y: o && o.y * t.k + t.y, w: v.width, h: v.height };
  });
  assert.ok(r.shown, 'the child is on the tree now');
  assert.ok(r.x >= 0 && r.x <= r.w && r.y >= 0 && r.y <= r.h, 'and on screen');
  assert.deepEqual(p.errs, []);
});

/* The timeline packs bars into shared rows; no two bars or names may touch, and the focus, arrow and fade features must work. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, open, fixture, load, node, blankData, rng } = require('./helpers');

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});

const CHECK = () => {
  const its = [...document.querySelectorAll('#gchart .it')],
    rows = new Map();
  let bad = 0;
  its.forEach(g => {
    const bar = g.querySelector('rect.bar,polygon'),
      bb2 = bar.getBBox(),
      y = Math.round((bb2.y + bb2.height / 2) / 26),
      bb = g.getBBox(),
      t = g.querySelector('text').getBBox();
    const a = Math.min(bb.x, t.x),
      e = Math.max(bb.x + bb.width, t.x + t.width);
    (rows.get(y) || rows.set(y, []).get(y)).push([a, e]);
  });
  rows.forEach(l => {
    l.sort((u, v) => u[0] - v[0]);
    for (let i = 1; i < l.length; i++) if (l[i][0] < l[i - 1][1] - 0.5) bad++;
  });
  return { items: its.length, rows: rows.size, bad };
};

const manyPeople = () => {
  const R = rng(12345),
    nodes = [],
    events = [];
  for (let i = 0; i < 500; i++) {
    const s = Math.floor(-3000 + R() * 5000),
      len = R() < 0.2 ? 0 : Math.floor(20 + R() * 140);
    nodes.push(
      node('x' + i, 'Person ' + 'abcdefghijklmnop'.slice(0, 1 + Math.floor(R() * 14)) + i, s, len ? s + len : null, {
        color: R() < 0.5 ? '#7f1d1d' : '#f59e0b',
        lane: ['A', 'B', 'C'][i % 3],
        sEst: R() < 0.2,
      })
    );
  }
  for (let i = 0; i < 30; i++) {
    const s = Math.floor(-3000 + R() * 5000);
    events.push({
      id: 'ev' + i,
      name: 'Event number ' + i,
      tags: [],
      circles: [],
      notes: '',
      color: '',
      lane: 'A',
      s,
      e: R() < 0.5 ? s + Math.floor(R() * 80) : null,
      sEst: false,
      eEst: false,
    });
  }
  return blankData(nodes, [], { events, lanes: ['A', 'B', 'C'] });
};

test('500 people and 30 events pack without overlap in every Group by option, in both themes', async () => {
  for (const scheme of ['light', 'dark']) {
    const p = await open(env, { scheme });
    await load(p, manyPeople());
    await p.click('#tabTl');
    await p.waitForTimeout(300);
    const modes = await p.evaluate(() => [...document.querySelector('#grp').options].map(o => o.value));
    assert.deepEqual(modes, ['none', 'lane', 'circle', 'group', 'lineage'], 'the Group by choices');
    assert.equal(await p.evaluate(() => document.querySelector('#grp').value), 'none', 'Nothing is the default');
    for (const m of modes) {
      await p.evaluate(v => {
        const s = document.querySelector('#grp');
        s.value = v;
        s.dispatchEvent(new Event('change'));
      }, m);
      await p.waitForTimeout(200);
      const r = await p.evaluate(CHECK);
      assert.ok(r.items > 0, scheme + '/' + m + ' draws bars');
      assert.equal(r.bad, 0, scheme + '/' + m + ': ' + r.bad + ' bars or names touch');
    }
    assert.deepEqual(p.errs, []);
  }
});

test('focus on a person keeps rows clean and fades the unrelated; Show everyone goes back', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  await p.click('#tabTl');
  await p.waitForTimeout(300);
  const id = await p.evaluate(() => window.__gtm.S().nodes.find(n => n.name === 'Abraham').id);
  await p.evaluate(i => window.__gtm.select('node', i, true), id);
  await p.waitForTimeout(150);
  await p.click('#insp [data-act=focus]');
  await p.waitForTimeout(300);
  const r = await p.evaluate(CHECK);
  assert.equal(r.bad, 0);
  assert.equal(
    await p.evaluate(() => document.querySelectorAll('#gchart .it.foc').length),
    1,
    'exactly one focused bar'
  );
  assert.equal(
    await p.evaluate(() => !document.querySelector('#tlBanner').hidden),
    true,
    'the banner explains the focus'
  );
  await p.click('#insp [data-act=focus]');
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.querySelector('#tlBanner').hidden), true);
  assert.deepEqual(p.errs, []);
});

test('focus works on an event too', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  await p.click('#tabTl');
  await p.waitForTimeout(300);
  const id = await p.evaluate(() => window.__gtm.S().events.find(e => /Deluge/.test(e.name)).id);
  await p.evaluate(i => window.__gtm.select('event', i, true), id);
  await p.waitForTimeout(150);
  await p.click('#insp [data-act=focus]');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.querySelectorAll('#gchart .it.foc').length), 1);
  assert.equal(await p.evaluate(() => !document.querySelector('#tlBanner').hidden), true);
  assert.deepEqual(p.errs, []);
});

test('connection arrows: parent to child, a plain red line for spouses, and a toggle for everyone', async () => {
  const p = await open(env, { w: 1300, h: 700 });
  await load(
    p,
    blankData(
      [
        node('a', 'Adam Smith', 1800, 1870),
        node('b', 'Beth Jones', 1805, 1880),
        node('c', 'Carl Smith', 1830, 1900),
        node('d', 'Dora Smith', 1835, 1910),
        node('e', 'Eve Smith', 1862, 1940),
        node('f', 'Finn Lee', 1900, 1960),
      ],
      [
        { id: '1', a: 'a', b: 'b', type: 'spouse' },
        { id: '2', a: 'a', b: 'c', type: 'child' },
        { id: '3', a: 'b', b: 'c', type: 'child' },
        { id: '4', a: 'a', b: 'd', type: 'child' },
        { id: '5', a: 'c', b: 'e', type: 'child' },
        { id: '6', a: 'e', b: 'f', type: 'spouse' },
      ]
    )
  );
  await p.click('#tabTl');
  await p.click('[data-act=g-fit]');
  await p.waitForTimeout(200);
  const cnt = () =>
    p.evaluate(() => ({
      all: document.querySelectorAll('#gchart .tl-ar path').length,
      spouse: document.querySelectorAll('#gchart .tl-ar path.spouse').length,
      pc: document.querySelectorAll('#gchart .tl-ar path.pc').length,
    }));
  assert.equal((await cnt()).all, 0, 'no arrows until something is selected');
  await p.click('#btnLinks');
  await p.waitForTimeout(200);
  const all = await cnt();
  assert.equal(all.pc, 8, 'four parent-to-child arrows, each drawn as a line plus a head');
  assert.equal(all.spouse, 2, 'two spouse lines, one path each so no arrowheads');
  assert.equal(
    await p.evaluate(() =>
      [...document.querySelectorAll('#gchart .tl-ar path.spouse')].every(x =>
        /#d64545/i.test(x.getAttribute('style') || '')
      )
    ),
    true,
    'spouse lines are red'
  );
  assert.deepEqual(p.errs, []);
});

test('connection arrows for a selected person only', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  await p.click('#tabTl');
  await p.waitForTimeout(300);
  const id = await p.evaluate(() => window.__gtm.S().nodes.find(n => n.name === 'Abraham').id);
  await p.evaluate(i => window.__gtm.select('node', i, true), id);
  await p.waitForTimeout(200);
  const some = await p.evaluate(() => document.querySelectorAll('#gchart .tl-ar path').length);
  assert.ok(some > 0, 'the selected person shows their connections');
  assert.deepEqual(p.errs, []);
});

test('the focus banner shrinks to one line when clicked, and expands again', async () => {
  const p = await open(env, { w: 390, h: 800 });
  await load(p, fixture('bible-current.json'));
  await p.click('#tabTl');
  await p.waitForTimeout(300);
  const id = await p.evaluate(() => window.__gtm.S().nodes.find(n => n.name === 'Abraham').id);
  await p.evaluate(i => window.__gtm.select('node', i, true), id);
  await p.waitForTimeout(150);
  await p.click('#insp [data-act=focus]');
  await p.waitForTimeout(300);
  await p.click('#insp [data-act=close-insp]');
  await p.waitForTimeout(300); // on a phone the details panel covers the screen
  const info = () =>
    p.evaluate(() => {
      const b = document.querySelector('#tlBanner'),
        r = b.getBoundingClientRect(),
        g = document.querySelector('#gwrap, .gantt').getBoundingClientRect();
      return {
        text: b.innerText.replace(/\s+/g, ' ').trim(),
        h: Math.round(r.height),
        inside: r.left >= g.left - 1 && r.right <= g.right + 1,
        min: b.classList.contains('min'),
        unf: !!b.querySelector('[data-act=tl-unfocus]'),
        sc: document.querySelector('#gbody').scrollTop,
        focused: window.__gtm.UI.tlFocus,
      };
    });
  const wide = await info();
  assert.equal(wide.min, false);
  assert.ok(wide.unf, 'Show everyone is there when open');
  assert.match(wide.text, /^▴?\s*Centred on Abraham/);

  await p.click('#tlBanner .sub');
  await p.waitForTimeout(150); // click the text, not a button
  const one = await info();
  assert.equal(one.min, true, 'one line');
  assert.equal(one.text.replace(/[▴▾]/g, '').trim(), 'Centred on Abraham');
  assert.ok(one.h < wide.h && one.h <= 40, 'it got smaller: ' + wide.h + 'px to ' + one.h + 'px');
  assert.ok(one.inside, 'it fits on a phone-width screen');
  assert.equal(one.unf, false);
  assert.equal(one.sc, wide.sc, 'the timeline did not jump');
  assert.equal(one.focused, wide.focused, 'still focused');

  await p.click('#tlBanner');
  await p.waitForTimeout(150); // click it again to expand
  const back = await info();
  assert.equal(back.min, false);
  assert.ok(back.unf);
  assert.equal(back.h, wide.h, 'back to its original size');

  await p.focus('#tlBanner .bn-tg');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(150);
  assert.equal((await info()).min, true, 'the keyboard works too');
  assert.equal(
    await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('bn-tg')),
    true,
    'focus stays on the toggle'
  );
  await p.keyboard.press('Enter');
  await p.waitForTimeout(150);
  assert.equal((await info()).min, false);

  await p.click('#tlBanner [data-act=tl-unfocus]');
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.querySelector('#tlBanner').hidden), true, 'Show everyone still works');
  assert.deepEqual(p.errs, []);
});

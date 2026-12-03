/* The groups list in the left panel: alphabetical inside each level, at most half the screen tall with its own scroll, and searchable. */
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

const fam = (id, name, origin, extra) =>
  Object.assign({ id, name, color: '#2f8fd8', origins: [origin], manual: [], excl: [], notes: '' }, extra || {});
const names = p => p.evaluate(() => [...document.querySelectorAll('#famList .frow .nm')].map(e => e.textContent));
const depth = p =>
  p.evaluate(() =>
    [...document.querySelectorAll('#famList .frow')].map(e => parseInt(e.style.paddingLeft || '0', 10) / 14)
  );

/* People a..z in a tree, so groups can nest: Zed (starts at a) contains Beta (starts at b, a child of a) and aardvark (starts at c, a child of b). */
const nested = () =>
  blankData(
    ['a', 'b', 'c', 'd', 'e', 'f'].map(i => node(i, 'Person ' + i)),
    [
      { id: 'e1', a: 'a', b: 'b', type: 'child' },
      { id: 'e2', a: 'b', b: 'c', type: 'child' },
      { id: 'e3', a: 'a', b: 'e', type: 'child' },
    ],
    {
      families: [
        fam('1', 'Zed', 'a'),
        fam('2', 'Beta', 'b'),
        fam('3', 'aardvark', 'c'),
        fam('4', 'Mid', 'd'),
        fam('5', 'alpha', 'f'),
        fam('6', 'Group 10', 'e'),
        fam('7', 'Group 2', 'e'),
      ],
    }
  );

test('groups are listed alphabetically at every level, and still sit inside the group they come from', async () => {
  const p = await open(env);
  await load(p, nested());
  const list = await names(p),
    d = await depth(p);
  const top = list.filter((_, i) => d[i] === 0);
  assert.deepEqual(
    top,
    [...top].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })),
    'top level is alphabetical, ignoring case: ' + top
  );
  assert.ok(top.indexOf('alpha') < top.indexOf('Mid') && top.indexOf('Mid') < top.indexOf('Zed'), 'alpha, Mid, Zed');
  assert.ok(top.indexOf('Group 2') < top.indexOf('Group 10') || !top.includes('Group 10'), 'numbers sort as numbers');
  const iz = list.indexOf('Zed'),
    ib = list.indexOf('Beta'),
    ia = list.indexOf('aardvark');
  assert.ok(iz < ib && ib < ia, 'Beta follows Zed, aardvark follows Beta');
  assert.ok(d[ib] > d[iz] && d[ia] > d[ib], 'and they are indented under the group they come from');
  assert.deepEqual(p.errs, []);
});

const many = n => {
  const nodes = [],
    families = [];
  for (let i = 0; i < n; i++) {
    nodes.push(node('p' + i, 'Person ' + i));
    families.push(fam('g' + i, 'Group ' + String(n - i).padStart(3, '0'), 'p' + i));
  }
  return blankData(nodes, [], { families, circles: [{ id: 'c1', name: 'Circle one', color: '#aa3366' }] });
};

test('the groups section is at most half the screen tall, and only the list inside it scrolls', async () => {
  for (const h of [800, 500]) {
    const p = await open(env, { w: 1300, h });
    await load(p, many(80));
    await p.waitForTimeout(250);
    const m = await p.evaluate(() => {
      const s = document.querySelector('#secFams').getBoundingClientRect(),
        l = document.querySelector('#famList'),
        r = document.querySelector('#rail .scroll').getBoundingClientRect();
      return {
        sec: Math.round(s.height),
        vh: window.innerHeight,
        listScrolls: l.scrollHeight > l.clientHeight + 50,
        listH: l.clientHeight,
        circlesTop: Math.round(document.querySelector('#secCircles').getBoundingClientRect().top - r.top),
      };
    });
    assert.ok(m.sec <= m.vh / 2 + 1, 'section ' + m.sec + 'px is more than half of ' + m.vh + 'px');
    assert.ok(m.listScrolls, 'the list scrolls inside the section');
    assert.ok(m.listH >= 72, 'but never shrinks below a few rows');
    assert.ok(m.circlesTop < m.vh, 'Circles is near the top of the panel, not buried under 80 groups');
    // the title, search box and fold controls stay in view while the list scrolls
    await p.evaluate(() => {
      document.querySelector('#famList').scrollTop = 600;
    });
    const vis = await p.evaluate(() =>
      ['#secFams [data-act=fam-new]', '#famQ', '#famLvl'].map(s => {
        const e = document.querySelector(s).getBoundingClientRect(),
          c = document.querySelector('#secFams').getBoundingClientRect();
        return e.top >= c.top - 1 && e.bottom <= c.bottom + 1;
      })
    );
    assert.deepEqual(vis, [true, true, true], 'title, search and fold controls stay put');
    assert.deepEqual(p.errs, []);
  }
});

test('a small list is not padded out to half the screen', async () => {
  const p = await open(env);
  await load(p, nested());
  const h = await p.evaluate(() => document.querySelector('#secFams').getBoundingClientRect().height);
  assert.ok(h < 400, 'section is ' + h + 'px');
});

test('scrolling the list keeps its place when you click a group, and the wheel moves on to the panel at the end', async () => {
  const p = await open(env, { w: 1300, h: 800 });
  await load(p, many(80));
  await p.waitForTimeout(250);
  await p.evaluate(() => {
    document.querySelector('#famList').scrollTop = 500;
  });
  const before = await p.evaluate(() => document.querySelector('#famList').scrollTop);
  const row = await p.evaluate(() => {
    const l = document.querySelector('#famList').getBoundingClientRect(),
      b = [...document.querySelectorAll('#famList [data-act=fam-hl]')]
        .map(e => e.getBoundingClientRect())
        .find(r => r.top > l.top + 20 && r.bottom < l.bottom - 20);
    return { x: b.x + 40, y: b.y + b.height / 2 };
  });
  await p.mouse.click(row.x, row.y);
  await p.waitForTimeout(250); // a row that is already on screen, so nothing scrolls to reach it
  assert.equal(
    await p.evaluate(() => document.querySelector('#famList').scrollTop),
    before,
    'the list did not jump back to the top'
  );
  assert.equal(
    await p.evaluate(() => document.querySelectorAll('#famList .row-btn.on').length),
    1,
    'the click highlighted a group'
  );
  // at the very bottom of the list a further wheel scrolls the panel instead of getting stuck
  await p.evaluate(() => {
    const l = document.querySelector('#famList');
    l.scrollTop = l.scrollHeight;
    document.querySelector('#rail .scroll').scrollTop = 0;
  });
  const at = await p.evaluate(() => {
    const r = document.querySelector('#famList').getBoundingClientRect();
    return { x: r.x + 60, y: r.y + r.height / 2 };
  });
  await p.mouse.move(at.x, at.y);
  await p.mouse.wheel(0, 200);
  await p.waitForTimeout(150);
  await p.mouse.wheel(0, 200);
  await p.waitForTimeout(300);
  assert.ok(
    (await p.evaluate(() => document.querySelector('#rail .scroll').scrollTop)) > 0,
    'the panel scrolled once the list ran out'
  );
});

test('search: filters the list as you type, keeps the nesting, and clears again', async () => {
  const p = await open(env);
  await load(p, nested());
  const all = await names(p);
  await p.focus('#famQ');
  await p.keyboard.type('aard', { delay: 30 });
  assert.equal(await p.evaluate(() => document.activeElement.id), 'famQ', 'typing keeps the cursor in the box');
  const hit = await names(p);
  assert.ok(hit.includes('aardvark'), 'the match is listed');
  assert.ok(hit.includes('Zed') && hit.includes('Beta'), 'the groups it sits inside stay, so you can see where it is');
  assert.equal(
    await p.evaluate(() => document.querySelectorAll('#famList .frow.ctx').length),
    2,
    'and those two are faded'
  );
  assert.ok(!hit.includes('Mid') && !hit.includes('alpha'), 'unrelated groups are hidden');
  assert.match(await p.evaluate(() => document.querySelector('#famCount').textContent), /^1 of 7 groups$/);
  await p.fill('#famQ', 'ALPHA');
  assert.deepEqual(await names(p), ['alpha'], 'ignores capital letters');
  await p.fill('#famQ', 'zzz');
  assert.equal(await p.evaluate(() => document.querySelector('#famList').innerText.trim()), 'No group matches “zzz”.');
  await p.focus('#famQ');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.querySelector('#famQ').value), '', 'Escape clears the search');
  assert.deepEqual(await names(p), all, 'and the whole list is back');
  assert.deepEqual(p.errs, []);
});

test('search results can still be highlighted, and the search survives the panel redrawing', async () => {
  const p = await open(env);
  await load(p, nested());
  await p.fill('#famQ', 'mid');
  await p.click('#famList [data-act=fam-hl]');
  await p.waitForTimeout(250);
  assert.equal(await p.evaluate(() => window.__gtm.UI.fFam), '4', 'highlighting works from a search result');
  assert.equal(
    await p.evaluate(() => document.querySelector('#famQ').value),
    'mid',
    'the search text is still there after the redraw'
  );
  assert.deepEqual(await names(p), ['Mid']);
  assert.deepEqual(p.errs, []);
});

test('typing in the search box does not redraw or move the tree', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    window.__mut = 0;
    new MutationObserver(m => {
      window.__mut += m.length;
    }).observe(document.querySelector('#treeSvg'), { childList: true, subtree: true });
  });
  const view = await p.evaluate(() => JSON.stringify(window.__gtm.UI.tree));
  await p.focus('#famQ');
  await p.keyboard.type('moab', { delay: 20 });
  assert.equal(await p.evaluate(() => window.__mut), 0, 'the tree was redrawn while searching');
  assert.equal(await p.evaluate(() => JSON.stringify(window.__gtm.UI.tree)), view, 'the view did not move');
  assert.ok(
    (await names(p)).some(n => /moab/i.test(n)),
    'and the list found Moabites'
  );
});

test('folding a group into one name also tucks away the groups nested inside it, and unfolding brings them back', async () => {
  const p = await open(env);
  await load(p, nested());
  assert.ok(
    (await names(p)).includes('Beta') && (await names(p)).includes('aardvark'),
    'set-up: nested groups are listed'
  );
  await p.click('#famList [data-act=fam-col][data-id="1"]');
  await p.waitForTimeout(200); // fold Zed
  const folded = await names(p);
  assert.ok(folded.includes('Zed'), 'the folded group itself stays');
  assert.ok(
    !folded.includes('Beta') && !folded.includes('aardvark'),
    'its nested groups, at any depth, are hidden: ' + folded
  );
  assert.ok(folded.includes('Mid') && folded.includes('alpha'), 'other groups are untouched');
  assert.equal(
    await p.evaluate(() => document.querySelector('#famList [data-id="1"].row-btn .hid').textContent),
    '+4',
    'a badge counts them: Beta, aardvark and the two Group rows'
  );
  assert.ok(
    !folded.includes('Group 2') && !folded.includes('Group 10'),
    "groups that start from Zed's other child are tucked away too"
  );
  await p.click('#famList [data-act=fam-col][data-id="1"]');
  await p.waitForTimeout(200); // unfold
  const shown = await names(p);
  assert.ok(shown.includes('Beta') && shown.includes('aardvark'), 'unfolding shows them again');
  assert.equal(await p.evaluate(() => document.querySelectorAll('#famList .hid').length), 0, 'and the badge goes');
  assert.deepEqual(p.errs, []);
});

test('a search still finds a group that is tucked away inside a folded group', async () => {
  const p = await open(env);
  await load(p, nested());
  await p.click('#famList [data-act=fam-col][data-id="1"]');
  await p.waitForTimeout(200);
  await p.fill('#famQ', 'aard');
  const hit = await names(p);
  assert.ok(hit.includes('aardvark'), 'the match is not hidden by the fold: ' + hit);
  assert.ok(hit.includes('Zed') && hit.includes('Beta'), 'with the groups it sits inside');
  await p.fill('#famQ', '');
  assert.ok(!(await names(p)).includes('aardvark'), 'clearing the search tucks it away again');
  assert.deepEqual(p.errs, []);
});

test('folding a middle group tucks only what is inside it', async () => {
  const p = await open(env);
  await load(p, nested());
  await p.click('#famList [data-act=fam-col][data-id="2"]');
  await p.waitForTimeout(200); // fold Beta
  const l = await names(p);
  assert.ok(
    l.includes('Zed') && l.includes('Beta') && !l.includes('aardvark'),
    'Zed and Beta stay, aardvark is tucked: ' + l
  );
  assert.equal(await p.evaluate(() => document.querySelector('#famList [data-id="2"].row-btn .hid').textContent), '+1');
});

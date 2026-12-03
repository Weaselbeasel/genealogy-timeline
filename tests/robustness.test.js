/* Safeguards added in version 2.0: unreadable saves are kept, imported text cannot inject markup, every button's
   action exists, and files are written in the current format. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { start, open, load, node, blankData, settle, ROOT } = require('./helpers');

const STATE_KEY = 'gtm-prototype-v1';
const UNREADABLE_KEY = 'gtm-unreadable-v1';

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});

test('saved data that cannot be read is kept aside, reported, and not overwritten', async () => {
  const p = await open(env);
  await p.evaluate(key => localStorage.setItem(key, '{"nodes": [ broken'), STATE_KEY);
  await p.reload();
  await p.waitForFunction(() => window.__gtm);
  const toast = await p.textContent('#toast');
  assert.match(toast, /could not be read/);
  const kept = await p.evaluate(key => JSON.parse(localStorage.getItem(key)), UNREADABLE_KEY);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].data, '{"nodes": [ broken');
  /* Carry on working: the copy stays, and the Data dialog offers it for download. */
  await p.click('#tbTree [data-act=add-person]');
  await settle(p);
  const stillKept = await p.evaluate(key => JSON.parse(localStorage.getItem(key)), UNREADABLE_KEY);
  assert.equal(stillKept[0].data, '{"nodes": [ broken');
  await p.click('header [data-act=open-data]');
  assert.equal(await p.locator('#dlgBackups [data-act=download-unreadable]').count(), 1);
  assert.deepEqual(p.errs, []);
});

test('names and ids from a file cannot add markup or attributes', async () => {
  const p = await open(env);
  const sneaky = 'x" onmouseover="window.__hit=1';
  await load(
    p,
    blankData(
      [node(sneaky, '<img src=x onerror="window.__hit=1">', -100, -40), node('b', 'Child', -80, null)],
      [{ id: 'e1', a: sneaky, b: 'b', type: 'child' }],
      { families: [{ id: 'g"><b>', name: '<i>Group</i>', color: '#123456', origins: [sneaky], manual: [], excl: [] }] }
    )
  );
  await p.evaluate(id => window.__gtm.select('node', id, true), sneaky);
  await p.click('#tabTl');
  await settle(p);
  const found = await p.evaluate(() => ({
    handlers: document.querySelectorAll('[onmouseover], [onerror]').length,
    images: document.querySelectorAll('#app img').length,
    italics: document.querySelectorAll('#rail i:not(.dot)').length,
    hit: window.__hit || 0,
  }));
  assert.deepEqual(found, { handlers: 0, images: 0, italics: 0, hit: 0 });
  assert.deepEqual(p.errs, []);
});

test('groups with a bad colour each get their own colour', async () => {
  const p = await open(env);
  const group = (id, name) => ({ id, name, color: 'not a colour', origins: [], manual: [], excl: [] });
  await load(
    p,
    blankData([node('a', 'A')], [], { families: [group('g1', 'One'), group('g2', 'Two'), group('g3', 'Three')] })
  );
  const colours = await p.evaluate(() => window.__gtm.S().families.map(f => f.color));
  assert.equal(new Set(colours).size, 3, colours.join(', '));
  colours.forEach(c => assert.match(c, /^#[0-9a-f]{6}$/i));
});

test('files are written in the current format and load back unchanged', async () => {
  const p = await open(env);
  await load(
    p,
    blankData(
      [node('a', 'Adam', -4026, -3096), node('s', 'Seth', -3896, -2984)],
      [{ id: 'e', a: 'a', b: 's', type: 'child' }]
    )
  );
  const saved = await p.evaluate(() => JSON.parse(JSON.stringify(window.__gtm.S())));
  assert.equal(saved.v, 3);
  await load(p, JSON.parse(JSON.stringify(saved)));
  const again = await p.evaluate(() => JSON.parse(JSON.stringify(window.__gtm.S())));
  assert.deepEqual(again, saved);
});

test('every button in the app names an action that exists', async () => {
  const p = await open(env);
  const known = new Set(await p.evaluate(() => window.__gtm.actionNames()));
  const sources = [path.join(ROOT, 'src', 'template.html')].concat(
    fs.readdirSync(path.join(ROOT, 'src', 'js')).map(f => path.join(ROOT, 'src', 'js', f))
  );
  const named = new Set();
  for (const file of sources) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/data-act="([a-z-]+)"/g)) named.add(m[1]);
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/act: '([a-z-]+)'/g)) named.add(m[1]);
  }
  const missing = [...named].filter(name => !known.has(name));
  assert.deepEqual(missing, []);
  assert.ok(named.size > 50, 'found the buttons');
});

test('the Restore button sits in its own row under Earlier versions', async () => {
  const p = await open(env);
  await load(p, blankData([node('a', 'Adam')], []));
  await p.click('header [data-act=open-data]');
  await p.fill('#dlgText', JSON.stringify(blankData([node('b', 'Eve')], [])));
  await p.click('[data-act=load-text]');
  await p.click('[data-act=import-ok]');
  await p.click('header [data-act=open-data]');
  const inside = await p.evaluate(() =>
    Array.from(document.querySelectorAll('#dlgBackups [data-act=restore-backup]')).map(b => b.parentElement.className)
  );
  assert.deepEqual(inside, ['bk']);
});

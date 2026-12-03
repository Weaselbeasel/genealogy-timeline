/* Typing never redraws the tree, and nothing replaces your data without asking and a way back. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, open, fixture, load, state } = require('./helpers');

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

test('typing in a name changes the data but does not redraw until Enter', async () => {
  const p = await bible();
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.waitForTimeout(150);
  const before = await p.evaluate(() => window.__gtm.S().nodes.find(n => n.id === 'n98').name);
  await p.evaluate(() => {
    window.__mut = 0;
    new MutationObserver(m => {
      window.__mut += m.length;
    }).observe(document.querySelector('#treeSvg'), { childList: true, subtree: true });
  });
  await p.focus('#fName');
  await p.press('#fName', 'End');
  await p.keyboard.type('XYZ', { delay: 20 });
  assert.equal(await p.evaluate(() => window.__mut), 0, 'the tree was redrawn while typing');
  assert.equal(
    await p.evaluate(() => window.__gtm.S().nodes.find(n => n.id === 'n98').name),
    before + 'XYZ',
    'the name is kept as you type'
  );
  await p.keyboard.press('Enter');
  await p.waitForTimeout(100);
  assert.ok((await p.evaluate(() => window.__mut)) > 0, 'Enter redraws the tree');
  assert.equal(
    await p.evaluate(() => document.querySelector('#fName').classList.contains('okflash')),
    true,
    'the field confirms the change'
  );
  assert.deepEqual(p.errs, []);
});

test('Escape puts back what the field held before you typed', async () => {
  const p = await bible();
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.waitForTimeout(150);
  const before = await p.evaluate(() => document.querySelector('#fName').value);
  await p.focus('#fName');
  await p.keyboard.type('QQ');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.querySelector('#fName').value), before);
  assert.equal(await p.evaluate(() => window.__gtm.S().nodes.find(n => n.id === 'n98').name), before);
});

test('import asks first, can be cancelled, and can be undone', async () => {
  const p = await bible();
  const total = (await state(p)).nodes;
  await p.click('[data-act=open-data]');
  await p.evaluate(() => {
    const t = document.querySelector('#dlgText');
    const d = JSON.parse(t.value);
    d.nodes = d.nodes.slice(0, 5);
    d.edges = [];
    t.value = JSON.stringify(d);
  });
  await p.click('[data-act=load-text]');
  assert.equal(await p.evaluate(() => !document.querySelector('#dlgConfirm').hidden), true, 'a confirmation is shown');
  assert.equal((await state(p)).nodes, total, 'nothing changed yet');
  await p.click('[data-act=import-cancel]');
  assert.equal((await state(p)).nodes, total, 'cancel keeps everything');
  await p.click('[data-act=load-text]');
  await p.click('[data-act=import-ok]');
  await p.waitForTimeout(200);
  assert.equal((await state(p)).nodes, 5, 'the import replaced the tree');
  assert.equal(await p.evaluate(() => !document.querySelector('#toast').hidden), true, 'an undo message appears');
  await p.click('#toast [data-act=restore-backup]');
  await p.waitForTimeout(200);
  assert.equal((await state(p)).nodes, total, 'undo brings the old tree back');
  await p.click('[data-act=open-data]');
  assert.ok(
    (await p.evaluate(() => document.querySelector('#dlgBackups').innerText)).trim().length > 0,
    'the safety copy is listed'
  );
  assert.deepEqual(p.errs, []);
});

test('reset asks first, and cancelling keeps the data', async () => {
  const p = await bible();
  const total = (await state(p)).nodes;
  await p.click('[data-act=open-data]');
  await p.click('#btnReset');
  assert.equal(await p.evaluate(() => !document.querySelector('#dlgConfirm').hidden), true);
  await p.click('[data-act=import-cancel]');
  assert.equal((await state(p)).nodes, total);
});

test('work survives a reload from the browser copy', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  await p.evaluate(() => window.__gtm.select('node', 'n98', true));
  await p.waitForTimeout(150);
  await p.fill('#fName', 'Renamed person');
  await p.press('#fName', 'Enter');
  await p.waitForTimeout(700);
  await p.reload();
  await p.waitForFunction(() => window.__gtm);
  assert.equal(await p.evaluate(() => window.__gtm.S().nodes.find(n => n.id === 'n98').name), 'Renamed person');
  assert.equal((await state(p)).nodes, 711);
});

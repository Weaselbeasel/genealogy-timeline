/* The tree must never draw two people on top of each other, in any mode. Set STRESS=1 for the long run. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, open, fixture, load } = require('./helpers');

let env;
before(async () => {
  env = await start();
});
after(async () => {
  await env.close();
});

const OVERLAPS = `(()=>{const L=__gtm.layout(),v=L.visible,h=L.nodeHeight;let n=0;for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++){const A=v[i],B=v[j];if(A.x<B.x+B.w&&B.x<A.x+A.w&&Math.abs(A.y-B.y)<h)n++;}return n;})()`;

test('the Bible example never overlaps, in all 12 spacing, column and pack modes', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  const res = await p.evaluate(ov => {
    const a = window.__gtm,
      out = {},
      ch = (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('change'));
      };
    for (const d of ['comfortable', 'compact', 'dense'])
      for (const c of ['depth', 'gen'])
        for (const pk of [true, false]) {
          ch(document.querySelector('#dens'), d);
          ch(document.querySelector('#cols'), c);
          a.UI.pack = pk;
          a.act('expand-all', document.body, {});
          out[d + '/' + c + '/' + (pk ? 'packed' : 'spaced')] = eval(ov);
        }
    return out;
  }, OVERLAPS);
  assert.equal(Object.keys(res).length, 12);
  for (const [k, v] of Object.entries(res)) assert.equal(v, 0, k + ' has ' + v + ' overlaps');
  assert.deepEqual(p.errs, []);
});

test('random trees with groups, folds, census people and every connection type never overlap', async () => {
  const p = await open(env);
  await load(p, fixture('bible-current.json'));
  const rounds = process.env.STRESS ? 40 : 6;
  const res = await p.evaluate(
    ([rounds, ov]) => {
      const a = window.__gtm,
        S = a.S(),
        ch = (el, v) => {
          el.value = v;
          el.dispatchEvent(new Event('change'));
        };
      let rnd = 777;
      const R = () => {
        rnd = (rnd * 1664525 + 1013904223) >>> 0;
        return rnd / 4294967296;
      };
      const types = ['child', 'child', 'child', 'spouse', 'spouse', 'link', 'legal', 'descendant', 'descendant'];
      let bad = 0,
        runs = 0,
        first = null;
      for (let it = 0; it < rounds; it++) {
        const n = 20 + Math.floor(R() * 100);
        S.nodes.length = 0;
        S.edges.length = 0;
        S.families = [];
        S.famCollapsed = [];
        for (let i = 0; i < n; i++)
          S.nodes.push({
            id: 'r' + i,
            name: 'Person ' + i + (R() < 0.3 ? ' with a much longer name here' : ''),
            kind: 'individual',
            tags: [],
            circles: [],
            notes: '',
            color: '',
            lane: '',
            s: R() < 0.3 ? -100 : null,
            e: null,
            sEst: false,
            eEst: false,
          });
        const m = Math.floor(n * (0.8 + R() * 0.9));
        for (let k = 0; k < m; k++) {
          const x = Math.floor(R() * n),
            y = Math.floor(R() * n);
          if (x !== y)
            S.edges.push({ id: 'q' + k, a: 'r' + x, b: 'r' + y, type: types[Math.floor(R() * types.length)] });
        }
        for (let q = 0; q < 1 + Math.floor(R() * 3); q++) {
          const nid = () => 'r' + Math.floor(R() * n);
          S.families.push({
            id: 'F' + q,
            name: 'Fam ' + q,
            color: '#c0507f',
            origins: [nid()],
            manual: [nid(), nid(), 'r' + n + q],
            excl: R() < 0.3 ? [nid()] : [],
            notes: '',
          });
          S.nodes.push({
            id: 'r' + n + q,
            name: 'Census ' + q,
            kind: 'individual',
            tags: [],
            circles: [],
            notes: '',
            color: '',
            lane: '',
            s: null,
            e: null,
            sEst: false,
            eEst: false,
            gen: R() < 0.7 ? Math.floor(R() * 12) : undefined,
            genEst: true,
          });
        }
        for (const d of ['comfortable', 'compact', 'dense'])
          for (const c of ['depth', 'gen'])
            for (const pk of [true, false]) {
              ch(document.querySelector('#dens'), d);
              ch(document.querySelector('#cols'), c);
              a.UI.pack = pk;
              a.act('expand-all', document.body, {});
              a.UI.focusedGroupId = R() < 0.3 && S.families.length ? S.families[0].id : null;
              S.famCollapsed = S.families.filter(() => R() < 0.35).map(f => f.id);
              a.UI.groupFoldLevel = R() < 0.2 ? 1 : 0;
              if (R() < 0.6) {
                document.querySelector('[data-act=collapse-all]').click();
                S.nodes.forEach(x => {
                  if (R() < 0.35) a.toggleCOL(x.id);
                });
              }
              const o = eval(ov);
              runs++;
              if (o) {
                bad++;
                if (!first) first = { it, d, c, pk, o };
              }
            }
      }
      return { runs, bad, first };
    },
    [rounds, OVERLAPS]
  );
  assert.equal(
    res.bad,
    0,
    'overlaps in ' + res.bad + ' of ' + res.runs + ' layouts, first: ' + JSON.stringify(res.first)
  );
  assert.deepEqual(p.errs, []);
});

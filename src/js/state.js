/* ---------- State ---------- */
function migrate(d) {
  if ((d.v || 1) < 2) {
    const ad = d.nodes.find(x => x.name === 'Adah (Basemath)'),
      es = d.nodes.find(x => x.name === 'Esau (Edom)');
    if (ad) {
      d.edges.forEach(e => {
        const t = d.nodes.find(x => x.id === e.b);
        if (e.a === ad.id && e.type === 'child' && t && t.name === 'Elon') {
          e.a = t.id;
          e.b = ad.id;
        } else if (es && e.a === es.id && e.b === ad.id && e.type === 'child') e.type = 'spouse';
      });
    }
    d.v = 2;
  }
  return d;
}
const FAMCOL = ['#c0507f', '#2f8fd8', '#2f9e44', '#d08a1e', '#7b5fc4', '#1f9d99', '#c4533a', '#6b8e23'];
const famColor = i => FAMCOL[i % FAMCOL.length];
function migrateFamilyNodes(d) {
  /* Older versions had "family" and "group" nodes. Both are now one thing, a group label: an old family node's children become the group's
     starting people. A group node stays in the tree untouched and gets a group of the same name that starts from it. */
  const old = d.nodes.filter(n => n.kind === 'family' || n.kind === 'group');
  if (!old.length) return;
  const CH = ['child', 'legal', 'descendant'],
    gone = new Set(),
    kidsOf = {},
    parsOf = {};
  old.forEach(F => {
    kidsOf[F.id] = d.edges.filter(e => e.a === F.id && CH.indexOf(e.type) >= 0).map(e => e.b);
    parsOf[F.id] = d.edges.filter(e => e.b === F.id && e.type === 'child').map(e => e.a);
  });
  old.forEach(F => {
    if (F.kind === 'group') {
      /* a group node stays in the tree as it was, and a group of the same name starts from it */
      d.families.push({
        id: uid('f'),
        name: F.name || 'Group',
        color: /^#[0-9a-f]{6}$/i.test(F.color) ? F.color : famColor(d.families.length),
        origins: [F.id],
        manual: [],
        excl: [],
        notes: F.notes || '',
      });
      return;
    }
    d.families.push({
      id: uid('f'),
      name: F.name || 'Group',
      color: /^#[0-9a-f]{6}$/i.test(F.color) ? F.color : famColor(d.families.length),
      origins: kidsOf[F.id].slice(),
      manual: [],
      excl: [],
      notes: F.notes || '',
    });
    gone.add(F.id);
  });
  /* A label can start from a person who was itself a label: point it at that label's own starting people instead. */
  const flat = (k, seen) =>
    gone.has(k)
      ? seen.has(k)
        ? []
        : (seen.add(k),
          [].concat.apply(
            [],
            (kidsOf[k] || []).map(x => flat(x, seen))
          ))
      : [k];
  d.families.forEach(f => {
    const o = [];
    f.origins.forEach(k =>
      flat(k, new Set()).forEach(x => {
        if (o.indexOf(x) < 0) o.push(x);
      })
    );
    f.origins = o;
  });
  gone.forEach(id => {
    (parsOf[id] || []).forEach(pp => {
      if (gone.has(pp)) return;
      (kidsOf[id] || []).forEach(k => {
        if (!gone.has(k) && !d.edges.some(e => e.a === pp && e.b === k && e.type === 'child'))
          d.edges.push({ id: uid('e'), a: pp, b: k, type: 'child' });
      });
    });
  });
  d.edges = d.edges.filter(e => !gone.has(e.a) && !gone.has(e.b));
  d.nodes = d.nodes.filter(n => !gone.has(n.id));
  d.collapsed = (d.collapsed || []).filter(x => !gone.has(x));
  d.nodes.forEach(n => {
    if (n.kind !== 'individual') n.kind = 'individual';
  });
}
function normalize(d) {
  migrate(d);
  d.nodes = d.nodes || [];
  d.edges = d.edges || [];
  d.events = d.events || [];
  d.tags = d.tags || [];
  d.circles = d.circles || [];
  d.lanes = d.lanes || [];
  d.collapsed = d.collapsed || [];
  d.families = Array.isArray(d.families) ? d.families : [];
  d.famCollapsed = Array.isArray(d.famCollapsed) ? d.famCollapsed : [];
  migrateFamilyNodes(d);
  d.families.forEach(f => {
    f.name = f.name || 'Family';
    f.color = /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : famColor(0);
    f.origins = f.origins || [];
    f.manual = f.manual || [];
    f.excl = f.excl || [];
  });
  d.lineStyles = d.lineStyles && typeof d.lineStyles === 'object' ? d.lineStyles : {};
  d.lineTypes = Array.isArray(d.lineTypes) ? d.lineTypes : [];
  /* Colours from a file are only accepted as #rrggbb, so a shared file cannot slip styling in through a colour field. */
  d.circles.forEach((c, i) => {
    if (!/^#[0-9a-f]{6}$/i.test(c.color)) c.color = famColor(i);
  });
  /* Older files coloured some parent lines "legal" or "blood" through a fixed field. They become ordinary named lines the user can edit. */
  {
    const OLD = { legal: ['Legal line', '#2f9e44'], blood: ['Blood line', '#2f8fd8'] },
      made = {};
    d.edges.forEach(e => {
      if (e.lineage) {
        const k = e.lineage;
        if (OLD[k]) {
          if (!made[k]) {
            const st = d.lineStyles[k] || {};
            made[k] = {
              id: uid('l'),
              name: OLD[k][0],
              color: /^#[0-9a-f]{6}$/i.test(st.color) ? st.color : OLD[k][1],
              dash: st.dash || 'solid',
              w: 2.4,
            };
            d.lineTypes.push(made[k]);
          }
          e.line = made[k].id;
        }
        delete e.lineage;
      }
    });
    delete d.lineStyles.legal;
    delete d.lineStyles.blood;
  }
  d.lineTypes = d.lineTypes
    .filter(l => l && typeof l.id === 'string' && /^[\w-]+$/.test(l.id))
    .map(l => ({
      id: l.id,
      name: l.name || 'Line',
      color: /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#5b8a9a',
      dash: l.dash || 'solid',
      w: +l.w || 2.4,
    }));
  d.edges.forEach(e => {
    if (e.line && !d.lineTypes.some(l => l.id === e.line)) delete e.line;
  });
  const fix = o => {
    o.tags = o.tags || [];
    o.circles = o.circles || [];
    o.notes = o.notes || '';
    o.color = o.color || '';
    o.lane = o.lane || '';
    if (o.s === undefined) o.s = null;
    if (o.e === undefined) o.e = null;
    o.sEst = !!o.sEst;
    o.eEst = !!o.eEst;
  };
  d.nodes.forEach(n => {
    n.kind = n.kind || 'individual';
    fix(n);
  });
  d.events.forEach(fix);
  return d;
}
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.nodes) && Array.isArray(d.edges)) return normalize(d);
    }
  } catch (e) {}
  return null;
}
let S = load() || normalize(clone(SEED));
let COL = new Set(S.collapsed);
let saveTimer = null;
function setStatus(t) {
  const el = $('#status');
  if (el) el.textContent = t;
}
let savePending = false;
function saveNow() {
  clearTimeout(saveTimer);
  savePending = false;
  try {
    S.collapsed = Array.from(COL);
    localStorage.setItem(KEY, JSON.stringify(S));
    setStatus('Saved in this browser');
  } catch (e) {
    setStatus('Not saved. Download a backup from the Data button.');
  }
}
function save() {
  clearTimeout(saveTimer);
  savePending = true;
  saveTimer = setTimeout(saveNow, 350);
}
/* Never lose the last edit: write straight away when the page is hidden, closed or switched away from. */
window.addEventListener('pagehide', function () {
  if (savePending) saveNow();
});
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden' && savePending) saveNow();
});
const UI = {
  along: [],
  fdAlong: [],
  fdText: '',
  famTint: true,
  tlFocus: null,
  tlBnMin: false,
  famQ: '',
  tlFocusK: 'node',
  tlLinks: false,
  tlScroll: false,
  tlMsg: '',
  famLevel: 0,
  famFocus: null,
  fFam: null,
  famEdit: null,
  cols: 'gen',
  dens: 'comfortable',
  pack: true,
  view: 'tree',
  sel: null,
  kind: null,
  q: '',
  fTag: null,
  fCircle: null,
  group: 'none',
  showNodes: true,
  showEvents: true,
  gc: {},
  tree: { x: 24, y: 0, k: 0.85 },
  tl: { t0: -4090, t1: -1690 },
};

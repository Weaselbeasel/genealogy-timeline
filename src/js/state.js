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
const GROUP_PALETTE = ['#c0507f', '#2f8fd8', '#2f9e44', '#d08a1e', '#7b5fc4', '#1f9d99', '#c4533a', '#6b8e23'];
const groupColor = i => GROUP_PALETTE[i % GROUP_PALETTE.length];
function migrateFamilyNodes(data) {
  /* Older versions had "family" and "group" nodes. Both are now one thing, a group label: an old family node's children become the group's
     starting people. A group node stays in the tree untouched and gets a group of the same name that starts from it. */
  const old = data.nodes.filter(n => n.kind === 'family' || n.kind === 'group');
  if (!old.length) return;
  const CH = ['child', 'legal', 'descendant'],
    gone = new Set(),
    kidsOf = {},
    parsOf = {};
  old.forEach(F => {
    kidsOf[F.id] = data.edges.filter(e => e.a === F.id && CH.indexOf(e.type) >= 0).map(e => e.b);
    parsOf[F.id] = data.edges.filter(e => e.b === F.id && e.type === 'child').map(e => e.a);
  });
  old.forEach(F => {
    if (F.kind === 'group') {
      /* a group node stays in the tree as it was, and a group of the same name starts from it */
      data.families.push({
        id: uid('f'),
        name: F.name || 'Group',
        color: /^#[0-9a-f]{6}$/i.test(F.color) ? F.color : groupColor(data.families.length),
        origins: [F.id],
        manual: [],
        excl: [],
        notes: F.notes || '',
      });
      return;
    }
    data.families.push({
      id: uid('f'),
      name: F.name || 'Group',
      color: /^#[0-9a-f]{6}$/i.test(F.color) ? F.color : groupColor(data.families.length),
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
  data.families.forEach(f => {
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
        if (!gone.has(k) && !data.edges.some(e => e.a === pp && e.b === k && e.type === 'child'))
          data.edges.push({ id: uid('e'), a: pp, b: k, type: 'child' });
      });
    });
  });
  data.edges = data.edges.filter(e => !gone.has(e.a) && !gone.has(e.b));
  data.nodes = data.nodes.filter(n => !gone.has(n.id));
  data.collapsed = (data.collapsed || []).filter(x => !gone.has(x));
  data.nodes.forEach(n => {
    if (n.kind !== 'individual') n.kind = 'individual';
  });
}
function normalize(data) {
  migrate(data);
  data.nodes = data.nodes || [];
  data.edges = data.edges || [];
  data.events = data.events || [];
  data.tags = data.tags || [];
  data.circles = data.circles || [];
  data.lanes = data.lanes || [];
  data.collapsed = data.collapsed || [];
  data.families = Array.isArray(data.families) ? data.families : [];
  data.famCollapsed = Array.isArray(data.famCollapsed) ? data.famCollapsed : [];
  migrateFamilyNodes(data);
  data.families.forEach(f => {
    f.name = f.name || 'Family';
    f.color = /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : groupColor(0);
    f.origins = f.origins || [];
    f.manual = f.manual || [];
    f.excl = f.excl || [];
  });
  data.lineStyles = data.lineStyles && typeof data.lineStyles === 'object' ? data.lineStyles : {};
  data.lineTypes = Array.isArray(data.lineTypes) ? data.lineTypes : [];
  /* Colours from a file are only accepted as #rrggbb, so a shared file cannot slip styling in through a colour field. */
  data.circles.forEach((c, i) => {
    if (!/^#[0-9a-f]{6}$/i.test(c.color)) c.color = groupColor(i);
  });
  /* Older files coloured some parent lines "legal" or "blood" through a fixed field. They become ordinary named lines the user can edit. */
  {
    const OLD = { legal: ['Legal line', '#2f9e44'], blood: ['Blood line', '#2f8fd8'] },
      made = {};
    data.edges.forEach(e => {
      if (e.lineage) {
        const k = e.lineage;
        if (OLD[k]) {
          if (!made[k]) {
            const st = data.lineStyles[k] || {};
            made[k] = {
              id: uid('l'),
              name: OLD[k][0],
              color: /^#[0-9a-f]{6}$/i.test(st.color) ? st.color : OLD[k][1],
              dash: st.dash || 'solid',
              w: 2.4,
            };
            data.lineTypes.push(made[k]);
          }
          e.line = made[k].id;
        }
        delete e.lineage;
      }
    });
    delete data.lineStyles.legal;
    delete data.lineStyles.blood;
  }
  data.lineTypes = data.lineTypes
    .filter(l => l && typeof l.id === 'string' && /^[\w-]+$/.test(l.id))
    .map(l => ({
      id: l.id,
      name: l.name || 'Line',
      color: /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#5b8a9a',
      dash: l.dash || 'solid',
      w: +l.w || 2.4,
    }));
  data.edges.forEach(e => {
    if (e.line && !data.lineTypes.some(l => l.id === e.line)) delete e.line;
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
  data.nodes.forEach(n => {
    n.kind = n.kind || 'individual';
    fix(n);
  });
  data.events.forEach(fix);
  return data;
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
let state = load() || normalize(clone(SEED));
let collapsedIds = new Set(state.collapsed);
let saveTimerId = null;
function setStatus(text) {
  const el = $('#status');
  if (el) el.textContent = text;
}
let savePending = false;
function saveNow() {
  clearTimeout(saveTimerId);
  savePending = false;
  try {
    state.collapsed = Array.from(collapsedIds);
    localStorage.setItem(KEY, JSON.stringify(state));
    setStatus('Saved in this browser');
  } catch (e) {
    setStatus('Not saved. Download a backup from the Data button.');
  }
}
function save() {
  clearTimeout(saveTimerId);
  savePending = true;
  saveTimerId = setTimeout(saveNow, 350);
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

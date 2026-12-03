/* ---------- Creating and deleting ---------- */
function addNode() {
  const parent = UI.kind === 'node' ? M.nodes.get(UI.sel) : null;
  const n = {
    id: uid('n'),
    name: 'New person',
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
  };
  S.nodes.push(n);
  if (parent) {
    S.edges.push({ id: uid('e'), a: parent.id, b: n.id, type: 'child' });
    COL.delete(parent.id);
  }
  reindex();
  select('node', n.id, true);
  save();
  const f = $('#fName');
  if (f) {
    f.focus();
    f.select();
  }
}
function addEvent() {
  const mid = Math.round((UI.tl.t0 + UI.tl.t1) / 2);
  const e = {
    id: uid('ev'),
    name: 'New event',
    tags: [],
    circles: [],
    notes: '',
    color: '',
    lane: S.lanes[0] || '',
    s: mid,
    e: null,
    sEst: false,
    eEst: false,
  };
  S.events.push(e);
  reindex();
  UI.view = 'timeline';
  syncView();
  select('event', e.id);
  save();
  const f = $('#fName');
  if (f) {
    f.focus();
    f.select();
  }
}
function deleteCurrent() {
  const id = UI.sel;
  if (UI.kind === 'node') {
    S.families.forEach(f => {
      f.origins = f.origins.filter(x => x !== id);
      f.manual = f.manual.filter(x => x !== id);
      f.excl = f.excl.filter(x => x !== id);
    });
    S.nodes = S.nodes.filter(n => n.id !== id);
    S.edges = S.edges.filter(e => e.a !== id && e.b !== id);
    COL.delete(id);
  } else S.events = S.events.filter(e => e.id !== id);
  reindex();
  select(null, null);
  renderRail();
  save();
}

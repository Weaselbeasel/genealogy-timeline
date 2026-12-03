/* ---------- Creating and deleting ---------- */
function addPerson() {
  const parent = UI.kind === 'node' ? index.nodes.get(UI.sel) : null;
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
  state.nodes.push(n);
  if (parent) {
    state.edges.push({ id: uid('e'), a: parent.id, b: n.id, type: 'child' });
    collapsedIds.delete(parent.id);
  }
  reindex();
  selectItem('node', n.id, true);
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
    lane: state.lanes[0] || '',
    s: mid,
    e: null,
    sEst: false,
    eEst: false,
  };
  state.events.push(e);
  reindex();
  UI.view = 'timeline';
  syncView();
  selectItem('event', e.id);
  save();
  const f = $('#fName');
  if (f) {
    f.focus();
    f.select();
  }
}
function deleteSelected() {
  const id = UI.sel;
  if (UI.kind === 'node') {
    state.families.forEach(f => {
      f.origins = f.origins.filter(x => x !== id);
      f.manual = f.manual.filter(x => x !== id);
      f.excl = f.excl.filter(x => x !== id);
    });
    state.nodes = state.nodes.filter(n => n.id !== id);
    state.edges = state.edges.filter(e => e.a !== id && e.b !== id);
    collapsedIds.delete(id);
  } else state.events = state.events.filter(e => e.id !== id);
  reindex();
  selectItem(null, null);
  renderRail();
  save();
}

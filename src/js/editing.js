/* Changing the data: people, events, connections, dates, tags. Every edit ends in commitChange() (views.js), which
   redraws and saves. */

const UNTITLED = 'Untitled';

/** @returns {Person|TimelineEvent|null} */
function selectedItem() {
  if (UI.selectedKind === 'node') return index.nodes.get(UI.selectedId) || null;
  if (UI.selectedKind === 'event') return index.events.get(UI.selectedId) || null;
  return null;
}

const blankItemFields = () => ({
  tags: [],
  circles: [],
  notes: '',
  color: '',
  lane: '',
  s: null,
  e: null,
  sEst: false,
  eEst: false,
});
/** @returns {Person} */
const newPerson = name => ({ id: uid('n'), name, kind: 'individual', ...blankItemFields() });
/** @returns {TimelineEvent} */
const newEvent = (name, extra) => Object.assign({ id: uid('ev'), name, ...blankItemFields() }, extra);

/** Adds a person, as a child of the selected person if there is one, and opens their name for typing. */
function addPerson() {
  const parent = UI.selectedKind === 'node' ? index.nodes.get(UI.selectedId) : null;
  const person = newPerson('New person');
  state.nodes.push(person);
  if (parent) {
    state.edges.push({ id: uid('e'), a: parent.id, b: person.id, type: EDGE_TYPE.CHILD });
    collapsedIds.delete(parent.id);
  }
  reindex();
  selectItem('node', person.id, { reveal: true });
  save();
  focusNameField();
}
/** Adds an event in the middle of the timeline window and switches to the timeline. */
function addEvent() {
  const middle = Math.round((UI.tl.t0 + UI.tl.t1) / 2);
  const event = newEvent('New event', { lane: state.lanes[0] || '', s: middle });
  state.events.push(event);
  reindex();
  UI.view = 'timeline';
  syncView();
  selectItem('event', event.id);
  save();
  focusNameField();
}
function focusNameField() {
  const field = $('#fName');
  if (field) {
    field.focus();
    field.select();
  }
}
function deleteSelected() {
  const id = UI.selectedId;
  if (UI.selectedKind === 'node') {
    state.families.forEach(group => {
      group.origins = group.origins.filter(x => x !== id);
      group.manual = group.manual.filter(x => x !== id);
      group.excl = group.excl.filter(x => x !== id);
    });
    state.nodes = state.nodes.filter(person => person.id !== id);
    state.edges = state.edges.filter(edge => edge.a !== id && edge.b !== id);
    collapsedIds.delete(id);
  } else state.events = state.events.filter(event => event.id !== id);
  reindex();
  selectItem(null, null);
  renderRail();
  save();
}

/* ---------- Dates ---------- */

/** The decimal year typed in the start (which = 's') or end ('e') fields, or null when the year is empty. */
function readDate(which) {
  const year = parseInt($('#' + which + '-y').value, 10);
  if (!year || year < 1) return null;
  return toDecimalYear(year, $('#' + which + '-era').value, parseInt($('#' + which + '-m').value, 10) || 0);
}
/** Copies both dates from the panel to the item and updates the note under them. */
function readDates(item) {
  item.s = readDate('s');
  item.e = readDate('e');
  item.sEst = $('#s-est').checked;
  item.eEst = $('#e-est').checked;
  const note = $('#dnote');
  if (note) note.innerHTML = dateNote(item);
}
function applyDates(item) {
  readDates(item);
  commitChange({ inspector: false });
}
/** A typed field is confirmed: redraw once and flash a tick so it is clear the change has landed. */
function commitField(input) {
  commitChange({ inspector: false });
  if (!input || !input.isConnected) return;
  input.classList.remove('okflash');
  void input.offsetWidth; /* restarts the animation */
  input.classList.add('okflash');
}

/* ---------- Tags ---------- */

/** Finds or makes a tag from "Name" or "Category: Name". Returns null for empty text. */
function ensureTag(text) {
  text = (text || '').trim();
  if (!text) return null;
  let category = '',
    name = text;
  const colon = text.indexOf(':');
  if (colon > 0) {
    category = text.slice(0, colon).trim();
    name = text.slice(colon + 1).trim();
  }
  if (!name) return null;
  let tag = state.tags.find(
    t => t.name.toLowerCase() === name.toLowerCase() && (t.cat || '').toLowerCase() === category.toLowerCase()
  );
  if (!tag) {
    tag = { id: uid('t'), name, cat: category };
    state.tags.push(tag);
  }
  return tag;
}

/* ---------- Connections ---------- */

/** Picks the line a new or changed connection uses, from a line menu's value. A new line opens for editing. */
function setEdgeLine(edge, value) {
  if (value === NEW_LINE_OPTION) {
    const line = newLine();
    edge.line = line.id;
    UI.editingLineId = line.id;
    applyLineStyles();
  } else if (value && lineById(value)) edge.line = value;
  else delete edge.line;
}
/** Connects the selected person to another, using the relationship and line chosen in the panel. */
function addConnection(otherId) {
  const relationship = edgeForRelationship($('#cType').value, UI.selectedId, otherId);
  if (state.edges.some(e => e.a === relationship.a && e.b === relationship.b && e.type === relationship.type)) return;
  const edge = { id: uid('e'), a: relationship.a, b: relationship.b, type: relationship.type };
  const lineMenu = $('#cLine');
  if (lineMenu && lineMenu.value) setEdgeLine(edge, lineMenu.value);
  state.edges.push(edge);
  if (relationship.type !== EDGE_TYPE.LINK) collapsedIds.delete(relationship.a);
  commitChange({ rail: false });
}
/** Changes how an existing connection reads, in place, e.g. Linked to -> Descendant of. */
function changeConnectionType(edgeId, key) {
  const edge = state.edges.find(x => x.id === edgeId);
  if (!edge) return;
  const me = UI.selectedId;
  const relationship = edgeForRelationship(key, me, edge.a === me ? edge.b : edge.a);
  edge.a = relationship.a;
  edge.b = relationship.b;
  edge.type = relationship.type;
  if (relationship.type !== EDGE_TYPE.LINK) collapsedIds.delete(relationship.a);
  commitChange({ rail: false });
}
function changeConnectionLine(edgeId, value) {
  const edge = state.edges.find(x => x.id === edgeId);
  if (!edge) return;
  setEdgeLine(edge, value);
  applyLineStyles();
  renderLegend();
  commitChange({ rail: false });
}
function removeConnection(edgeId) {
  state.edges = state.edges.filter(edge => edge.id !== edgeId);
  commitChange({ rail: false });
}

/* ---------- Circles ---------- */

function addCircle(name) {
  state.circles.push({ id: uid('c'), name, color: CIRCLE_PALETTE[state.circles.length % CIRCLE_PALETTE.length] });
  commitChange({ canvas: false });
}
function deleteCircle(id) {
  state.circles = state.circles.filter(circle => circle.id !== id);
  state.nodes.concat(state.events).forEach(item => {
    item.circles = (item.circles || []).filter(circleId => circleId !== id);
  });
  if (UI.circleFilter === id) UI.circleFilter = null;
  UI.editingCircleId = null;
  UI.confirmDeleteCircleId = null;
  commitChange();
}

/* ---------- Generations ---------- */

/** Sets (or, with empty text, clears) the selected person's generation by hand. */
function setGeneration(person, text) {
  const value = text.trim();
  delete person.genEst;
  if (value === '' || !isFinite(+value)) delete person.gen;
  else person.gen = Math.round(+value);
  commitChange();
}
/** Places the selected person in the generation of the contemporaries chosen in the panel. */
function applyContemporaries() {
  const person = selectedItem();
  const estimate = UI.contemporaries.length ? estimateGenerationFrom(UI.contemporaries) : null;
  if (!person || !estimate) return;
  person.gen = estimate.gen;
  person.genEst = true;
  if (person.s == null && estimate.s != null) {
    person.s = estimate.s;
    person.sEst = true;
  }
  UI.contemporaries = [];
  groupsChanged();
}
/** Adds the names typed into the group editor as people in that group, placed by the chosen contemporaries. */
function addCensusPeople() {
  const group = groupById(UI.editingGroupId);
  const names = parseNames(UI.groupDialogNames);
  if (!group || !names.length) return;
  const estimate = UI.groupDialogContemporaries.length ? estimateGenerationFrom(UI.groupDialogContemporaries) : null;
  names.forEach(name => {
    const person = newPerson(name);
    if (estimate) {
      person.gen = estimate.gen;
      person.genEst = true;
      if (estimate.s != null) {
        person.s = estimate.s;
        person.sEst = true;
      }
    }
    state.nodes.push(person);
    group.manual.push(person.id);
  });
  UI.groupDialogNames = '';
  groupsChanged();
}
/** Removes the selected person from a group: undoes an add by hand, or excludes them (and their descendants). */
function leaveGroup(groupId) {
  const group = groupById(groupId),
    id = UI.selectedId;
  if (!group || !id) return;
  if (group.manual.includes(id)) group.manual = group.manual.filter(x => x !== id);
  else if (!group.excl.includes(id)) group.excl.push(id);
  groupsChanged();
}
/** Adds the selected person to a group by hand (and lifts any earlier exclusion). */
function joinGroup(groupId) {
  const group = groupById(groupId),
    id = UI.selectedId;
  if (!group || !id) return;
  group.excl = group.excl.filter(x => x !== id);
  if (!group.manual.includes(id)) group.manual.push(id);
  groupsChanged();
}
function deleteGroup(id) {
  state.families = state.families.filter(group => group.id !== id);
  state.families.forEach(group => {
    if (group.parent === id) delete group.parent;
  });
  state.famCollapsed = state.famCollapsed.filter(x => x !== id);
  if (UI.focusedGroupId === id) UI.focusedGroupId = null;
  if (UI.highlightedGroupId === id) UI.highlightedGroupId = null;
  closeGroupDialog();
  groupsChanged();
}

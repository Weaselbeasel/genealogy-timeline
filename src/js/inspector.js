/* The details panel on the right: everything about the selected person or event. Typing in it is handled in
   events.js; the edits themselves are in editing.js. */

/** Relationship types, each seen from the selected person looking at another person. */
const RELATIONSHIPS = Object.freeze([
  { key: 'child-of', label: 'Child of', type: EDGE_TYPE.CHILD, selfIsFrom: false },
  { key: 'parent-of', label: 'Parent of', type: EDGE_TYPE.CHILD, selfIsFrom: true },
  { key: 'desc-of', label: 'Descendant of', type: EDGE_TYPE.DESCENDANT, selfIsFrom: false },
  { key: 'anc-of', label: 'Ancestor of', type: EDGE_TYPE.DESCENDANT, selfIsFrom: true },
  { key: 'spouse', label: 'Spouse of', type: EDGE_TYPE.SPOUSE, selfIsFrom: true },
  { key: 'legal', label: 'Legal child of', type: EDGE_TYPE.LEGAL, selfIsFrom: false },
  { key: 'legal-parent', label: 'Legal parent of', type: EDGE_TYPE.LEGAL, selfIsFrom: true },
  { key: 'link', label: 'Linked to', type: EDGE_TYPE.LINK, selfIsFrom: true },
]);
const DEFAULT_RELATIONSHIP = 'child-of';
/** Width of the coloured mark beside a connection that uses a named line (pixels). */
const LINE_MARK_WIDTH = 3;
const LINE_MARK_GAP = 6;

const relationshipOptions = selectedKey =>
  RELATIONSHIPS.map(
    relationship =>
      html`<option value="${relationship.key}" ${relationship.key === selectedKey ? ' selected' : ''}>${relationship.label}</option>`
  );
/** How an edge reads from one of its ends, as a RELATIONSHIPS key. */
function relationshipKey(edge, selfId) {
  const selfIsFrom = edge.a === selfId;
  const isSymmetric = edge.type === EDGE_TYPE.SPOUSE || !isDescentLink(edge.type);
  const match = RELATIONSHIPS.find(
    relationship => relationship.type === edge.type && (isSymmetric || relationship.selfIsFrom === selfIsFrom)
  );
  return match ? match.key : 'link';
}
/** The edge a relationship makes between me and other. Unknown keys make a plain link. */
function edgeForRelationship(key, me, other) {
  const relationship = RELATIONSHIPS.find(r => r.key === key) || RELATIONSHIPS.find(r => r.key === 'link');
  return relationship.selfIsFrom
    ? { a: me, b: other, type: relationship.type }
    : { a: other, b: me, type: relationship.type };
}

/** Year, era, month, estimate and Clear for the start (which = 's') or end ('e'). */
function dateRow(which, decimalYear, estimated) {
  const date = decimalYear == null ? null : fromDecimalYear(decimalYear);
  const months = MONTH_NAMES.map(
    (name, i) => html`<option value="${i + 1}" ${date && date.m === i + 1 ? ' selected' : ''}>${name}</option>`
  );
  return html`<div class="dr"><input type="number" id="${which}-y" min="1" max="9999" inputmode="numeric" placeholder="Year" value="${date ? date.y : ''}" aria-label="${which === 's' ? 'Start' : 'End'} year"><select id="${which}-era" aria-label="Era"><option${!date || date.era === 'BCE' ? ' selected' : ''}>BCE</option><option${date && date.era === 'CE' ? ' selected' : ''}>CE</option></select><select id="${which}-m" aria-label="Month"><option value="0">Month</option>${months}</select><label class="est"><input type="checkbox" id="${which}-est"${estimated ? ' checked' : ''}> Estimate</label><button class="btn sm ghost" data-act="clr" data-k="${which}">Clear</button></div>`;
}
function dateNote(item) {
  if (item.s == null) return html`<div class="note">No start year, so this is not on the timeline.</div>`;
  if (item.e != null && item.e < item.s) return html`<div class="warn">The end comes before the start.</div>`;
  const length = durationText(item);
  return html`<div class="note">On the timeline: ${dateSpanText(item)}${length && ` (${length})`}</div>`;
}

const tagLabel = tag => (tag.cat ? tag.cat + ': ' : '') + tag.name;
function tagBlock(item) {
  const chips = item.tags.map(id => {
    const tag = index.tags.get(id);
    return (
      tag &&
      html`<span class="chip" style="--tc:${tagCategoryColor(tag.cat)}"><i></i>${tagLabel(tag)}<button data-act="rm-tag" data-id="${id}" aria-label="Remove tag">&times;</button></span>`
    );
  });
  return html`<div class="chips">${chips}</div><input type="text" id="tagIn" list="tagList" placeholder="Add a tag, or Category: Name" aria-label="Add tag"/><datalist id="tagList">${state.tags.map(tag => html`<option value="${tagLabel(tag)}"></option>`)}</datalist>`;
}
function circleBlock(item) {
  return html`<div class="chips">${state.circles.map(circle => {
    const on = item.circles.includes(circle.id);
    return html`<button class="chip${on ? ' on' : ''}" style="--tc:${circle.color}" data-act="tog-circle" data-id="${circle.id}" aria-pressed="${String(on)}"><i></i>${circle.name}</button>`;
  })}</div>`;
}

function connectionsBlock(person) {
  const edges = (index.edgesOf.get(person.id) || []).slice();
  const rows = edges.slice(0, MAX_CONNECTIONS_LISTED).map(edge => {
    const otherId = edge.a === person.id ? edge.b : edge.a;
    const other = index.nodes.get(otherId);
    if (!other) return '';
    const line = edge.line && lineById(edge.line);
    const lineMark =
      line && html` style="border-left:${LINE_MARK_WIDTH}px solid ${line.color};padding-left:${LINE_MARK_GAP}px"`;
    return html`<div class="cn"><select class="relsel" data-retype="${edge.id}" aria-label="Relationship to ${other.name}">${relationshipOptions(relationshipKey(edge, person.id))}</select><a data-act="go" data-id="${otherId}" ${lineMark}>${other.name}</a><select class="linesel" data-lineof="${edge.id}" aria-label="Line for the connection to ${other.name}" title="Line">${lineOptions(edge.line)}</select><button data-act="rm-edge" data-id="${edge.id}" aria-label="Remove connection">&times;</button></div>`;
  });
  const more = edges.length - MAX_CONNECTIONS_LISTED;
  return html`${rows}${more > 0 && html`<div class="note">and ${more} more</div>`}${
    !edges.length && html`<div class="note">Not connected to anyone yet.</div>`
  }<div class="row"><select id="cType" aria-label="Relationship">${relationshipOptions(DEFAULT_RELATIONSHIP)}</select><select id="cLine" class="linesel" aria-label="Line for the new connection" title="Line">${lineOptions('')}</select><input type="search" id="cQ" placeholder="Find a person" autocomplete="off" aria-label="Find a person to connect" class="u-grow"/></div><div class="res" id="cRes"></div>`;
}

/** Redraws the details panel from fresh data, and keeps the scroll position when the same item stays selected. */
function renderInspector() {
  reindex();
  const el = $('#insp');
  const key = UI.selectedKind + ':' + UI.selectedId;
  const previous = el.querySelector('.scroll');
  const scrollTop = previous && el.dataset.key === key ? previous.scrollTop : 0;
  el.innerHTML = selectedItem() ? inspectorHtml(selectedItem()) : emptyInspectorHtml();
  el.dataset.key = key;
  const scroller = el.querySelector('.scroll');
  if (scroller) scroller.scrollTop = scrollTop;
}

function emptyInspectorHtml() {
  return html`<div class="i-head"><div class="u-grow"><div class="i-title i-title-static">Nothing selected</div></div><button class="icon only-narrow" data-act="close-insp" aria-label="Close">&times;</button></div><div class="scroll"><div class="sec"><div class="note">Pick a name in the tree or a bar on the timeline to edit it. New people are added under the one you have selected.</div><div class="row"><button class="btn primary" data-act="add-person">+ Person</button><button class="btn" data-act="add-group">+ Group</button><button class="btn" data-act="add-event">+ Event</button></div></div><div class="sec"><h2>How it fits together</h2><div class="note">People are nodes. Connections between them are lines: parent to child, spouse, legal parent, or any other link. A node can sit in several circles and carry any number of tags.</div><div class="note">Give a node a start year and it appears on the timeline. Mark a date as an estimate and its bar fades at that end. Events never touch the tree.</div></div></div>`;
}

function inspectorHtml(item) {
  const isPerson = UI.selectedKind === 'node';
  const what = isPerson ? 'person' : 'event';
  return html`<div class="i-head"><input type="text" class="i-title" id="fName" value="${item.name}" aria-label="Name"/><button class="icon" data-act="close-insp" aria-label="Close">&times;</button></div><div class="i-sub">${inspectorSubtitle(item, isPerson)}</div>${dateWarningHtml(item, isPerson)}${focusButtonHtml(item, isPerson)}<div class="scroll">${basicsHtml(item, isPerson)}<div class="sec"><h2>Dates</h2><div class="lbl">Start</div>${dateRow('s', item.s, item.sEst)}<div class="lbl">End (leave empty for a single date)</div>${dateRow('e', item.e, item.eEst)}<div id="dnote">${dateNote(item)}</div></div><div class="sec"><h2>Tags</h2>${tagBlock(item)}</div><div class="sec"><h2>Circles</h2>${circleBlock(item)}</div>${
    isPerson && html`<div class="sec"><h2>Connections</h2>${connectionsBlock(item)}</div>${groupsSection(item)}`
  }<div class="sec"><h2>Notes</h2><textarea id="fNotes" aria-label="Notes">${item.notes}</textarea></div><div class="sec"><button class="btn danger" id="btnDel" data-act="del">Delete ${what}</button></div></div>`;
}

/** "Person · generation 4 · 3 direct branches" or "Event". */
function inspectorSubtitle(item, isPerson) {
  if (!isPerson) return 'Event';
  const branches = (index.childrenOf.get(item.id) || []).length;
  return (
    'Person · generation ' +
    generationOf(item.id) +
    (branches ? ` · ${branches} direct ${plural(branches, 'branch', 'branches')}` : '')
  );
}
function dateWarningHtml(item, isPerson) {
  const issues = isPerson && index.dateIssuesOf ? index.dateIssuesOf.get(item.id) || [] : [];
  return issues.length > 0 && html`<div class="warnbox"><b>⚠ Check the dates.</b> ${issues.join(' ')}</div>`;
}
/** Focus on the tree (people only), or centre the timeline on this item. */
function focusButtonHtml(item, isPerson) {
  const what = isPerson ? 'person' : 'event';
  if (UI.view === 'timeline') {
    const focused = UI.timelineFocusId === item.id;
    return html`<div class="i-actions"><button class="btn sm${focused ? ' primary' : ''}" data-act="focus" title="Centre the timeline on this ${what} and show who and what shared its years">${focused ? 'Stop focusing timeline' : 'Focus timeline on this ' + what}</button></div>`;
  }
  return (
    isPerson &&
    html`<div class="i-actions"><button class="btn sm" data-act="focus" title="Collapse everything except this person's line and branch">Focus on this person</button></div>`
  );
}
function basicsHtml(item, isPerson) {
  const generation =
    isPerson &&
    html`<div class="row u-center"><label class="lbl u-flush" for="fGen">Generation</label><input type="number" step="1" id="fGen" class="gen-input" placeholder="${inheritedGenerationOf(item.id)}" value="${hasGenerationOverride(item) ? item.gen : ''}" aria-label="Generation override"/><button class="btn sm ghost" data-act="clr-gen" ${hasGenerationOverride(item) ? '' : ' hidden'}>Auto</button></div><div class="note">Type a number to set this person's generation by hand. Their children, and everyone below, shift with them. Leave empty for automatic.</div>`;
  return html`<div class="sec"><h2>Basics</h2><div class="row"><input type="text" id="fLane" list="laneList" placeholder="Timeline lane" value="${item.lane}" class="lane-input" aria-label="Timeline lane"/><datalist id="laneList">${state.lanes.map(lane => html`<option value="${lane}"></option>`)}</datalist><input type="color" id="fColor" value="${validColor(item.color, DEFAULT_COLOR)}" aria-label="Colour: timeline bar${isPerson ? ' and tree outline' : ''}"/><button class="btn sm ghost" id="clrColorBtn" data-act="clr-color" title="Go back to the automatic colour" ${item.color ? '' : ' hidden'}>Auto</button></div>${generation}<div class="note">${isPerson ? 'Colours the timeline bar and the outline in the lineage tree.' : 'Colours the bar on the timeline.'}</div></div>`;
}

/** Search results under "Find a person" in Connections. */
function renderConnectionResults(query) {
  const el = $('#cRes');
  if (!el) return;
  query = (query || '').trim().toLowerCase();
  if (!query) {
    el.innerHTML = '';
    return;
  }
  const found = state.nodes
    .filter(person => person.id !== UI.selectedId && person.name.toLowerCase().indexOf(query) >= 0)
    .slice(0, MAX_SEARCH_RESULTS);
  el.innerHTML = found.length
    ? html`${found.map(
        person =>
          html`<button class="row-btn" data-act="add-edge" data-id="${person.id}"><span class="nm">${person.name}<br/><small>${placeInTreeText(person)}</small></span></button>`
      )}`
    : html`<div class="note">No match.</div>`;
}

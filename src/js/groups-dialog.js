/* Editing groups: the group editor dialog, the Groups part of the details panel, and estimating a generation from
   the people someone was listed with. */

/** A spread of this many generations or more among the chosen contemporaries earns a warning. */
const WIDE_GENERATION_SPREAD = 2;

/** Names typed one per line (or separated by ; or ,), without blanks or repeats. */
function parseNames(text) {
  const seen = new Set();
  return (text || '')
    .split(/[\n;,]+/)
    .map(name => name.trim())
    .filter(name => name && !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()));
}
function median(values) {
  if (!values.length) return null;
  values = values.slice().sort((x, y) => x - y);
  const middle = values.length >> 1;
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

/**
 * A generation (and start year) for someone known only from who they were listed with.
 * @param {string[]} ids the contemporaries
 * @returns {{gen: number, spread: number, s: number|null, n: number}|null} n: how many people it is based on
 */
function estimateGenerationFrom(ids) {
  const generations = ids.filter(id => index.nodes.has(id)).map(id => generationOf(id));
  if (!generations.length) return null;
  const starts = ids
    .map(id => index.nodes.get(id) && index.nodes.get(id).s)
    .filter(year => year != null && isFinite(year));
  return {
    gen: Math.round(median(generations)),
    spread: Math.max(...generations) - Math.min(...generations),
    s: starts.length ? Math.round(median(starts)) : null,
    n: generations.length,
  };
}
function estimateText(estimate) {
  if (!estimate) return 'Pick people who appear in the same census or list to estimate a generation.';
  const startYear =
    estimate.s != null ? ', start year ≈ ' + dateSpanText({ s: estimate.s, e: null, sEst: true, eEst: false }) : '';
  const spreadWarning =
    estimate.spread >= WIDE_GENERATION_SPREAD
      ? '; they span ' + (estimate.spread + 1) + ' generations, so check it'
      : '';
  return (
    `Estimated generation ≈ ${estimate.gen}${startYear}` +
    ` (from ${estimate.n} ${plural(estimate.n, 'person', 'people')}${spreadWarning}).`
  );
}

/** Search results for picking a person: each is a button with the given action. */
function personSearchResults(query, actionName, skipIds) {
  query = (query || '').trim().toLowerCase();
  if (!query) return '';
  const found = state.nodes
    .filter(person => !(skipIds && skipIds.has(person.id)) && person.name.toLowerCase().indexOf(query) >= 0)
    .slice(0, MAX_SEARCH_RESULTS);
  if (!found.length) return html`<div class="note">No match.</div>`;
  return html`${found.map(
    person =>
      html`<button class="row-btn" data-act="${actionName}" data-id="${person.id}"><span class="nm">${person.name}<br/><small>${placeInTreeText(person)} · generation ${generationOf(person.id)}</small></span></button>`
  )}`;
}
/** Removable name chips for a list of people. Returns an empty list when nobody in it exists. */
const personChips = (ids, actionName) =>
  ids
    .filter(id => index.nodes.has(id))
    .map(
      id =>
        html`<span class="fchip">${index.nodes.get(id).name}<button data-act="${actionName}" data-id="${id}" aria-label="Remove">&times;</button></span>`
    );
const chipsOrNote = (chips, note) => (chips.length ? chips : html`<span class="note u-flush">${note}</span>`);

/** Something about groups changed: redraw everything that shows groups, then save. */
function groupsChanged() {
  commitChange({ groupDialog: true });
}

function newGroup(originId) {
  const origin = originId && index.nodes.get(originId);
  const group = {
    id: uid('f'),
    name: origin ? 'Descendants of ' + origin.name : 'New group',
    color: groupColor(state.families.length),
    origins: originId ? [originId] : [],
    manual: [],
    excl: [],
    notes: '',
  };
  state.families.push(group);
  UI.editingGroupId = group.id;
  UI.groupDialogContemporaries = [];
  UI.groupDialogNames = '';
  groupsChanged();
  $('#famDlg').hidden = false;
  renderGroupDialog();
  const nameInput = $('#famName');
  if (nameInput) {
    nameInput.focus();
    nameInput.select();
  }
}
function openGroupDialog(groupId) {
  UI.editingGroupId = groupId;
  UI.groupDialogContemporaries = [];
  UI.groupDialogNames = '';
  $('#famDlg').hidden = false;
  renderGroupDialog();
}
function closeGroupDialog() {
  $('#famDlg').hidden = true;
  UI.editingGroupId = null;
}

function renderGroupDialog() {
  const group = groupById(UI.editingGroupId);
  if (!group) {
    $('#famDlg').hidden = true;
    return;
  }
  $('#famBox').innerHTML =
    html`${groupHeaderHtml(group)}${groupStartsHtml(group)}${censusHtml()}${groupByHandHtml(group)}<div class="sec"><div class="row"><button class="btn danger" data-act="fam-del">Delete group</button><span class="grow"></span><button class="btn primary" data-act="fam-done">Done</button></div><div class="note">Deleting a group never deletes any people.</div></div>`;
}

function groupHeaderHtml(group) {
  const members = index.groupMembers.get(group.id) || new Set();
  const byHand = group.manual.filter(id => index.nodes.has(id)).length;
  return html`<div class="sec"><div class="row u-center"><input type="text" id="famName" class="i-title u-grow u-shrink-ok" value="${group.name}" aria-label="Group name"/><input type="color" id="famColor" value="${validColor(group.color, DEFAULT_COLOR)}" aria-label="Group colour"/><button class="icon" data-act="fam-done" aria-label="Close">&times;</button></div><div class="note"><b>${members.size}</b> ${plural(members.size, 'person', 'people')} belong to this group: everyone descended from its starting people${byHand > 0 && `, plus ${byHand} added by hand`}. Spouses are not counted.</div></div>`;
}

/** Starting people, and which group this one sits inside. */
function groupStartsHtml(group) {
  const automatic = group.parent === undefined || (group.parent && !index.groupsById.has(group.parent));
  const automaticParent = index.groupParentOf.get(group.id);
  const automaticName = automatic && automaticParent ? groupById(automaticParent).name : '';
  const parentOptions = html`<option value="auto" ${automatic ? ' selected' : ''}>Automatic${automaticName && ` (${automaticName})`}</option><option value="none" ${group.parent === '' ? ' selected' : ''}>Not inside another group</option>${state.families
    .filter(other => other.id !== group.id)
    .map(
      other => html`<option value="${other.id}" ${group.parent === other.id ? ' selected' : ''}>${other.name}</option>`
    )}`;
  const selectedPerson = UI.selectedKind === 'node' && UI.selectedId && index.nodes.get(UI.selectedId);
  const useSelected =
    selectedPerson &&
    html`<button class="btn sm" data-act="fam-use-sel">Use ${truncate(selectedPerson.name, MAX_NAME_CHARS_ON_BUTTON)}</button>`;
  return html`<div class="sec"><h2>Starts from</h2><div class="chips">${chipsOrNote(personChips(group.origins, 'fam-rm-origin'), 'No starting person yet.')}</div><div class="row"><input type="search" id="fdQ" placeholder="Find a person to start from" autocomplete="off" class="u-grow" aria-label="Find a starting person"/>${useSelected}</div><div class="res" id="fdRes"></div><div class="lbl">Inside</div><select id="famParent" aria-label="Inside which group">${parentOptions}</select></div>`;
}

/** Adding people known only from a census or list. */
function censusHtml() {
  const names = parseNames(UI.groupDialogNames);
  const estimate = UI.groupDialogContemporaries.length ? estimateGenerationFrom(UI.groupDialogContemporaries) : null;
  return html`<div class="sec"><h2>Add people from a census or list</h2><div class="note">For people whose line is not known. They join this group and are placed by the contemporaries you name, no parents needed.</div><textarea id="fdText" placeholder="One name per line" aria-label="Names to add">${UI.groupDialogNames}</textarea><div class="lbl">Listed alongside</div><div class="chips">${chipsOrNote(personChips(UI.groupDialogContemporaries, 'fd-rm-along'), 'Nobody chosen.')}</div><input type="search" id="fdAQ" placeholder="Find someone from the same census" autocomplete="off" aria-label="Find a contemporary"/><div class="res" id="fdARes"></div><div class="note">${estimateText(estimate)}</div><div class="row"><button class="btn primary" data-act="fam-add-people" ${names.length ? '' : ' disabled'}>${addPeopleLabel(names.length)}</button></div></div>`;
}
/** "Add 3 people", "Add 1 person", or "Add  people" while the box is empty. */
const addPeopleLabel = count => 'Add ' + (count || '') + ' ' + plural(count, 'person', 'people');

function groupByHandHtml(group) {
  const added = group.manual.filter(id => index.nodes.has(id));
  const removed = group.excl.filter(id => index.nodes.has(id));
  if (!added.length && !removed.length) return '';
  const removedChips = removed.map(
    id =>
      html`<span class="fchip">${index.nodes.get(id).name}<button data-act="fam-restore" data-id="${id}" aria-label="Put back">&#8634;</button></span>`
  );
  return html`<div class="sec"><h2>Added and removed by hand</h2>${
    added.length > 0 &&
    html`<div class="lbl">Added</div><div class="chips">${personChips(added, 'fam-rm-manual')}</div>`
  }${
    removed.length > 0 && html`<div class="lbl">Removed from this group</div><div class="chips">${removedChips}</div>`
  }</div>`;
}

/** The Groups and Estimate by contemporaries sections of a person's details. */
function groupsSection(person) {
  const mine = index.groupsOf.get(person.id) || [];
  const others = state.families.filter(group => !mine.includes(group.id));
  const rows = mine.length
    ? mine.map(groupId => {
        const group = groupById(groupId),
          byHand = group.manual.includes(person.id);
        return html`<div class="cn"><i class="dot" style="--c:${group.color}"></i><a data-act="fam-edit" data-id="${groupId}">${group.name}</a><span class="ct u-shrink-ok">${byHand ? 'added by hand' : 'by descent'}</span><button data-act="fam-leave" data-id="${groupId}" aria-label="Remove from ${group.name}" title="${byHand ? 'Remove from this group' : 'Not part of this group (their descendants too)'}">&times;</button></div>`;
      })
    : html`<div class="note">Not in any group yet.</div>`;
  const join =
    others.length > 0 &&
    html`<select id="famJoin" aria-label="Add to a group" class="u-grow u-shrink-ok"><option value="">Add to a group&hellip;</option>${others.map(group => html`<option value="${group.id}">${group.name}</option>`)}</select>`;
  const estimate = UI.contemporaries.length ? estimateGenerationFrom(UI.contemporaries) : null;
  const apply =
    UI.contemporaries.length > 0 &&
    html`<div class="note">${estimateText(estimate)}</div><div class="row"><button class="btn sm primary" data-act="ins-apply-along">Apply</button></div>`;
  return html`<div class="sec"><h2>Groups</h2>${rows}<div class="row">${join}<button class="btn sm" data-act="fam-from" title="Make a group of everyone descended from this person">New group from here</button></div></div><div class="sec"><h2>Estimate by contemporaries</h2><div class="note">If you only know who they were listed with, choose those people and this person is placed in their generation.</div><div class="chips">${personChips(UI.contemporaries, 'ins-rm-along')}</div><input type="search" id="aQ" placeholder="Find a contemporary" autocomplete="off" aria-label="Find a contemporary"/><div class="res" id="aRes"></div>${apply}</div>`;
}

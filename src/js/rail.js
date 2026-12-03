/* The left panel: search, date checks, groups, circles, tags and lines. */

/** Multiplier for the tag-category hash. */
const HASH_MULTIPLIER = 31;
/** Each nesting level indents a group in the list by this much, up to MAX_GROUP_INDENT_LEVELS levels (pixels). */
const GROUP_INDENT_PX = 14;
const MAX_GROUP_INDENT_LEVELS = 5;
const UNCATEGORISED_TAGS = 'Other';

/** A colour picked from the tag category's name, so a category always gets the same colour. */
function tagCategoryColor(category) {
  let hash = 0;
  for (const ch of category || '') hash = (hash * HASH_MULTIPLIER + ch.charCodeAt(0)) >>> 0;
  return TAG_CATEGORY_PALETTE[hash % TAG_CATEGORY_PALETTE.length];
}

/** People and events using a tag or circle. */
function usageCount(key, id) {
  return (
    state.nodes.filter(person => person[key].includes(id)).length +
    state.events.filter(event => event[key].includes(id)).length
  );
}

/** Children dated before a parent, listed so they can be found. */
function renderChecks() {
  const el = $('#secChecks');
  if (!el) return;
  const issues = (index && index.dateIssues) || [];
  if (!issues.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  const rows = issues.slice(0, MAX_DATE_ISSUES_LISTED).map(issue => {
    const child = index.nodes.get(issue.child),
      parent = index.nodes.get(issue.parent);
    const childDate = formatDecimalYear(child.s),
      parentDate = formatDecimalYear(parent.s);
    return html`<button class="row-btn check-row" data-act="go" data-id="${child.id}" title="${child.name} ${childDate}, parent ${parent.name} ${parentDate}"><span class="nm u-wrap-text">⚠ ${child.name} <span class="u-faint">${childDate}</span></span><span class="sub check-sub">before parent ${parent.name} (${parentDate})</span></button>`;
  });
  const more = issues.length - MAX_DATE_ISSUES_LISTED;
  el.innerHTML = html`<h2>Date checks <span class="ct h-count">${issues.length}</span></h2><div class="note">A child is dated before a parent. Click one to look at it.</div><div class="res u-full-height">${rows}${more > 0 && html`<div class="note">and ${more} more</div>`}</div>`;
}

/** A tag nobody uses any more is simply removed. */
function dropUnusedTags() {
  const used = new Set();
  state.nodes.concat(state.events).forEach(item => (item.tags || []).forEach(id => used.add(id)));
  if (!state.tags.some(tag => !used.has(tag.id))) return;
  state.tags
    .filter(tag => !used.has(tag.id))
    .forEach(tag => {
      index.tags.delete(tag.id);
      if (UI.tagFilter === tag.id) UI.tagFilter = null;
    });
  state.tags = state.tags.filter(tag => used.has(tag.id));
  save();
}

function renderRail() {
  renderChecks();
  const dated = state.nodes.filter(person => person.s != null).length;
  $('#stats').innerHTML =
    html`<div><b>${state.nodes.length}</b><span>people</span></div><div><b>${dated}</b><span>dated</span></div><div><b>${state.events.length}</b><span>events</span></div>`;
  dropUnusedTags();
  renderCircles();
  renderTags();
  renderLegend();
  renderSearchResults();
}

function circleRowHtml(circle) {
  if (UI.editingCircleId === circle.id) {
    const uses = usageCount('circles', circle.id);
    const deleteButton =
      UI.confirmDeleteCircleId === circle.id
        ? html`<button class="btn sm danger" data-act="del-circle" data-id="${circle.id}">Delete${uses ? ` (removes from ${uses})` : ''} — confirm</button>`
        : html`<button class="btn sm ghost" data-act="del-circle" data-id="${circle.id}">Delete</button>`;
    return html`<div class="cedit"><div class="row"><input type="color" class="cc-col" data-cid="${circle.id}" value="${validColor(circle.color, DEFAULT_COLOR)}" aria-label="Circle colour"/><input type="text" class="cc-name u-grow u-shrink-ok" data-cid="${circle.id}" value="${circle.name}" aria-label="Circle name"/></div><div class="row">${deleteButton}<button class="btn sm u-push-right" data-act="done-circle">Done</button></div></div>`;
  }
  return html`<div class="crow"><button class="row-btn${UI.circleFilter === circle.id ? ' on' : ''}" data-act="f-circle" data-id="${circle.id}"><i class="dot" style="--c:${circle.color}"></i><span class="nm">${circle.name}</span><span class="ct">${usageCount('circles', circle.id)}</span></button><button class="icon cpen" data-act="edit-circle" data-id="${circle.id}" aria-label="Rename or delete ${circle.name}" title="Rename, recolour or delete">&#9998;</button></div>`;
}
function renderCircles() {
  const list = state.circles.length
    ? html`<div class="res u-full-height">${state.circles.map(circleRowHtml)}</div>`
    : html`<div class="note">No circles yet.</div>`;
  $('#secCircles').innerHTML =
    html`<h2>Circles</h2>${list}<div class="row"><input type="text" id="newCircle" placeholder="New circle" aria-label="New circle name" class="u-grow"/><button class="btn sm" data-act="add-circle">Add</button></div>`;
}

function renderTags() {
  const byCategory = {};
  state.tags.forEach(tag => {
    const category = tag.cat || UNCATEGORISED_TAGS;
    (byCategory[category] = byCategory[category] || []).push(tag);
  });
  const sections = Object.keys(byCategory).map(
    category =>
      html`<div class="cat">${category}</div><div class="chips">${byCategory[category].map(
        tag =>
          html`<button class="chip${UI.tagFilter === tag.id ? ' on' : ''}" style="--tc:${tagCategoryColor(tag.cat)}" data-act="f-tag" data-id="${tag.id}"><i></i>${tag.name} <span class="ct">${usageCount('tags', tag.id)}</span></button>`
      )}</div>`
  );
  $('#secTags').innerHTML = html`<h2>Tags</h2>${sections}${
    !state.tags.length && html`<div class="note">Tags you add to a person show up here.</div>`
  }${filtersActive() && html`<button class="btn sm" data-act="clear-filters">Clear search and filters</button>`}`;
}

/* ---------- Groups list ---------- */

const ICON_FOLD = rawHtml(
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 8h6" stroke="currentColor" stroke-width="1.5"/></svg>'
);
const ICON_SHOW_ONLY = rawHtml(
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>'
);

/** The groups list: alphabetical inside each level of the nesting, filtered by the search box. A group that does not
    match is still listed, faded, when something inside it does, so you can see where the match sits.
    Returns the rows and how many groups matched. */
function groupListHtml() {
  const query = (UI.groupSearch || '').trim().toLowerCase(),
    nested = new Map();
  state.families.forEach(group => listIn(nested, index.groupParentOf.get(group.id) || '').push(group));
  nested.forEach(list =>
    list.sort(
      (x, y) =>
        x.name.localeCompare(y.name, undefined, { numeric: true, sensitivity: 'base' }) || (x.id < y.id ? -1 : 1)
    )
  );
  const matches = group => !query || group.name.toLowerCase().indexOf(query) >= 0;
  const keepCache = new Map();
  const keep = group => {
    if (!keepCache.has(group.id)) {
      keepCache.set(group.id, false);
      keepCache.set(group.id, matches(group) || (nested.get(group.id) || []).some(keep));
    }
    return keepCache.get(group.id);
  };
  /* A group folded into one name also tucks away the groups nested inside it, so the list can be browsed by opening
     only the branch you want. While searching, nothing is tucked away, so a match is never hidden. */
  const nestedCount = group => (nested.get(group.id) || []).reduce((count, inner) => count + 1 + nestedCount(inner), 0);
  const rows = [];
  let hits = 0;
  const walk = (parentId, depth) => {
    (nested.get(parentId) || []).forEach(group => {
      if (!keep(group)) return;
      const folded = state.famCollapsed.includes(group.id),
        isMatch = matches(group);
      if (isMatch) hits++;
      const tucked = !query && folded ? nestedCount(group) : 0;
      const indent = Math.min(depth, MAX_GROUP_INDENT_LEVELS) * GROUP_INDENT_PX;
      rows.push(
        html`<div class="frow${isMatch ? '' : ' ctx'}" style="padding-left:${indent}px"><button class="row-btn${UI.highlightedGroupId === group.id ? ' on' : ''}" data-act="fam-hl" data-id="${group.id}" title="Highlight this group"><i class="dot" style="--c:${group.color}"></i><span class="nm">${group.name}</span>${
          tucked > 0 &&
          html`<span class="hid" title="${tucked} nested ${plural(tucked, 'group', 'groups')} tucked away. Unfold to show them.">+${tucked}</span>`
        }<span class="ct">${index.groupMembers.get(group.id).size}</span></button><button class="icon fi${folded ? ' on' : ''}" data-act="fam-col" data-id="${group.id}" aria-label="Fold ${group.name} into one name" title="Fold into one name">${ICON_FOLD}</button><button class="icon fi${UI.focusedGroupId === group.id ? ' on' : ''}" data-act="fam-focus" data-id="${group.id}" aria-label="Show only ${group.name}" title="Show only this group">${ICON_SHOW_ONLY}</button><button class="icon fi" data-act="fam-edit" data-id="${group.id}" aria-label="Edit ${group.name}" title="Edit group">&#9998;</button></div>`
      );
      if (!tucked) walk(group.id, depth + 1);
    });
  };
  walk('', 0);
  if (query && !hits)
    return { rows: html`<div class="note">No group matches &ldquo;${UI.groupSearch.trim()}&rdquo;.</div>`, hits };
  return { rows: html`${rows}`, hits };
}
function groupCountText(matchCount) {
  const query = (UI.groupSearch || '').trim();
  return query ? matchCount + ' of ' + state.families.length + ' groups' : '';
}
/** Redraws only the list, so typing in the group search box keeps its focus. */
function updateGroupList() {
  const list = $('#famList');
  if (!list || !index || !index.groupMembers) return;
  const result = groupListHtml();
  list.innerHTML = result.rows;
  list.scrollTop = 0;
  const count = $('#famCount');
  if (count) count.textContent = groupCountText(result.hits);
}
function renderGroupsSection() {
  const el = $('#secFams');
  if (!el || !index || !index.groupMembers) return;
  const groups = state.families;
  const oldList = $('#famList'),
    scrollTop = oldList ? oldList.scrollTop : 0,
    active = document.activeElement,
    caret = active && active.id === 'famQ' ? [active.selectionStart, active.selectionEnd] : null;
  const result = groupListHtml();
  const deepest = groups.reduce((max, group) => Math.max(max, index.groupDepthOf.get(group.id) || 1), 0);
  const levelOptions = [html`<option value="0">Show everyone</option>`];
  for (let level = 1; level <= deepest; level++)
    levelOptions.push(
      html`<option value="${level}" ${UI.groupFoldLevel === level ? ' selected' : ''}>Fold groups at level ${level}</option>`
    );
  const body = groups.length
    ? html`<input type="search" id="famQ" placeholder="Search groups" autocomplete="off" aria-label="Search groups" value="${UI.groupSearch || ''}"/><div class="note count-note" id="famCount">${groupCountText(result.hits)}</div><div class="res fl" id="famList">${result.rows}</div><div class="row u-center"><select id="famLvl" aria-label="Fold groups by level" class="u-grow u-shrink-ok">${levelOptions}</select><label class="note inline-check"><input type="checkbox" id="famTint" ${UI.tintGroups ? ' checked' : ''}/>Tint</label></div>`
    : html`<div class="note">A group is a label for everyone descended from a starting person, such as all descendants of Jacob. Name it however suits you: a family, a tribe, a house. Add one with + New.</div>`;
  el.innerHTML = html`<div class="row u-center"><h2 class="u-grow u-flush">Groups</h2><button class="btn sm" data-act="fam-new">+ New</button></div>${body}`;
  const newList = $('#famList');
  if (newList) newList.scrollTop = scrollTop;
  if (caret) {
    const input = $('#famQ');
    if (input) {
      input.focus();
      try {
        input.setSelectionRange(caret[0], caret[1]);
      } catch (e) {
        /* some input types do not support a selection */
      }
    }
  }
}

function renderSearchResults() {
  const el = $('#qres');
  if (!UI.search) {
    el.innerHTML = '';
    return;
  }
  const query = UI.search.toLowerCase();
  const found = state.nodes
    .filter(person => person.name.toLowerCase().indexOf(query) >= 0)
    .slice(0, MAX_SEARCH_RESULTS);
  el.innerHTML = html`${found.map(
    person =>
      html`<button class="row-btn" data-act="go" data-id="${person.id}"><span class="nm">${person.name}<br/><small>${placeInTreeText(person)}</small></span></button>`
  )}${!found.length && html`<div class="note">No match.</div>`}`;
}

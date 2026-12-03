/* ---------- Groups: editing ---------- */
function parseNames(text) {
  const seen = new Set();
  return (text || '')
    .split(/[\n;,]+/)
    .map(x => x.trim())
    .filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
}
function median(values) {
  if (!values.length) return null;
  values = values.slice().sort((x, y) => x - y);
  const m = values.length >> 1;
  return values.length % 2 ? values[m] : (values[m - 1] + values[m]) / 2;
}
function estimateGenerationFrom(ids) {
  const gs = ids.filter(i => index.nodes.has(i)).map(i => generationOf(i));
  if (!gs.length) return null;
  const ss = ids.map(i => index.nodes.get(i) && index.nodes.get(i).s).filter(x => x != null && isFinite(x));
  return {
    gen: Math.round(median(gs)),
    spread: Math.max.apply(null, gs) - Math.min.apply(null, gs),
    s: ss.length ? Math.round(median(ss)) : null,
    n: gs.length,
  };
}
function estimateText(est) {
  if (!est) return 'Pick people who appear in the same census or list to estimate a generation.';
  return (
    'Estimated generation \u2248 ' +
    est.gen +
    (est.s != null ? ', start year \u2248 ' + dateSpanText({ s: est.s, e: null, sEst: true, eEst: false }) : '') +
    ' (from ' +
    est.n +
    ' ' +
    (est.n === 1 ? 'person' : 'people') +
    (est.spread >= 2 ? '; they span ' + (est.spread + 1) + ' generations, so check it' : '') +
    ').'
  );
}
function personSearchResults(query, actionName, skipIds) {
  query = (query || '').trim().toLowerCase();
  if (!query) return '';
  const r = state.nodes
    .filter(n => !(skipIds && skipIds.has(n.id)) && n.name.toLowerCase().indexOf(query) >= 0)
    .slice(0, 8);
  return (
    r
      .map(
        n =>
          '<button class="row-btn" data-act="' +
          actionName +
          '" data-id="' +
          n.id +
          '"><span class="nm">' +
          esc(n.name) +
          '<br><small>' +
          esc(placeInTreeText(n)) +
          ' \u00b7 generation ' +
          generationOf(n.id) +
          '</small></span></button>'
      )
      .join('') || '<div class="note">No match.</div>'
  );
}
const personChips = (ids, actionName) =>
  ids
    .filter(i => index.nodes.has(i))
    .map(
      i =>
        '<span class="fchip">' +
        esc(index.nodes.get(i).name) +
        '<button data-act="' +
        actionName +
        '" data-id="' +
        i +
        '" aria-label="Remove">&times;</button></span>'
    )
    .join('');
function groupsChanged() {
  reindex();
  descendantCountCache.clear();
  renderRail();
  renderInspector();
  if (!$('#famDlg').hidden) renderGroupDialog();
  drawTree();
  save();
}
function newGroup(originId) {
  const f = {
    id: uid('f'),
    name: originId && index.nodes.get(originId) ? 'Descendants of ' + index.nodes.get(originId).name : 'New group',
    color: groupColor(state.families.length),
    origins: originId ? [originId] : [],
    manual: [],
    excl: [],
    notes: '',
  };
  state.families.push(f);
  UI.famEdit = f.id;
  UI.fdAlong = [];
  UI.fdText = '';
  groupsChanged();
  $('#famDlg').hidden = false;
  renderGroupDialog();
  const i = $('#famName');
  if (i) {
    i.focus();
    i.select();
  }
}
function renderGroupDialog() {
  const f = groupById(UI.famEdit);
  const box = $('#famBox');
  if (!f) {
    $('#famDlg').hidden = true;
    return;
  }
  const mem = index.fam.get(f.id) || new Set();
  const hand = f.manual.filter(x => index.nodes.has(x));
  const ex = f.excl.filter(x => index.nodes.has(x));
  const pr = index.famParent.get(f.id);
  const autoP = (f.parent === undefined || (f.parent && !index.famById.has(f.parent))) && pr ? groupById(pr).name : '';
  const po =
    '<option value="auto"' +
    (f.parent === undefined || (f.parent && !index.famById.has(f.parent)) ? ' selected' : '') +
    '>Automatic' +
    (autoP ? ' (' + esc(autoP) + ')' : '') +
    '</option><option value="none"' +
    (f.parent === '' ? ' selected' : '') +
    '>Not inside another group</option>' +
    state.families
      .filter(g => g.id !== f.id)
      .map(
        g => '<option value="' + g.id + '"' + (f.parent === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>'
      )
      .join('');
  const names = parseNames(UI.fdText);
  const est = UI.fdAlong.length ? estimateGenerationFrom(UI.fdAlong) : null;
  box.innerHTML =
    '<div class="sec"><div class="row" style="align-items:center"><input type="text" id="famName" class="i-title" style="flex:1;min-width:0" value="' +
    esc(f.name) +
    '" aria-label="Group name"><input type="color" id="famColor" value="' +
    (/^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '#5b8a9a') +
    '" aria-label="Group colour"><button class="icon" data-act="fam-done" aria-label="Close">&times;</button></div>' +
    '<div class="note"><b>' +
    mem.size +
    '</b> ' +
    (mem.size === 1 ? 'person' : 'people') +
    ' belong to this group: everyone descended from its starting people' +
    (hand.length ? ', plus ' + hand.length + ' added by hand' : '') +
    '. Spouses are not counted.</div></div>' +
    '<div class="sec"><h2>Starts from</h2><div class="chips">' +
    (personChips(f.origins, 'fam-rm-origin') || '<span class="note" style="margin:0">No starting person yet.</span>') +
    '</div>' +
    '<div class="row"><input type="search" id="fdQ" placeholder="Find a person to start from" autocomplete="off" style="flex:1" aria-label="Find a starting person">' +
    (UI.kind === 'node' && UI.sel && index.nodes.has(UI.sel)
      ? '<button class="btn sm" data-act="fam-use-sel">Use ' +
        esc(truncate(index.nodes.get(UI.sel).name, 18)) +
        '</button>'
      : '') +
    '</div><div class="res" id="fdRes"></div>' +
    '<div class="lbl">Inside</div><select id="famParent" aria-label="Inside which group">' +
    po +
    '</select></div>' +
    '<div class="sec"><h2>Add people from a census or list</h2><div class="note">For people whose line is not known. They join this group and are placed by the contemporaries you name, no parents needed.</div>' +
    '<textarea id="fdText" placeholder="One name per line" aria-label="Names to add">' +
    esc(UI.fdText) +
    '</textarea>' +
    '<div class="lbl">Listed alongside</div><div class="chips">' +
    (personChips(UI.fdAlong, 'fd-rm-along') || '<span class="note" style="margin:0">Nobody chosen.</span>') +
    '</div>' +
    '<input type="search" id="fdAQ" placeholder="Find someone from the same census" autocomplete="off" aria-label="Find a contemporary"><div class="res" id="fdARes"></div>' +
    '<div class="note">' +
    esc(estimateText(est)) +
    '</div>' +
    '<div class="row"><button class="btn primary" data-act="fam-add-people"' +
    (names.length ? '' : ' disabled') +
    '>Add ' +
    (names.length || '') +
    ' ' +
    (names.length === 1 ? 'person' : 'people') +
    '</button></div></div>' +
    (hand.length || ex.length
      ? '<div class="sec"><h2>Added and removed by hand</h2>' +
        (hand.length
          ? '<div class="lbl">Added</div><div class="chips">' + personChips(hand, 'fam-rm-manual') + '</div>'
          : '') +
        (ex.length
          ? '<div class="lbl">Removed from this group</div><div class="chips">' +
            ex
              .map(
                i =>
                  '<span class="fchip">' +
                  esc(index.nodes.get(i).name) +
                  '<button data-act="fam-restore" data-id="' +
                  i +
                  '" aria-label="Put back">&#8634;</button></span>'
              )
              .join('') +
            '</div>'
          : '') +
        '</div>'
      : '') +
    '<div class="sec"><div class="row"><button class="btn danger" data-act="fam-del">Delete group</button><span class="grow"></span><button class="btn primary" data-act="fam-done">Done</button></div><div class="note">Deleting a group never deletes any people.</div></div>';
}
function groupsSection(person) {
  const mine = index.famAll.get(person.id) || [];
  const hasOpts = state.families.filter(f => !mine.includes(f.id));
  let h = '<div class="sec"><h2>Groups</h2>';
  h += mine.length
    ? mine
        .map(fid => {
          const f = groupById(fid),
            hand = f.manual.includes(person.id);
          return (
            '<div class="cn"><i class="dot" style="--c:' +
            esc(f.color) +
            '"></i><a data-act="fam-edit" data-id="' +
            fid +
            '">' +
            esc(f.name) +
            '</a><span class="ct" style="min-width:0">' +
            (hand ? 'added by hand' : 'by descent') +
            '</span><button data-act="fam-leave" data-id="' +
            fid +
            '" aria-label="Remove from ' +
            esc(f.name) +
            '" title="' +
            (hand ? 'Remove from this group' : 'Not part of this group (their descendants too)') +
            '">&times;</button></div>'
          );
        })
        .join('')
    : '<div class="note">Not in any group yet.</div>';
  h +=
    '<div class="row">' +
    (hasOpts.length
      ? '<select id="famJoin" aria-label="Add to a group" style="flex:1;min-width:0"><option value="">Add to a group&hellip;</option>' +
        hasOpts.map(f => '<option value="' + f.id + '">' + esc(f.name) + '</option>').join('') +
        '</select>'
      : '') +
    '<button class="btn sm" data-act="fam-from" title="Make a group of everyone descended from this person">New group from here</button></div></div>';
  const est = UI.along.length ? estimateGenerationFrom(UI.along) : null;
  h +=
    '<div class="sec"><h2>Estimate by contemporaries</h2><div class="note">If you only know who they were listed with, choose those people and this person is placed in their generation.</div>' +
    '<div class="chips">' +
    personChips(UI.along, 'ins-rm-along') +
    '</div><input type="search" id="aQ" placeholder="Find a contemporary" autocomplete="off" aria-label="Find a contemporary"><div class="res" id="aRes"></div>' +
    (UI.along.length
      ? '<div class="note">' +
        esc(estimateText(est)) +
        '</div><div class="row"><button class="btn sm primary" data-act="ins-apply-along">Apply</button></div>'
      : '') +
    '</div>';
  return h;
}

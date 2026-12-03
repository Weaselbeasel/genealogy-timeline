/* Wiring: which DOM events call what. Clicks on [data-act] buttons go to handleAction (actions.js); typing and menus
   are handled here. Tree and timeline pointer handling is in tree-pointer.js and timeline-draw.js. */

/** Fields whose typing is confirmed with Enter (or by leaving), and put back with Escape. */
const isConfirmedField = id => id === 'fName' || id === 'fLane' || /^[se]-y$/.test(id);
const isYearField = id => /^[se]-y$/.test(id);

document.addEventListener('click', event => {
  const button = event.target.closest('[data-act]');
  if (!button || button.closest('#treeSvg')) return;
  handleAction(button.dataset.act, button, event);
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (pendingImport) {
    pendingImport = null;
    renderImportConfirm();
  }
  $('#dlg').hidden = true;
  closeGroupDialog();
  document.body.classList.remove('rail-open');
});

/* ---------- Left panel ---------- */

let searchTimerId = null;
$('#q').addEventListener('input', event => {
  UI.search = event.target.value.trim();
  clearTimeout(searchTimerId);
  searchTimerId = setTimeout(() => {
    searchTimerId = null;
    renderRail();
    renderCanvas();
  }, SEARCH_DEBOUNCE_MS);
});

const circleOf = input => state.circles.find(circle => circle.id === input.dataset.cid);
/* A circle's colour updates live while the picker is open, so the panel itself is not redrawn. */
$('#secCircles').addEventListener('input', event => {
  const circle = event.target.classList.contains('cc-col') && circleOf(event.target);
  if (!circle) return;
  circle.color = event.target.value;
  commitChange({ rail: false });
});
$('#secCircles').addEventListener('change', event => {
  const circle = event.target.classList.contains('cc-name') && circleOf(event.target);
  if (!circle) return;
  circle.name = (event.target.value || '').trim() || circle.name;
  commitChange();
});
$('#secCircles').addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.classList.contains('cc-name')) event.target.blur();
});

/* A line's colour updates live while the picker is open: restyle and recolour its sample without redrawing. */
$('#legend').addEventListener('input', event => {
  const key = event.target.dataset && event.target.dataset.lcol;
  if (!key) return;
  const line = lineById(key);
  if (line) line.color = event.target.value;
  else (state.lineStyles[key] = state.lineStyles[key] || {}).color = event.target.value;
  applyLineStyles();
  const editButton = document.querySelector('.lg [data-act=edit-line][data-id="' + key + '"]');
  const sample = editButton && editButton.parentNode.querySelector('line');
  if (sample) sample.style.stroke = event.target.value;
  save();
});
$('#legend').addEventListener('change', event => {
  const data = event.target.dataset || {},
    value = event.target.value;
  if (data.ldash !== undefined) {
    const line = lineById(data.ldash);
    if (line) line.dash = value || 'solid';
    else {
      const custom = (state.lineStyles[data.ldash] = state.lineStyles[data.ldash] || {});
      if (value) custom.dash = value;
      else delete custom.dash;
    }
  } else if (data.lw !== undefined) {
    const line = lineById(data.lw);
    if (line) line.w = +value;
  } else if (data.lname !== undefined) {
    const line = lineById(data.lname);
    if (line) line.name = value.trim() || DEFAULT_LINE_NAME;
  } else return;
  applyLineStyles();
  renderLegend();
  renderInspector();
  save();
});

$('#secFams').addEventListener('input', event => {
  if (event.target.id !== 'famQ') return;
  UI.groupSearch = event.target.value;
  updateGroupList();
});
$('#secFams').addEventListener('keydown', event => {
  if (event.target.id === 'famQ' && event.key === 'Escape' && event.target.value) {
    event.target.value = '';
    UI.groupSearch = '';
    updateGroupList();
    event.stopPropagation();
  }
});
$('#secFams').addEventListener('change', event => {
  const target = event.target;
  if (target.id === 'famLvl') {
    UI.groupFoldLevel = +target.value || 0;
    drawTree();
    if (UI.groupFoldLevel || !centerOnGroup(UI.lastGroupId)) fitTree();
  } else if (target.id === 'famTint') {
    UI.tintGroups = target.checked;
    drawTree();
  }
});

/* ---------- Toolbars ---------- */

$('#cols').addEventListener('change', event => {
  UI.columnMode = event.target.value;
  savePrefs();
  drawTree();
  fitTree();
});
$('#dens').addEventListener('change', event => {
  UI.densityName = event.target.value;
  savePrefs();
  setDensity(UI.densityName);
  drawTree();
  if (UI.selectedKind === 'node' && UI.selectedId) centerTreeOn(UI.selectedId);
  else fitTree();
});
/* Open the tree down to N levels: everything deeper is folded into its parent, with a +N badge. */
$('#lvl').addEventListener('change', event => {
  const levels = parseInt(event.target.value, 10);
  event.target.value = '';
  if (!levels) return;
  reindex();
  collapsedIds = new Set(
    peopleWithBranches()
      .filter(person => ancestors(person.id).length >= levels - 1)
      .map(person => person.id)
  );
  drawTree();
  fitTree();
  save();
});
$('#grp').addEventListener('change', event => {
  UI.timelineGroupBy = event.target.value;
  drawTimeline();
});

/* ---------- Details panel ---------- */

$('#insp').addEventListener('input', event => {
  const item = selectedItem();
  if (!item) return;
  const target = event.target,
    id = target.id;
  /* While typing, only the data is kept (and saved). The tree and timeline redraw once, when the field is confirmed
     with Enter or by leaving it. */
  if (id === 'fName') {
    item.name = target.value || UNTITLED;
    save();
  } else if (id === 'fNotes') {
    item.notes = target.value;
    save();
  } else if (id === 'fLane') {
    item.lane = target.value.trim();
    if (item.lane && !state.lanes.includes(item.lane)) state.lanes.push(item.lane);
    save();
  } else if (id === 'fColor') {
    item.color = target.value;
    const autoButton = $('#clrColorBtn');
    if (autoButton) autoButton.hidden = false;
    save();
  } else if (isYearField(id)) {
    readDates(item);
    save();
  } else if (/^[se]-est$/.test(id)) {
    applyDates(item);
  } else if (id === 'cQ') {
    renderConnectionResults(target.value);
  } else if (id === 'aQ') {
    $('#aRes').innerHTML = personSearchResults(
      target.value,
      'ins-add-along',
      new Set(UI.contemporaries.concat([item.id]))
    );
  }
});
$('#insp').addEventListener('change', event => {
  const target = event.target,
    data = target.dataset || {};
  if (data.lineof) {
    changeConnectionLine(data.lineof, target.value);
    return;
  }
  if (data.retype) {
    changeConnectionType(data.retype, target.value);
    return;
  }
  if (target.id === 'famJoin') {
    if (target.value) joinGroup(target.value);
    return;
  }
  const item = selectedItem();
  if (!item) return;
  const id = target.id;
  if (id === 'fGen') setGeneration(item, target.value);
  else if (isConfirmedField(id) || id === 'fColor') {
    if (isYearField(id)) readDates(item);
    commitField(target);
  } else if (/^[se]-(era|m|est)$/.test(id)) applyDates(item);
  else if (id === 'tagIn') {
    const tag = ensureTag(target.value);
    if (tag && !item.tags.includes(tag.id)) item.tags.push(tag.id);
    commitChange();
  }
});
$('#insp').addEventListener('keydown', event => {
  const target = event.target;
  if (event.key === 'Enter' && target.id === 'tagIn') {
    event.preventDefault();
    target.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (event.key === 'Enter' && isConfirmedField(target.id)) {
    event.preventDefault();
    target.blur();
  } else if (event.key === 'Escape' && target.dataset && target.dataset.orig != null && isConfirmedField(target.id)) {
    event.stopPropagation();
    target.value = target.dataset.orig;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.blur();
  }
});
/* Remember a field's value when it gets the keyboard, so Escape can put it back. */
$('#insp').addEventListener('focusin', event => {
  if (isConfirmedField(event.target.id)) event.target.dataset.orig = event.target.value;
});

/* ---------- Group editor ---------- */

$('#famDlg').addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'fdQ') {
    const group = groupById(UI.editingGroupId);
    $('#fdRes').innerHTML = personSearchResults(target.value, 'fam-add-origin', new Set(group ? group.origins : []));
  } else if (target.id === 'fdAQ') {
    $('#fdARes').innerHTML = personSearchResults(target.value, 'fd-add-along', new Set(UI.groupDialogContemporaries));
  } else if (target.id === 'fdText') {
    UI.groupDialogNames = target.value;
    const count = parseNames(target.value).length,
      addButton = document.querySelector('[data-act=fam-add-people]');
    if (addButton) {
      addButton.disabled = !count;
      addButton.textContent = addPeopleLabel(count);
    }
  }
});
$('#famDlg').addEventListener('change', event => {
  const target = event.target,
    group = groupById(UI.editingGroupId);
  if (!group) return;
  if (target.id === 'famName') {
    group.name = target.value.trim() || DEFAULT_GROUP_NAME;
    groupsChanged();
  } else if (target.id === 'famColor') {
    group.color = target.value;
    commitChange({ inspector: false });
  } else if (target.id === 'famParent') {
    if (target.value === 'auto') delete group.parent;
    else if (target.value === 'none') group.parent = '';
    else group.parent = target.value;
    groupsChanged();
  }
});
/* A click on the dimmed background closes the editor. */
$('#famDlg').addEventListener('click', event => {
  if (event.target.id === 'famDlg') closeGroupDialog();
});

/* ---------- Data dialog ---------- */

$('#dlgFile').addEventListener('change', event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      stageImport(JSON.parse(reader.result), file.name);
    } catch (err) {
      $('#dlgMsg').textContent = 'Could not load: ' + err.message;
    }
  };
  reader.readAsText(file);
  event.target.value = '';
});

/* ---------- Window size ---------- */

let resizeTimerId = null;
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    clearTimeout(resizeTimerId);
    resizeTimerId = setTimeout(() => {
      resizeTimerId = null;
      if (UI.view === 'timeline') drawTimeline();
    }, RESIZE_DEBOUNCE_MS);
  }).observe($('#canvas'));
}

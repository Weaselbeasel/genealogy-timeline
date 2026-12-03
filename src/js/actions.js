/* What each button does. Buttons name their action in data-act (and pass an id in data-id); a click anywhere is routed
   here by events.js. Each handler receives the button and the click event. */

/** Arms a Delete button on the first click. Returns true on the second click. */
function confirmedByClickingAgain(button, resetLabel) {
  if (button.dataset.armed) return true;
  button.dataset.armed = '1';
  button.textContent = 'Click again to delete';
  if (resetLabel)
    setTimeout(function () {
      if (button.isConnected) {
        delete button.dataset.armed;
        button.textContent = resetLabel;
      }
    }, DELETE_CONFIRM_MS);
  return false;
}
const toggleValue = (current, value) => (current === value ? null : value);
/** People who have someone hanging under them in the tree. */
const peopleWithBranches = () => state.nodes.filter(person => (index.childrenOf.get(person.id) || []).length);
/** Runs fn with the group open in the editor, then redraws everything that shows groups. */
function editOpenGroup(fn) {
  const group = groupById(UI.editingGroupId);
  if (group && fn(group) !== false) groupsChanged();
}
function focusAndSelect(selector) {
  const input = document.querySelector(selector);
  if (input) {
    input.focus();
    input.select();
  }
}
const selectedPersonId = () =>
  UI.selectedKind === 'node' && UI.selectedId && index.nodes.has(UI.selectedId) ? UI.selectedId : null;

const VIEW_ACTIONS = {
  view(button) {
    UI.view = button.dataset.v;
    syncView();
    renderInspector();
    if (UI.view === 'timeline') requestAnimationFrame(drawTimeline);
  },
  'open-rail'() {
    document.body.classList.add('rail-open');
  },
  'close-all'() {
    document.body.classList.remove('rail-open');
    document.body.classList.remove('insp-open');
  },
  'close-insp'() {
    selectItem(null, null);
  },
  pick(button) {
    selectItem(button.dataset.k, button.dataset.id);
  },
  go(button) {
    selectItem('node', button.dataset.id, { reveal: true });
  },
  'toast-x'() {
    $('#toast').hidden = true;
  },
};

const FILTER_ACTIONS = {
  'f-tag'(button) {
    UI.tagFilter = toggleValue(UI.tagFilter, button.dataset.id);
    renderRail();
    renderCanvas();
  },
  'f-circle'(button) {
    UI.circleFilter = toggleValue(UI.circleFilter, button.dataset.id);
    renderRail();
    renderCanvas();
  },
  'clear-filters'() {
    UI.search = '';
    UI.tagFilter = null;
    UI.circleFilter = null;
    UI.highlightedGroupId = null;
    $('#q').value = '';
    renderRail();
    renderCanvas();
  },
};

const TREE_ACTIONS = {
  'expand-all'() {
    state.famCollapsed = [];
    UI.groupFoldLevel = 0;
    UI.focusedGroupId = null;
    collapsedIds.clear();
    drawTree();
    fitTree();
    save();
  },
  'collapse-all'() {
    collapsedIds = new Set(
      peopleWithBranches()
        .filter(person => index.parentOf.has(person.id))
        .map(person => person.id)
    );
    drawTree();
    fitTree();
    save();
  },
  fit() {
    fitTree();
  },
  'zoom-in'() {
    zoomTree(TREE_VIEW.zoomStep);
  },
  'zoom-out'() {
    zoomTree(1 / TREE_VIEW.zoomStep);
  },
  pack(button) {
    UI.pack = !UI.pack;
    button.classList.toggle('on', UI.pack);
    button.setAttribute('aria-pressed', UI.pack);
    savePrefs();
    drawTree();
    if (UI.selectedKind === 'node' && UI.selectedId) centerTreeOn(UI.selectedId);
    else fitTree();
  },
  /** Tree: fold everything except the selected person's line. Timeline: centre on the selected item. */
  focus() {
    if (!UI.selectedId) return;
    if (UI.view === 'timeline') {
      focusTimelineOn(UI.selectedId, UI.selectedKind);
      return;
    }
    if (UI.selectedKind !== 'node') return;
    const keep = new Set([UI.selectedId].concat(ancestors(UI.selectedId)));
    collapsedIds = new Set(
      peopleWithBranches()
        .filter(person => !keep.has(person.id))
        .map(person => person.id)
    );
    document.body.classList.remove('insp-open');
    drawTree();
    centerTreeOn(UI.selectedId, TREE_VIEW.focusZoom);
    save();
  },
};

const TIMELINE_ACTIONS = {
  'g-fit'() {
    fitTimelineToData();
    drawTimeline();
  },
  'g-all'() {
    showAllTime();
    drawTimeline();
  },
  'g-in'() {
    zoomTimeline(TIMELINE_ZOOM_STEP);
  },
  'g-out'() {
    zoomTimeline(1 / TIMELINE_ZOOM_STEP);
  },
  'show-nodes'(button) {
    UI.showPeople = !UI.showPeople;
    button.classList.toggle('on', UI.showPeople);
    drawTimeline();
  },
  'show-events'(button) {
    UI.showEvents = !UI.showEvents;
    button.classList.toggle('on', UI.showEvents);
    drawTimeline();
  },
  'toggle-group'(button) {
    UI.collapsedTimelineGroups[button.dataset.key] = !UI.collapsedTimelineGroups[button.dataset.key];
    drawTimeline();
  },
  'tl-links'() {
    UI.timelineAllConnections = !UI.timelineAllConnections;
    savePrefs();
    drawTimeline();
  },
  'tl-unfocus'() {
    UI.timelineFocusId = null;
    drawTimeline();
    renderInspector();
  },
  /** Shrinks or expands the focus banner. From the keyboard (detail 0), keep the focus on its button. */
  'tl-bn'(button, event) {
    UI.timelineBannerMinimised = !UI.timelineBannerMinimised;
    drawTimeline();
    if (event && event.detail === 0) {
      const toggle = $('#tlBanner .bn-tg');
      if (toggle) toggle.focus();
    }
  },
};

const EDIT_ACTIONS = {
  'add-person'() {
    addPerson();
  },
  'add-event'() {
    addEvent();
  },
  del(button) {
    const resetLabel = 'Delete ' + (UI.selectedKind === 'node' ? 'person' : 'event');
    if (confirmedByClickingAgain(button, resetLabel)) deleteSelected();
  },
  clr(button) {
    const item = selectedItem();
    if (!item) return;
    const which = button.dataset.k;
    item[which] = null;
    item[which + 'Est'] = false;
    commitChange();
  },
  'clr-gen'() {
    const item = selectedItem();
    if (item) setGeneration(item, '');
  },
  'clr-color'() {
    const item = selectedItem();
    if (!item) return;
    item.color = '';
    commitChange({ rail: false });
  },
  'rm-tag'(button) {
    const item = selectedItem();
    if (!item) return;
    item.tags = item.tags.filter(id => id !== button.dataset.id);
    commitChange({ canvas: false });
  },
  'tog-circle'(button) {
    const item = selectedItem();
    if (!item) return;
    const at = item.circles.indexOf(button.dataset.id);
    if (at < 0) item.circles.push(button.dataset.id);
    else item.circles.splice(at, 1);
    commitChange();
  },
  'add-edge'(button) {
    addConnection(button.dataset.id);
  },
  'rm-edge'(button) {
    removeConnection(button.dataset.id);
  },
};

const CIRCLE_ACTIONS = {
  'add-circle'() {
    const input = $('#newCircle');
    const name = (input.value || '').trim();
    if (name) addCircle(name);
    else input.focus();
  },
  'edit-circle'(button) {
    UI.editingCircleId = button.dataset.id;
    UI.confirmDeleteCircleId = null;
    renderRail();
    focusAndSelect('.cc-name');
  },
  'done-circle'() {
    UI.editingCircleId = null;
    UI.confirmDeleteCircleId = null;
    renderRail();
    renderInspector();
  },
  'del-circle'(button) {
    const id = button.dataset.id;
    if (UI.confirmDeleteCircleId === id) deleteCircle(id);
    else {
      UI.confirmDeleteCircleId = id;
      renderRail();
    }
  },
};

const LINE_ACTIONS = {
  'edit-line'(button) {
    UI.editingLineId = toggleValue(UI.editingLineId, button.dataset.id);
    renderLegend();
  },
  'line-new'() {
    UI.editingLineId = newLine().id;
    applyLineStyles();
    renderLegend();
    save();
    focusAndSelect('[data-lname]');
  },
  'line-del'(button) {
    const id = button.dataset.id;
    if (lineUsageCounts()['L' + id]) return;
    state.lineTypes = state.lineTypes.filter(line => line.id !== id);
    UI.editingLineId = null;
    applyLineStyles();
    renderLegend();
    commitChange({ rail: false });
  },
  'reset-line'(button) {
    delete state.lineStyles[button.dataset.id];
    applyLineStyles();
    renderLegend();
    save();
  },
};

const GROUP_ACTIONS = {
  'add-group'() {
    newGroup(selectedPersonId());
  },
  'fam-new'() {
    newGroup(selectedPersonId());
  },
  'fam-from'() {
    newGroup(UI.selectedId);
  },
  /** Highlight a group (left panel); in the tree, also bring its people on screen. */
  'fam-hl'(button) {
    UI.highlightedGroupId = toggleValue(UI.highlightedGroupId, button.dataset.id);
    renderRail();
    renderCanvas();
    if (UI.highlightedGroupId && UI.view === 'tree') fitGroup(UI.highlightedGroupId);
  },
  /** Fold a group into one name, or unfold it. */
  'fam-col'(button) {
    const id = button.dataset.id;
    const at = state.famCollapsed.indexOf(id);
    if (at >= 0) state.famCollapsed.splice(at, 1);
    else state.famCollapsed.push(id);
    UI.lastGroupId = id;
    drawTree();
    if (!centerOnGroup(id)) fitTree();
    save();
  },
  /** Show only this group, or everyone again. */
  'fam-focus'(button) {
    const id = button.dataset.id;
    const on = UI.focusedGroupId !== id;
    UI.focusedGroupId = on ? id : null;
    UI.lastGroupId = id;
    renderRail();
    if (UI.view === 'timeline') {
      drawTimeline();
      return;
    }
    drawTree();
    if (on || !centerOnGroup(id)) fitTree();
  },
  'fam-edit'(button) {
    openGroupDialog(button.dataset.id);
  },
  'fam-done'() {
    closeGroupDialog();
  },
  'fam-del'(button) {
    if (confirmedByClickingAgain(button)) deleteGroup(UI.editingGroupId);
  },
  'fam-rm-origin'(button) {
    editOpenGroup(group => {
      group.origins = group.origins.filter(id => id !== button.dataset.id);
    });
  },
  'fam-use-sel'() {
    editOpenGroup(group => {
      if (!UI.selectedId || group.origins.includes(UI.selectedId)) return false;
      group.origins.push(UI.selectedId);
    });
  },
  'fam-add-origin'(button) {
    editOpenGroup(group => {
      if (group.origins.includes(button.dataset.id)) return false;
      group.origins.push(button.dataset.id);
    });
  },
  'fam-rm-manual'(button) {
    editOpenGroup(group => {
      group.manual = group.manual.filter(id => id !== button.dataset.id);
    });
  },
  'fam-restore'(button) {
    editOpenGroup(group => {
      group.excl = group.excl.filter(id => id !== button.dataset.id);
    });
  },
  'fd-add-along'(button) {
    if (!UI.groupDialogContemporaries.includes(button.dataset.id)) UI.groupDialogContemporaries.push(button.dataset.id);
    renderGroupDialog();
  },
  'fd-rm-along'(button) {
    UI.groupDialogContemporaries = UI.groupDialogContemporaries.filter(id => id !== button.dataset.id);
    renderGroupDialog();
  },
  'fam-add-people'() {
    addCensusPeople();
  },
  'fam-leave'(button) {
    leaveGroup(button.dataset.id);
  },
  'ins-add-along'(button) {
    if (!UI.contemporaries.includes(button.dataset.id)) UI.contemporaries.push(button.dataset.id);
    renderInspector();
  },
  'ins-rm-along'(button) {
    UI.contemporaries = UI.contemporaries.filter(id => id !== button.dataset.id);
    renderInspector();
  },
  'ins-apply-along'() {
    applyContemporaries();
  },
};

const DATA_ACTIONS = {
  'open-data'() {
    openDataDialog();
  },
  'close-data'() {
    $('#dlg').hidden = true;
  },
  download() {
    downloadCurrentData();
  },
  'load-text'() {
    try {
      stageImport(JSON.parse($('#dlgText').value), 'the pasted text');
    } catch (err) {
      $('#dlgMsg').textContent = 'Could not load: ' + err.message;
    }
  },
  'import-cancel'() {
    cancelImport();
  },
  'import-ok'(button) {
    confirmImport(!!button.dataset.force);
  },
  'restore-backup'(button) {
    restoreBackup(+button.dataset.i || 0);
  },
  'download-unreadable'(button) {
    downloadUnreadable(+button.dataset.i || 0);
  },
  reset() {
    stageImport(clone(SEED), STARTS_BLANK ? 'a clear start' : 'the sample data', 'reset');
  },
};

/** Every action, by its data-act name. */
const ACTIONS = Object.freeze({
  ...VIEW_ACTIONS,
  ...FILTER_ACTIONS,
  ...TREE_ACTIONS,
  ...TIMELINE_ACTIONS,
  ...EDIT_ACTIONS,
  ...CIRCLE_ACTIONS,
  ...LINE_ACTIONS,
  ...GROUP_ACTIONS,
  ...DATA_ACTIONS,
});

/** Runs the action a button names. Unknown names do nothing. */
function handleAction(actionName, button, event) {
  const action = ACTIONS[actionName];
  if (action) action(button, event);
}

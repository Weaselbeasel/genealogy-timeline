/* Which canvas is showing, and redrawing after a change. */

/** Redraws whichever canvas is showing. */
function renderCanvas() {
  reindex();
  if (UI.view === 'tree') drawTree();
  else drawTimeline();
}
function syncView() {
  const tree = UI.view === 'tree';
  $('#tbTree').hidden = !tree;
  $('#stTree').hidden = !tree;
  $('#tbTl').hidden = tree;
  $('#stTl').hidden = tree;
  $('#tabTree').setAttribute('aria-selected', tree);
  $('#tabTl').setAttribute('aria-selected', !tree);
  document.body.classList.toggle('on-tl', !tree);
  renderCanvas();
}
function renderAll() {
  reindex();
  renderRail();
  renderInspector();
}

/**
 * After an edit: rebuild the lookups, redraw what the edit can affect, and save. Everything is redrawn by default.
 * Leave a part out when it must keep its state, for example the details panel while one of its fields still has
 * the keyboard, or when it cannot have changed.
 * @param {{rail?: boolean, inspector?: boolean, canvas?: boolean, groupDialog?: boolean, persist?: boolean}} [parts]
 *   groupDialog: also redraw the group editor if it is open. persist: save (default true).
 */
function commitChange(parts) {
  const { rail = true, inspector = true, canvas = true, groupDialog = false, persist = true } = parts || {};
  reindex();
  descendantCountCache.clear();
  if (rail) renderRail();
  if (inspector) renderInspector();
  if (groupDialog && !$('#famDlg').hidden) renderGroupDialog();
  if (canvas) renderCanvas();
  if (persist) save();
}

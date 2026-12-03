/* What is selected, and keeping it in view. */

/**
 * Selects a person or event (or nothing, with null) and redraws what depends on it.
 * @param {'node'|'event'|null} kind
 * @param {string|null} id
 * @param {{reveal?: boolean}} [options] reveal: open the tree around the person and scroll to them
 */
function selectItem(kind, id, options) {
  const reveal = !!(options && options.reveal);
  if (UI.selectedId !== id) UI.contemporaries = [];
  UI.selectedId = id;
  UI.selectedKind = kind;
  const focusButton = $('#btnFocus');
  if (focusButton) focusButton.disabled = !(kind === 'node' && id);
  const groupsChanged = kind === 'node' && reveal ? revealNode(id) : false;
  renderCanvas();
  renderInspector();
  if (groupsChanged) renderRail();
  if (kind === 'node' && reveal && UI.view === 'tree') centerTreeOn(id, TREE_VIEW.groupCentreZoom);
  document.body.classList.toggle('insp-open', !!id && matchesMedia(NARROW_LAYOUT_QUERY));
}

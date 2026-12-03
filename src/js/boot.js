/* Start-up. Runs last, once everything above is defined. */

applyLineStyles();
loadPrefs();
$('#cols').value = UI.columnMode;
$('#dens').value = UI.densityName;
setDensity(UI.densityName);
$('#btnPack').classList.toggle('on', UI.pack);
$('#btnPack').setAttribute('aria-pressed', UI.pack);
$('#btnReset').textContent = RESET_LABEL;
reindex();
renderAll();
syncView();
showInitialTree();
fitTimelineToData();
if (startupLoad === 'loaded') setStatus(STATUS_TEXT.saved);
else setStatus(STARTS_BLANK ? 'Empty' : 'Sample data');
reportUnreadableSave();

/* A hook for the browser tests in tests/. It is not used by the app itself. The names are kept as the tests know them,
   even where the functions behind them have been renamed. */
window.__gtm = {
  load: data => loadData(data),
  refresh: () => drawTree(),
  fam: id => index.groupMembers.get(id),
  famDepth: id => index.groupDepthOf.get(id),
  famParent: id => index.groupParentOf.get(id),
  layout: () => lastLayout,
  /** select(kind, id, reveal): the third argument may be a plain true, as older tests pass it. */
  select: (kind, id, reveal) => selectItem(kind, id, typeof reveal === 'object' ? reveal : { reveal: !!reveal }),
  toggleCOL: id => {
    if (collapsedIds.has(id)) collapsedIds.delete(id);
    else collapsedIds.add(id);
  },
  parOf: id => index.parentOf.get(id),
  tyOf: id => index.placementOf.get(id),
  S: () => state,
  UI,
  act: handleAction,
  drawGantt: drawTimeline,
  drawTree,
  fromP: fromDecimalYear,
  toP: toDecimalYear,
  spanText: dateSpanText,
  syncView,
  /** Every action name a button can use, so tests can check none is misspelt. */
  actionNames: () => Object.keys(ACTIONS),
  /** True once nothing is waiting to run: no pending save, search or resize redraw. */
  idle: () => !savePending && searchTimerId === null && resizeTimerId === null,
};

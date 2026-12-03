/* ---------- Boot ---------- */
applyLineStyles();
loadPrefs();
$('#cols').value = UI.cols;
$('#dens').value = UI.dens;
setDensity(UI.dens);
$('#btnPack').classList.toggle('on', UI.pack);
$('#btnPack').setAttribute('aria-pressed', UI.pack);
$('#btnReset').textContent = RESET_LABEL;
reindex();
renderAll();
syncView();
initialTree();
fitData();
setStatus(
  (function () {
    try {
      return localStorage.getItem(KEY) ? 'Saved in this browser' : BLANK ? 'Empty' : 'Sample data';
    } catch (e) {
      return BLANK ? 'Empty' : 'Sample data';
    }
  })()
);
window.__gtm = {
  load: function (d) {
    loadData(d);
  },
  refresh: function () {
    drawTree();
  },
  fam: function (id) {
    return M.fam.get(id);
  },
  famDepth: function (id) {
    return M.famDepth.get(id);
  },
  famParent: function (id) {
    return M.famParent.get(id);
  },
  layout: function () {
    return L;
  },
  select: select,
  toggleCOL: function (id) {
    if (COL.has(id)) COL.delete(id);
    else COL.add(id);
  },
  parOf: function (id) {
    return M.par.get(id);
  },
  tyOf: function (id) {
    return M.treeType.get(id);
  },
  S: function () {
    return S;
  },
  UI: UI,
  select: select,
  act: act,
  drawGantt: drawGantt,
  drawTree: drawTree,
  layout: function () {
    return L;
  },
  fromP: fromP,
  toP: toP,
  spanText: spanText,
  syncView: syncView,
};

/* ---------- Views ---------- */
function renderCanvas(keepFit) {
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

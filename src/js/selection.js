/* ---------- Selection ---------- */
function selectItem(kind, id, reveal) {
  if (UI.sel !== id) UI.along = [];
  UI.sel = id;
  UI.kind = kind;
  const fb = $('#btnFocus');
  if (fb) fb.disabled = !(kind === 'node' && id);
  let rc = false;
  if (kind === 'node' && reveal) {
    rc = revealNode(id);
  }
  renderCanvas();
  renderInspector();
  if (rc) renderRail();
  if (kind === 'node' && reveal && UI.view === 'tree') centerTreeOn(id, 0.8);
  if (id && matchesMedia('(max-width:1180px)')) document.body.classList.add('insp-open');
  else document.body.classList.remove('insp-open');
}

/* ---------- Tree pointer handling ---------- */
(function () {
  const svg = $('#treeSvg');
  const ptrs = new Map();
  let st = null,
    pinch = null;
  svg.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      svg.setPointerCapture(e.pointerId);
    } catch (_) {}
    if (ptrs.size === 1) {
      st = { x: e.clientX, y: e.clientY, tx: UI.tree.x, ty: UI.tree.y, moved: false, target: e.target };
    } else if (ptrs.size === 2) {
      const p = Array.from(ptrs.values());
      pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 };
      if (st) st.moved = true;
    }
  });
  svg.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && pinch) {
      const p = Array.from(ptrs.values());
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
      const r = svg.getBoundingClientRect();
      zoomTree(d / pinch.d, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top);
      pinch.d = d;
      return;
    }
    if (!st) return;
    const dx = e.clientX - st.x,
      dy = e.clientY - st.y;
    if (!st.moved && Math.abs(dx) + Math.abs(dy) > 5) {
      st.moved = true;
      svg.classList.add('drag');
    }
    if (st.moved) {
      UI.tree.x = st.tx + dx;
      UI.tree.y = st.ty + dy;
      applyTreeTransform();
    }
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    svg.classList.remove('drag');
    if (ptrs.size < 2) pinch = null;
    if (st && !st.moved && ptrs.size === 0) {
      const tg = st.target && st.target.closest && st.target.closest('[data-tg]');
      const nd = st.target && st.target.closest && st.target.closest('[data-id]');
      if (tg) toggleNode(tg.dataset.tg);
      else if (nd) selectItem('node', nd.dataset.id);
      else if (UI.sel) {
        selectItem(null, null);
      }
    }
    if (ptrs.size === 0) st = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  /* Two-finger scroll or a mouse wheel pans. Pinch (or Ctrl and scroll) zooms. Deltas are capped so a fast flick can't fling the tree away. */
  svg.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      let dx = e.deltaX,
        dy = e.deltaY;
      if (e.deltaMode === 1) {
        dx *= 16;
        dy *= 16;
      } else if (e.deltaMode === 2) {
        dx *= svg.clientWidth;
        dy *= svg.clientHeight;
      }
      dx = clamp(dx, -120, 120);
      dy = clamp(dy, -120, 120);
      if (e.ctrlKey || e.metaKey) {
        const r = svg.getBoundingClientRect();
        zoomTree(Math.exp(-clamp(dy, -40, 40) * 0.012), e.clientX - r.left, e.clientY - r.top);
        return;
      }
      if (e.shiftKey && !dx) {
        dx = dy;
        dy = 0;
      }
      UI.tree.x -= dx;
      UI.tree.y -= dy;
      applyTreeTransform();
    },
    { passive: false }
  );
  /* Safari (Mac and iPad trackpads) reports pinch as gesture events. */
  let gk = 1;
  svg.addEventListener('gesturestart', e => {
    e.preventDefault();
    gk = 1;
  });
  svg.addEventListener('gesturechange', e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    const f = e.scale / gk;
    gk = e.scale;
    if (isFinite(f) && f > 0) zoomTree(f, e.clientX - r.left, e.clientY - r.top);
  });
  svg.addEventListener('gestureend', e => {
    e.preventDefault();
  });
  svg.addEventListener('dblclick', e => {
    const nd = e.target.closest && e.target.closest('[data-id]');
    if (nd) toggleNode(nd.dataset.id);
  });
})();
function toggleNode(id) {
  if (!(index.kids.get(id) || []).length) return;
  /* The +N beside a folded group opens that group: its fold turns off and the branch expands. */
  const fid = foldedGroupOf.get(id);
  if (fid && !focusedGroupKeep) {
    unfoldGroup(fid);
    collapsedIds.delete(id);
    UI.lastFam = fid;
    drawTree();
    renderRail();
    centerTreeOn(id, 0.8);
    save();
    return;
  }
  if (collapsedIds.has(id)) collapsedIds.delete(id);
  else collapsedIds.add(id);
  drawTree();
  save();
}
function isGroupFolded(groupId) {
  return state.famCollapsed.includes(groupId) || (UI.famLevel && index.famDepth.get(groupId) === UI.famLevel);
}
function unfoldGroup(groupId) {
  if (UI.famLevel && index.famDepth.get(groupId) === UI.famLevel) {
    state.families.forEach(f => {
      if (f.id !== groupId && index.famDepth.get(f.id) === UI.famLevel && !state.famCollapsed.includes(f.id))
        state.famCollapsed.push(f.id);
    });
    UI.famLevel = 0;
  }
  state.famCollapsed = state.famCollapsed.filter(x => x !== groupId);
}
/* Make a person visible in the tree: open the branches above them, unfold any group folded around them, and leave show-only if it hides them. */
function revealNode(id) {
  ancestors(id).forEach(a => collapsedIds.delete(a));
  let ch = false;
  (index.famAll.get(id) || []).forEach(fid => {
    if (isGroupFolded(fid)) {
      unfoldGroup(fid);
      ch = true;
    }
  });
  if (UI.famFocus && !(index.fam.get(UI.famFocus) || new Set()).has(id)) {
    UI.famFocus = null;
    ch = true;
  }
  return ch;
}

/* Mouse, touch, trackpad and pen on the tree: drag to pan, pinch or Ctrl-scroll to zoom, click to select or fold. */

/** Wheel delta in pixels, whatever unit the device reports in. */
function wheelDeltaPx(event, element) {
  if (event.deltaMode === WHEEL_DELTA_MODE.LINE)
    return { x: event.deltaX * WHEEL_LINE_PX, y: event.deltaY * WHEEL_LINE_PX };
  if (event.deltaMode === WHEEL_DELTA_MODE.PAGE)
    return { x: event.deltaX * element.clientWidth, y: event.deltaY * element.clientHeight };
  return { x: event.deltaX, y: event.deltaY };
}
const wheelZoomFactor = deltaY =>
  Math.exp(-clamp(deltaY, -WHEEL_MAX_ZOOM_DELTA, WHEEL_MAX_ZOOM_DELTA) * WHEEL_ZOOM_RATE);

(function wireTreePointer() {
  const svg = $('#treeSvg');
  const pointers = new Map();
  let press = null,
    pinch = null;
  const pinchDistance = () => {
    const [first, second] = Array.from(pointers.values());
    return Math.hypot(first.x - second.x, first.y - second.y) || 1;
  };
  svg.addEventListener('pointerdown', event => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      svg.setPointerCapture(event.pointerId);
    } catch (e) {
      /* capture is a nicety */
    }
    if (pointers.size === 1) {
      press = {
        x: event.clientX,
        y: event.clientY,
        startX: UI.tree.x,
        startY: UI.tree.y,
        moved: false,
        target: event.target,
      };
    } else if (pointers.size === 2) {
      pinch = { distance: pinchDistance() };
      if (press) press.moved = true;
    }
  });
  svg.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinch) {
      const [first, second] = Array.from(pointers.values());
      const distance = pinchDistance();
      const rect = svg.getBoundingClientRect();
      zoomTree(distance / pinch.distance, (first.x + second.x) / 2 - rect.left, (first.y + second.y) / 2 - rect.top);
      pinch.distance = distance;
      return;
    }
    if (!press) return;
    const dx = event.clientX - press.x,
      dy = event.clientY - press.y;
    if (!press.moved && Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD_PX) {
      press.moved = true;
      svg.classList.add('drag');
    }
    if (press.moved) {
      UI.tree.x = press.startX + dx;
      UI.tree.y = press.startY + dy;
      applyTreeTransform();
    }
  });
  const release = event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    svg.classList.remove('drag');
    if (pointers.size < 2) pinch = null;
    if (press && !press.moved && pointers.size === 0) {
      const target = press.target && press.target.closest ? press.target : null;
      const toggle = target && target.closest('[data-tg]');
      const node = target && target.closest('[data-id]');
      if (toggle) toggleNode(toggle.dataset.tg);
      else if (node) selectItem('node', node.dataset.id);
      else if (UI.selectedId) selectItem(null, null);
    }
    if (pointers.size === 0) press = null;
  };
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);
  /* Two-finger scroll or a mouse wheel pans. Pinch (or Ctrl and scroll) zooms. */
  svg.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      const delta = wheelDeltaPx(event, svg);
      let dx = clamp(delta.x, -WHEEL_MAX_PAN_PX, WHEEL_MAX_PAN_PX),
        dy = clamp(delta.y, -WHEEL_MAX_PAN_PX, WHEEL_MAX_PAN_PX);
      if (event.ctrlKey || event.metaKey) {
        const rect = svg.getBoundingClientRect();
        zoomTree(wheelZoomFactor(dy), event.clientX - rect.left, event.clientY - rect.top);
        return;
      }
      if (event.shiftKey && !dx) {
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
  let gestureScale = 1;
  svg.addEventListener('gesturestart', event => {
    event.preventDefault();
    gestureScale = 1;
  });
  svg.addEventListener('gesturechange', event => {
    event.preventDefault();
    const rect = svg.getBoundingClientRect();
    const factor = event.scale / gestureScale;
    gestureScale = event.scale;
    if (isFinite(factor) && factor > 0) zoomTree(factor, event.clientX - rect.left, event.clientY - rect.top);
  });
  svg.addEventListener('gestureend', event => {
    event.preventDefault();
  });
  svg.addEventListener('dblclick', event => {
    const node = event.target.closest && event.target.closest('[data-id]');
    if (node) toggleNode(node.dataset.id);
  });
})();

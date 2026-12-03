/* Drawing the lineage tree, and moving around it. */

/** Pan and zoom limits and sizes for the tree view. */
const TREE_VIEW = Object.freeze({
  minZoom: 0.06,
  maxZoom: 2.5,
  /** Fitting never zooms in past 100%. */
  maxFitZoom: 1,
  /** Padding around the tree when it is fitted to the window (pixels, both sides together). */
  fitPaddingX: 60,
  fitPaddingY: 40,
  /** Padding around a highlighted group when it is fitted (pixels, each side). */
  groupFitPadding: 36,
  /** At least this much of the tree stays on screen while panning (pixels). */
  keepOnScreen: 90,
  /** Room below the last row that counts as part of the tree when panning (pixels). */
  bottomRoom: 30,
  /** Zoom at least this far in when centring on a group's first person, or on a focused person. */
  groupCentreZoom: 0.8,
  focusZoom: 0.9,
  /** + and − buttons. */
  zoomStep: 1.25,
  /** Used when the view somehow ends up invalid. */
  resetView: Object.freeze({ x: 24, y: 24, k: 0.85 }),
  /** Size used before the canvas has been laid out (pixels). */
  fallbackSize: Object.freeze({ w: 900, h: 600 }),
});

/** When the app opens, the tree is placed so this person sits a little above the middle, if there is such a person. */
const START_PERSON_NAME = 'Adam';
const START_PERSON_HEIGHT = 0.42;
const START_TREE_HEIGHT = 0.4;

/** Edge and node drawing sizes (pixels). */
const TREE_DRAWING = Object.freeze({
  /** A spouse beside their partner: how far left of the column the connecting line drops. */
  sameColumnGutterMin: 6,
  sameColumnGutterShare: 0.4,
  /** Nodes closer than this horizontally count as overlapping when choosing how a cross link curves. */
  crossClearance: 10,
  /** How far right a cross link between overlapping nodes loops out. */
  crossLoop: 70,
  ownColorStroke: 2.2,
  warningInset: 4,
  warningY: 3,
  /** Baselines of the name and date when a node shows both. */
  nameLineY: 14,
  dateLineY: 26,
  /** Vertical centring of single-line text, as a share of its font size. */
  textCentring: 0.34,
  toggleTextCentring: 0.35,
  /** +N badge: padding and character width as a share of its font size. */
  badgePadding: 12,
  badgeCharShare: 0.62,
  /** Generation headings sit this far above the first row. */
  columnHeadingGap: 9,
  maxCircleDots: 3,
  tintOpacity: 0.2,
  foldedTintOpacity: 0.4,
});

/** The nearest person on screen at or above id (its branch may be folded). */
function visibleAncestor(id) {
  let x = id,
    steps = 0;
  while (x && !lastLayout.boxes.has(x) && steps++ < MAX_TREE_DEPTH) x = index.parentOf.get(x);
  return x;
}

/** Parent to a person in a later column: an S-curve from the parent's toggle to the child. */
function forwardEdgePath(from, to) {
  const x1 = from.x + from.w + toggleGap(),
    y1 = from.y,
    x2 = to.x,
    y2 = to.y,
    mid = x1 + (x2 - x1) / 2;
  return 'M' + x1 + ' ' + y1 + 'C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2;
}
/** Same column (a spouse beside their partner): drop down a gutter just left of the column and step in. */
function sameColumnEdgePath(from, to) {
  const gutterX =
    from.x - Math.max(TREE_DRAWING.sameColumnGutterMin, density.columnGap * TREE_DRAWING.sameColumnGutterShare);
  return 'M' + from.x + ' ' + from.y + 'H' + gutterX + 'V' + to.y + 'H' + to.x;
}
/** Any two people: curve between their facing sides, or loop out to the right when they overlap. */
function crossEdgePath(from, to) {
  const fromY = from.y,
    toY = to.y;
  const toggleOf = box => (isOpenBranch(box) ? toggleGap() : 0);
  if (from.x + from.w < to.x - TREE_DRAWING.crossClearance) {
    const x1 = from.x + from.w + toggleOf(from),
      x2 = to.x,
      half = (x2 - x1) / 2;
    return (
      'M' + x1 + ' ' + fromY + 'C' + (x1 + half) + ' ' + fromY + ' ' + (x2 - half) + ' ' + toY + ' ' + x2 + ' ' + toY
    );
  }
  if (to.x + to.w < from.x - TREE_DRAWING.crossClearance) {
    const x1 = from.x,
      x2 = to.x + to.w + toggleOf(to),
      half = (x1 - x2) / 2;
    return (
      'M' + x1 + ' ' + fromY + 'C' + (x1 - half) + ' ' + fromY + ' ' + (x2 + half) + ' ' + toY + ' ' + x2 + ' ' + toY
    );
  }
  const x1 = from.x + from.w,
    x2 = to.x + to.w,
    loopX = Math.max(x1, x2) + TREE_DRAWING.crossLoop;
  return 'M' + x1 + ' ' + fromY + 'C' + loopX + ' ' + fromY + ' ' + loopX + ' ' + toY + ' ' + x2 + ' ' + toY;
}
const branchPath = (from, to) =>
  to.column > from.column
    ? forwardEdgePath(from, to)
    : to.column < from.column
      ? crossEdgePath(from, to)
      : sameColumnEdgePath(from, to);

/** CSS class for a drawn tree branch, by how the lower person hangs. */
const BRANCH_CLASS = {
  [TREE_PLACEMENT.CHILD]: 'pc',
  [TREE_PLACEMENT.LEGAL]: 'pc',
  [TREE_PLACEMENT.SPOUSE]: 'spouse',
  [TREE_PLACEMENT.LINK]: 'link',
  [TREE_PLACEMENT.REVERSE]: 'anc',
  [TREE_PLACEMENT.DESCENDANT]: 'desc',
};
/** CSS class for a cross link, by edge type. */
const crossLinkClass = type => (type === EDGE_TYPE.CHILD ? 'pc' : type === EDGE_TYPE.DESCENDANT ? 'desc' : type);
const namedLineClass = edge => (edge.line && lineById(edge.line) ? 'ln-' + edge.line : null);
const classList = classes => classes.filter(Boolean).join(' ');

function drawTree() {
  reindex();
  descendantCountCache.clear();
  lastLayout = layoutTree();
  $('#gEdges').innerHTML = treeEdgesHtml();
  $('#gNodes').innerHTML = treeNodesHtml();
  $('#tEmpty').hidden = state.nodes.length > 0;
  drawGroupBanner();
  renderGroupsSection();
  applyTreeTransform();
}

function treeEdgesHtml() {
  const selectedLine = new Set();
  if (UI.selectedKind === 'node' && UI.selectedId) {
    selectedLine.add(UI.selectedId);
    ancestors(UI.selectedId).forEach(id => selectedLine.add(id));
  }
  const filtering = filtersActive();
  const paths = [];
  /* Branches of the drawn tree. */
  state.edges.forEach(edge => {
    if (!index.treeEdgeIds.has(edge.id)) return;
    const downward = index.parentOf.get(edge.b) === edge.a,
      upper = lastLayout.boxes.get(downward ? edge.a : edge.b),
      lower = lastLayout.boxes.get(downward ? edge.b : edge.a);
    if (!upper || !lower || upper.folded) return;
    const placement = index.placementOf.get(downward ? edge.b : edge.a);
    const classes = classList([
      'edge',
      BRANCH_CLASS[placement],
      namedLineClass(edge),
      selectedLine.has(edge.a) && selectedLine.has(edge.b) && 'hl',
      filtering && !(itemMatches(upper.person) || itemMatches(lower.person)) && 'dim',
    ]);
    paths.push(html`<path class="${classes}" d="${branchPath(upper, lower)}"/>`);
  });
  /* Every other connection, between the nearest people on screen. */
  state.edges.forEach(edge => {
    if (index.treeEdgeIds.has(edge.id) || !index.nodes.has(edge.a) || !index.nodes.has(edge.b)) return;
    const shownA = visibleAncestor(edge.a),
      shownB = visibleAncestor(edge.b);
    if (!shownA || !shownB || shownA === shownB) return;
    const classes = classList(['edge', 'x', crossLinkClass(edge.type), namedLineClass(edge)]);
    paths.push(
      html`<path class="${classes}" d="${crossEdgePath(lastLayout.boxes.get(shownA), lastLayout.boxes.get(shownB))}"/>`
    );
  });
  /* People added to a group by hand, beside its first starting person. */
  index.censusLinks.forEach(([anchorId, personId]) => {
    const anchor = lastLayout.boxes.get(anchorId),
      person = lastLayout.boxes.get(personId);
    if (!anchor || !person || anchor.folded) return;
    paths.push(html`<path class="edge link census" d="${branchPath(anchor, person)}"/>`);
  });
  return html`${paths}`;
}

function treeNodesHtml() {
  const filtering = filtersActive();
  const nodes = lastLayout.visible.map(box => treeNodeHtml(box, filtering));
  if (UI.columnMode === 'gen' && lastLayout.columnX) {
    const headingY = -(density.nodeHeight / 2 + TREE_DRAWING.columnHeadingGap);
    lastLayout.columnX.forEach((x, i) => {
      if (lastLayout.columnWidths[i])
        nodes.push(html`<text class="colh" x="${x}" y="${headingY}">GEN ${i + lastLayout.firstColumn}</text>`);
    });
  }
  return html`${nodes}`;
}

/** CSS classes for a person's node: folded group, dimmed by a filter or show-only, selected, matched by search. */
function treeNodeClasses(person, filtering) {
  const hit = filtering && itemMatches(person),
    inFocusedGroup = (index.groupMembers.get(UI.focusedGroupId) || new Set()).has(person.id);
  return classList([
    'nd',
    'k-' + person.kind,
    person.genEst && 'gest',
    foldedGroupOf.has(person.id) && 'fb',
    focusedGroupKeep && !inFocusedGroup && 'dim',
    person.s != null && 'dated',
    UI.selectedKind === 'node' && UI.selectedId === person.id && 'sel',
    filtering && !hit && 'dim',
    hit && 'hit',
  ]);
}

function treeNodeHtml(box, filtering) {
  const person = box.person,
    nodeHeight = density.nodeHeight,
    dated = person.s != null,
    folded = foldedGroupOf.has(person.id),
    classes = treeNodeClasses(person, filtering);
  const mainGroup = index.mainGroupOf.get(person.id);
  const tooltip =
    displayName(person) +
    (dated ? ' (' + dateSpanText(person) + ')' : '') +
    (mainGroup && !folded ? ' · ' + groupById(mainGroup).name : '');
  const tintGroup = UI.tintGroups && (foldedGroupOf.get(person.id) || mainGroup);
  const tint = tintGroup ? groupById(tintGroup) : null;
  const ownStroke =
    person.color && ANY_HEX_COLOR.test(person.color)
      ? `stroke:color-mix(in srgb,${person.color} var(--lift-inv),#fff var(--lift));stroke-width:${TREE_DRAWING.ownColorStroke}`
      : null;
  const circles = person.circles.filter(id => index.circles.has(id)).slice(0, TREE_DRAWING.maxCircleDots);
  const circleDots = circles.map((id, i) => {
    const cy = nodeHeight / 2 + (i - (circles.length - 1) / 2) * density.circleDotSpacing;
    return html`<circle cx="${density.circleDotX}" cy="${cy}" r="${density.circleDotRadius}" fill="${index.circles.get(id).color}"/>`;
  });
  const twoLines = dated && density.showDates;
  const nameY = twoLines ? TREE_DRAWING.nameLineY : nodeHeight / 2 + density.fontSize * TREE_DRAWING.textCentring;
  const node = html`<g class="${classes}" data-id="${person.id}" transform="translate(${box.x} ${box.y - nodeHeight / 2})"><title>${tooltip}</title><rect class="pill" ${ownStroke ? html` style="${ownStroke}"` : ''} width="${box.w}" height="${nodeHeight}" rx="${nodeHeight / 2}"/>${
    tint &&
    html`<rect class="famtint" width="${box.w}" height="${nodeHeight}" rx="${nodeHeight / 2}" style="fill:${tint.color};opacity:${folded ? TREE_DRAWING.foldedTintOpacity : TREE_DRAWING.tintOpacity}"/>`
  }${
    index.dateIssuePeople.has(person.id) &&
    html`<text class="wb" x="${box.w - TREE_DRAWING.warningInset}" y="${TREE_DRAWING.warningY}">⚠</text>`
  }${circleDots}<text x="${density.textX}" y="${nameY}">${truncate(displayName(person), MAX_NAME_CHARS_IN_TREE)}</text>${
    twoLines &&
    html`<text class="sub" x="${density.textX}" y="${TREE_DRAWING.dateLineY}">${dateSpanText(person)}</text>`
  }</g>`;
  return html`${node}${box.hasChildren && toggleHtml(box)}`;
}

/** The − to fold an open branch, or the +N badge to open a folded one. */
function toggleHtml(box) {
  const id = box.person.id,
    toggleX = box.x + box.w + TREE_GEOMETRY.toggleMargin;
  if (box.folded) {
    const label = '+' + descendantCount(id),
      badgeHeight = density.badgeHeight,
      badgeWidth = TREE_DRAWING.badgePadding + label.length * density.toggleFontSize * TREE_DRAWING.badgeCharShare;
    return html`<g class="tg" data-tg="${id}" transform="translate(${toggleX} ${box.y - badgeHeight / 2})"><rect width="${badgeWidth}" height="${badgeHeight}" rx="${badgeHeight / 2}"/><text x="${badgeWidth / 2}" y="${badgeHeight / 2 + density.toggleFontSize * TREE_DRAWING.toggleTextCentring}">${label}</text></g>`;
  }
  return html`<g class="tg" data-tg="${id}" transform="translate(${toggleX + density.toggleRadius} ${box.y})"><circle r="${density.toggleRadius}"/><text y="${density.toggleFontSize * TREE_DRAWING.toggleTextCentring}">−</text></g>`;
}

function drawGroupBanner() {
  const banner = $('#famBanner');
  const group = UI.focusedGroupId && groupById(UI.focusedGroupId);
  banner.hidden = !group;
  if (group)
    banner.innerHTML = html`Showing only <b>${group.name}</b><button class="btn sm" data-act="fam-focus" data-id="${group.id}">Show everyone</button>`;
}

/* ---------- Moving around ---------- */

function applyTreeTransform() {
  const view = UI.tree;
  if (!isFinite(view.x) || !isFinite(view.y) || !isFinite(view.k) || !(view.k > 0)) {
    UI.tree = { ...TREE_VIEW.resetView };
  } else if (lastLayout) {
    const size = treeViewportSize(),
      margin = TREE_VIEW.keepOnScreen;
    view.x = Math.max(margin - lastLayout.width * view.k, Math.min(view.x, size.w - margin));
    view.y = Math.max(margin - (lastLayout.height + TREE_VIEW.bottomRoom) * view.k, Math.min(view.y, size.h - margin));
  }
  $('#vp').setAttribute('transform', 'translate(' + UI.tree.x + ' ' + UI.tree.y + ') scale(' + UI.tree.k + ')');
}
function treeViewportSize() {
  const svg = $('#treeSvg');
  return { w: svg.clientWidth || TREE_VIEW.fallbackSize.w, h: svg.clientHeight || TREE_VIEW.fallbackSize.h };
}
function fitTree() {
  if (!lastLayout) return;
  const size = treeViewportSize();
  const zoom = clamp(
    Math.min(
      size.w / (lastLayout.width + TREE_VIEW.fitPaddingX),
      size.h / (lastLayout.height + TREE_VIEW.fitPaddingY),
      TREE_VIEW.maxFitZoom
    ),
    TREE_VIEW.minZoom,
    TREE_VIEW.maxFitZoom
  );
  UI.tree = { k: zoom, x: (size.w - lastLayout.width * zoom) / 2, y: (size.h - lastLayout.height * zoom) / 2 };
  applyTreeTransform();
}
/** Puts a person in the middle of the window, zooming in to at least minZoom. */
function centerTreeOn(id, minZoom) {
  const box = lastLayout && lastLayout.boxes.get(id);
  if (!box) return;
  const size = treeViewportSize();
  const zoom = Math.max(UI.tree.k, minZoom || 0);
  UI.tree = { k: zoom, x: size.w / 2 - (box.x + box.w / 2) * zoom, y: size.h / 2 - box.y * zoom };
  applyTreeTransform();
}
/** Switching a group's fold or show-only off keeps the view where the group's first starting person is, not zoomed
    out to everyone. Returns false if that person is not on screen. */
function centerOnGroup(groupId) {
  const group = groupId && groupById(groupId),
    first = group && group.origins.find(id => lastLayout && lastLayout.boxes.has(id));
  if (!first) return false;
  centerTreeOn(first, TREE_VIEW.groupCentreZoom);
  return true;
}
/** Highlighting a group brings the group's people on screen: zoom and move so the box around everyone currently
    showing fits the window. Highlighting already opens the folded branches that hold group members, so they are on
    the tree by now. Returns how many people it fitted. */
function fitGroup(groupId) {
  const members = lastLayout && index.groupMembers.get(groupId);
  if (!members) return 0;
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity,
    count = 0;
  members.forEach(id => {
    const box = lastLayout.boxes.get(id);
    if (!box) return;
    count++;
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.w);
    bottom = Math.max(bottom, box.y + lastLayout.nodeHeight);
  });
  if (!count) return 0;
  const size = treeViewportSize(),
    pad = TREE_VIEW.groupFitPadding * 2,
    zoom = clamp(
      Math.min(size.w / (right - left + pad), size.h / (bottom - top + pad), TREE_VIEW.maxFitZoom),
      TREE_VIEW.minZoom,
      TREE_VIEW.maxFitZoom
    );
  UI.tree = { k: zoom, x: size.w / 2 - ((left + right) / 2) * zoom, y: size.h / 2 - ((top + bottom) / 2) * zoom };
  applyTreeTransform();
  return count;
}
/** Zooms by factor around a point in the window (the middle when none is given). */
function zoomTree(factor, centerX, centerY) {
  const size = treeViewportSize();
  centerX = centerX == null ? size.w / 2 : centerX;
  centerY = centerY == null ? size.h / 2 : centerY;
  const view = UI.tree,
    zoom = clamp(view.k * factor, TREE_VIEW.minZoom, TREE_VIEW.maxZoom),
    ratio = zoom / view.k;
  UI.tree = { k: zoom, x: centerX - (centerX - view.x) * ratio, y: centerY - (centerY - view.y) * ratio };
  applyTreeTransform();
}
function showInitialTree() {
  reindex();
  descendantCountCache.clear();
  lastLayout = layoutTree();
  const size = treeViewportSize();
  const startPerson = state.nodes.find(n => n.name === START_PERSON_NAME);
  const box = startPerson && lastLayout.boxes.get(startPerson.id);
  const zoom = TREE_START_VIEW.k;
  UI.tree = {
    k: zoom,
    x: TREE_START_VIEW.x,
    y: box ? size.h * START_PERSON_HEIGHT - box.y * zoom : size.h / 2 - lastLayout.height * START_TREE_HEIGHT,
  };
  applyTreeTransform();
}

/* ---------- Folding ---------- */

/** Opens or folds the branch under a person. The +N beside a folded group opens that group instead. */
function toggleNode(id) {
  if (!(index.childrenOf.get(id) || []).length) return;
  const groupId = foldedGroupOf.get(id);
  if (groupId && !focusedGroupKeep) {
    unfoldGroup(groupId);
    collapsedIds.delete(id);
    UI.lastGroupId = groupId;
    drawTree();
    renderRail();
    centerTreeOn(id, TREE_VIEW.groupCentreZoom);
    save();
    return;
  }
  if (collapsedIds.has(id)) collapsedIds.delete(id);
  else collapsedIds.add(id);
  drawTree();
  save();
}
function isGroupFolded(groupId) {
  return (
    state.famCollapsed.includes(groupId) || (UI.groupFoldLevel && index.groupDepthOf.get(groupId) === UI.groupFoldLevel)
  );
}
/** Unfolds one group. If it was folded by level, the other groups at that level stay folded, one by one. */
function unfoldGroup(groupId) {
  if (UI.groupFoldLevel && index.groupDepthOf.get(groupId) === UI.groupFoldLevel) {
    state.families.forEach(group => {
      const sameLevel = index.groupDepthOf.get(group.id) === UI.groupFoldLevel;
      if (group.id !== groupId && sameLevel && !state.famCollapsed.includes(group.id))
        state.famCollapsed.push(group.id);
    });
    UI.groupFoldLevel = 0;
  }
  state.famCollapsed = state.famCollapsed.filter(id => id !== groupId);
}
/** Makes a person visible in the tree: opens the branches above them, unfolds any group folded around them, and leaves
    show-only if it hides them. Returns true if any group setting changed. */
function revealNode(id) {
  ancestors(id).forEach(ancestor => collapsedIds.delete(ancestor));
  let groupsChanged = false;
  (index.groupsOf.get(id) || []).forEach(groupId => {
    if (isGroupFolded(groupId)) {
      unfoldGroup(groupId);
      groupsChanged = true;
    }
  });
  if (UI.focusedGroupId && !(index.groupMembers.get(UI.focusedGroupId) || new Set()).has(id)) {
    UI.focusedGroupId = null;
    groupsChanged = true;
  }
  return groupsChanged;
}

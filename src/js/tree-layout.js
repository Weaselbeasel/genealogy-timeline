/* Where every visible person sits in the lineage tree. Drawing is in tree-draw.js. */

/** Row spacing settings (the Rows menu). Comfortable is the original look; compact and dense shrink rows, text and gaps
    so large trees fit. All sizes in pixels. */
const DENSITIES = {
  comfortable: {
    nodeHeight: 34,
    rowHeight: 42,
    columnGap: 38,
    fontSize: 12,
    toggleFontSize: 10,
    textX: 19,
    circleDotX: 9,
    circleDotRadius: 3,
    circleDotSpacing: 8,
    toggleRadius: 8,
    badgeHeight: 18,
    charWidth: 6.7,
    minNodeWidth: 76,
    showDates: true,
  },
  compact: {
    nodeHeight: 24,
    rowHeight: 28,
    columnGap: 26,
    fontSize: 11,
    toggleFontSize: 9.5,
    textX: 15,
    circleDotX: 7,
    circleDotRadius: 2.5,
    circleDotSpacing: 6,
    toggleRadius: 7,
    badgeHeight: 16,
    charWidth: 6.0,
    minNodeWidth: 56,
    showDates: false,
  },
  dense: {
    nodeHeight: 18,
    rowHeight: 20,
    columnGap: 18,
    fontSize: 10,
    toggleFontSize: 9,
    textX: 12,
    circleDotX: 6,
    circleDotRadius: 2,
    circleDotSpacing: 5,
    toggleRadius: 6,
    badgeHeight: 14,
    charWidth: 5.5,
    minNodeWidth: 46,
    showDates: false,
  },
};

/** Sizes that do not change with row spacing (pixels). */
const TREE_GEOMETRY = Object.freeze({
  /** Space after the name inside a node. */
  nameEndPadding: 13,
  /** Width of one character of the date line, and the padding around it. */
  dateCharWidth: 5.8,
  datePadding: 30,
  /** Gap between a node and its open/close toggle. */
  toggleMargin: 4,
  /** Extra room a column keeps for a node's toggle or +N badge. */
  toggleColumnSpace: 26,
  /** Gap left between separate trees when branches are not packed, as a share of a row. */
  treeGapRows: 0.4,
});

/** The current DENSITIES entry. */
let density = DENSITIES.comfortable;
const toggleGap = () => density.toggleRadius * 2 + TREE_GEOMETRY.toggleMargin;

function setDensity(densityName) {
  density = DENSITIES[densityName] || DENSITIES.comfortable;
  const svg = $('#treeSvg');
  svg.style.setProperty('--nfs', density.fontSize + 'px');
  svg.style.setProperty('--tfs', density.toggleFontSize + 'px');
}

function nodeWidth(person) {
  const nameWidth =
    Math.min(displayName(person).length, MAX_NAME_CHARS_IN_TREE) * density.charWidth +
    density.textX +
    TREE_GEOMETRY.nameEndPadding;
  const dateWidth =
    density.showDates && person.s != null
      ? dateSpanText(person).length * TREE_GEOMETRY.dateCharWidth + TREE_GEOMETRY.datePadding
      : 0;
  return Math.round(Math.max(density.minNodeWidth, nameWidth, dateWidth));
}

/**
 * One person's place in the drawn tree.
 * @typedef {object} TreeBox
 * @property {Person} person
 * @property {number} column 0 is the leftmost visible column
 * @property {number} x
 * @property {number} y centre line of the node
 * @property {number} w node width
 * @property {boolean} hasChildren someone hangs under this person
 * @property {boolean} folded their branch is folded (a +N badge shows instead)
 * @property {TreeBox[]} earlier a married-in person's own parents, one column to the left
 * @property {TreeBox[]} later children, one column to the right
 * @property {TreeBox[]} beside spouses and links, in the same column
 */
/**
 * @typedef {object} TreeLayout
 * @property {Map<string, TreeBox>} boxes by person id
 * @property {TreeBox[]} visible in the order they were laid out
 * @property {number} width
 * @property {number} height
 * @property {number[]} columnX left edge of each column
 * @property {number[]} columnWidths
 * @property {number} firstColumn generation number of column 0
 * @property {number} nodeHeight
 */
/** @type {TreeLayout|null} */
// eslint-disable-next-line prefer-const -- set by drawTree() and showInitialTree()
let lastLayout = null;
/** Starting people of a folded group, mapped to that group: they show as one node carrying the group's name. */
let foldedGroupOf = new Map();
/** While a group is shown on its own: its members and their spouses and links. Otherwise null. */
let focusedGroupKeep = null;

const groupById = id => index && index.groupsById && index.groupsById.get(id);

/** Starting people of folded groups, outermost group first. */
function foldedGroupMap() {
  const folded = new Map();
  state.families
    .slice()
    .sort((a, b) => index.groupDepthOf.get(a.id) - index.groupDepthOf.get(b.id))
    .forEach(group => {
      const atFoldLevel = UI.groupFoldLevel && index.groupDepthOf.get(group.id) === UI.groupFoldLevel;
      if (!state.famCollapsed.includes(group.id) && !atFoldLevel) return;
      group.origins.forEach(id => {
        if (index.nodes.has(id) && !folded.has(id)) folded.set(id, group.id);
      });
    });
  return folded;
}
function focusedGroupMembers() {
  const members = UI.focusedGroupId && index.groupMembers.get(UI.focusedGroupId);
  if (!members) return null;
  const keep = new Set(members);
  members.forEach(id => {
    (index.childrenOf.get(id) || []).forEach(child => {
      if (isSideLink(index.placementOf.get(child))) keep.add(child);
    });
  });
  return keep;
}
/** A person's name, or "Group name · count" for the starting person of a folded group. */
function displayName(person) {
  const groupId = foldedGroupOf.get(person.id);
  if (groupId && index.groupMembers.has(groupId)) {
    return groupById(groupId).name + ' · ' + index.groupMembers.get(groupId).size;
  }
  return person.name || '';
}

/** @returns {TreeLayout} */
function layoutTree() {
  foldedGroupOf = foldedGroupMap();
  focusedGroupKeep = focusedGroupMembers();
  const pass = {
    byGeneration: UI.columnMode === 'gen',
    opened: idsOpenedByFilters(),
    boxes: new Map(),
    visible: [],
  };
  const tops = topPeople().map(person =>
    buildBranch(pass, person, focusedGroupKeep && pass.byGeneration ? generationOf(person.id) : 0)
  );
  const height = UI.pack ? packBranches(tops, pass.visible) : stackBranches(tops, pass.byGeneration);
  return placeColumns(pass, height);
}

/** Tops of the trees: everyone without a tree parent, or, while one group is shown, its members whose parent is not. */
function topPeople() {
  if (!focusedGroupKeep) return rootPeople();
  return state.nodes.filter(
    n => focusedGroupKeep.has(n.id) && !(index.parentOf.has(n.id) && focusedGroupKeep.has(index.parentOf.get(n.id)))
  );
}

/** Pass 1: each visible person's column, and how the people under them group. In generation mode a married-in
    person's own family (earlier) sits one column to the left, spouses and links (beside) share the column, and
    children (later) go one to the right. */
function buildBranch(pass, person, column) {
  const children = (index.childrenOf.get(person.id) || []).filter(id => !focusedGroupKeep || focusedGroupKeep.has(id));
  if (pass.byGeneration && hasGenerationOverride(person)) column = person.gen;
  /** @type {TreeBox} */
  const box = {
    person,
    column,
    w: nodeWidth(person),
    y: 0,
    x: 0,
    hasChildren: children.length > 0,
    folded: false,
    earlier: [],
    later: [],
    beside: [],
  };
  pass.boxes.set(person.id, box);
  pass.visible.push(box);
  const closed = (!focusedGroupKeep && collapsedIds.has(person.id)) || foldedGroupOf.has(person.id);
  if (!box.hasChildren || (closed && !pass.opened.has(person.id))) {
    box.folded = box.hasChildren;
    return box;
  }
  children.forEach(id => {
    const child = index.nodes.get(id);
    const step = generationStep(index.placementOf.get(id));
    if (pass.byGeneration && index.placementOf.get(id) === TREE_PLACEMENT.REVERSE)
      box.earlier.push(buildBranch(pass, child, column - 1));
    else if (pass.byGeneration && step === 0) box.beside.push(buildBranch(pass, child, column));
    else box.later.push(buildBranch(pass, child, pass.byGeneration ? column + step : column + 1));
  });
  return box;
}

const isOpenBranch = box => box.hasChildren && !box.folded;
const middleOf = boxes => (boxes[0].y + boxes[boxes.length - 1].y) / 2;

/** Pass 2, packed: every branch keeps, per column, the highest and lowest row it uses. A branch slides up until it only
    just clears the branches before it in the columns they share, so a thin early branch can sit in the empty rows
    beside a tall later one. Brothers and sisters keep their order. Returns the height used. */
function packBranches(tops, visible) {
  const row = density.rowHeight;
  /* Places a run of sibling branches below each other. `used` maps column -> [top, bottom] already taken. */
  const placeSiblings = (used, siblings, previousY) => {
    siblings.forEach(box => {
      const extent = branchExtent(box);
      let y = -Infinity;
      extent.forEach((span, column) => {
        const taken = used.get(column);
        if (taken) y = Math.max(y, taken[1] + row - span[0]);
      });
      if (previousY !== null && previousY + row > y) y = previousY + row;
      if (y === -Infinity) y = 0;
      box.y = y;
      extent.forEach((span, column) => {
        const taken = used.get(column),
          top = span[0] + y,
          bottom = span[1] + y;
        if (taken) {
          if (top < taken[0]) taken[0] = top;
          if (bottom > taken[1]) taken[1] = bottom;
        } else used.set(column, [top, bottom]);
      });
      previousY = y;
    });
  };
  /* Lays out one branch relative to its own top person and returns the rows it uses in each column. */
  const branchExtent = box => {
    if (!isOpenBranch(box)) return new Map([[box.column, [0, 0]]]);
    const used = new Map();
    placeSiblings(used, box.earlier, null);
    placeSiblings(used, box.later, null);
    let ownY = 0;
    if (box.later.length) ownY = middleOf(box.later);
    else if (box.earlier.length) ownY = middleOf(box.earlier);
    const ownColumn = used.get(box.column);
    if (ownColumn && ownY > ownColumn[0] - row && ownY < ownColumn[1] + row) {
      const above = ownColumn[0] - row,
        below = ownColumn[1] + row;
      ownY = Math.abs(ownY - above) <= Math.abs(below - ownY) ? above : below;
    }
    if (ownColumn) {
      if (ownY < ownColumn[0]) ownColumn[0] = ownY;
      if (ownY > ownColumn[1]) ownColumn[1] = ownY;
    } else used.set(box.column, [ownY, ownY]);
    placeSiblings(used, box.beside, ownY);
    box.earlier.concat(box.later, box.beside).forEach(child => {
      child.y -= ownY;
    });
    const extent = new Map();
    used.forEach((span, column) => extent.set(column, [span[0] - ownY, span[1] - ownY]));
    return extent;
  };
  placeSiblings(new Map(), tops, null);
  const toAbsolute = (box, base) => {
    box.y += base;
    box.earlier.concat(box.later, box.beside).forEach(child => toAbsolute(child, box.y));
  };
  tops.forEach(top => toAbsolute(top, 0));
  if (!visible.length) return 0;
  let lowest = Infinity,
    highest = -Infinity;
  visible.forEach(box => {
    lowest = Math.min(lowest, box.y);
    highest = Math.max(highest, box.y);
  });
  visible.forEach(box => {
    box.y -= lowest;
  });
  return highest - lowest + row;
}

/** Pass 2, spaced: one row per leaf, branches stacked top to bottom, parents centred on their children. Returns the
    height used. */
function stackBranches(tops, byGeneration) {
  const row = density.rowHeight;
  let y = 0;
  const stack = box => {
    if (!isOpenBranch(box)) {
      box.y = y;
      y += row;
      return;
    }
    box.earlier.forEach(stack);
    if (byGeneration) {
      if (!box.later.length) {
        box.y = y;
        y += row;
      }
      box.later.forEach(stack);
      if (box.later.length) box.y = middleOf(box.later);
      box.beside.forEach(stack);
    } else {
      box.later.forEach(stack);
      box.y = middleOf(box.later);
    }
  };
  tops.forEach(top => {
    stack(top);
    y += row * TREE_GEOMETRY.treeGapRows;
  });
  return y;
}

/** Turns columns into x positions, each as wide as its widest node, and makes sure no two nodes in a column sit
    closer than one row whatever the branch shapes. */
function placeColumns(pass, height) {
  const visible = pass.visible,
    row = density.rowHeight;
  const firstColumn = visible.length ? Math.min(...visible.map(box => box.column)) : 0;
  visible.forEach(box => {
    box.column -= firstColumn;
  });
  const columnWidths = [];
  visible.forEach(box => {
    const toggleRoom = box.hasChildren ? toggleGap() + TREE_GEOMETRY.toggleColumnSpace : 0;
    columnWidths[box.column] = Math.max(columnWidths[box.column] || 0, box.w + toggleRoom);
  });
  for (let i = 0; i < columnWidths.length; i++) if (columnWidths[i] == null) columnWidths[i] = 0;
  const columnX = [0];
  for (let c = 1; c < columnWidths.length; c++) columnX[c] = columnX[c - 1] + columnWidths[c - 1] + density.columnGap;
  visible.forEach(box => {
    box.x = columnX[box.column];
  });
  const byColumn = {};
  visible.forEach((box, order) => {
    box.order = order;
    (byColumn[box.column] = byColumn[box.column] || []).push(box);
  });
  Object.keys(byColumn).forEach(column => {
    const list = byColumn[column].sort((p, q) => p.y - q.y || p.order - q.order);
    for (let i = 1; i < list.length; i++) {
      if (list[i].y < list[i - 1].y + row) list[i].y = list[i - 1].y + row;
    }
    const last = list[list.length - 1];
    if (last.y + row > height) height = last.y + row;
  });
  const width = columnWidths.length ? columnX[columnX.length - 1] + columnWidths[columnWidths.length - 1] : 0;
  return {
    boxes: pass.boxes,
    visible,
    width,
    height,
    columnX,
    firstColumn,
    columnWidths,
    nodeHeight: density.nodeHeight,
  };
}

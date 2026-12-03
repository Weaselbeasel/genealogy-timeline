/* Where every bar sits on the timeline: rows, grouping and the focused-person layout. Drawing is in timeline-draw.js. */

/** Timeline sizes in pixels. */
const TIMELINE_GEOMETRY = Object.freeze({
  rowHeight: 26,
  barHeight: 18,
  barRadius: 3,
  /** Bars narrower than this are widened so they stay visible. */
  minBarWidth: 3,
  /** Smallest gap between one item's name and the next item in the same row. */
  labelGap: 6,
  /** Half the width (and height) of the diamond for a single date. */
  diamondHalf: 7,
  /** Ring around an estimated single date. */
  haloRadius: 11,
  /** Estimated ends fade over this share of the bar, at most fadeMax pixels, weighted by fadeWeight. */
  fadeShare: 0.45,
  fadeMax: 60,
  fadeWeight: 0.8,
  /** A name goes inside its bar when the bar has this much room to spare. */
  labelInsideRoom: 12,
  /** Inset of a name inside its bar. */
  labelInset: 6,
  /** Gap between the end of a bar and a name written after it. */
  labelAfterBar: 5,
  /** Room a single-date diamond takes before its centre, and from its centre to the end of its name gap. */
  pointBefore: 8,
  pointAfter: 13,
  /** Where a single date's name starts, from the diamond's centre. */
  pointLabelX: 12,
  /** Drops a name's baseline to the middle of its row. */
  textBaseline: 4,
  /** Items this far beyond either edge are not drawn. */
  offscreenMargin: 20,
});
/** Font used to measure names, matching .g-nm in the stylesheet. */
const TIMELINE_LABEL_FONT = '500 11.5px ';
const TEXT_WIDTH_CACHE_LIMIT = 6000;
const INK_CACHE_LIMIT = 400;

/** In a focused timeline, people within this many connections of the focused person count as close relatives. */
const FOCUS_NEAR_HOPS = 3;
/** Hops given to anyone with no connection at all to the focused person. */
const UNRELATED_HOPS = 99;
/** How many rows above and below the focused person are searched for space. */
const FOCUS_ROW_SEARCH = 400;
/** In a focused timeline, items more than this many window widths off screen are left out. */
const FOCUS_OFFSCREEN_WIDTHS = 2;
/** People and events with no lane are listed under this heading when grouping by lane. */
const NO_LANE = 'Unsorted';

const textWidthCache = new Map();
let measureContext = null;
/** Width of a name as it is drawn on the timeline (pixels). */
function textWidth(text) {
  let width = textWidthCache.get(text);
  if (width != null) return width;
  if (textWidthCache.size > TEXT_WIDTH_CACHE_LIMIT) textWidthCache.clear();
  if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
  measureContext.font =
    TIMELINE_LABEL_FONT + (getComputedStyle(document.body).getPropertyValue('--font-body') || 'sans-serif');
  width = measureContext.measureText(text).width;
  textWidthCache.set(text, width);
  return width;
}

/* Relative luminance (WCAG): sRGB channel to linear light. */
const SRGB_MAX = 255;
const SRGB_LINEAR_LIMIT = 0.03928;
const SRGB_LINEAR_SLOPE = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
// eslint-disable-next-line no-magic-numbers -- the standard red, green and blue weights
const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722];
/** Bars darker than this get white lettering. */
const LIGHT_TEXT_BELOW = 0.4;
const LIGHT_TEXT = '#fff';
const DARK_TEXT = '#14202a';
const PERCENT = 100;

const inkCache = new Map();
let inkProbe = null;
/** Whether a bar of this colour needs light or dark lettering, judged from the colour as it is actually painted
    (the dark theme's lift included). */
function textColorOn(color) {
  const rootStyle = getComputedStyle(document.documentElement),
    lift = parseFloat(rootStyle.getPropertyValue('--lift')) || 0,
    key = color + '|' + lift;
  let ink = inkCache.get(key);
  if (ink) return ink;
  if (!inkProbe) {
    inkProbe = document.createElement('span');
    inkProbe.style.cssText = 'position:absolute;visibility:hidden';
    document.body.appendChild(inkProbe);
  }
  inkProbe.style.color = '';
  inkProbe.style.color = color;
  const rgb = (getComputedStyle(inkProbe).color || '').match(/[\d.]+/g) || [0, 0, 0];
  const linear = [0, 1, 2].map(i => {
    let channel = (+rgb[i] || 0) / SRGB_MAX;
    channel = channel * (1 - lift / PERCENT) + lift / PERCENT;
    return channel <= SRGB_LINEAR_LIMIT
      ? channel / SRGB_LINEAR_SLOPE
      : Math.pow((channel + SRGB_OFFSET) / SRGB_SCALE, SRGB_GAMMA);
  });
  const luminance =
    LUMINANCE_WEIGHTS[0] * linear[0] + LUMINANCE_WEIGHTS[1] * linear[1] + LUMINANCE_WEIGHTS[2] * linear[2];
  ink = luminance < LIGHT_TEXT_BELOW ? LIGHT_TEXT : DARK_TEXT;
  if (inkCache.size > INK_CACHE_LIMIT) inkCache.clear();
  inkCache.set(key, ink);
  return ink;
}

/** @typedef {{kind: 'node'|'event', item: Person|TimelineEvent}} TimelineEntry */

/** Everything dated that passes the filters, plus the focused item even when it does not.
    @returns {TimelineEntry[]} */
function timelineItems() {
  const out = [];
  const focusKind = UI.timelineFocusKind,
    focusId = UI.timelineFocusId;
  state.nodes.forEach(person => {
    const focused = focusKind === 'node' && person.id === focusId;
    if (person.s != null && (focused || (UI.showPeople && itemMatches(person))))
      out.push({ kind: 'node', item: person });
  });
  state.events.forEach(event => {
    const focused = focusKind === 'event' && event.id === focusId;
    if (event.s != null && (focused || (UI.showEvents && itemMatches(event)))) out.push({ kind: 'event', item: event });
  });
  return out;
}

/**
 * One bar or diamond with its name. The name sits inside the bar when it fits, otherwise just after it.
 * left..right is the space it takes up, name included.
 * @typedef {object} TimelineBox
 * @property {'node'|'event'} kind
 * @property {Person|TimelineEvent} item
 * @property {string} label
 * @property {number} x1 start
 * @property {number} x2 end (same as x1 for a single date)
 * @property {boolean} hasSpan the item has an end after its start, so it is a bar
 * @property {number} labelWidth
 * @property {number} row
 * @property {number} [y]
 * @property {boolean} dim
 * @property {number} [w] bar width
 * @property {number} [fadeStart] width of the faded start of an estimated bar
 * @property {number} [fadeEnd]
 * @property {boolean} labelInside
 * @property {number} left
 * @property {number} right
 */
/** @returns {TimelineBox} */
function timelineBox(entry, xOf) {
  const geometry = TIMELINE_GEOMETRY,
    item = entry.item,
    x1 = xOf(item.s),
    hasSpan = item.e != null && item.e > item.s,
    x2 = hasSpan ? xOf(item.e) : x1,
    warning = entry.kind === 'node' && index.dateIssuePeople && index.dateIssuePeople.has(item.id),
    label = (warning ? '⚠ ' : '') + (item.name || ''),
    labelWidth = textWidth(label);
  const box = { kind: entry.kind, item, label, x1, x2, hasSpan, labelWidth, row: 0, dim: false };
  if (hasSpan) {
    box.w = Math.max(geometry.minBarWidth, x2 - x1);
    const fade = Math.min(geometry.fadeShare * box.w, geometry.fadeMax) * geometry.fadeWeight;
    box.fadeStart = item.sEst ? fade : 0;
    box.fadeEnd = item.eEst ? fade : 0;
    box.labelInside = box.w - box.fadeStart - box.fadeEnd >= labelWidth + geometry.labelInsideRoom;
    box.left = x1;
    box.right = box.labelInside ? x1 + box.w : x1 + box.w + geometry.labelAfterBar + labelWidth;
  } else {
    box.labelInside = false;
    box.left = x1 - geometry.pointBefore;
    box.right = x1 + geometry.pointAfter + labelWidth;
  }
  return box;
}

/** Shared rows: items are laid left to right and each takes the first row where it (and its name) does not touch
    the one before. Returns how many rows were used. */
function packRows(boxes) {
  const rowEnds = [];
  boxes.forEach(box => {
    let row = 0;
    while (row < rowEnds.length && rowEnds[row] + TIMELINE_GEOMETRY.labelGap > box.left) row++;
    rowEnds[row] = box.right;
    box.row = row;
  });
  return rowEnds.length;
}

/** Everyone's closeness to a person, counted in connections. */
function connectionHopsFrom(id) {
  const neighbours = new Map();
  state.edges.forEach(edge => {
    if (!index.nodes.has(edge.a) || !index.nodes.has(edge.b)) return;
    listIn(neighbours, edge.a).push(edge.b);
    listIn(neighbours, edge.b).push(edge.a);
  });
  const hops = new Map([[id, 0]]),
    queue = [id];
  for (let i = 0; i < queue.length; i++) {
    (neighbours.get(queue[i]) || []).forEach(next => {
      if (!hops.has(next)) {
        hops.set(next, hops.get(queue[i]) + 1);
        queue.push(next);
      }
    });
  }
  return hops;
}

/** Focus: the focused item sits in the middle row. People and events that share its years go in the rows above and
    below, nearest first. Everything else fills the middle row beside it, then rows further out. Anything with no
    overlap and no close relation is faded. */
function focusTimelineLayout(boxes, width) {
  const focus = boxes.find(box => box.kind === UI.timelineFocusKind && box.item.id === UI.timelineFocusId);
  if (!focus) return null;
  const focusStart = focus.item.s,
    focusEnd = focus.hasSpan ? focus.item.e : focus.item.s,
    hops = focus.kind === 'node' ? connectionHopsFrom(focus.item.id) : null;
  /* An event has no connections, so what it shares with others (a circle or a tag) stands in for closeness. */
  const sharesWithFocus = item =>
    (item.circles || []).some(c => (focus.item.circles || []).includes(c)) ||
    (item.tags || []).some(t => (focus.item.tags || []).includes(t));
  const hopsTo = box => {
    if (!hops) return sharesWithFocus(box.item) ? 1 : UNRELATED_HOPS;
    return box.kind === 'node' && hops.has(box.item.id) ? hops.get(box.item.id) : UNRELATED_HOPS;
  };
  const rest = boxes.filter(box => box !== focus && box.right > -width && box.left < FOCUS_OFFSCREEN_WIDTHS * width);
  rest.forEach(box => {
    const start = box.item.s,
      end = box.hasSpan ? box.item.e : box.item.s;
    box.overlaps = start <= focusEnd && end >= focusStart;
    box.hops = hopsTo(box);
    box.near = box.hops <= FOCUS_NEAR_HOPS;
    box.dim = !box.overlaps && !box.near;
    box.gapYears = box.overlaps ? 0 : Math.min(Math.abs(start - focusEnd), Math.abs(end - focusStart));
    box.inLifetime = box.kind === 'event' && box.item.s >= focusStart && box.item.s <= focusEnd;
  });
  const overlapping = rest
    .filter(box => box.overlaps)
    .sort((a, b) => b.inLifetime - a.inLifetime || a.hops - b.hops || a.item.s - b.item.s);
  const others = rest
    .filter(box => !box.overlaps)
    .sort((a, b) => b.near - a.near || (a.near ? a.hops - b.hops : 0) || a.gapYears - b.gapYears);
  const rowsUsed = new Map();
  const fits = (row, box) => {
    const taken = rowsUsed.get(row);
    const gap = TIMELINE_GEOMETRY.labelGap;
    return !taken || !taken.some(other => box.left < other.right + gap && box.right + gap > other.left);
  };
  const put = (row, box) => {
    box.row = row;
    listIn(rowsUsed, row).push(box);
  };
  focus.row = 0;
  focus.isFocus = true;
  put(0, focus);
  const searchOrder = [0];
  for (let i = 1; i <= FOCUS_ROW_SEARCH; i++) searchOrder.push(i, -i);
  let lowestRow = 0,
    highestRow = 0;
  overlapping.concat(others).forEach(box => {
    const row = searchOrder.find(r => fits(r, box));
    if (row === undefined) return;
    put(row, box);
    lowestRow = Math.min(lowestRow, row);
    highestRow = Math.max(highestRow, row);
  });
  return { boxes: [focus].concat(rest), lowestRow, highestRow, focusStart, focusEnd };
}

/** Everyone in the order they appear down the lineage tree: each person, then their children, and so on. */
function lineageOrder() {
  const position = new Map();
  let next = 0;
  const stack = [];
  const push = id => {
    if (!position.has(id)) stack.push(id);
  };
  const drain = () => {
    while (stack.length) {
      const id = stack.pop();
      if (position.has(id)) continue;
      position.set(id, next++);
      const children = index.childrenOf.get(id) || [];
      for (let i = children.length - 1; i >= 0; i--) push(children[i]);
    }
  };
  state.nodes
    .filter(n => !index.parentOf.has(n.id))
    .forEach(n => {
      push(n.id);
      drain();
    });
  state.nodes.forEach(n => {
    push(n.id);
    drain();
  });
  return position;
}

/**
 * The timeline's sections for the Group by menu, each with its items.
 * @returns {{groups: {key: string, name: string, color?: string, items: TimelineEntry[]}[], total: number, items: TimelineEntry[]}}
 */
function buildTimelineGroups() {
  const items = timelineItems();
  const groupBy = UI.timelineGroupBy;
  let groups = [];
  if (groupBy === 'none') groups = [{ key: 'all', name: '', items }];
  else if (groupBy === 'lane') {
    const laneOf = entry => entry.item.lane || NO_LANE;
    const names = state.lanes.slice();
    items.forEach(entry => {
      if (!names.includes(laneOf(entry))) names.push(laneOf(entry));
    });
    groups = names.map(name => ({ key: 'l:' + name, name, items: items.filter(entry => laneOf(entry) === name) }));
  } else if (groupBy === 'circle') {
    groups = state.circles.map(circle => ({
      key: 'c:' + circle.id,
      name: circle.name,
      color: circle.color,
      items: items.filter(entry => entry.item.circles.includes(circle.id)),
    }));
    groups.push({ key: 'c:none', name: 'No circle', items: items.filter(entry => !entry.item.circles.length) });
  } else if (groupBy === 'group') {
    const nested = new Map();
    state.families.forEach(group => listIn(nested, index.groupParentOf.get(group.id) || '').push(group));
    const order = [];
    const walk = parentId =>
      (nested.get(parentId) || []).forEach(group => {
        order.push(group);
        walk(group.id);
      });
    walk('');
    const inGroup = (entry, groupId) => entry.kind === 'node' && index.mainGroupOf.get(entry.item.id) === groupId;
    groups = order.map(group => ({
      key: 'f:' + group.id,
      name: group.name,
      color: group.color,
      items: items.filter(entry => inGroup(entry, group.id)),
    }));
    groups.push({
      key: 'f:none',
      name: 'No group',
      items: items.filter(entry => entry.kind !== 'node' || !index.mainGroupOf.has(entry.item.id)),
    });
  } else if (groupBy === 'lineage') {
    const position = lineageOrder();
    const positionOf = entry => (entry.kind === 'node' ? position.get(entry.item.id) : Infinity);
    const ordered = items.slice().sort((a, b) => positionOf(a) - positionOf(b) || a.item.s - b.item.s);
    groups = [{ key: 'all', name: '', items: ordered }];
  }
  groups = groups.filter(group => group.items.length);
  return { groups, total: items.length, items };
}

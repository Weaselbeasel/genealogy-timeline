/* Drawing the timeline, and moving along it. */

/** Years the timeline can show, and zoom limits. */
const TIMELINE_LIMITS = Object.freeze({
  earliest: -4600,
  latest: 2200,
  /** Narrowest and widest window, in years. */
  minSpan: 15,
  maxSpan: 6800,
});
/** "All time" runs from this year to a little after today. */
const ALL_TIME_START = -4150;
const ALL_TIME_YEARS_AFTER_TODAY = 60;
/** Window used by "Fit data" when nothing has a date yet. */
const EMPTY_TIMELINE_START = -4026;
/** "Fit data" margins: a share of the dated range on each side (at least the minimum), plus a little more at the end. */
const FIT_MARGIN_SHARE = 0.04;
const FIT_MARGIN_MIN_YEARS = 20;
const FIT_EXTRA_END_SHARE = 0.02;
/** Focusing on someone shows their life with this much room around it, in years. */
const FOCUS_MIN_LIFE_YEARS = 20;
const FOCUS_MARGIN_SHARE = 1.1;
const FOCUS_MIN_MARGIN_YEARS = 45;
/** + and − buttons. */
const TIMELINE_ZOOM_STEP = 1.4;
/** Axis labels are spaced about this far apart (pixels), on a round number of years. */
const AXIS_LABEL_SPACING = 105;
// eslint-disable-next-line no-magic-numbers -- a list of round numbers names itself
const NICE_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
/** Axis and chart sizes (pixels). */
const TIMELINE_AXIS = Object.freeze({
  height: 34,
  tickTop: 22,
  labelY: 18,
  labelX: 4,
  todayLabelY: 11,
  minChartWidth: 200,
  fallbackWidth: 700,
  fallbackHeight: 400,
  /** The life band of a focused single date is at least this wide. */
  minLifeBand: 2,
});
/** Group headings in the timeline (pixels). */
const TIMELINE_HEADING = Object.freeze({ dotX: 14, dotRadius: 4, textX: 10, textXAfterDot: 24, textBaseline: 4 });
/** Connection lines and arrowheads (pixels). */
const TIMELINE_ARROW = Object.freeze({
  headLength: 5,
  headHalfWidth: 4,
  /** Bars whose centres are closer than this share a row. */
  sameRow: 1,
  /** Start and end of a curve this close together are joined with a straight line. */
  straight: 0.5,
});
/** Tooltip offset from the pointer, and margin from the window's edge (pixels). */
const TOOLTIP_OFFSET_X = 14;
const TOOLTIP_OFFSET_Y = 16;
const TOOLTIP_EDGE_MARGIN = 8;

function niceAxisStep(yearsPerLabel) {
  return NICE_STEPS.find(step => step >= yearsPerLabel) || NICE_STEPS[NICE_STEPS.length - 1];
}
const axisYearLabel = year => (year < 0 ? -year + ' BCE' : year === 0 ? '1 CE' : year + ' CE');

/** A short message in the timeline banner, cleared after a few seconds. */
let timelineMessageTimerId = null;
function showTimelineMessage(message) {
  UI.timelineMessage = message;
  drawTimeline();
  clearTimeout(timelineMessageTimerId);
  timelineMessageTimerId = setTimeout(() => {
    UI.timelineMessage = '';
    if (UI.view === 'timeline') drawTimeline();
  }, TIMELINE_MESSAGE_MS);
}

/** Centres the timeline on a person or event and shows who and what shared its years. A second call turns it off. */
function focusTimelineOn(id, kind) {
  kind = kind === 'event' ? 'event' : 'node';
  const item = (kind === 'event' ? index.events : index.nodes).get(id);
  if (!item) return;
  if (UI.timelineFocusId === id) {
    UI.timelineFocusId = null;
    drawTimeline();
    renderInspector();
    return;
  }
  if (item.s == null) {
    showTimelineMessage(
      item.name + ' has no start year, so there is nothing to centre the timeline on. Give them a date first.'
    );
    return;
  }
  const start = item.s,
    end = item.e != null && item.e > item.s ? item.e : item.s,
    life = Math.max(end - start, FOCUS_MIN_LIFE_YEARS),
    margin = Math.max(life * FOCUS_MARGIN_SHARE, FOCUS_MIN_MARGIN_YEARS);
  if (!UI.timelineFocusId) UI.timelineBannerMinimised = false;
  UI.timelineFocusId = id;
  UI.timelineFocusKind = kind;
  UI.tl = { t0: start - margin, t1: end + margin };
  UI.timelineScrollToFocus = true;
  drawTimeline();
  renderInspector();
}

/* Where a box's ends and middle are, for connection lines (a single date is a diamond around x1). */
const boxLeft = box => (box.hasSpan ? box.x1 : box.x1 - TIMELINE_GEOMETRY.diamondHalf);
const boxRight = box => (box.hasSpan ? box.x2 : box.x1 + TIMELINE_GEOMETRY.diamondHalf);
const boxMiddleY = box => box.y + TIMELINE_GEOMETRY.rowHeight / 2;
const boxHalfHeight = box => (box.hasSpan ? TIMELINE_GEOMETRY.barHeight / 2 : TIMELINE_GEOMETRY.diamondHalf);

/** An arrow from a parent's box to a child's: the line and its head. Null when a same-row child starts before the
    parent ends, as there is no room to draw it. */
function arrowPaths(parent, child) {
  const headLength = TIMELINE_ARROW.headLength,
    headHalf = TIMELINE_ARROW.headHalfWidth;
  if (Math.abs(boxMiddleY(parent) - boxMiddleY(child)) < TIMELINE_ARROW.sameRow) {
    const startX = boxRight(parent),
      endX = boxLeft(child),
      y = boxMiddleY(parent);
    if (endX < startX) return null;
    return {
      path: `M${startX} ${y} L${endX} ${y}`,
      head: `M${endX - headLength} ${y - headHalf} L${endX} ${y} L${endX - headLength} ${y + headHalf}`,
    };
  }
  const down = boxMiddleY(child) > boxMiddleY(parent),
    childStart = boxLeft(child) + (child.hasSpan ? 0 : TIMELINE_GEOMETRY.diamondHalf),
    startX = Math.min(Math.max(childStart, boxLeft(parent)), boxRight(parent)),
    startY = down ? boxMiddleY(parent) + boxHalfHeight(parent) : boxMiddleY(parent) - boxHalfHeight(parent),
    endX = child.x1,
    endY = down ? boxMiddleY(child) - boxHalfHeight(child) : boxMiddleY(child) + boxHalfHeight(child),
    midY = (startY + endY) / 2,
    direction = down ? 1 : -1;
  const path =
    Math.abs(startX - endX) < TIMELINE_ARROW.straight
      ? `M${startX} ${startY} L${endX} ${endY}`
      : `M${startX} ${startY} C${startX} ${midY} ${endX} ${midY} ${endX} ${endY}`;
  const headY = endY - headLength * direction;
  return { path, head: `M${endX - headHalf} ${headY} L${endX} ${endY} L${endX + headHalf} ${headY}` };
}

/** A spouse or other link: straight across within a row, straight down where the boxes share years, else a curve. */
function sideLinkPath(first, second) {
  const left = boxRight(first) < boxLeft(second) ? first : second,
    right = left === first ? second : first;
  if (Math.abs(boxMiddleY(first) - boxMiddleY(second)) < TIMELINE_ARROW.sameRow)
    return `M${boxRight(left)} ${boxMiddleY(left)} L${boxLeft(right)} ${boxMiddleY(right)}`;
  const overlapLeft = Math.max(boxLeft(first), boxLeft(second)),
    overlapRight = Math.min(boxRight(first), boxRight(second));
  if (overlapRight >= overlapLeft) {
    const upper = boxMiddleY(first) <= boxMiddleY(second) ? first : second,
      lower = upper === first ? second : first,
      x = (overlapLeft + overlapRight) / 2;
    return `M${x} ${boxMiddleY(upper) + boxHalfHeight(upper)} L${x} ${boxMiddleY(lower) - boxHalfHeight(lower)}`;
  }
  const midX = (boxRight(left) + boxLeft(right)) / 2;
  return `M${boxRight(left)} ${boxMiddleY(left)} C${midX} ${boxMiddleY(left)} ${midX} ${boxMiddleY(right)} ${boxLeft(right)} ${boxMiddleY(right)}`;
}

/** Inline style for a connection without a named line: parent lines in ink unless recoloured, spouses in red unless
    recoloured, and a dashed warning colour for a child dated before the parent. */
function connectionStyle(type, hasNamedLine, dateIssue) {
  if (dateIssue) return 'stroke:var(--warn);stroke-dasharray:4 3;stroke-width:2;opacity:1';
  if (hasNamedLine) return '';
  if (isDescentLink(type)) {
    const builtIn = state.lineStyles[type === EDGE_TYPE.DESCENDANT ? 'desc' : 'pc'];
    return builtIn && isHexColor(builtIn.color) ? '' : 'stroke:var(--ink);opacity:.7';
  }
  if (type === EDGE_TYPE.SPOUSE) {
    const builtIn = state.lineStyles.spouse;
    const color = builtIn && isHexColor(builtIn.color) ? builtIn.color : SPOUSE_LINE_COLOR;
    return `stroke:${color};stroke-dasharray:none;stroke-width:2`;
  }
  return '';
}

/** Arrowheads are always solid, and follow the line's warning or ink colour. */
const arrowHeadStyle = (lineStyle, dateIssue) =>
  'stroke-dasharray:none' +
  (dateIssue ? ';stroke:var(--warn);stroke-width:2;opacity:1' : lineStyle ? ';stroke:var(--ink);opacity:.7' : '');

/** "edge pc", "edge spouse ln-l3 dim" and so on. */
function connectionClasses(edge, hasNamedLine, dim) {
  const type = edge.type;
  const kind = isDescentLink(type)
    ? type === EDGE_TYPE.DESCENDANT
      ? 'desc'
      : 'pc'
    : type === EDGE_TYPE.SPOUSE
      ? 'spouse'
      : 'link';
  return 'edge ' + kind + (hasNamedLine ? ' ln-' + edge.line : '') + (dim ? ' dim' : '');
}

/** Connections drawn between bars: an arrow from parent to child, a red line between spouses, a faint dotted line for
    other links. By default only the selected person's connections (and the focused person's close ones) show.
    "All connections" shows every one. */
function timelineConnections(placed, width, focusPlacement) {
  const margin = TIMELINE_GEOMETRY.offscreenMargin;
  const boxOf = new Map();
  placed.forEach(box => {
    if (box.kind === 'node') boxOf.set(box.item.id, box);
  });
  const selected = UI.selectedKind === 'node' && UI.selectedId && boxOf.has(UI.selectedId) ? UI.selectedId : null,
    focused = focusPlacement && UI.timelineFocusKind === 'node' ? UI.timelineFocusId : null;
  const focusedGroup = UI.focusedGroupId ? index.groupMembers.get(UI.focusedGroupId) || new Set() : null;
  const isShown = (edge, from, to) => {
    if (UI.timelineAllConnections) return true;
    const touchesSelected = selected && (edge.a === selected || edge.b === selected);
    const nearFocus = focused && !from.dim && !to.dim && (from.isFocus || to.isFocus || from.near || to.near);
    return touchesSelected || nearFocus;
  };
  const offScreen = (from, to) =>
    Math.max(boxRight(from), boxRight(to)) < -margin || Math.min(boxLeft(from), boxLeft(to)) > width + margin;
  const lines = [];
  state.edges.forEach(edge => {
    const from = boxOf.get(edge.a),
      to = boxOf.get(edge.b);
    if (!from || !to || from === to || !isShown(edge, from, to) || offScreen(from, to)) return;
    const type = edge.type,
      isArrow = isDescentLink(type),
      arrow = isArrow ? arrowPaths(from, to) : null;
    if (isArrow && !arrow) return;
    const hasNamedLine = !!(edge.line && lineById(edge.line)),
      outsideGroup = !!focusedGroup && (!focusedGroup.has(from.item.id) || !focusedGroup.has(to.item.id)),
      classes = connectionClasses(edge, hasNamedLine, from.dim || to.dim || outsideGroup);
    const dateIssue = !!(index.dateIssueEdges && index.dateIssueEdges.has(edge.id));
    const style = connectionStyle(type, hasNamedLine, dateIssue);
    lines.push(
      html`<path class="${classes}"${style && html` style="${style}"`} d="${isArrow ? arrow.path : sideLinkPath(from, to)}"/>`
    );
    if (isArrow && arrow.head)
      lines.push(html`<path class="${classes}" style="${arrowHeadStyle(style, dateIssue)}" d="${arrow.head}"/>`);
  });
  return lines.length ? html`<g class="tl-ar">${lines}</g>` : '';
}

/** Rows of boxes for the timeline: around the focused item, or section by section. */
function placeTimelineRows(sections, entries, xOf, viewHeight, width) {
  const rowHeight = TIMELINE_GEOMETRY.rowHeight;
  if (UI.timelineFocusId) {
    const focus = focusTimelineLayout(
      entries.map(entry => timelineBox(entry, xOf)),
      width
    );
    if (focus) {
      const reach = Math.max(-focus.lowestRow, focus.highestRow, Math.ceil(viewHeight / 2 / rowHeight) + 1);
      focus.reach = reach;
      focus.boxes.forEach(box => {
        box.y = (reach + box.row) * rowHeight;
      });
      return { placed: focus.boxes, rowCount: 2 * reach + 1, headings: [], focus };
    }
  }
  const placed = [],
    headings = [];
  let row = 0;
  const withHeadings = UI.timelineGroupBy !== 'none' && UI.timelineGroupBy !== 'lineage';
  sections.forEach(section => {
    if (withHeadings) {
      headings.push({ section, y: row * rowHeight });
      row++;
      if (UI.collapsedTimelineGroups[section.key]) return;
    }
    const boxes = section.items.map(entry => timelineBox(entry, xOf));
    let rows;
    if (UI.timelineGroupBy === 'lineage') {
      /* Lineage order: one row each, in tree order. */
      rows = boxes.length;
      boxes.forEach((box, i) => {
        box.row = i;
      });
    } else {
      boxes.sort((a, b) => a.left - b.left || a.item.s - b.item.s);
      rows = packRows(boxes);
    }
    boxes.forEach(box => {
      box.y = (row + box.row) * rowHeight;
      placed.push(box);
    });
    row += rows;
  });
  return { placed, rowCount: Math.max(row, 1), headings, focus: null };
}

function drawTimeline() {
  const wrap = $('#gwrap');
  const width = Math.max(TIMELINE_AXIS.minChartWidth, wrap.clientWidth || TIMELINE_AXIS.fallbackWidth);
  if (UI.timelineFocusId && !(UI.timelineFocusKind === 'event' ? index.events : index.nodes).has(UI.timelineFocusId))
    UI.timelineFocusId = null;
  const { groups, total, items } = buildTimelineGroups();
  const t0 = UI.tl.t0,
    t1 = UI.tl.t1,
    span = t1 - t0;
  const xOf = year => ((year - t0) / span) * width;
  const body = $('#gbody'),
    viewHeight = body.clientHeight || TIMELINE_AXIS.fallbackHeight;
  const { placed, rowCount, headings, focus } = placeTimelineRows(groups, items, xOf, viewHeight, width);
  const chartHeight = rowCount * TIMELINE_GEOMETRY.rowHeight;
  const scale = axisAndGridHtml(t0, t1, xOf, width, chartHeight);
  const chart = $('#gchart');
  chart.setAttribute('viewBox', '0 0 ' + width + ' ' + chartHeight);
  chart.setAttribute('height', chartHeight);
  const bars = barsHtml(placed, xOf, width);
  chart.innerHTML = html`<defs>${bars.gradients}</defs>${bandsHtml(focus, headings, xOf, width, chartHeight)}${scale.grid}${scale.marks}${timelineConnections(placed, width, focus)}${bars.shapes}`;
  const linksButton = $('#btnLinks');
  if (linksButton) {
    linksButton.classList.toggle('on', UI.timelineAllConnections);
    linksButton.setAttribute('aria-pressed', UI.timelineAllConnections);
  }
  const axis = $('#gaxis');
  axis.setAttribute('viewBox', '0 0 ' + width + ' ' + TIMELINE_AXIS.height);
  axis.innerHTML = scale.axis;
  $('#ghead').style.paddingRight = Math.max(0, body.offsetWidth - body.clientWidth) + 'px';
  if (focus && UI.timelineScrollToFocus) {
    UI.timelineScrollToFocus = false;
    const rowHeight = TIMELINE_GEOMETRY.rowHeight;
    body.scrollTop = Math.max(0, focus.reach * rowHeight + rowHeight / 2 - viewHeight / 2);
  }
  drawTimelineBanner(focus);
  drawTimelineEmptyState(total);
  const datedPeople = state.nodes.filter(n => n.s != null).length;
  const datedEvents = state.events.filter(e => e.s != null).length;
  $('#gcount').textContent = `${datedPeople} of ${state.nodes.length} people and ${datedEvents} events have dates`;
}

/** Grid lines and axis labels on round years, the 1 BCE / 1 CE line and the Today line. */
function axisAndGridHtml(t0, t1, xOf, width, chartHeight) {
  const step = niceAxisStep((t1 - t0) / (width / AXIS_LABEL_SPACING));
  const grid = [],
    axis = [],
    marks = [];
  const top = TIMELINE_AXIS.tickTop,
    bottom = TIMELINE_AXIS.height;
  for (let year = Math.ceil(t0 / step) * step; year <= t1; year += step) {
    const x = xOf(year).toFixed(1);
    grid.push(html`<line class="g-grid" x1="${x}" x2="${x}" y1="0" y2="${chartHeight}"/>`);
    axis.push(
      html`<line class="g-grid" x1="${x}" x2="${x}" y1="${top}" y2="${bottom}"/><text class="g-ax" x="${+x + TIMELINE_AXIS.labelX}" y="${TIMELINE_AXIS.labelY}">${axisYearLabel(year)}</text>`
    );
  }
  if (t0 < 0 && t1 > 0) {
    const x = xOf(0);
    marks.push(html`<line class="g-era" x1="${x}" x2="${x}" y1="0" y2="${chartHeight}"/>`);
    axis.push(html`<line class="g-era" x1="${x}" x2="${x}" y1="0" y2="${bottom}"/>`);
  }
  if (TODAY > t0 && TODAY < t1) {
    const x = xOf(TODAY);
    marks.push(
      html`<line class="g-today" x1="${x}" x2="${x}" y1="0" y2="${chartHeight}"/><text class="g-tl" x="${x + TIMELINE_AXIS.labelX}" y="${TIMELINE_AXIS.todayLabelY}">Today</text>`
    );
  }
  return { grid: html`${grid}`, axis: html`${axis}`, marks: html`${marks}` };
}

/** The focused item's lifetime band and middle row, and the section headings. */
function bandsHtml(focus, headings, xOf, width, chartHeight) {
  const rowHeight = TIMELINE_GEOMETRY.rowHeight;
  const out = [];
  if (focus) {
    const lifeStart = xOf(focus.focusStart),
      lifeEnd = Math.max(xOf(focus.focusEnd), lifeStart + TIMELINE_AXIS.minLifeBand);
    out.push(
      html`<rect class="g-life" x="${lifeStart}" y="0" width="${lifeEnd - lifeStart}" height="${chartHeight}"/><rect class="g-mid" x="0" y="${focus.reach * rowHeight}" width="${width}" height="${rowHeight}"/>`
    );
  }
  headings.forEach(({ section, y }) => {
    const middle = y + rowHeight / 2;
    const textX = section.color ? TIMELINE_HEADING.textXAfterDot : TIMELINE_HEADING.textX;
    const arrow = UI.collapsedTimelineGroups[section.key] ? '▸ ' : '▾ ';
    out.push(
      html`<g data-gkey="${section.key}" class="g-hd"><rect class="g-band" x="0" y="${y}" width="${width}" height="${rowHeight}"/>${
        section.color &&
        html`<circle cx="${TIMELINE_HEADING.dotX}" cy="${middle}" r="${TIMELINE_HEADING.dotRadius}" style="fill:${section.color}"/>`
      }<text class="g-gt" x="${textX}" y="${middle + TIMELINE_HEADING.textBaseline}">${arrow}${section.name}  <tspan class="g-ct">${section.items.length}</tspan></text></g>`
    );
  });
  return html`${out}`;
}

/** Bars, diamonds and names, plus the fading gradients for estimated dates. */
function barsHtml(placed, xOf, width) {
  const margin = TIMELINE_GEOMETRY.offscreenMargin;
  const focusedGroup = UI.focusedGroupId ? index.groupMembers.get(UI.focusedGroupId) || new Set() : null;
  const gradients = [],
    shapes = [];
  placed.forEach(box => {
    if (box.right < -margin || box.left > width + margin) return;
    const item = box.item;
    const classes =
      (box.dim || (focusedGroup && !focusedGroup.has(item.id)) ? ' dim' : '') +
      (UI.selectedId === item.id ? ' sel' : '') +
      (box.isFocus ? ' foc' : '') +
      (box.kind === 'node' && index.dateIssuePeople.has(item.id) ? ' warn' : '');
    shapes.push(box.hasSpan ? barHtml(box, classes, gradients) : pointHtml(box, classes));
  });
  return { gradients: html`${gradients}`, shapes: html`${shapes}` };
}

/** A single date: a diamond (ringed when estimated) with the name after it. */
function pointHtml(box, classes) {
  const geometry = TIMELINE_GEOMETRY,
    half = geometry.diamondHalf,
    item = box.item,
    x = box.x1,
    middleY = box.y + geometry.rowHeight / 2,
    estimated = item.sEst;
  const points = `${x},${middleY - half} ${x + half},${middleY} ${x},${middleY + half} ${x - half},${middleY}`;
  const pointClass = 'pt' + (estimated ? ' est' : '') + (box.kind === 'event' ? ' ev' : '');
  return html`<g class="it${classes}" style="--c:${itemColor(item)}" data-k="${box.kind}" data-id="${item.id}">${estimated && html`<circle class="halo" cx="${x}" cy="${middleY}" r="${geometry.haloRadius}"/>`}<polygon class="${pointClass}" points="${points}"/><text class="g-nm out" x="${x + geometry.pointLabelX}" y="${middleY + geometry.textBaseline}">${box.label}</text></g>`;
}

/** A start and end: a bar with its name inside or after it. Estimated ends fade, through a gradient added to
    gradients. */
function barHtml(box, classes, gradients) {
  const geometry = TIMELINE_GEOMETRY,
    item = box.item,
    color = itemColor(item),
    x = box.x1,
    barWidth = box.w,
    middleY = box.y + geometry.rowHeight / 2;
  let fill = '';
  if (item.sEst || item.eEst) {
    const fadeShare = Math.min(geometry.fadeShare, geometry.fadeMax / barWidth),
      gradientId = 'gr' + gradients.length;
    const stops = [
      item.sEst
        ? html`<stop class="gs" offset="0" stop-opacity="0"/><stop class="gs" offset="${fadeShare}" stop-opacity="1"/>`
        : html`<stop class="gs" offset="0" stop-opacity="1"/>`,
      item.eEst
        ? html`<stop class="gs" offset="${1 - fadeShare}" stop-opacity="1"/><stop class="gs" offset="1" stop-opacity="0"/>`
        : html`<stop class="gs" offset="1" stop-opacity="1"/>`,
    ];
    gradients.push(
      html`<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x + barWidth}" y1="0" y2="0" style="--c:${color}">${stops}</linearGradient>`
    );
    /* An inline style, because the stylesheet's solid .bar fill would override a fill attribute. */
    fill = 'fill:url(#' + gradientId + ')';
  }
  const textX = box.labelInside
    ? Math.min(
        Math.max(x + box.fadeStart, 0) + geometry.labelInset,
        x + barWidth - box.fadeEnd - box.labelWidth - geometry.labelInset
      )
    : x + barWidth + geometry.labelAfterBar;
  const barClass = 'bar' + (item.sEst || item.eEst ? '' : ' exact') + (box.kind === 'event' ? ' ev' : '');
  const barY = box.y + (geometry.rowHeight - geometry.barHeight) / 2;
  return html`<g class="it${classes}" style="--c:${color}" data-k="${box.kind}" data-id="${item.id}"><rect class="${barClass}" style="${fill}" x="${x}" y="${barY}" width="${barWidth}" height="${geometry.barHeight}" rx="${geometry.barRadius}"/><text class="g-nm ${box.labelInside ? 'in' : 'out'}"${box.labelInside && html` style="fill:${textColorOn(color)}"`} x="${textX}" y="${middleY + geometry.textBaseline}">${box.label}</text></g>`;
}

/** The banner over the timeline: a message, the focused item, or the group shown on its own. */
function drawTimelineBanner(focus) {
  const banner = $('#tlBanner'),
    focused =
      UI.timelineFocusId && (UI.timelineFocusKind === 'event' ? index.events : index.nodes).get(UI.timelineFocusId);
  banner.removeAttribute('data-act');
  banner.removeAttribute('title');
  banner.classList.remove('min');
  if (UI.timelineMessage) {
    banner.hidden = false;
    banner.innerHTML = esc(UI.timelineMessage);
  } else if (focused && focus) {
    banner.hidden = false;
    banner.dataset.act = 'tl-bn';
    banner.title = UI.timelineBannerMinimised ? 'Click to expand' : 'Click to shrink to one line';
    banner.classList.toggle('min', UI.timelineBannerMinimised);
    banner.innerHTML = UI.timelineBannerMinimised
      ? html`<button class="bn-tg" data-act="tl-bn" aria-expanded="false" aria-label="Show the full message: timeline centred on ${focused.name}">Centred on <b>${focused.name}</b><span class="chev" aria-hidden="true">▾</span></button>`
      : html`<button class="bn-tg" data-act="tl-bn" aria-expanded="true" aria-label="Shrink this message to one line"><span class="chev" aria-hidden="true">▴</span></button>Centred on <b>${focused.name}</b> <span class="sub">${dateSpanText(focused)}</span><span class="sub">Faded: no shared years and not closely related</span><button class="btn sm" data-act="tl-unfocus">Show everyone</button>`;
  } else if (UI.focusedGroupId && index.groupsById.has(UI.focusedGroupId)) {
    const group = index.groupsById.get(UI.focusedGroupId);
    const count = (index.groupMembers.get(group.id) || new Set()).size;
    banner.hidden = false;
    banner.innerHTML = html`Highlighting <b>${group.name}</b> <span class="sub">${count} people. Everyone else is faded.</span><button class="btn sm" data-act="fam-focus" data-id="${group.id}">Show everyone</button>`;
  } else banner.hidden = true;
}

function drawTimelineEmptyState(total) {
  const old = $('#gempty');
  if (old) old.remove();
  if (total) return;
  const empty = document.createElement('div');
  empty.id = 'gempty';
  empty.className = 'empty';
  empty.innerHTML =
    '<b>Nothing to chart yet</b>Give a person or an event a start year and it appears here. Items without a date stay off the timeline.';
  $('#gwrap').appendChild(empty);
  empty.style.position = 'absolute';
  empty.style.inset = '0';
}

/* ---------- Moving along the timeline ---------- */

/** First and last dated year of anything, or a default range when nothing has a date. */
function datedYearRange() {
  const years = [];
  state.nodes.concat(state.events).forEach(item => {
    if (item.s == null) return;
    years.push(item.s);
    if (item.e != null) years.push(item.e);
  });
  return years.length ? [Math.min(...years), Math.max(...years)] : [EMPTY_TIMELINE_START, TODAY];
}
function fitTimelineToData() {
  const [first, last] = datedYearRange();
  const margin = Math.max(FIT_MARGIN_MIN_YEARS, (last - first) * FIT_MARGIN_SHARE);
  UI.tl = { t0: first - margin, t1: last + margin + (last - first) * FIT_EXTRA_END_SHARE };
}
function showAllTime() {
  UI.tl = { t0: ALL_TIME_START, t1: TODAY + ALL_TIME_YEARS_AFTER_TODAY };
}
const keepInLimits = (start, span) => clamp(start, TIMELINE_LIMITS.earliest, TIMELINE_LIMITS.latest - span);
/** Zooms by factor around a point (pixels from the chart's left edge; the middle when none is given). */
function zoomTimeline(factor, centerPx) {
  const width = $('#gwrap').clientWidth || TIMELINE_AXIS.fallbackWidth,
    view = UI.tl,
    span = view.t1 - view.t0;
  const center = centerPx == null ? width / 2 : centerPx;
  const pivot = view.t0 + (center / width) * span;
  const newSpan = clamp(span / factor, TIMELINE_LIMITS.minSpan, TIMELINE_LIMITS.maxSpan);
  const start = keepInLimits(pivot - (center / width) * newSpan, newSpan);
  UI.tl = { t0: start, t1: start + newSpan };
  drawTimeline();
}
function panTimeline(years) {
  const view = UI.tl,
    span = view.t1 - view.t0;
  const start = keepInLimits(view.t0 + years, span);
  UI.tl = { t0: start, t1: start + span };
  drawTimeline();
}

(function wireTimelinePointer() {
  const wrap = $('#gwrap');
  const pointers = new Map();
  let press = null,
    pinch = null;
  const chartWidth = () => wrap.clientWidth || TIMELINE_AXIS.fallbackWidth;
  wrap.addEventListener('pointerdown', event => {
    pointers.set(event.pointerId, { x: event.clientX });
    try {
      wrap.setPointerCapture(event.pointerId);
    } catch (e) {
      /* capture is a nicety */
    }
    if (pointers.size === 1) press = { x: event.clientX, startYear: UI.tl.t0, moved: false, target: event.target };
    else if (pointers.size === 2) {
      const [first, second] = Array.from(pointers.values());
      pinch = { distance: Math.abs(first.x - second.x) || 1 };
      if (press) press.moved = true;
    }
  });
  wrap.addEventListener('pointermove', event => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX });
    if (pointers.size === 2 && pinch) {
      const [first, second] = Array.from(pointers.values());
      const distance = Math.abs(first.x - second.x) || 1;
      const rect = wrap.getBoundingClientRect();
      zoomTimeline(distance / pinch.distance, (first.x + second.x) / 2 - rect.left);
      pinch.distance = distance;
      return;
    }
    if (press) {
      const dx = event.clientX - press.x;
      if (!press.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        press.moved = true;
        wrap.classList.add('drag');
      }
      if (press.moved) {
        const span = UI.tl.t1 - UI.tl.t0;
        const start = keepInLimits(press.startYear - (dx / chartWidth()) * span, span);
        UI.tl = { t0: start, t1: start + span };
        drawTimeline();
      }
      return;
    }
    showTooltipFor(event);
  });
  const release = event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    wrap.classList.remove('drag');
    if (pointers.size < 2) pinch = null;
    if (press && !press.moved && pointers.size === 0) {
      const heading = press.target.closest && press.target.closest('[data-gkey]');
      if (heading) {
        UI.collapsedTimelineGroups[heading.dataset.gkey] = !UI.collapsedTimelineGroups[heading.dataset.gkey];
        drawTimeline();
      } else {
        const item = press.target.closest && press.target.closest('[data-id]');
        if (item) selectItem(item.dataset.k, item.dataset.id);
      }
    }
    if (pointers.size === 0) press = null;
  };
  wrap.addEventListener('pointerup', release);
  wrap.addEventListener('pointercancel', release);
  wrap.addEventListener('pointerleave', () => {
    $('#tip').hidden = true;
  });
  let gestureScale = 1;
  wrap.addEventListener('gesturestart', event => {
    event.preventDefault();
    gestureScale = 1;
  });
  wrap.addEventListener('gesturechange', event => {
    event.preventDefault();
    const rect = wrap.getBoundingClientRect();
    const factor = event.scale / gestureScale;
    gestureScale = event.scale;
    if (isFinite(factor) && factor > 0) zoomTimeline(factor, event.clientX - rect.left);
  });
  wrap.addEventListener('gestureend', event => {
    event.preventDefault();
  });
  wrap.addEventListener(
    'wheel',
    event => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const rect = wrap.getBoundingClientRect();
        zoomTimeline(wheelZoomFactor(event.deltaY), event.clientX - rect.left);
      } else if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        event.preventDefault();
        panTimeline(((event.deltaX || event.deltaY) / chartWidth()) * (UI.tl.t1 - UI.tl.t0));
      }
    },
    { passive: false }
  );
})();

/** The hover card for a bar: name, dates, length and lane. */
function showTooltipFor(event) {
  const target = event.target.closest && event.target.closest('[data-id]');
  const tip = $('#tip');
  if (!target || !target.dataset.k) {
    tip.hidden = true;
    return;
  }
  const item = (target.dataset.k === 'event' ? index.events : index.nodes).get(target.dataset.id);
  if (!item) {
    tip.hidden = true;
    return;
  }
  const length = durationText(item);
  tip.innerHTML = html`<b>${item.name}</b><small>${dateSpanText(item)}${length && ' · ' + length}</small>${
    item.lane && html`<small>${item.lane}</small>`
  }`;
  tip.hidden = false;
  const tipWidth = tip.offsetWidth;
  tip.style.left =
    Math.min(window.innerWidth - tipWidth - TOOLTIP_EDGE_MARGIN, event.clientX + TOOLTIP_OFFSET_X) + 'px';
  tip.style.top = event.clientY + TOOLTIP_OFFSET_Y + 'px';
}

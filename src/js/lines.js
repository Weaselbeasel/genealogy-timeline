/* Lines: how connections are drawn. Every connection can carry a named line (state.lineTypes). Without one it takes the
   built-in look for its kind of connection, which can be recoloured too (state.lineStyles). */

/** The built-in looks. key is the CSS class on drawn edges and the key in state.lineStyles. */
const BUILTIN_LINES = Object.freeze([
  { key: 'pc', label: 'Parent to child', cssColor: 'var(--edge)', pickerColor: '#9fb2bc', dash: 'none', width: 1.5 },
  { key: 'spouse', label: 'Spouse', cssColor: 'var(--spouse)', pickerColor: '#c0507f', dash: '5 4', width: 1.5 },
  {
    key: 'desc',
    label: 'Descendant (generations skipped)',
    cssColor: 'var(--edge)',
    pickerColor: '#9fb2bc',
    dash: '13 5',
    width: 1.5,
  },
  { key: 'link', label: 'Other link', cssColor: 'var(--link)', pickerColor: '#7a8b96', dash: '2 4', width: 1.5 },
  {
    key: 'anc',
    label: 'Parent of a married-in person',
    cssColor: 'var(--faint)',
    pickerColor: '#9aa8b0',
    dash: '9 3 2 3',
    width: 1.5,
  },
]);
/** The built-in line key used for each kind of connection. */
const BUILTIN_LINE_FOR = {
  [EDGE_TYPE.CHILD]: 'pc',
  [EDGE_TYPE.LEGAL]: 'pc',
  [EDGE_TYPE.SPOUSE]: 'spouse',
  [EDGE_TYPE.DESCENDANT]: 'desc',
  [EDGE_TYPE.LINK]: 'link',
};
/** SVG stroke-dasharray for each line style. */
const DASH_PATTERNS = Object.freeze({
  solid: 'none',
  dashed: '8 5',
  dotted: '1.5 5',
  dashdot: '9 3 2 3',
  long: '14 6',
});
const DASH_OPTIONS = Object.freeze([
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'dashdot', label: 'Dash-dot' },
  { value: 'long', label: 'Long dash' },
]);
/** Option value in a line menu that makes a new line. */
const NEW_LINE_OPTION = '__new';

const lineById = id => state.lineTypes.find(line => line.id === id);

function newLine() {
  const line = {
    id: uid('l'),
    name: 'New line',
    color: LINE_PALETTE[state.lineTypes.length % LINE_PALETTE.length],
    dash: 'solid',
    w: DEFAULT_LINE_WIDTH,
  };
  state.lineTypes.push(line);
  return line;
}

/** Writes the line colours and styles into a stylesheet, so every drawn edge picks them up. */
function applyLineStyles() {
  let css = '';
  BUILTIN_LINES.forEach(builtIn => {
    const custom = state.lineStyles[builtIn.key];
    if (!custom) return;
    if (isHexColor(custom.color)) css += `.edge.${builtIn.key}{stroke:${custom.color}}`;
    if (custom.dash && DASH_PATTERNS[custom.dash])
      css += `.edge.${builtIn.key}{stroke-dasharray:${DASH_PATTERNS[custom.dash]}}`;
  });
  state.lineTypes.forEach(line => {
    css +=
      `.edge.ln-${line.id}{stroke:${line.color};stroke-dasharray:${DASH_PATTERNS[line.dash] || 'none'}}` +
      `.edge.ln-${line.id}:not(.hl){stroke-width:${line.w}}`;
  });
  let sheet = document.getElementById('lineStyleCss');
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = 'lineStyleCss';
    document.head.appendChild(sheet);
  }
  sheet.textContent = css;
}

/** How many connections use each line: 'L' + id for named lines, and each built-in key. */
function lineUsageCounts() {
  const counts = {};
  const add = key => {
    counts[key] = (counts[key] || 0) + 1;
  };
  state.edges.forEach(edge => {
    if (!(index.nodes.has(edge.a) && index.nodes.has(edge.b))) return;
    if (edge.line) add('L' + edge.line);
    if (BUILTIN_LINE_FOR[edge.type]) add(BUILTIN_LINE_FOR[edge.type]);
  });
  index.placementOf.forEach(placement => {
    if (placement === TREE_PLACEMENT.REVERSE) add('anc');
  });
  return counts;
}

/** A short sample of a line, for the legend. */
const lineSample = (color, dashArray, width) =>
  html`<svg viewBox="0 0 34 8" aria-hidden="true"><line x1="1" y1="4" x2="33" y2="4" style="stroke:${color};stroke-width:${width};stroke-dasharray:${dashArray};stroke-linecap:round"/></svg>`;
const dashOptions = selected =>
  DASH_OPTIONS.map(
    option =>
      html`<option value="${option.value}" ${selected === option.value ? ' selected' : ''}>${option.label}</option>`
  );

/** The Lines list in the left panel. A built-in line shows once something uses it (parent to child always shows). */
function renderLegend() {
  if (!index || !index.placementOf) return;
  const used = lineUsageCounts();
  const rows = [];
  BUILTIN_LINES.forEach(builtIn => {
    if (builtIn.key !== 'pc' && !used[builtIn.key] && UI.editingLineId !== builtIn.key) return;
    const custom = state.lineStyles[builtIn.key] || {};
    const color = isHexColor(custom.color) ? custom.color : builtIn.cssColor;
    const dash = custom.dash && DASH_PATTERNS[custom.dash] ? DASH_PATTERNS[custom.dash] : builtIn.dash;
    rows.push(
      html`<span class="lg">${lineSample(color, dash, builtIn.width)}<span class="nm">${builtIn.label}</span><button class="icon" data-act="edit-line" data-id="${builtIn.key}" aria-label="Edit ${builtIn.label} line" title="Change colour and style">&#9998;</button></span>`
    );
    if (UI.editingLineId === builtIn.key)
      rows.push(
        html`<div class="lgedit"><input type="color" data-lcol="${builtIn.key}" value="${isHexColor(custom.color) ? custom.color : builtIn.pickerColor}" aria-label="Line colour"/><select data-ldash="${builtIn.key}" aria-label="Line style"><option value="">Default style</option>${dashOptions(custom.dash)}</select><button class="btn sm ghost" data-act="reset-line" data-id="${builtIn.key}">Reset</button></div>`
      );
  });
  state.lineTypes.forEach(line => {
    const uses = used['L' + line.id] || 0;
    rows.push(
      html`<span class="lg">${lineSample(line.color, DASH_PATTERNS[line.dash] || 'none', line.w)}<span class="nm">${line.name}</span><span class="ct line-count">${uses}</span><button class="icon" data-act="edit-line" data-id="${line.id}" aria-label="Edit ${line.name}" title="Rename, recolour or delete">&#9998;</button></span>`
    );
    if (UI.editingLineId !== line.id) return;
    const widthOptions = LINE_WIDTHS.map(
      option =>
        html`<option value="${option.width}" ${line.w === option.width ? ' selected' : ''}>${option.label}</option>`
    );
    const deleteOrNote = uses
      ? html`<span class="note u-full-row u-flush">Used on ${uses} ${plural(uses, 'connection', 'connections')}. Change those first to delete this line.</span>`
      : html`<button class="btn sm danger" data-act="line-del" data-id="${line.id}">Delete line</button>`;
    rows.push(
      html`<div class="lgedit u-wrap"><input type="text" data-lname="${line.id}" value="${line.name}" aria-label="Line name" class="u-full-row u-shrink-ok"/><input type="color" data-lcol="${line.id}" value="${line.color}" aria-label="Line colour"/><select data-ldash="${line.id}" aria-label="Line style">${dashOptions(line.dash)}</select><select data-lw="${line.id}" aria-label="Line thickness">${widthOptions}</select>${deleteOrNote}<button class="btn sm u-push-right" data-act="edit-line" data-id="${line.id}">Done</button></div>`
    );
  });
  $('#legend').innerHTML = html`${rows}`;
}

/** Options for the line menu beside each connection. */
const lineOptions = selectedLineId =>
  html`<option value="">Auto line</option>${state.lineTypes.map(
    line => html`<option value="${line.id}" ${line.id === selectedLineId ? ' selected' : ''}>${line.name}</option>`
  )}<option value="${NEW_LINE_OPTION}">New line&hellip;</option>`;

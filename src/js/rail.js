/* ---------- Rail ---------- */
const TAGPAL = ['#2a9d8f', '#c8553d', '#4a7fd0', '#b98a12', '#8c5bc2', '#5b9a3c', '#c2407f', '#d9622b'];
function catColor(c) {
  let h = 0;
  for (const ch of c || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TAGPAL[h % TAGPAL.length];
}
const BUILTIN = [
  ['pc', 'Parent to child', 'var(--edge)', '#9fb2bc', 'none', 1.5],
  ['spouse', 'Spouse', 'var(--spouse)', '#c0507f', '5 4', 1.5],
  ['desc', 'Descendant (generations skipped)', 'var(--edge)', '#9fb2bc', '13 5', 1.5],
  ['link', 'Other link', 'var(--link)', '#7a8b96', '2 4', 1.5],
  ['anc', 'Parent of a married-in person', 'var(--faint)', '#9aa8b0', '9 3 2 3', 1.5],
];
const DASHES = { solid: 'none', dashed: '8 5', dotted: '1.5 5', dashdot: '9 3 2 3', long: '14 6' };
const LINECOL = ['#2f9e44', '#2f8fd8', '#c0507f', '#d08a1e', '#7b5fc4', '#1f9d99', '#c4533a', '#6b8e23'];
const hexOk = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const lineById = id => S.lineTypes.find(l => l.id === id);
/* Every connection can carry a named line. Without one it takes the default look for its kind of connection. */
function applyLineStyles() {
  let css = '';
  BUILTIN.forEach(l => {
    const o = S.lineStyles[l[0]];
    if (!o) return;
    const col = hexOk(o.color) ? '.edge.' + l[0] + '{stroke:' + o.color + '}' : '';
    const da = o.dash && DASHES[o.dash] ? '.edge.' + l[0] + '{stroke-dasharray:' + DASHES[o.dash] + '}' : '';
    css += col + da;
  });
  S.lineTypes.forEach(l => {
    css +=
      '.edge.ln-' +
      l.id +
      '{stroke:' +
      l.color +
      ';stroke-dasharray:' +
      (DASHES[l.dash] || 'none') +
      '}.edge.ln-' +
      l.id +
      ':not(.hl){stroke-width:' +
      l.w +
      '}';
  });
  let st = document.getElementById('lineStyleCss');
  if (!st) {
    st = document.createElement('style');
    st.id = 'lineStyleCss';
    document.head.appendChild(st);
  }
  st.textContent = css;
}
function lineUse() {
  const u = {};
  S.edges.forEach(e => {
    if (!(M.nodes.has(e.a) && M.nodes.has(e.b))) return;
    if (e.line) u['L' + e.line] = (u['L' + e.line] || 0) + 1;
    const k =
      e.type === 'child' || e.type === 'legal'
        ? 'pc'
        : e.type === 'spouse'
          ? 'spouse'
          : e.type === 'descendant'
            ? 'desc'
            : e.type === 'link'
              ? 'link'
              : null;
    if (k) u[k] = (u[k] || 0) + 1;
  });
  M.treeType.forEach(t => {
    if (t === 'reverse') u.anc = (u.anc || 0) + 1;
  });
  return u;
}
const lineSvg = (col, da, w) =>
  '<svg viewBox="0 0 34 8" aria-hidden="true"><line x1="1" y1="4" x2="33" y2="4" style="stroke:' +
  col +
  ';stroke-width:' +
  w +
  ';stroke-dasharray:' +
  da +
  ';stroke-linecap:round"/></svg>';
const DASHOPTS = [
  ['solid', 'Solid'],
  ['dashed', 'Dashed'],
  ['dotted', 'Dotted'],
  ['dashdot', 'Dash-dot'],
  ['long', 'Long dash'],
];
function renderLegend() {
  if (!M || !M.treeType) return;
  const u = lineUse();
  let h = '';
  BUILTIN.forEach(l => {
    if (l[0] !== 'pc' && !u[l[0]] && UI.editLine !== l[0]) return;
    const o = S.lineStyles[l[0]] || {};
    const col = hexOk(o.color) ? o.color : l[2];
    const da = o.dash && DASHES[o.dash] ? DASHES[o.dash] : l[4];
    h +=
      '<span class="lg">' +
      lineSvg(col, da, l[5]) +
      '<span class="nm">' +
      l[1] +
      '</span><button class="icon" data-act="edit-line" data-id="' +
      l[0] +
      '" aria-label="Edit ' +
      l[1] +
      ' line" title="Change colour and style">&#9998;</button></span>';
    if (UI.editLine === l[0])
      h +=
        '<div class="lgedit"><input type="color" data-lcol="' +
        l[0] +
        '" value="' +
        (hexOk(o.color) ? o.color : l[3]) +
        '" aria-label="Line colour"><select data-ldash="' +
        l[0] +
        '" aria-label="Line style"><option value="">Default style</option>' +
        DASHOPTS.map(
          d => '<option value="' + d[0] + '"' + (o.dash === d[0] ? ' selected' : '') + '>' + d[1] + '</option>'
        ).join('') +
        '</select><button class="btn sm ghost" data-act="reset-line" data-id="' +
        l[0] +
        '">Reset</button></div>';
  });
  S.lineTypes.forEach(l => {
    const n = u['L' + l.id] || 0;
    h +=
      '<span class="lg">' +
      lineSvg(l.color, DASHES[l.dash] || 'none', l.w) +
      '<span class="nm">' +
      esc(l.name) +
      '</span><span class="ct" style="font-size:11px;color:var(--faint)">' +
      n +
      '</span><button class="icon" data-act="edit-line" data-id="' +
      l.id +
      '" aria-label="Edit ' +
      esc(l.name) +
      '" title="Rename, recolour or delete">&#9998;</button></span>';
    if (UI.editLine === l.id)
      h +=
        '<div class="lgedit" style="flex-wrap:wrap"><input type="text" data-lname="' +
        l.id +
        '" value="' +
        esc(l.name) +
        '" aria-label="Line name" style="flex:1 1 100%;min-width:0"><input type="color" data-lcol="' +
        l.id +
        '" value="' +
        l.color +
        '" aria-label="Line colour"><select data-ldash="' +
        l.id +
        '" aria-label="Line style">' +
        DASHOPTS.map(
          d => '<option value="' + d[0] + '"' + (l.dash === d[0] ? ' selected' : '') + '>' + d[1] + '</option>'
        ).join('') +
        '</select><select data-lw="' +
        l.id +
        '" aria-label="Line thickness">' +
        [
          [1.5, 'Thin'],
          [2.4, 'Medium'],
          [3.6, 'Thick'],
        ]
          .map(w => '<option value="' + w[0] + '"' + (l.w === w[0] ? ' selected' : '') + '>' + w[1] + '</option>')
          .join('') +
        '</select>' +
        (n
          ? '<span class="note" style="flex:1 1 100%;margin:0">Used on ' +
            n +
            ' connection' +
            (n === 1 ? '' : 's') +
            '. Change those first to delete this line.</span>'
          : '<button class="btn sm danger" data-act="line-del" data-id="' + l.id + '">Delete line</button>') +
        '<button class="btn sm" data-act="edit-line" data-id="' +
        l.id +
        '" style="margin-left:auto">Done</button></div>';
  });
  $('#legend').innerHTML = h;
}
function renderChecks() {
  const el = $('#secChecks');
  if (!el) return;
  const is = (M && M.issues) || [];
  if (!is.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML =
    '<h2>Date checks <span class="ct" style="font:11px var(--font-mono);color:var(--faint)">' +
    is.length +
    '</span></h2><div class="note">A child is dated before a parent. Click one to look at it.</div><div class="res" style="max-height:none">' +
    is
      .slice(0, 40)
      .map(i => {
        const C = M.nodes.get(i.child),
          P = M.nodes.get(i.parent);
        return (
          '<button class="row-btn" data-act="go" data-id="' +
          C.id +
          '" title="' +
          esc(C.name + ' ' + fmtP(C.s) + ', parent ' + P.name + ' ' + fmtP(P.s)) +
          '" style="flex-direction:column;align-items:flex-start;gap:1px;height:auto;padding-top:4px;padding-bottom:4px"><span class="nm" style="white-space:normal">\u26a0 ' +
          esc(C.name) +
          ' <span style="color:var(--faint)">' +
          esc(fmtP(C.s)) +
          '</span></span><span class="sub" style="font-size:11.5px;color:var(--muted);white-space:normal">before parent ' +
          esc(P.name) +
          ' (' +
          esc(fmtP(P.s)) +
          ')</span></button>'
        );
      })
      .join('') +
    (is.length > 40 ? '<div class="note">and ' + (is.length - 40) + ' more</div>' : '') +
    '</div>';
}
function renderRail() {
  renderChecks();
  const dated = S.nodes.filter(n => n.s != null).length;
  $('#stats').innerHTML =
    '<div><b>' +
    S.nodes.length +
    '</b><span>people</span></div><div><b>' +
    dated +
    '</b><span>dated</span></div><div><b>' +
    S.events.length +
    '</b><span>events</span></div>';
  const cnt = (key, id) =>
    S.nodes.filter(n => n[key].includes(id)).length + S.events.filter(n => n[key].includes(id)).length;
  /* A tag nobody uses any more is simply removed. */
  const used = new Set();
  S.nodes.concat(S.events).forEach(x => (x.tags || []).forEach(t => used.add(t)));
  if (S.tags.some(t => !used.has(t.id))) {
    S.tags
      .filter(t => !used.has(t.id))
      .forEach(t => {
        M.tags.delete(t.id);
        if (UI.fTag === t.id) UI.fTag = null;
      });
    S.tags = S.tags.filter(t => used.has(t.id));
    save();
  }
  let h = '<h2>Circles</h2>';
  const cRow = c => {
    if (UI.editCircle === c.id) {
      const n = cnt('circles', c.id);
      return (
        '<div class="cedit"><div class="row"><input type="color" class="cc-col" data-cid="' +
        c.id +
        '" value="' +
        (/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#5b8a9a') +
        '" aria-label="Circle colour"><input type="text" class="cc-name" data-cid="' +
        c.id +
        '" value="' +
        esc(c.name) +
        '" aria-label="Circle name" style="flex:1;min-width:0"></div><div class="row">' +
        (UI.delCircle === c.id
          ? '<button class="btn sm danger" data-act="del-circle" data-id="' +
            c.id +
            '">Delete' +
            (n ? ' (removes from ' + n + ')' : '') +
            ' — confirm</button>'
          : '<button class="btn sm ghost" data-act="del-circle" data-id="' + c.id + '">Delete</button>') +
        '<button class="btn sm" data-act="done-circle" style="margin-left:auto">Done</button></div></div>'
      );
    }
    return (
      '<div class="crow"><button class="row-btn' +
      (UI.fCircle === c.id ? ' on' : '') +
      '" data-act="f-circle" data-id="' +
      c.id +
      '"><i class="dot" style="--c:' +
      esc(c.color) +
      '"></i><span class="nm">' +
      esc(c.name) +
      '</span><span class="ct">' +
      cnt('circles', c.id) +
      '</span></button><button class="icon cpen" data-act="edit-circle" data-id="' +
      c.id +
      '" aria-label="Rename or delete ' +
      esc(c.name) +
      '" title="Rename, recolour or delete">&#9998;</button></div>'
    );
  };
  h += S.circles.length
    ? '<div class="res" style="max-height:none">' + S.circles.map(cRow).join('') + '</div>'
    : '<div class="note">No circles yet.</div>';
  h +=
    '<div class="row"><input type="text" id="newCircle" placeholder="New circle" aria-label="New circle name" style="flex:1"><button class="btn sm" data-act="add-circle">Add</button></div>';
  $('#secCircles').innerHTML = h;
  const cats = {};
  S.tags.forEach(t => {
    (cats[t.cat || 'Other'] = cats[t.cat || 'Other'] || []).push(t);
  });
  let th = '<h2>Tags</h2>';
  Object.keys(cats).forEach(c => {
    th +=
      '<div class="cat">' +
      esc(c) +
      '</div><div class="chips">' +
      cats[c]
        .map(
          t =>
            '<button class="chip' +
            (UI.fTag === t.id ? ' on' : '') +
            '" style="--tc:' +
            catColor(t.cat) +
            '" data-act="f-tag" data-id="' +
            t.id +
            '"><i></i>' +
            esc(t.name) +
            ' <span class="ct">' +
            cnt('tags', t.id) +
            '</span></button>'
        )
        .join('') +
      '</div>';
  });
  if (!S.tags.length) th += '<div class="note">Tags you add to a person show up here.</div>';
  if (filtersOn()) th += '<button class="btn sm" data-act="clear-filters">Clear search and filters</button>';
  $('#secTags').innerHTML = th;
  renderLegend();
  renderResults();
}
const ICO_FOLD =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 8h6" stroke="currentColor" stroke-width="1.5"/></svg>';
const ICO_ONLY =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>';
/* The groups list: alphabetical inside each level of the nesting, filtered by the search box. A group that does not match is still listed, faded,
   when something inside it does, so you can see where the match sits. Returns the rows and how many groups matched. */
function famListHTML() {
  const fs = S.families,
    q = (UI.famQ || '').trim().toLowerCase(),
    kids = new Map();
  fs.forEach(f => {
    const pr = M.famParent.get(f.id) || '';
    (kids.get(pr) || kids.set(pr, []).get(pr)).push(f);
  });
  kids.forEach(l =>
    l.sort(
      (x, y) =>
        x.name.localeCompare(y.name, undefined, { numeric: true, sensitivity: 'base' }) || (x.id < y.id ? -1 : 1)
    )
  );
  const self = f => !q || f.name.toLowerCase().indexOf(q) >= 0,
    memo = new Map();
  const keep = f => {
    if (!memo.has(f.id)) {
      memo.set(f.id, false);
      memo.set(f.id, self(f) || (kids.get(f.id) || []).some(keep));
    }
    return memo.get(f.id);
  };
  /* A group folded into one name also tucks away the groups nested inside it, so the list can be browsed by opening only the branch you want.
     While searching, nothing is tucked away, so a match is never hidden. */
  const nest = f => (kids.get(f.id) || []).reduce((n, c) => n + 1 + nest(c), 0);
  let rows = '',
    hits = 0;
  const walk = (pr, d) => {
    (kids.get(pr) || []).forEach(f => {
      if (!keep(f)) return;
      const col = S.famCollapsed.includes(f.id),
        me = self(f);
      if (me) hits++;
      const tucked = !q && col ? nest(f) : 0;
      rows +=
        '<div class="frow' +
        (me ? '' : ' ctx') +
        '" style="padding-left:' +
        Math.min(d, 5) * 14 +
        'px"><button class="row-btn' +
        (UI.fFam === f.id ? ' on' : '') +
        '" data-act="fam-hl" data-id="' +
        f.id +
        '" title="Highlight this group"><i class="dot" style="--c:' +
        esc(f.color) +
        '"></i><span class="nm">' +
        esc(f.name) +
        '</span>' +
        (tucked
          ? '<span class="hid" title="' +
            tucked +
            ' nested group' +
            (tucked > 1 ? 's' : '') +
            ' tucked away. Unfold to show them.">+' +
            tucked +
            '</span>'
          : '') +
        '<span class="ct">' +
        M.fam.get(f.id).size +
        '</span></button>' +
        '<button class="icon fi' +
        (col ? ' on' : '') +
        '" data-act="fam-col" data-id="' +
        f.id +
        '" aria-label="Fold ' +
        esc(f.name) +
        ' into one name" title="Fold into one name">' +
        ICO_FOLD +
        '</button>' +
        '<button class="icon fi' +
        (UI.famFocus === f.id ? ' on' : '') +
        '" data-act="fam-focus" data-id="' +
        f.id +
        '" aria-label="Show only ' +
        esc(f.name) +
        '" title="Show only this group">' +
        ICO_ONLY +
        '</button>' +
        '<button class="icon fi" data-act="fam-edit" data-id="' +
        f.id +
        '" aria-label="Edit ' +
        esc(f.name) +
        '" title="Edit group">&#9998;</button></div>';
      if (!tucked) walk(f.id, d + 1);
    });
  };
  walk('', 0);
  if (q && !hits) rows = '<div class="note">No group matches &ldquo;' + esc(UI.famQ.trim()) + '&rdquo;.</div>';
  return { rows: rows, hits: hits };
}
function famCountText(h) {
  const q = (UI.famQ || '').trim();
  return q ? h + ' of ' + S.families.length + ' groups' : '';
}
function updateFamList() {
  const list = $('#famList');
  if (!list || !M || !M.fam) return;
  const r = famListHTML();
  list.innerHTML = r.rows;
  list.scrollTop = 0;
  const c = $('#famCount');
  if (c) c.textContent = famCountText(r.hits);
}
function renderFams() {
  const el = $('#secFams');
  if (!el || !M || !M.fam) return;
  const fs = S.families;
  const old = $('#famList'),
    st = old ? old.scrollTop : 0,
    ae = document.activeElement,
    caret = ae && ae.id === 'famQ' ? [ae.selectionStart, ae.selectionEnd] : null;
  const r = famListHTML();
  const maxD = fs.reduce((m, f) => Math.max(m, M.famDepth.get(f.id) || 1), 0);
  let lv = '<option value="0">Show everyone</option>';
  for (let i = 1; i <= maxD; i++)
    lv +=
      '<option value="' + i + '"' + (UI.famLevel === i ? ' selected' : '') + '>Fold groups at level ' + i + '</option>';
  el.innerHTML =
    '<div class="row" style="align-items:center"><h2 style="flex:1;margin:0">Groups</h2><button class="btn sm" data-act="fam-new">+ New</button></div>' +
    (fs.length
      ? '<input type="search" id="famQ" placeholder="Search groups" autocomplete="off" aria-label="Search groups" value="' +
        esc(UI.famQ || '') +
        '"><div class="note" id="famCount" style="margin:-2px 0 0">' +
        famCountText(r.hits) +
        '</div>' +
        '<div class="res fl" id="famList">' +
        r.rows +
        '</div><div class="row" style="align-items:center"><select id="famLvl" aria-label="Fold groups by level" style="flex:1;min-width:0">' +
        lv +
        '</select><label class="note" style="margin:0;display:flex;gap:4px;align-items:center"><input type="checkbox" id="famTint"' +
        (UI.famTint ? ' checked' : '') +
        '>Tint</label></div>'
      : '<div class="note">A group is a label for everyone descended from a starting person, such as all descendants of Jacob. Name it however suits you: a family, a tribe, a house. Add one with + New.</div>');
  const nl = $('#famList');
  if (nl) nl.scrollTop = st;
  if (caret) {
    const i = $('#famQ');
    if (i) {
      i.focus();
      try {
        i.setSelectionRange(caret[0], caret[1]);
      } catch (_) {}
    }
  }
}
function renderResults() {
  const el = $('#qres');
  if (!UI.q) {
    el.innerHTML = '';
    return;
  }
  const q = UI.q.toLowerCase();
  const r = S.nodes.filter(n => n.name.toLowerCase().indexOf(q) >= 0).slice(0, 8);
  el.innerHTML =
    r
      .map(
        n =>
          '<button class="row-btn" data-act="go" data-id="' +
          n.id +
          '"><span class="nm">' +
          esc(n.name) +
          '<br><small>' +
          esc(ctxOf(n)) +
          '</small></span></button>'
      )
      .join('') + (r.length ? '' : '<div class="note">No match.</div>');
}

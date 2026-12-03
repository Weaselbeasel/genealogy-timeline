/* ---------- Inspector ---------- */
function dateRow(k, p, est) {
  const d = p == null ? null : fromP(p);
  return (
    '<div class="dr"><input type="number" id="' +
    k +
    '-y" min="1" max="9999" inputmode="numeric" placeholder="Year" value="' +
    (d ? d.y : '') +
    '" aria-label="' +
    (k === 's' ? 'Start' : 'End') +
    ' year">' +
    '<select id="' +
    k +
    '-era" aria-label="Era"><option' +
    (!d || d.era === 'BCE' ? ' selected' : '') +
    '>BCE</option><option' +
    (d && d.era === 'CE' ? ' selected' : '') +
    '>CE</option></select>' +
    '<select id="' +
    k +
    '-m" aria-label="Month"><option value="0">Month</option>' +
    MON.map(
      (m, i) => '<option value="' + (i + 1) + '"' + (d && d.m === i + 1 ? ' selected' : '') + '>' + m + '</option>'
    ).join('') +
    '</select>' +
    '<label class="est"><input type="checkbox" id="' +
    k +
    '-est"' +
    (est ? ' checked' : '') +
    '> Estimate</label>' +
    '<button class="btn sm ghost" data-act="clr" data-k="' +
    k +
    '">Clear</button></div>'
  );
}
function tagBlock(it) {
  return (
    '<div class="chips">' +
    it.tags
      .map(id => {
        const t = M.tags.get(id);
        return t
          ? '<span class="chip" style="--tc:' +
              catColor(t.cat) +
              '"><i></i>' +
              esc((t.cat ? t.cat + ': ' : '') + t.name) +
              '<button data-act="rm-tag" data-id="' +
              id +
              '" aria-label="Remove tag">&times;</button></span>'
          : '';
      })
      .join('') +
    '</div>' +
    '<input type="text" id="tagIn" list="tagList" placeholder="Add a tag, or Category: Name" aria-label="Add tag"><datalist id="tagList">' +
    S.tags.map(t => '<option value="' + esc((t.cat ? t.cat + ': ' : '') + t.name) + '">').join('') +
    '</datalist>'
  );
}
function circleBlock(it) {
  return (
    '<div class="chips">' +
    S.circles
      .map(
        c =>
          '<button class="chip' +
          (it.circles.includes(c.id) ? ' on' : '') +
          '" style="--tc:' +
          esc(c.color) +
          '" data-act="tog-circle" data-id="' +
          c.id +
          '" aria-pressed="' +
          it.circles.includes(c.id) +
          '"><i></i>' +
          esc(c.name) +
          '</button>'
      )
      .join('') +
    '</div>'
  );
}
/* One table of relationship types. Each is seen from "me" looking at another person. */
const RELS = [
  ['child-of', 'Child of'],
  ['parent-of', 'Parent of'],
  ['desc-of', 'Descendant of'],
  ['anc-of', 'Ancestor of'],
  ['spouse', 'Spouse of'],
  ['legal', 'Legal child of'],
  ['legal-parent', 'Legal parent of'],
  ['link', 'Linked to'],
];
const relOptions = sel =>
  RELS.map(r => '<option value="' + r[0] + '"' + (r[0] === sel ? ' selected' : '') + '>' + r[1] + '</option>').join('');
function relKey(e, self) {
  const out = e.a === self;
  if (e.type === 'child') return out ? 'parent-of' : 'child-of';
  if (e.type === 'descendant') return out ? 'anc-of' : 'desc-of';
  if (e.type === 'legal') return out ? 'legal-parent' : 'legal';
  if (e.type === 'spouse') return 'spouse';
  return 'link';
}
function relEdge(key, me, other) {
  switch (key) {
    case 'child-of':
      return { a: other, b: me, type: 'child' };
    case 'parent-of':
      return { a: me, b: other, type: 'child' };
    case 'desc-of':
      return { a: other, b: me, type: 'descendant' };
    case 'anc-of':
      return { a: me, b: other, type: 'descendant' };
    case 'spouse':
      return { a: me, b: other, type: 'spouse' };
    case 'legal':
      return { a: other, b: me, type: 'legal' };
    case 'legal-parent':
      return { a: me, b: other, type: 'legal' };
    default:
      return { a: me, b: other, type: 'link' };
  }
}
const lineOptions = sel =>
  '<option value="">Auto line</option>' +
  S.lineTypes
    .map(l => '<option value="' + l.id + '"' + (l.id === sel ? ' selected' : '') + '>' + esc(l.name) + '</option>')
    .join('') +
  '<option value="__new">New line&hellip;</option>';
function newLine() {
  const l = {
    id: uid('l'),
    name: 'New line',
    color: LINECOL[S.lineTypes.length % LINECOL.length],
    dash: 'solid',
    w: 2.4,
  };
  S.lineTypes.push(l);
  return l;
}
function connBlock(n) {
  const es = (M.inc.get(n.id) || []).slice();
  const show = es.slice(0, 60);
  let h = '';
  h += show
    .map(e => {
      const o = e.a === n.id ? e.b : e.a;
      const on = M.nodes.get(o);
      if (!on) return '';
      const ln = e.line && lineById(e.line);
      return (
        '<div class="cn"><select class="relsel" data-retype="' +
        e.id +
        '" aria-label="Relationship to ' +
        esc(on.name) +
        '">' +
        relOptions(relKey(e, n.id)) +
        '</select><a data-act="go" data-id="' +
        o +
        '"' +
        (ln ? ' style="border-left:3px solid ' + ln.color + ';padding-left:6px"' : '') +
        '>' +
        esc(on.name) +
        '</a><select class="linesel" data-lineof="' +
        e.id +
        '" aria-label="Line for the connection to ' +
        esc(on.name) +
        '" title="Line">' +
        lineOptions(e.line) +
        '</select><button data-act="rm-edge" data-id="' +
        e.id +
        '" aria-label="Remove connection">&times;</button></div>'
      );
    })
    .join('');
  if (es.length > 60) h += '<div class="note">and ' + (es.length - 60) + ' more</div>';
  if (!es.length) h += '<div class="note">Not connected to anyone yet.</div>';
  h +=
    '<div class="row"><select id="cType" aria-label="Relationship">' +
    relOptions('child-of') +
    '</select>' +
    '<select id="cLine" class="linesel" aria-label="Line for the new connection" title="Line">' +
    lineOptions('') +
    '</select><input type="search" id="cQ" placeholder="Find a person" autocomplete="off" aria-label="Find a person to connect" style="flex:1"></div><div class="res" id="cRes"></div>';
  return h;
}
/* Redraws the details panel from fresh data, and keeps the scroll position when the same item stays selected. */
function renderInsp() {
  reindex();
  const el = $('#insp');
  const key = UI.kind + ':' + UI.sel;
  const prev = el.querySelector('.scroll');
  const st = prev && el.dataset.key === key ? prev.scrollTop : 0;
  renderInspInner();
  el.dataset.key = key;
  const sc = el.querySelector('.scroll');
  if (sc) sc.scrollTop = st;
}
function renderInspInner() {
  const el = $('#insp');
  const kind = UI.kind,
    id = UI.sel;
  const it = kind === 'node' ? M.nodes.get(id) : kind === 'event' ? M.events.get(id) : null;
  if (!it) {
    el.innerHTML =
      '<div class="i-head"><div style="flex:1"><div class="i-title" style="font-size:24px;padding:0">Nothing selected</div></div><button class="icon only-narrow" data-act="close-insp" aria-label="Close">&times;</button></div>' +
      '<div class="scroll"><div class="sec"><div class="note">Pick a name in the tree or a bar on the timeline to edit it. New people are added under the one you have selected.</div>' +
      '<div class="row"><button class="btn primary" data-act="add-person">+ Person</button><button class="btn" data-act="add-group">+ Group</button><button class="btn" data-act="add-event">+ Event</button></div></div>' +
      '<div class="sec"><h2>How it fits together</h2><div class="note">People are nodes. Connections between them are lines: parent to child, spouse, legal parent, or any other link. A node can sit in several circles and carry any number of tags.</div>' +
      '<div class="note">Give a node a start year and it appears on the timeline. Mark a date as an estimate and its bar fades at that end. Events never touch the tree.</div></div></div>';
    return;
  }
  const isN = kind === 'node';
  let h = '';
  h +=
    '<div class="i-head"><input type="text" class="i-title" id="fName" value="' +
    esc(it.name) +
    '" aria-label="Name"><button class="icon" data-act="close-insp" aria-label="Close">&times;</button></div>';
  let sub = isN ? 'Person' : 'Event';
  if (isN) {
    const c = (M.kids.get(it.id) || []).length;
    sub += ' · ' + 'generation ' + genOf(it.id) + (c ? ' · ' + c + ' direct ' + (c === 1 ? 'branch' : 'branches') : '');
  }
  h += '<div class="i-sub">' + esc(sub) + '</div>';
  {
    const iss = isN && M.issuesOf ? M.issuesOf.get(it.id) || [] : [];
    if (iss.length) h += '<div class="warnbox"><b>\u26a0 Check the dates.</b> ' + iss.map(esc).join(' ') + '</div>';
  }
  if (isN || UI.view === 'timeline')
    h +=
      '<div style="padding:0 14px 10px">' +
      (UI.view === 'timeline'
        ? '<button class="btn sm' +
          (UI.tlFocus === it.id ? ' primary' : '') +
          '" data-act="focus" title="Centre the timeline on this ' +
          (isN ? 'person' : 'event') +
          ' and show who and what shared its years">' +
          (UI.tlFocus === it.id ? 'Stop focusing timeline' : 'Focus timeline on this ' + (isN ? 'person' : 'event')) +
          '</button>'
        : '<button class="btn sm" data-act="focus" title="Collapse everything except this person\'s line and branch">Focus on this person</button>') +
      '</div>';
  h += '<div class="scroll">';
  h +=
    '<div class="sec"><h2>Basics</h2><div class="row">' +
    '<input type="text" id="fLane" list="laneList" placeholder="Timeline lane" value="' +
    esc(it.lane) +
    '" style="flex:1;min-width:110px" aria-label="Timeline lane"><datalist id="laneList">' +
    S.lanes.map(l => '<option value="' + esc(l) + '">').join('') +
    '</datalist>' +
    '<input type="color" id="fColor" value="' +
    (/^#[0-9a-f]{6}$/i.test(it.color) ? it.color : '#5b8a9a') +
    '" aria-label="Colour: timeline bar' +
    (isN ? ' and tree outline' : '') +
    '">' +
    '<button class="btn sm ghost" id="clrColorBtn" data-act="clr-color" title="Go back to the automatic colour"' +
    (it.color ? '' : ' hidden') +
    '>Auto</button></div>' +
    (isN
      ? '<div class="row" style="align-items:center"><label class="lbl" for="fGen" style="margin:0">Generation</label><input type="number" step="1" id="fGen" style="width:84px" placeholder="' +
        genOf(it.id, true) +
        '" value="' +
        (hasGen(it) ? it.gen : '') +
        '" aria-label="Generation override"><button class="btn sm ghost" data-act="clr-gen"' +
        (hasGen(it) ? '' : ' hidden') +
        '>Auto</button></div><div class="note">Type a number to set this person\'s generation by hand. Their children, and everyone below, shift with them. Leave empty for automatic.</div>'
      : '') +
    '<div class="note">' +
    (isN ? 'Colours the timeline bar and the outline in the lineage tree.' : 'Colours the bar on the timeline.') +
    '</div></div>';
  h +=
    '<div class="sec"><h2>Dates</h2><div class="lbl">Start</div>' +
    dateRow('s', it.s, it.sEst) +
    '<div class="lbl">End (leave empty for a single date)</div>' +
    dateRow('e', it.e, it.eEst) +
    '<div id="dnote">' +
    dateNote(it) +
    '</div></div>';
  h += '<div class="sec"><h2>Tags</h2>' + tagBlock(it) + '</div>';
  h += '<div class="sec"><h2>Circles</h2>' + circleBlock(it) + '</div>';
  if (isN) h += '<div class="sec"><h2>Connections</h2>' + connBlock(it) + '</div>' + famSection(it);
  h += '<div class="sec"><h2>Notes</h2><textarea id="fNotes" aria-label="Notes">' + esc(it.notes) + '</textarea></div>';
  h +=
    '<div class="sec"><button class="btn danger" id="btnDel" data-act="del">Delete ' +
    (isN ? 'person' : 'event') +
    '</button></div></div>';
  el.innerHTML = h;
}
function dateNote(it) {
  if (it.s == null) return '<div class="note">No start year, so this is not on the timeline.</div>';
  if (it.e != null && it.e < it.s) return '<div class="warn">The end comes before the start.</div>';
  return (
    '<div class="note">On the timeline: ' + esc(spanText(it)) + (durText(it) ? ' (' + durText(it) + ')' : '') + '</div>'
  );
}
function readDate(k) {
  const y = parseInt($('#' + k + '-y').value, 10);
  if (!y || y < 1) return null;
  return toP(y, $('#' + k + '-era').value, parseInt($('#' + k + '-m').value, 10) || 0);
}
function curItem() {
  return UI.kind === 'node' ? M.nodes.get(UI.sel) : UI.kind === 'event' ? M.events.get(UI.sel) : null;
}
function touched(rail) {
  if (rail) renderRail();
  renderCanvas(true);
  save();
}
$('#insp').addEventListener('input', e => {
  const it = curItem();
  if (!it) return;
  const id = e.target.id;
  /* While typing, only the data is kept (and saved). The tree and timeline redraw once, when the field is confirmed with Enter or by leaving it. */
  if (id === 'fName') {
    it.name = e.target.value || 'Untitled';
    save();
  } else if (id === 'fNotes') {
    it.notes = e.target.value;
    save();
  } else if (id === 'fLane') {
    it.lane = e.target.value.trim();
    if (it.lane && !S.lanes.includes(it.lane)) S.lanes.push(it.lane);
    save();
  } else if (id === 'fColor') {
    it.color = e.target.value;
    const cb = $('#clrColorBtn');
    if (cb) cb.hidden = false;
    save();
  } else if (/^[se]-y$/.test(id)) {
    readDates(it);
    save();
  } else if (/^[se]-est$/.test(id)) {
    applyDates(it);
  } else if (id === 'cQ') {
    renderConnResults(e.target.value);
  } else if (id === 'aQ') {
    $('#aRes').innerHTML = personResults(e.target.value, 'ins-add-along', new Set(UI.along.concat([it.id])));
  }
});
$('#insp').addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.lineof) {
    const x = S.edges.find(q => q.id === e.target.dataset.lineof);
    if (x) {
      const v = e.target.value;
      if (v === '__new') {
        const nl = newLine();
        x.line = nl.id;
        UI.editLine = nl.id;
      } else if (v && lineById(v)) x.line = v;
      else delete x.line;
      applyLineStyles();
      renderLegend();
      renderInsp();
      renderCanvas(true);
      save();
    }
    return;
  }
  if (e.target.dataset && e.target.dataset.retype) {
    retype(e.target.dataset.retype, e.target.value);
    return;
  }
  const it = curItem();
  if (!it) return;
  const id = e.target.id;
  if (id === 'fGen') {
    const v = e.target.value.trim();
    delete it.genEst;
    if (v === '' || !isFinite(+v)) delete it.gen;
    else it.gen = Math.round(+v);
    renderInsp();
    touched(true);
    drawTree();
    return;
  } else if (id === 'fName' || id === 'fLane' || id === 'fColor' || /^[se]-y$/.test(id)) {
    if (/^[se]-y$/.test(id)) readDates(it);
    commitField(e.target);
  } else if (/^[se]-(era|m|est)$/.test(id)) applyDates(it);
  else if (id === 'tagIn') {
    const t = ensureTag(e.target.value);
    if (t && !it.tags.includes(t.id)) it.tags.push(t.id);
    renderInsp();
    touched(true);
  }
});
$('#insp').addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === 'Enter' && t.id === 'tagIn') {
    e.preventDefault();
    t.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (e.key === 'Enter' && (t.id === 'fName' || t.id === 'fLane' || /^[se]-y$/.test(t.id))) {
    e.preventDefault();
    t.blur();
  } else if (
    e.key === 'Escape' &&
    t.dataset &&
    t.dataset.orig != null &&
    (t.id === 'fName' || t.id === 'fLane' || /^[se]-y$/.test(t.id))
  ) {
    e.stopPropagation();
    t.value = t.dataset.orig;
    t.dispatchEvent(new Event('input', { bubbles: true }));
    t.blur();
  }
});
$('#insp').addEventListener('focusin', e => {
  const t = e.target;
  if (t.id === 'fName' || t.id === 'fLane' || /^[se]-y$/.test(t.id)) t.dataset.orig = t.value;
});
function readDates(it) {
  it.s = readDate('s');
  it.e = readDate('e');
  it.sEst = $('#s-est').checked;
  it.eEst = $('#e-est').checked;
  const n = $('#dnote');
  if (n) n.innerHTML = dateNote(it);
}
function applyDates(it) {
  readDates(it);
  touched(true);
}
/* A typed field is confirmed: redraw once and flash a tick so it is clear the change has landed. */
function commitField(el) {
  touched(true);
  if (!el || !el.isConnected) return;
  el.classList.remove('okflash');
  void el.offsetWidth;
  el.classList.add('okflash');
}
function ensureTag(text) {
  text = (text || '').trim();
  if (!text) return null;
  let cat = '',
    name = text;
  const i = text.indexOf(':');
  if (i > 0) {
    cat = text.slice(0, i).trim();
    name = text.slice(i + 1).trim();
  }
  if (!name) return null;
  let t = S.tags.find(
    t => t.name.toLowerCase() === name.toLowerCase() && (t.cat || '').toLowerCase() === cat.toLowerCase()
  );
  if (!t) {
    t = { id: uid('t'), name: name, cat: cat };
    S.tags.push(t);
  }
  return t;
}
function renderConnResults(q) {
  const el = $('#cRes');
  if (!el) return;
  q = (q || '').trim().toLowerCase();
  if (!q) {
    el.innerHTML = '';
    return;
  }
  const r = S.nodes.filter(n => n.id !== UI.sel && n.name.toLowerCase().indexOf(q) >= 0).slice(0, 8);
  el.innerHTML =
    r
      .map(
        n =>
          '<button class="row-btn" data-act="add-edge" data-id="' +
          n.id +
          '"><span class="nm">' +
          esc(n.name) +
          '<br><small>' +
          esc(ctxOf(n)) +
          '</small></span></button>'
      )
      .join('') || '<div class="note">No match.</div>';
}
function addEdge(other) {
  const me = UI.sel,
    r = relEdge($('#cType').value, me, other);
  if (S.edges.some(e => e.a === r.a && e.b === r.b && e.type === r.type)) return;
  const e = { id: uid('e'), a: r.a, b: r.b, type: r.type };
  const lv = $('#cLine') && $('#cLine').value;
  if (lv === '__new') {
    const nl = newLine();
    e.line = nl.id;
    UI.editLine = nl.id;
    applyLineStyles();
  } else if (lv && lineById(lv)) e.line = lv;
  S.edges.push(e);
  if (r.type !== 'link') COL.delete(r.a);
  renderInsp();
  renderCanvas();
  save();
}
/* Change how an existing connection reads, in place, e.g. Linked to -> Descendant of. */
function retype(edgeId, key) {
  const e = S.edges.find(x => x.id === edgeId);
  if (!e) return;
  const me = UI.sel;
  const other = e.a === me ? e.b : e.a;
  const r = relEdge(key, me, other);
  e.a = r.a;
  e.b = r.b;
  e.type = r.type;
  if (r.type !== 'link') COL.delete(r.a);
  renderInsp();
  renderCanvas();
  save();
}

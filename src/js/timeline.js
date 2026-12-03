/* ---------- Timeline ---------- */
const TIMELINE_ROW_HEIGHT = 26,
  TIMELINE_BAR_HEIGHT = 18,
  TIMELINE_LABEL_GAP = 6,
  FOCUS_NEAR_HOPS = 3;
const textWidthCache = new Map();
let measureContext = null;
function textWidth(text) {
  let w = textWidthCache.get(text);
  if (w != null) return w;
  if (textWidthCache.size > 6000) textWidthCache.clear();
  if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
  measureContext.font =
    '500 11.5px ' + (getComputedStyle(document.body).getPropertyValue('--font-body') || 'sans-serif');
  w = measureContext.measureText(text).width;
  textWidthCache.set(text, w);
  return w;
}
/* Whether a bar of this colour needs light or dark lettering, judged from the colour as it is actually painted (theme lift included). */
const inkCache = new Map();
let inkProbe = null;
function textColorOn(color) {
  const cs = getComputedStyle(document.documentElement),
    lift = parseFloat(cs.getPropertyValue('--lift')) || 0,
    key = color + '|' + lift;
  let v = inkCache.get(key);
  if (v) return v;
  if (!inkProbe) {
    inkProbe = document.createElement('span');
    inkProbe.style.cssText = 'position:absolute;visibility:hidden';
    document.body.appendChild(inkProbe);
  }
  inkProbe.style.color = '';
  inkProbe.style.color = color;
  const m = (getComputedStyle(inkProbe).color || '').match(/[\d.]+/g) || [0, 0, 0];
  const ch = [0, 1, 2].map(i => {
    let c = (+m[i] || 0) / 255;
    c = c * (1 - lift / 100) + lift / 100;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  v = L < 0.4 ? '#fff' : '#14202a';
  if (inkCache.size > 400) inkCache.clear();
  inkCache.set(key, v);
  return v;
}
function timelineItems() {
  const out = [];
  const fk = UI.tlFocusK,
    fid = UI.tlFocus;
  state.nodes.forEach(n => {
    const f = fk === 'node' && n.id === fid;
    if (n.s != null && (f || (UI.showNodes && itemMatches(n)))) out.push({ k: 'node', it: n });
  });
  state.events.forEach(e => {
    const f = fk === 'event' && e.id === fid;
    if (e.s != null && (f || (UI.showEvents && itemMatches(e)))) out.push({ k: 'event', it: e });
  });
  return out;
}
/* One bar or diamond with its name. The name sits inside the bar when it fits, otherwise just after it. a..b is the space it takes up. */
function timelineBox(entry, xOf) {
  const it = entry.it,
    x1 = xOf(it.s),
    has2 = it.e != null && it.e > it.s,
    x2 = has2 ? xOf(it.e) : x1,
    nm = (entry.k === 'node' && index.issueNodes && index.issueNodes.has(it.id) ? '\u26a0 ' : '') + (it.name || ''),
    tw = textWidth(nm);
  const o = { k: entry.k, it: it, nm: nm, x1: x1, x2: x2, has2: has2, tw: tw, row: 0, dim: false };
  if (has2) {
    o.w = Math.max(3, x2 - x1);
    const f = Math.min(0.45 * o.w, 60) * 0.8;
    o.ps = it.sEst ? f : 0;
    o.pe = it.eEst ? f : 0;
    o.inside = o.w - o.ps - o.pe >= tw + 12;
    o.a = x1;
    o.b = o.inside ? x1 + o.w : x1 + o.w + 5 + tw;
  } else {
    o.inside = false;
    o.a = x1 - 8;
    o.b = x1 + 13 + tw;
  }
  return o;
}
/* Shared rows: items are laid left to right and each takes the first row where it (and its name) does not touch the one before. */
function packRows(boxes) {
  const ends = [];
  boxes.forEach(o => {
    let r = 0;
    while (r < ends.length && ends[r] + TIMELINE_LABEL_GAP > o.a) r++;
    ends[r] = o.b;
    o.row = r;
  });
  return ends.length;
}
/* Everyone's closeness to the focused person, counted in connections. */
function connectionHopsFrom(id) {
  const adj = new Map();
  state.edges.forEach(e => {
    if (!index.nodes.has(e.a) || !index.nodes.has(e.b)) return;
    (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b);
    (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push(e.a);
  });
  const d = new Map([[id, 0]]),
    q = [id];
  for (let i = 0; i < q.length; i++) {
    (adj.get(q[i]) || []).forEach(n => {
      if (!d.has(n)) {
        d.set(n, d.get(q[i]) + 1);
        q.push(n);
      }
    });
  }
  return d;
}
/* Focus: the person sits in the middle row. People and events that share their years go in the rows above and below, nearest first.
   Everything else fills the middle row beside them, then rows further out. Anything with no overlap and no close relation is faded. */
function focusTimelineLayout(boxes, width) {
  const F = boxes.find(o => o.k === UI.tlFocusK && o.it.id === UI.tlFocus);
  if (!F) return null;
  const fs = F.it.s,
    fe = F.has2 ? F.it.e : F.it.s,
    hops = F.k === 'node' ? connectionHopsFrom(F.it.id) : null;
  /* An event has no connections, so what it shares with others (a circle or a tag) stands in for closeness. */
  const shares = it =>
    (it.circles || []).some(c => (F.it.circles || []).includes(c)) ||
    (it.tags || []).some(t => (F.it.tags || []).includes(t));
  const rest = boxes.filter(o => o !== F && o.b > -width && o.a < 2 * width);
  rest.forEach(o => {
    const s = o.it.s,
      e = o.has2 ? o.it.e : o.it.s;
    o.ov = s <= fe && e >= fs;
    o.hop = hops ? (o.k === 'node' ? (hops.has(o.it.id) ? hops.get(o.it.id) : 99) : 99) : shares(o.it) ? 1 : 99;
    o.near = o.hop <= FOCUS_NEAR_HOPS;
    o.dim = !o.ov && !o.near;
    o.gap = o.ov ? 0 : Math.min(Math.abs(s - fe), Math.abs(e - fs));
    o.inLife = o.k === 'event' && o.it.s >= fs && o.it.s <= fe;
  });
  const ovl = rest.filter(o => o.ov).sort((a, b) => b.inLife - a.inLife || a.hop - b.hop || a.it.s - b.it.s);
  const oth = rest.filter(o => !o.ov).sort((a, b) => b.near - a.near || (a.near ? a.hop - b.hop : 0) || a.gap - b.gap);
  const occ = new Map();
  const fits = (r, o) => {
    const l = occ.get(r);
    return !l || !l.some(p => o.a < p.b + TIMELINE_LABEL_GAP && o.b + TIMELINE_LABEL_GAP > p.a);
  };
  const put = (r, o) => {
    o.row = r;
    (occ.get(r) || occ.set(r, []).get(r)).push(o);
  };
  F.row = 0;
  F.focus = true;
  put(0, F);
  const order = [0];
  for (let i = 1; i <= 400; i++) {
    order.push(i, -i);
  }
  let lo = 0,
    hi = 0;
  ovl.concat(oth).forEach(o => {
    for (const r of order) {
      if (fits(r, o)) {
        put(r, o);
        if (r < lo) lo = r;
        if (r > hi) hi = r;
        return;
      }
    }
  });
  return { boxes: [F].concat(rest), lo: lo, hi: hi, fs: fs, fe: fe };
}
/* Everyone in the order they appear down the lineage tree: each person, then their children, and so on. */
function lineageOrder() {
  const idx = new Map();
  let n = 0;
  const st = [];
  const push = id => {
    if (!idx.has(id)) st.push(id);
  };
  const run = () => {
    while (st.length) {
      const id = st.pop();
      if (idx.has(id)) continue;
      idx.set(id, n++);
      const k = index.kids.get(id) || [];
      for (let i = k.length - 1; i >= 0; i--) push(k[i]);
    }
  };
  state.nodes
    .filter(x => !index.par.has(x.id))
    .forEach(x => {
      push(x.id);
      run();
    });
  state.nodes.forEach(x => {
    push(x.id);
    run();
  });
  return idx;
}
function buildTimelineGroups() {
  const items = timelineItems();
  const by = UI.group;
  let groups = [];
  if (by === 'none') groups = [{ key: 'all', name: '', items: items }];
  else if (by === 'lane') {
    const names = state.lanes.slice();
    items.forEach(x => {
      const l = x.it.lane || 'Unsorted';
      if (!names.includes(l)) names.push(l);
    });
    groups = names.map(nm => ({
      key: 'l:' + nm,
      name: nm,
      items: items.filter(x => (x.it.lane || 'Unsorted') === nm),
    }));
  } else if (by === 'circle') {
    groups = state.circles.map(c => ({
      key: 'c:' + c.id,
      name: c.name,
      color: c.color,
      items: items.filter(x => x.it.circles.includes(c.id)),
    }));
    groups.push({ key: 'c:none', name: 'No circle', items: items.filter(x => !x.it.circles.length) });
  } else if (by === 'group') {
    const kids = new Map();
    state.families.forEach(f => {
      const pr = index.famParent.get(f.id) || '';
      (kids.get(pr) || kids.set(pr, []).get(pr)).push(f);
    });
    const order = [];
    const walk = pr =>
      (kids.get(pr) || []).forEach(f => {
        order.push(f);
        walk(f.id);
      });
    walk('');
    groups = order.map(f => ({
      key: 'f:' + f.id,
      name: f.name,
      color: f.color,
      items: items.filter(x => x.k === 'node' && index.famOf.get(x.it.id) === f.id),
    }));
    groups.push({
      key: 'f:none',
      name: 'No group',
      items: items.filter(x => x.k !== 'node' || !index.famOf.has(x.it.id)),
    });
  } else if (by === 'lineage') {
    const idx = lineageOrder();
    const ord = items.slice().sort((a, b) => {
      const ia = a.k === 'node' ? idx.get(a.it.id) : 1e9,
        ib = b.k === 'node' ? idx.get(b.it.id) : 1e9;
      return ia - ib || a.it.s - b.it.s;
    });
    groups = [{ key: 'all', name: '', items: ord }];
  }
  groups = groups.filter(g => g.items.length);
  return { groups: groups, total: items.length, items: items };
}
function niceAxisStep(raw) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  return steps.find(s => s >= raw) || 1000;
}
const axisYearLabel = t => (t < 0 ? -t + ' BCE' : t === 0 ? '1 CE' : t + ' CE');
function showTimelineMessage(message) {
  UI.tlMsg = message;
  drawTimeline();
  clearTimeout(showTimelineMessage.t);
  showTimelineMessage.t = setTimeout(() => {
    UI.tlMsg = '';
    if (UI.view === 'timeline') drawTimeline();
  }, 4500);
}
function focusTimelineOn(id, kind) {
  kind = kind === 'event' ? 'event' : 'node';
  const n = (kind === 'event' ? index.events : index.nodes).get(id);
  if (!n) return;
  if (UI.tlFocus === id) {
    UI.tlFocus = null;
    drawTimeline();
    renderInspector();
    return;
  }
  if (n.s == null) {
    showTimelineMessage(
      n.name + ' has no start year, so there is nothing to centre the timeline on. Give them a date first.'
    );
    return;
  }
  const fs = n.s,
    fe = n.e != null && n.e > n.s ? n.e : n.s,
    len = Math.max(fe - fs, 20),
    pad = Math.max(len * 1.1, 45);
  if (!UI.tlFocus) UI.tlBnMin = false;
  UI.tlFocus = id;
  UI.tlFocusK = kind;
  UI.tl = { t0: fs - pad, t1: fe + pad };
  UI.tlScroll = true;
  drawTimeline();
  renderInspector();
}
/* Connections drawn between bars: an arrow from parent to child, a red line between spouses, a faint dotted line for other links.
   By default only the selected person's connections (and the focused person's close ones) show. "All connections" shows every one. */
function timelineConnections(placed, width, focus) {
  const bm = new Map();
  placed.forEach(o => {
    if (o.k === 'node') bm.set(o.it.id, o);
  });
  const sel = UI.kind === 'node' && UI.sel && bm.has(UI.sel) ? UI.sel : null,
    F = focus && UI.tlFocusK === 'node' ? UI.tlFocus : null;
  let out = '',
    n = 0;
  const L = o => (o.has2 ? o.x1 : o.x1 - 7),
    Rr = o => (o.has2 ? o.x2 : o.x1 + 7),
    cy = o => o.y + TIMELINE_ROW_HEIGHT / 2,
    hh = o => (o.has2 ? TIMELINE_BAR_HEIGHT / 2 : 7);
  state.edges.forEach(e => {
    const A = bm.get(e.a),
      B = bm.get(e.b);
    if (!A || !B || A === B) return;
    if (!UI.tlLinks) {
      const hit = sel && (e.a === sel || e.b === sel);
      const near = F && !A.dim && !B.dim && (A.focus || B.focus || A.near || B.near);
      if (!hit && !near) return;
    }
    if (Math.max(Rr(A), Rr(B)) < -20 || Math.min(L(A), L(B)) > width + 20) return;
    const fs = UI.famFocus ? index.fam.get(UI.famFocus) || new Set() : null,
      ty = e.type,
      ln = e.line && lineById(e.line) ? ' ln-' + e.line : '',
      dim = A.dim || B.dim || (fs && (!fs.has(A.it.id) || !fs.has(B.it.id))) ? ' dim' : '';
    const arrow = ty === 'child' || ty === 'legal' || ty === 'descendant';
    let P = A,
      C = B,
      d = '',
      head = '';
    if (arrow) {
      const same = Math.abs(cy(P) - cy(C)) < 1;
      if (same) {
        const sx = Rr(P),
          ex = L(C),
          y = cy(P);
        if (ex < sx) return;
        d = 'M' + sx + ' ' + y + ' L' + ex + ' ' + y;
        head = 'M' + (ex - 5) + ' ' + (y - 4) + ' L' + ex + ' ' + y + ' L' + (ex - 5) + ' ' + (y + 4);
      } else {
        const down = cy(C) > cy(P),
          sx = Math.min(Math.max(L(C) + (C.has2 ? 0 : 7), L(P)), Rr(P)),
          ys = down ? cy(P) + hh(P) : cy(P) - hh(P),
          ex = C.has2 ? C.x1 : C.x1,
          ye = down ? cy(C) - hh(C) : cy(C) + hh(C),
          ym = (ys + ye) / 2,
          dr = down ? 1 : -1;
        d =
          Math.abs(sx - ex) < 0.5
            ? 'M' + sx + ' ' + ys + ' L' + ex + ' ' + ye
            : 'M' + sx + ' ' + ys + ' C' + sx + ' ' + ym + ' ' + ex + ' ' + ym + ' ' + ex + ' ' + ye;
        head = 'M' + (ex - 4) + ' ' + (ye - 5 * dr) + ' L' + ex + ' ' + ye + ' L' + (ex + 4) + ' ' + (ye - 5 * dr);
      }
    } else {
      const upper = cy(A) <= cy(B) ? A : B,
        lower = upper === A ? B : A,
        lo = Math.max(L(A), L(B)),
        hi = Math.min(Rr(A), Rr(B));
      if (Math.abs(cy(A) - cy(B)) < 1) {
        const l = Rr(A) < L(B) ? A : B,
          r = l === A ? B : A;
        d = 'M' + Rr(l) + ' ' + cy(l) + ' L' + L(r) + ' ' + cy(r);
      } else if (hi >= lo) {
        const x = (lo + hi) / 2;
        d = 'M' + x + ' ' + (cy(upper) + hh(upper)) + ' L' + x + ' ' + (cy(lower) - hh(lower));
      } else {
        const l = Rr(A) < L(B) ? A : B,
          r = l === A ? B : A,
          xm = (Rr(l) + L(r)) / 2;
        d = 'M' + Rr(l) + ' ' + cy(l) + ' C' + xm + ' ' + cy(l) + ' ' + xm + ' ' + cy(r) + ' ' + L(r) + ' ' + cy(r);
      }
    }
    const cls = arrow
      ? 'edge ' + (ty === 'descendant' ? 'desc' : 'pc') + ln + dim
      : ty === 'spouse'
        ? 'edge spouse' + ln + dim
        : 'edge link' + ln + dim;
    const bad = index.issueEdges && index.issueEdges.has(e.id);
    let st = '';
    if (arrow && !ln) {
      const o = state.lineStyles[ty === 'descendant' ? 'desc' : 'pc'];
      if (!(o && isHexColor(o.color))) st = ' style="stroke:var(--ink);opacity:.7"';
    }
    if (ty === 'spouse' && !ln) {
      const o = state.lineStyles.spouse;
      st =
        ' style="stroke:' + (o && isHexColor(o.color) ? o.color : '#d64545') + ';stroke-dasharray:none;stroke-width:2"';
    }
    if (bad) st = ' style="stroke:var(--warn);stroke-dasharray:4 3;stroke-width:2;opacity:1"';
    out += '<path class="' + cls + '"' + st + ' d="' + d + '"/>';
    n++;
    if (arrow && head)
      out +=
        '<path class="' +
        cls +
        '" style="stroke-dasharray:none' +
        (bad ? ';stroke:var(--warn);stroke-width:2;opacity:1' : st ? ';stroke:var(--ink);opacity:.7' : '') +
        '" d="' +
        head +
        '"/>';
  });
  return out ? '<g class="tl-ar">' + out + '</g>' : '';
}
function drawTimeline() {
  const wrap = $('#gwrap');
  const W = Math.max(200, wrap.clientWidth || 700);
  if (UI.tlFocus && !(UI.tlFocusK === 'event' ? index.events : index.nodes).has(UI.tlFocus)) UI.tlFocus = null;
  const { groups, total, items } = buildTimelineGroups();
  const t0 = UI.tl.t0,
    t1 = UI.tl.t1,
    span = t1 - t0;
  const X = p => ((p - t0) / span) * W;
  const body = $('#gbody'),
    vh = body.clientHeight || 400;
  let place = [],
    rowsN = 0,
    hdrs = [],
    fo = null; /* place: boxes with .row and .y */
  if (UI.tlFocus) {
    fo = focusTimelineLayout(
      items.map(x => timelineBox(x, X)),
      W
    );
    if (fo) {
      const R = Math.max(-fo.lo, fo.hi, Math.ceil(vh / 2 / TIMELINE_ROW_HEIGHT) + 1);
      fo.R = R;
      rowsN = 2 * R + 1;
      fo.boxes.forEach(o => {
        o.y = (R + o.row) * TIMELINE_ROW_HEIGHT;
      });
      place = fo.boxes;
    }
  }
  if (!fo) {
    let r0 = 0;
    groups.forEach(g => {
      const hd = UI.group !== 'none' && UI.group !== 'lineage';
      if (hd) {
        hdrs.push({ g: g, y: r0 * TIMELINE_ROW_HEIGHT });
        r0++;
      }
      if (hd && UI.gc[g.key]) return;
      let bs = g.items.map(x => timelineBox(x, X)),
        n;
      if (UI.group === 'lineage') {
        n = bs.length;
        bs.forEach((o, i) => {
          o.row = i;
        });
      } /* lineage order: one row each, in tree order */
      else {
        bs.sort((a, b) => a.a - b.a || a.it.s - b.it.s);
        n = packRows(bs);
      }
      bs.forEach(o => {
        o.y = (r0 + o.row) * TIMELINE_ROW_HEIGHT;
        place.push(o);
      });
      r0 += n;
    });
    rowsN = Math.max(r0, 1);
  }
  const Hh = rowsN * TIMELINE_ROW_HEIGHT;
  const step = niceAxisStep(span / (W / 105));
  let grid = '',
    axis = '';
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) {
    const x = X(t).toFixed(1);
    grid += '<line class="g-grid" x1="' + x + '" x2="' + x + '" y1="0" y2="' + Hh + '"/>';
    axis +=
      '<line class="g-grid" x1="' +
      x +
      '" x2="' +
      x +
      '" y1="22" y2="34"/><text class="g-ax" x="' +
      (+x + 4) +
      '" y="18">' +
      axisYearLabel(t) +
      '</text>';
  }
  let marks = '';
  if (t0 < 0 && t1 > 0) {
    const x = X(0);
    marks += '<line class="g-era" x1="' + x + '" x2="' + x + '" y1="0" y2="' + Hh + '"/>';
    axis += '<line class="g-era" x1="' + x + '" x2="' + x + '" y1="0" y2="34"/>';
  }
  if (TODAY > t0 && TODAY < t1) {
    const x = X(TODAY);
    marks +=
      '<line class="g-today" x1="' +
      x +
      '" x2="' +
      x +
      '" y1="0" y2="' +
      Hh +
      '"/><text class="g-tl" x="' +
      (x + 4) +
      '" y="11">Today</text>';
  }
  let defs = '',
    bands = '',
    shapes = '',
    gi = 0;
  if (fo) {
    const xa = X(fo.fs),
      xb = Math.max(X(fo.fe), xa + 2);
    bands +=
      '<rect class="g-life" x="' +
      xa +
      '" y="0" width="' +
      (xb - xa) +
      '" height="' +
      Hh +
      '"/><rect class="g-mid" x="0" y="' +
      fo.R * TIMELINE_ROW_HEIGHT +
      '" width="' +
      W +
      '" height="' +
      TIMELINE_ROW_HEIGHT +
      '"/>';
  }
  hdrs.forEach(h => {
    bands +=
      '<g data-gkey="' +
      esc(h.g.key) +
      '" class="g-hd"><rect class="g-band" x="0" y="' +
      h.y +
      '" width="' +
      W +
      '" height="' +
      TIMELINE_ROW_HEIGHT +
      '"/>' +
      (h.g.color
        ? '<circle cx="14" cy="' + (h.y + TIMELINE_ROW_HEIGHT / 2) + '" r="4" style="fill:' + esc(h.g.color) + '"/>'
        : '') +
      '<text class="g-gt" x="' +
      (h.g.color ? 24 : 10) +
      '" y="' +
      (h.y + TIMELINE_ROW_HEIGHT / 2 + 4) +
      '">' +
      (UI.gc[h.g.key] ? '▸ ' : '▾ ') +
      esc(h.g.name) +
      '  <tspan class="g-ct">' +
      h.g.items.length +
      '</tspan></text></g>';
  });
  const selId = UI.sel,
    famSet = UI.famFocus ? index.fam.get(UI.famFocus) || new Set() : null;
  place.forEach(o => {
    const it = o.it,
      y = o.y,
      cy = y + TIMELINE_ROW_HEIGHT / 2,
      col = esc(itemColor(it));
    if (o.b < -20 || o.a > W + 20) return;
    const cls =
      (o.dim || (famSet && !famSet.has(it.id)) ? ' dim' : '') +
      (selId === it.id ? ' sel' : '') +
      (o.focus ? ' foc' : '') +
      (o.k === 'node' && index.issueNodes.has(it.id) ? ' warn' : '');
    const data = ' data-k="' + o.k + '" data-id="' + it.id + '"';
    if (!o.has2) {
      const est = it.sEst,
        x1 = o.x1,
        pts = x1 + ',' + (cy - 7) + ' ' + (x1 + 7) + ',' + cy + ' ' + x1 + ',' + (cy + 7) + ' ' + (x1 - 7) + ',' + cy;
      shapes +=
        '<g class="it' +
        cls +
        '" style="--c:' +
        col +
        '"' +
        data +
        '>' +
        (est ? '<circle class="halo" cx="' + x1 + '" cy="' + cy + '" r="11"/>' : '') +
        '<polygon class="pt' +
        (est ? ' est' : '') +
        (o.k === 'event' ? ' ev' : '') +
        '" points="' +
        pts +
        '"/><text class="g-nm out" x="' +
        (x1 + 12) +
        '" y="' +
        (cy + 4) +
        '">' +
        esc(o.nm) +
        '</text></g>';
      return;
    }
    const x1 = o.x1,
      w = o.w;
    let fill = '';
    if (it.sEst || it.eEst) {
      const f = Math.min(0.45, 60 / w),
        id = 'gr' + gi++;
      defs +=
        '<linearGradient id="' +
        id +
        '" gradientUnits="userSpaceOnUse" x1="' +
        x1 +
        '" x2="' +
        (x1 + w) +
        '" y1="0" y2="0" style="--c:' +
        col +
        '">' +
        (it.sEst
          ? '<stop class="gs" offset="0" stop-opacity="0"/><stop class="gs" offset="' + f + '" stop-opacity="1"/>'
          : '<stop class="gs" offset="0" stop-opacity="1"/>') +
        (it.eEst
          ? '<stop class="gs" offset="' + (1 - f) + '" stop-opacity="1"/><stop class="gs" offset="1" stop-opacity="0"/>'
          : '<stop class="gs" offset="1" stop-opacity="1"/>') +
        '</linearGradient>';
      fill =
        ';fill:url(#' +
        id +
        ')'; /* inline style, because the stylesheet's solid .bar fill would override a fill attribute */
    }
    const tx = o.inside ? Math.min(Math.max(x1 + o.ps, 0) + 6, x1 + w - o.pe - o.tw - 6) : x1 + w + 5;
    shapes +=
      '<g class="it' +
      cls +
      '" style="--c:' +
      col +
      '"' +
      data +
      '><rect class="bar' +
      (it.sEst || it.eEst ? '' : ' exact') +
      (o.k === 'event' ? ' ev' : '') +
      '" style="' +
      (fill ? fill.slice(1) : '') +
      '" x="' +
      x1 +
      '" y="' +
      (y + (TIMELINE_ROW_HEIGHT - TIMELINE_BAR_HEIGHT) / 2) +
      '" width="' +
      w +
      '" height="' +
      TIMELINE_BAR_HEIGHT +
      '" rx="3"/>' +
      '<text class="g-nm ' +
      (o.inside ? 'in' : 'out') +
      '"' +
      (o.inside ? ' style="fill:' + textColorOn(itemColor(it)) + '"' : '') +
      ' x="' +
      tx +
      '" y="' +
      (cy + 4) +
      '">' +
      esc(o.nm) +
      '</text></g>';
  });
  const chart = $('#gchart');
  chart.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
  chart.setAttribute('height', Hh);
  chart.innerHTML = '<defs>' + defs + '</defs>' + bands + grid + marks + timelineConnections(place, W, fo) + shapes;
  const lk = $('#btnLinks');
  if (lk) {
    lk.classList.toggle('on', UI.tlLinks);
    lk.setAttribute('aria-pressed', UI.tlLinks);
  }
  const ax = $('#gaxis');
  ax.setAttribute('viewBox', '0 0 ' + W + ' 34');
  ax.innerHTML = axis;
  $('#ghead').style.paddingRight = Math.max(0, body.offsetWidth - body.clientWidth) + 'px';
  if (fo && UI.tlScroll) {
    UI.tlScroll = false;
    body.scrollTop = Math.max(0, fo.R * TIMELINE_ROW_HEIGHT + TIMELINE_ROW_HEIGHT / 2 - vh / 2);
  }
  const bn = $('#tlBanner'),
    F = UI.tlFocus && (UI.tlFocusK === 'event' ? index.events : index.nodes).get(UI.tlFocus);
  bn.removeAttribute('data-act');
  bn.removeAttribute('title');
  bn.classList.remove('min');
  if (UI.tlMsg) {
    bn.hidden = false;
    bn.innerHTML = esc(UI.tlMsg);
  } else if (F && fo) {
    bn.hidden = false;
    bn.dataset.act = 'tl-bn';
    bn.title = UI.tlBnMin ? 'Click to expand' : 'Click to shrink to one line';
    bn.classList.toggle('min', UI.tlBnMin);
    bn.innerHTML = UI.tlBnMin
      ? '<button class="bn-tg" data-act="tl-bn" aria-expanded="false" aria-label="Show the full message: timeline centred on ' +
        esc(F.name) +
        '">Centred on <b>' +
        esc(F.name) +
        '</b><span class="chev" aria-hidden="true">▾</span></button>'
      : '<button class="bn-tg" data-act="tl-bn" aria-expanded="true" aria-label="Shrink this message to one line"><span class="chev" aria-hidden="true">▴</span></button>Centred on <b>' +
        esc(F.name) +
        '</b> <span class="sub">' +
        esc(dateSpanText(F)) +
        '</span><span class="sub">Faded: no shared years and not closely related</span><button class="btn sm" data-act="tl-unfocus">Show everyone</button>';
  } else if (UI.famFocus && index.famById.has(UI.famFocus)) {
    const gf = index.famById.get(UI.famFocus);
    bn.hidden = false;
    bn.innerHTML =
      'Highlighting <b>' +
      esc(gf.name) +
      '</b> <span class="sub">' +
      (index.fam.get(gf.id) || new Set()).size +
      ' people. Everyone else is faded.</span><button class="btn sm" data-act="fam-focus" data-id="' +
      gf.id +
      '">Show everyone</button>';
  } else bn.hidden = true;
  const empty = $('#gempty');
  if (empty) empty.remove();
  if (!total) {
    const d = document.createElement('div');
    d.id = 'gempty';
    d.className = 'empty';
    d.innerHTML =
      '<b>Nothing to chart yet</b>Give a person or an event a start year and it appears here. Items without a date stay off the timeline.';
    $('#gwrap').appendChild(d);
    d.style.position = 'absolute';
    d.style.inset = '0';
  }
  const dated = state.nodes.filter(n => n.s != null).length;
  $('#gcount').textContent =
    dated +
    ' of ' +
    state.nodes.length +
    ' people and ' +
    state.events.filter(e => e.s != null).length +
    ' events have dates';
}
const datedYearRange = () => {
  const ps = [];
  state.nodes.concat(state.events).forEach(i => {
    if (i.s != null) {
      ps.push(i.s);
      if (i.e != null) ps.push(i.e);
    }
  });
  return ps.length ? [Math.min.apply(null, ps), Math.max.apply(null, ps)] : [-4026, TODAY];
};
function fitTimelineToData() {
  const b = datedYearRange();
  const pad = Math.max(20, (b[1] - b[0]) * 0.04);
  UI.tl = { t0: b[0] - pad, t1: b[1] + pad + (b[1] - b[0]) * 0.02 };
}
function zoomTimeline(factor, centerPx) {
  const W = $('#gwrap').clientWidth || 700,
    t = UI.tl,
    span = t.t1 - t.t0;
  const c = centerPx == null ? W / 2 : centerPx;
  const pivot = t.t0 + (c / W) * span;
  const ns = clamp(span / factor, 15, 6800);
  let a = pivot - (c / W) * ns;
  a = clamp(a, -4600, 2200 - ns);
  UI.tl = { t0: a, t1: a + ns };
  drawTimeline();
}
function panTimeline(years) {
  const t = UI.tl,
    span = t.t1 - t.t0;
  let a = clamp(t.t0 + years, -4600, 2200 - span);
  UI.tl = { t0: a, t1: a + span };
  drawTimeline();
}
(function () {
  const wrap = $('#gwrap');
  let st = null;
  const ptrs = new Map();
  let pinch = null;
  wrap.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX });
    try {
      wrap.setPointerCapture(e.pointerId);
    } catch (_) {}
    if (ptrs.size === 1) st = { x: e.clientX, t0: UI.tl.t0, moved: false, target: e.target };
    else if (ptrs.size === 2) {
      const p = Array.from(ptrs.values());
      pinch = { d: Math.abs(p[0].x - p[1].x) || 1 };
      if (st) st.moved = true;
    }
  });
  wrap.addEventListener('pointermove', e => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX });
    if (ptrs.size === 2 && pinch) {
      const p = Array.from(ptrs.values());
      const d = Math.abs(p[0].x - p[1].x) || 1;
      const r = wrap.getBoundingClientRect();
      zoomTimeline(d / pinch.d, (p[0].x + p[1].x) / 2 - r.left);
      pinch.d = d;
      return;
    }
    if (st) {
      const dx = e.clientX - st.x;
      if (!st.moved && Math.abs(dx) > 5) {
        st.moved = true;
        wrap.classList.add('drag');
      }
      if (st.moved) {
        const W = wrap.clientWidth || 700,
          span = UI.tl.t1 - UI.tl.t0;
        let a = clamp(st.t0 - (dx / W) * span, -4600, 2200 - span);
        UI.tl = { t0: a, t1: a + span };
        drawTimeline();
      }
      return;
    }
    showTooltipFor(e);
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    wrap.classList.remove('drag');
    if (ptrs.size < 2) pinch = null;
    if (st && !st.moved && ptrs.size === 0) {
      const gh = st.target.closest && st.target.closest('[data-gkey]');
      if (gh) {
        UI.gc[gh.dataset.gkey] = !UI.gc[gh.dataset.gkey];
        drawTimeline();
      } else {
        const el = st.target.closest && st.target.closest('[data-id]');
        if (el) selectItem(el.dataset.k, el.dataset.id);
      }
    }
    if (ptrs.size === 0) st = null;
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.addEventListener('pointerleave', () => {
    $('#tip').hidden = true;
  });
  let gk = 1;
  wrap.addEventListener('gesturestart', e => {
    e.preventDefault();
    gk = 1;
  });
  wrap.addEventListener('gesturechange', e => {
    e.preventDefault();
    const r = wrap.getBoundingClientRect();
    const f = e.scale / gk;
    gk = e.scale;
    if (isFinite(f) && f > 0) zoomTimeline(f, e.clientX - r.left);
  });
  wrap.addEventListener('gestureend', e => {
    e.preventDefault();
  });
  wrap.addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = wrap.getBoundingClientRect();
        zoomTimeline(Math.exp(-clamp(e.deltaY, -40, 40) * 0.012), e.clientX - r.left);
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const W = wrap.clientWidth || 700;
        panTimeline(((e.deltaX || e.deltaY) / W) * (UI.tl.t1 - UI.tl.t0));
      }
    },
    { passive: false }
  );
})();
function showTooltipFor(e) {
  const el = e.target.closest && e.target.closest('[data-id]');
  const tip = $('#tip');
  if (!el || !el.dataset.k) {
    tip.hidden = true;
    return;
  }
  const it = (el.dataset.k === 'event' ? index.events : index.nodes).get(el.dataset.id);
  if (!it) {
    tip.hidden = true;
    return;
  }
  tip.innerHTML =
    '<b>' +
    esc(it.name) +
    '</b><small>' +
    esc(dateSpanText(it)) +
    (durationText(it) ? ' · ' + durationText(it) : '') +
    '</small>' +
    (it.lane ? '<small>' + esc(it.lane) + '</small>' : '');
  tip.hidden = false;
  const w = tip.offsetWidth;
  tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px';
  tip.style.top = e.clientY + 16 + 'px';
}

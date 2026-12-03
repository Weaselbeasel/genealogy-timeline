/* ---------- Tree layout ---------- */
/* Row density: comfortable is the original look. Compact and dense shrink the rows, text and gaps so large trees fit. */
const DENS = {
  comfortable: {
    H: 34,
    ROW: 42,
    GAPX: 38,
    fs: 12,
    tfs: 10,
    tx: 19,
    dx: 9,
    dr: 3,
    ds: 8,
    tr: 8,
    bh: 18,
    chw: 6.7,
    minW: 76,
    sub: true,
  },
  compact: {
    H: 24,
    ROW: 28,
    GAPX: 26,
    fs: 11,
    tfs: 9.5,
    tx: 15,
    dx: 7,
    dr: 2.5,
    ds: 6,
    tr: 7,
    bh: 16,
    chw: 6.0,
    minW: 56,
    sub: false,
  },
  dense: {
    H: 18,
    ROW: 20,
    GAPX: 18,
    fs: 10,
    tfs: 9,
    tx: 12,
    dx: 6,
    dr: 2,
    ds: 5,
    tr: 6,
    bh: 14,
    chw: 5.5,
    minW: 46,
    sub: false,
  },
};
let DS = DENS.comfortable,
  H = 34,
  ROW = 42,
  GAPX = 38;
const TG = () => DS.tr * 2 + 4;
function setDensity(k) {
  DS = DENS[k] || DENS.comfortable;
  H = DS.H;
  ROW = DS.ROW;
  GAPX = DS.GAPX;
  const s = $('#treeSvg');
  s.style.setProperty('--nfs', DS.fs + 'px');
  s.style.setProperty('--tfs', DS.tfs + 'px');
}
const nodeW = n => {
  const a = Math.min(dispName(n).length, 30) * DS.chw + DS.tx + 13;
  const b = DS.sub && n.s != null ? spanText(n).length * 5.8 + 30 : 0;
  return Math.round(Math.max(DS.minW, a, b));
};
const trunc = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
let L = null,
  FC = new Map(),
  FK = null;
const famById = id => M && M.famById && M.famById.get(id);
/* Starting people of collapsed families fold into one bubble carrying the family's name. */
function famCollapseMap() {
  const m = new Map();
  S.families
    .slice()
    .sort((a, b) => M.famDepth.get(a.id) - M.famDepth.get(b.id))
    .forEach(f => {
      if (S.famCollapsed.includes(f.id) || (UI.famLevel && M.famDepth.get(f.id) === UI.famLevel))
        f.origins.forEach(o => {
          if (M.nodes.has(o) && !m.has(o)) m.set(o, f.id);
        });
    });
  return m;
}
function famKeep() {
  const f = UI.famFocus && M.fam.get(UI.famFocus);
  if (!f) return null;
  const k = new Set(f);
  f.forEach(id => {
    (M.kids.get(id) || []).forEach(c => {
      const t = M.treeType.get(c);
      if (t === 'spouse' || t === 'link') k.add(c);
    });
  });
  return k;
}
const dispName = n => {
  const fid = FC.get(n.id);
  if (fid && M.fam.has(fid)) {
    const f = famById(fid);
    return f.name + ' \u00b7 ' + M.fam.get(fid).size;
  }
  return n.name || '';
};
const colDelta = id => {
  const ty = M.treeType.get(id);
  return ty === 'child' || ty === 'legal' || ty === 'descendant' || ty === 'census' ? 1 : ty === 'reverse' ? -1 : 0;
};
function layout() {
  FC = famCollapseMap();
  FK = famKeep();
  const forced = forceOpen();
  const gen = UI.cols === 'gen';
  const pos = new Map(),
    vis = [];
  let y = 0;
  /* Pass 1: decide each visible node's column and how its children group. In generation mode a married-in person's own
     family (rev) sits one column to the left, spouses and links (same) share the column, children (cen) go one right. */
  function build(n, col) {
    const all = (M.kids.get(n.id) || []).filter(k => !FK || FK.has(k));
    if (gen && hasGen(n)) col = n.gen;
    const o = { n: n, d: col, w: nodeW(n), y: 0, x: 0, has: all.length > 0, col: false, rev: [], cen: [], same: [] };
    pos.set(n.id, o);
    vis.push(o);
    if (!o.has || (((!FK && COL.has(n.id)) || FC.has(n.id)) && !forced.has(n.id))) {
      o.col = o.has;
      return o;
    }
    all.forEach(k => {
      const kn = M.nodes.get(k);
      if (gen && M.treeType.get(k) === 'reverse') o.rev.push(build(kn, col - 1));
      else if (gen && colDelta(k) === 0) o.same.push(build(kn, col));
      else o.cen.push(build(kn, gen ? col + colDelta(k) : col + 1));
    });
    return o;
  }
  const tops = (FK ? S.nodes.filter(n => FK.has(n.id) && !(M.par.has(n.id) && FK.has(M.par.get(n.id)))) : roots()).map(
    r => build(r, FK && gen ? genOf(r.id) : 0)
  );
  if (UI.pack) {
    /* Pass 2 (packed): every branch keeps, per column, the highest and lowest row it uses. A branch slides up until it
       only just clears the branches before it in the columns they share, so a thin early branch can sit in the empty
       rows beside a tall later one. Brothers and sisters keep their order. */
    const place = (AC, group, prev) => {
      group.forEach(k => {
        const C = packNode(k);
        let s = -Infinity;
        C.forEach((tb, c) => {
          const a = AC.get(c);
          if (a) {
            const need = a[1] + ROW - tb[0];
            if (need > s) s = need;
          }
        });
        if (prev !== null && prev + ROW > s) s = prev + ROW;
        if (s === -Infinity) s = 0;
        k.y = s;
        C.forEach((tb, c) => {
          const a = AC.get(c),
            t0 = tb[0] + s,
            b0 = tb[1] + s;
          if (a) {
            if (t0 < a[0]) a[0] = t0;
            if (b0 > a[1]) a[1] = b0;
          } else AC.set(c, [t0, b0]);
        });
        prev = s;
      });
    };
    const packNode = o => {
      if (!o.has || o.col) return new Map([[o.d, [0, 0]]]);
      const AC = new Map();
      place(AC, o.rev, null);
      place(AC, o.cen, null);
      let py = 0;
      if (o.cen.length) py = (o.cen[0].y + o.cen[o.cen.length - 1].y) / 2;
      else if (o.rev.length) py = (o.rev[0].y + o.rev[o.rev.length - 1].y) / 2;
      const a = AC.get(o.d);
      if (a && py > a[0] - ROW && py < a[1] + ROW) {
        const up = a[0] - ROW,
          dn = a[1] + ROW;
        py = Math.abs(py - up) <= Math.abs(dn - py) ? up : dn;
      }
      if (a) {
        if (py < a[0]) a[0] = py;
        if (py > a[1]) a[1] = py;
      } else AC.set(o.d, [py, py]);
      place(AC, o.same, py);
      o.rev.concat(o.cen, o.same).forEach(k => {
        k.y -= py;
      });
      const out = new Map();
      AC.forEach((tb, c) => out.set(c, [tb[0] - py, tb[1] - py]));
      return out;
    };
    place(new Map(), tops, null);
    const abs = (o, base) => {
      o.y += base;
      o.rev.concat(o.cen, o.same).forEach(k => abs(k, o.y));
    };
    tops.forEach(r => abs(r, 0));
    let lo = Infinity,
      hi = -Infinity;
    vis.forEach(o => {
      if (o.y < lo) lo = o.y;
      if (o.y > hi) hi = o.y;
    });
    if (vis.length) {
      vis.forEach(o => {
        o.y -= lo;
      });
      y = hi - lo + ROW;
    }
  } else {
    /* Pass 2 (spaced): one row per leaf, branches stacked top to bottom, parents centred on their children. */
    const seq = o => {
      if (!o.has || o.col) {
        o.y = y;
        y += ROW;
        return;
      }
      o.rev.forEach(seq);
      if (gen) {
        if (!o.cen.length) {
          o.y = y;
          y += ROW;
        }
        o.cen.forEach(seq);
        if (o.cen.length) o.y = (o.cen[0].y + o.cen[o.cen.length - 1].y) / 2;
        o.same.forEach(seq);
      } else {
        o.cen.forEach(seq);
        o.y = (o.cen[0].y + o.cen[o.cen.length - 1].y) / 2;
      }
    };
    tops.forEach(r => {
      seq(r);
      y += ROW * 0.4;
    });
  }
  const minC = vis.length
    ? Math.min.apply(
        null,
        vis.map(o => o.d)
      )
    : 0;
  vis.forEach(o => {
    o.d -= minC;
  });
  const widths = [];
  vis.forEach(o => {
    widths[o.d] = Math.max(widths[o.d] || 0, o.w + (o.has ? TG() + 26 : 0));
  });
  for (let i = 0; i < widths.length; i++) if (widths[i] == null) widths[i] = 0;
  const xs = [0];
  for (let d = 1; d < widths.length; d++) xs[d] = xs[d - 1] + widths[d - 1] + GAPX;
  vis.forEach(o => {
    o.x = xs[o.d];
  });
  /* Safety net: whatever the branch shapes, no two nodes in a column may sit closer than one row. */
  const cols = {};
  vis.forEach((o, i) => {
    o.i = i;
    (cols[o.d] = cols[o.d] || []).push(o);
  });
  Object.keys(cols).forEach(c => {
    const list = cols[c].sort((p, q) => p.y - q.y || p.i - q.i);
    for (let i = 1; i < list.length; i++) {
      if (list[i].y < list[i - 1].y + ROW) list[i].y = list[i - 1].y + ROW;
    }
    const last = list[list.length - 1];
    if (last.y + ROW > y) y = last.y + ROW;
  });
  const W = widths.length ? xs[xs.length - 1] + widths[widths.length - 1] : 0;
  return { pos: pos, vis: vis, W: W, H: y, xs: xs, minC: minC, widths: widths, h: H };
}
function visAnc(id) {
  let c = id,
    g = 0;
  while (c && !L.pos.has(c) && g++ < 200) c = M.par.get(c);
  return c;
}
function treePath(a, b) {
  const x1 = a.x + a.w + TG(),
    y1 = a.y,
    x2 = b.x,
    y2 = b.y,
    m = x1 + (x2 - x1) * 0.5;
  return 'M' + x1 + ' ' + y1 + 'C' + m + ' ' + y1 + ' ' + m + ' ' + y2 + ' ' + x2 + ' ' + y2;
}
/* Same column (a spouse beside their partner): drop down a gutter just left of the column and step in. */
function samePath(a, b) {
  const gx = a.x - Math.max(6, GAPX * 0.4);
  return 'M' + a.x + ' ' + a.y + 'H' + gx + 'V' + b.y + 'H' + b.x;
}
function crossPath(a, b) {
  const ay = a.y,
    by = b.y;
  if (a.x + a.w < b.x - 10) {
    const x1 = a.x + a.w + (a.has && !a.col ? TG() : 0),
      x2 = b.x,
      dx = (x2 - x1) / 2;
    return 'M' + x1 + ' ' + ay + 'C' + (x1 + dx) + ' ' + ay + ' ' + (x2 - dx) + ' ' + by + ' ' + x2 + ' ' + by;
  }
  if (b.x + b.w < a.x - 10) {
    const x1 = a.x,
      x2 = b.x + b.w + (b.has && !b.col ? TG() : 0),
      dx = (x1 - x2) / 2;
    return 'M' + x1 + ' ' + ay + 'C' + (x1 - dx) + ' ' + ay + ' ' + (x2 + dx) + ' ' + by + ' ' + x2 + ' ' + by;
  }
  const x1 = a.x + a.w,
    x2 = b.x + b.w,
    bx = Math.max(x1, x2) + 70;
  return 'M' + x1 + ' ' + ay + 'C' + bx + ' ' + ay + ' ' + bx + ' ' + by + ' ' + x2 + ' ' + by;
}
function drawTree() {
  reindex();
  dcMemo.clear();
  L = layout();
  const selPath = new Set();
  if (UI.kind === 'node' && UI.sel) {
    selPath.add(UI.sel);
    ancestors(UI.sel).forEach(a => selPath.add(a));
  }
  const f = filtersOn();
  let eh = '';
  S.edges.forEach(e => {
    if (!M.treeEdge.has(e.id)) return;
    const pf = M.par.get(e.b) === e.a,
      a = L.pos.get(pf ? e.a : e.b),
      b = L.pos.get(pf ? e.b : e.a);
    if (!a || !b || a.col) return;
    const ty = M.treeType.get(pf ? e.b : e.a);
    const cls = ['edge'];
    if (ty === 'child' || ty === 'legal') cls.push('pc');
    if (ty === 'spouse') cls.push('spouse');
    if (ty === 'link') cls.push('link');
    if (ty === 'reverse') cls.push('anc');
    if (ty === 'descendant') cls.push('desc');
    if (e.line && lineById(e.line)) cls.push('ln-' + e.line);
    if (selPath.has(e.a) && selPath.has(e.b)) cls.push('hl');
    if (f && !(itemMatches(a.n) || itemMatches(b.n))) cls.push('dim');
    eh +=
      '<path class="' +
      cls.join(' ') +
      '" d="' +
      (b.d > a.d ? treePath(a, b) : b.d < a.d ? crossPath(a, b) : samePath(a, b)) +
      '"/>';
  });
  S.edges.forEach(e => {
    if (M.treeEdge.has(e.id) || !M.nodes.has(e.a) || !M.nodes.has(e.b)) return;
    const ia = visAnc(e.a),
      ib = visAnc(e.b);
    if (!ia || !ib || ia === ib) return;
    const a = L.pos.get(ia),
      b = L.pos.get(ib);
    const cls = ['edge', 'x', e.type === 'child' ? 'pc' : e.type === 'descendant' ? 'desc' : e.type];
    if (e.line && lineById(e.line)) cls.push('ln-' + e.line);
    eh += '<path class="' + cls.join(' ') + '" d="' + crossPath(a, b) + '"/>';
  });
  M.cens.forEach(c => {
    const a = L.pos.get(c[0]),
      b = L.pos.get(c[1]);
    if (!a || !b || a.col) return;
    eh +=
      '<path class="edge link census" d="' +
      (b.d > a.d ? treePath(a, b) : b.d < a.d ? crossPath(a, b) : samePath(a, b)) +
      '"/>';
  });
  $('#gEdges').innerHTML = eh;
  let nh = '';
  L.vis.forEach(o => {
    const n = o.n,
      dated = n.s != null,
      hit = f && itemMatches(n);
    const cls = ['nd', 'k-' + n.kind];
    if (n.genEst) cls.push('gest');
    if (FC.has(n.id)) cls.push('fb');
    if (FK && !(M.fam.get(UI.famFocus) || new Set()).has(n.id)) cls.push('dim');
    if (dated) cls.push('dated');
    if (UI.kind === 'node' && UI.sel === n.id) cls.push('sel');
    if (f && !hit) cls.push('dim');
    if (hit) cls.push('hit');
    let g =
      '<g class="' +
      cls.join(' ') +
      '" data-id="' +
      n.id +
      '" transform="translate(' +
      o.x +
      ' ' +
      (o.y - H / 2) +
      ')"><title>' +
      esc(
        dispName(n) +
          (dated ? ' (' + spanText(n) + ')' : '') +
          (M.famOf.has(n.id) && !FC.has(n.id) ? ' \u00b7 ' + famById(M.famOf.get(n.id)).name : '')
      ) +
      '</title>';
    const ftid = FC.get(n.id) || M.famOf.get(n.id),
      ft = ftid && UI.famTint ? famById(ftid) : null;
    const cst =
      n.color && /^#[0-9a-f]{3,8}$/i.test(n.color)
        ? ' style="stroke:color-mix(in srgb,' + n.color + ' var(--lift-inv),#fff var(--lift));stroke-width:2.2"'
        : '';
    g += '<rect class="pill"' + cst + ' width="' + o.w + '" height="' + H + '" rx="' + H / 2 + '"/>';
    if (ft)
      g +=
        '<rect class="famtint" width="' +
        o.w +
        '" height="' +
        H +
        '" rx="' +
        H / 2 +
        '" style="fill:' +
        esc(ft.color) +
        ';opacity:' +
        (FC.has(n.id) ? 0.4 : 0.2) +
        '"/>';
    const ins = H > 28 ? 3 : 2;
    if (M.issueNodes.has(n.id)) g += '<text class="wb" x="' + (o.w - 4) + '" y="3">\u26a0</text>';
    const cs = n.circles.filter(c => M.circles.has(c)).slice(0, 3);
    cs.forEach((c, i) => {
      g +=
        '<circle cx="' +
        DS.dx +
        '" cy="' +
        (H / 2 + (i - (cs.length - 1) / 2) * DS.ds) +
        '" r="' +
        DS.dr +
        '" fill="' +
        esc(M.circles.get(c).color) +
        '"/>';
    });
    const two = dated && DS.sub;
    g +=
      '<text x="' +
      DS.tx +
      '" y="' +
      (two ? 14 : H / 2 + DS.fs * 0.34) +
      '">' +
      esc(trunc(dispName(n), 30)) +
      '</text>';
    if (two) g += '<text class="sub" x="' + DS.tx + '" y="26">' + esc(spanText(n)) + '</text>';
    g += '</g>';
    if (o.has) {
      if (o.col) {
        const t = '+' + descCount(n.id),
          w = 12 + t.length * DS.tfs * 0.62,
          bh = DS.bh;
        g +=
          '<g class="tg" data-tg="' +
          n.id +
          '" transform="translate(' +
          (o.x + o.w + 4) +
          ' ' +
          (o.y - bh / 2) +
          ')"><rect width="' +
          w +
          '" height="' +
          bh +
          '" rx="' +
          bh / 2 +
          '"/><text x="' +
          w / 2 +
          '" y="' +
          (bh / 2 + DS.tfs * 0.35) +
          '">' +
          t +
          '</text></g>';
      } else
        g +=
          '<g class="tg" data-tg="' +
          n.id +
          '" transform="translate(' +
          (o.x + o.w + 4 + DS.tr) +
          ' ' +
          o.y +
          ')"><circle r="' +
          DS.tr +
          '"/><text y="' +
          DS.tfs * 0.35 +
          '">−</text></g>';
    }
    nh += g;
  });
  if (UI.cols === 'gen' && L.xs) {
    L.xs.forEach((x, i) => {
      if (L.widths[i])
        nh += '<text class="colh" x="' + x + '" y="' + -(H / 2 + 9) + '">GEN ' + (i + L.minC) + '</text>';
    });
  }
  $('#gNodes').innerHTML = nh;
  $('#tEmpty').hidden = S.nodes.length > 0;
  const bn = $('#famBanner');
  const ff = UI.famFocus && famById(UI.famFocus);
  if (ff) {
    bn.hidden = false;
    bn.innerHTML =
      'Showing only <b>' +
      esc(ff.name) +
      '</b><button class="btn sm" data-act="fam-focus" data-id="' +
      ff.id +
      '">Show everyone</button>';
  } else bn.hidden = true;
  renderFams();
  applyTree();
}
function applyTree() {
  const t = UI.tree;
  if (!isFinite(t.x) || !isFinite(t.y) || !isFinite(t.k) || !(t.k > 0)) {
    UI.tree = { x: 24, y: 24, k: 0.85 };
  } else if (L) {
    const b = treeBox(),
      m = 90;
    t.x = Math.max(m - L.W * t.k, Math.min(t.x, b.w - m));
    t.y = Math.max(m - (L.H + 30) * t.k, Math.min(t.y, b.h - m));
  }
  $('#vp').setAttribute('transform', 'translate(' + t.x + ' ' + t.y + ') scale(' + t.k + ')');
}
const treeBox = () => {
  const s = $('#treeSvg');
  return { w: s.clientWidth || 900, h: s.clientHeight || 600 };
};
function fitTree() {
  if (!L) return;
  const b = treeBox();
  const k = clamp(Math.min(b.w / (L.W + 60), b.h / (L.H + 40), 1), 0.06, 1);
  UI.tree = { k: k, x: (b.w - L.W * k) / 2, y: (b.h - L.H * k) / 2 + 0 };
  applyTree();
}
function centerOn(id, minK) {
  const o = L && L.pos.get(id);
  if (!o) return;
  const b = treeBox();
  const k = Math.max(UI.tree.k, minK || 0);
  UI.tree = { k: k, x: b.w / 2 - (o.x + o.w / 2) * k, y: b.h / 2 - o.y * k };
  applyTree();
}
/* Switching a group's fold or show-only off keeps the view where the group's first starting person is, not zoomed out to everyone. */
function centerOnGroup(fid) {
  const f = fid && famById(fid),
    o = f && f.origins.find(q => L && L.pos.has(q));
  if (o) {
    centerOn(o, 0.8);
    return true;
  }
  return false;
}
/* Highlighting a group brings the group's people on screen: zoom and move so the box around everyone currently showing fits the window.
   Highlighting already opens the folded branches that hold group members, so they are on the tree by now. Returns how many people it fitted. */
function fitGroup(fid) {
  const set = L && M.fam.get(fid);
  if (!set) return 0;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9,
    n = 0;
  set.forEach(id => {
    const o = L.pos.get(id);
    if (!o) return;
    n++;
    x0 = Math.min(x0, o.x);
    y0 = Math.min(y0, o.y);
    x1 = Math.max(x1, o.x + o.w);
    y1 = Math.max(y1, o.y + (L.h || 40));
  });
  if (!n) return 0;
  const b = treeBox(),
    pad = 36,
    k = clamp(Math.min(b.w / (x1 - x0 + pad * 2), b.h / (y1 - y0 + pad * 2), 1), 0.06, 1);
  UI.tree = { k: k, x: b.w / 2 - ((x0 + x1) / 2) * k, y: b.h / 2 - ((y0 + y1) / 2) * k };
  applyTree();
  return n;
}
function zoomTree(f, cx, cy) {
  const b = treeBox();
  cx = cx == null ? b.w / 2 : cx;
  cy = cy == null ? b.h / 2 : cy;
  const t = UI.tree,
    k = clamp(t.k * f, 0.06, 2.5),
    r = k / t.k;
  UI.tree = { k: k, x: cx - (cx - t.x) * r, y: cy - (cy - t.y) * r };
  applyTree();
}
function initialTree() {
  reindex();
  dcMemo.clear();
  L = layout();
  const b = treeBox();
  const adam = S.nodes.find(n => n.name === 'Adam');
  const o = adam && L.pos.get(adam.id);
  UI.tree = { k: 0.85, x: 24, y: o ? b.h * 0.42 - o.y * 0.85 : b.h / 2 - L.H * 0.4 };
  applyTree();
}

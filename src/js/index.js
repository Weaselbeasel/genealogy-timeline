/* ---------- Index ---------- */
let M;
function reindex() {
  M = {
    nodes: new Map(),
    events: new Map(),
    tags: new Map(),
    circles: new Map(),
    kids: new Map(),
    par: new Map(),
    treeEdge: new Set(),
    inc: new Map(),
  };
  S.nodes.forEach(n => M.nodes.set(n.id, n));
  S.events.forEach(e => M.events.set(e.id, e));
  S.tags.forEach(t => M.tags.set(t.id, t));
  S.circles.forEach(c => M.circles.set(c.id, c));
  const valid = e => M.nodes.has(e.a) && M.nodes.has(e.b) && e.a !== e.b;
  S.edges.forEach(e => {
    if (!valid(e)) return;
    (M.inc.get(e.a) || M.inc.set(e.a, []).get(e.a)).push(e);
    (M.inc.get(e.b) || M.inc.set(e.b, []).get(e.b)).push(e);
  });
  M.treeType = new Map();
  const canAdopt = (p, c) => {
    if (p === c || M.par.has(c)) return false;
    let x = p,
      g = 0;
    while (x && g++ < 500) {
      if (x === c) return false;
      x = M.par.get(x);
    }
    return true;
  };
  const take = (e, p, c) => {
    M.par.set(c, p);
    M.treeEdge.add(e.id);
    M.treeType.set(c, e.type);
    (M.kids.get(p) || M.kids.set(p, []).get(p)).push(c);
  };
  /* 1. Blood parents first. */
  S.edges.forEach(e => {
    if (valid(e) && e.type === 'child' && canAdopt(e.a, e.b)) take(e, e.a, e.b);
  });
  /* A descendant (some generations down, not necessarily a child) hangs under their ancestor the same way. */
  S.edges.forEach(e => {
    if (valid(e) && e.type === 'descendant' && canAdopt(e.a, e.b)) take(e, e.a, e.b);
  });
  /* 2. Anyone still parentless who is tied to the tree by a spouse or other link hangs beside that person, so in-laws
        sit next to their partner instead of floating off as a separate root. Repeats until nothing more can attach. */
  const attach = needAnchorParent => {
    let any = true,
      guard = 0;
    while (any && guard++ < 50) {
      any = false;
      S.edges.forEach(e => {
        if (!valid(e) || (e.type !== 'spouse' && e.type !== 'link')) return;
        const aP = M.par.has(e.a),
          bP = M.par.has(e.b);
        if (!bP && (aP || !needAnchorParent) && canAdopt(e.a, e.b) && (aP || !M.par.has(e.b))) {
          if (needAnchorParent && !aP) return;
          take(e, e.a, e.b);
          any = true;
        } else if (!aP && (bP || !needAnchorParent) && canAdopt(e.b, e.a)) {
          if (needAnchorParent && !bP) return;
          take(e, e.b, e.a);
          any = true;
        }
      });
    }
  };
  attach(true);
  S.edges.forEach(e => {
    if (valid(e) && e.type === 'legal' && canAdopt(e.a, e.b)) take(e, e.a, e.b);
  });
  attach(true);
  attach(false);
  /* 3. A married-in person who has known parents (Adah and her father Elon) sits in a separate family tree. Join the two:
        flip that family around so the connected person hangs beside their partner and their own parents and
        siblings fan out from them as earlier generations, instead of floating as a second root. */
  const rootOf = id => {
    let x = id,
      g = 0;
    while (M.par.has(x) && g++ < 900) x = M.par.get(x);
    return x;
  };
  const szMemo = new Map();
  const sz = id => {
    if (szMemo.has(id)) return szMemo.get(id);
    let c = 1;
    (M.kids.get(id) || []).forEach(k => {
      c += sz(k);
    });
    szMemo.set(id, c);
    return c;
  };
  const revT = ty => (ty === 'child' || ty === 'legal' || ty === 'descendant' ? 'reverse' : ty);
  const reroot = (e, X, Y) => {
    const path = [X];
    let x = X,
      g = 0;
    while (M.par.has(x) && g++ < 900) {
      x = M.par.get(x);
      path.push(x);
    }
    const old = path.map(n => M.treeType.get(n));
    for (let i = 0; i < path.length - 1; i++) {
      const k = M.kids.get(path[i + 1]);
      if (k) {
        const j = k.indexOf(path[i]);
        if (j >= 0) k.splice(j, 1);
      }
    }
    for (let i = 1; i < path.length; i++) {
      M.par.set(path[i], path[i - 1]);
      M.treeType.set(path[i], revT(old[i - 1]));
      const k = M.kids.get(path[i - 1]) || M.kids.set(path[i - 1], []).get(path[i - 1]);
      k.unshift(path[i]);
    }
    M.par.set(X, Y);
    M.treeType.set(X, e.type === 'legal' || e.type === 'descendant' ? (X === e.b ? e.type : 'reverse') : e.type);
    M.treeEdge.add(e.id);
    (M.kids.get(Y) || M.kids.set(Y, []).get(Y)).push(X);
    szMemo.clear();
  };
  const joiners = S.edges.filter(
    e => valid(e) && (e.type === 'spouse' || e.type === 'link' || e.type === 'legal' || e.type === 'descendant')
  );
  for (let pass = 0; pass < 2; pass++) {
    for (let guard = 0; guard < 60; guard++) {
      szMemo.clear();
      const rs = S.nodes.filter(n => !M.par.has(n.id));
      if (rs.length < 2) break;
      const main = rs.reduce((a, b) => (sz(b.id) > sz(a.id) ? b : a)).id;
      let did = false;
      for (const e of joiners) {
        const ra = rootOf(e.a),
          rb = rootOf(e.b);
        if (ra === rb) continue;
        if (ra === main) {
          reroot(e, e.b, e.a);
          did = true;
          break;
        }
        if (rb === main) {
          reroot(e, e.a, e.b);
          did = true;
          break;
        }
        if (pass === 1) {
          if (sz(ra) >= sz(rb)) reroot(e, e.b, e.a);
          else reroot(e, e.a, e.b);
          did = true;
          break;
        }
      }
      if (!did) break;
    }
  }
  computeFamilies(valid);
  /* Date check: a child dated before a parent. */
  M.issues = [];
  M.issuesOf = new Map();
  M.issueEdges = new Set();
  M.issueNodes = new Set();
  const note = (id, m) => (M.issuesOf.get(id) || M.issuesOf.set(id, []).get(id)).push(m);
  S.edges.forEach(e => {
    if (!valid(e) || (e.type !== 'child' && e.type !== 'legal' && e.type !== 'descendant')) return;
    const P = M.nodes.get(e.a),
      C = M.nodes.get(e.b);
    if (P.s == null || C.s == null || C.s >= P.s) return;
    M.issues.push({ edge: e.id, parent: P.id, child: C.id });
    M.issueEdges.add(e.id);
    M.issueNodes.add(C.id);
    note(C.id, 'Dated ' + fmtP(C.s) + ', before their parent ' + P.name + ' (' + fmtP(P.s) + ').');
    note(P.id, 'Their child ' + C.name + ' is dated ' + fmtP(C.s) + ', before them (' + fmtP(P.s) + ').');
  });
}
/* A group is its starting people plus everyone descended from them by blood (parent, descendant or legal-child lines).
   Spouses do not join. People added by hand join too, and a group inside another adds its members to the outer one. */
function computeFamilies(valid) {
  M.fam = new Map();
  M.famOf = new Map();
  M.famAll = new Map();
  M.famParent = new Map();
  M.famDepth = new Map();
  M.cens = [];
  M.famById = new Map();
  const fs = S.families;
  fs.forEach(f => M.famById.set(f.id, f));
  const adj = new Map();
  S.edges.forEach(e => {
    if (valid(e) && (e.type === 'child' || e.type === 'descendant' || e.type === 'legal'))
      (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b);
  });
  fs.forEach(f => {
    const ex = new Set(f.excl);
    const mem = new Set();
    const st = f.origins.filter(o => M.nodes.has(o) && !ex.has(o)).concat(f.manual.filter(o => M.nodes.has(o)));
    while (st.length) {
      const x = st.pop();
      if (mem.has(x)) continue;
      mem.add(x);
      (adj.get(x) || []).forEach(c => {
        if (!ex.has(c) && !mem.has(c)) st.push(c);
      });
    }
    M.fam.set(f.id, mem);
  });
  /* People added by hand with no connections hang beside their group's first starting person, at their estimated generation. */
  fs.forEach(f => {
    const anchor = f.origins.find(o => M.nodes.has(o));
    if (!anchor) return;
    f.manual.forEach(x => {
      if (
        x === anchor ||
        !M.nodes.has(x) ||
        M.par.has(x) ||
        (M.inc.get(x) || []).length ||
        (M.kids.get(x) || []).length
      )
        return;
      M.par.set(x, anchor);
      M.treeType.set(x, 'census');
      (M.kids.get(anchor) || M.kids.set(anchor, []).get(anchor)).push(x);
      M.cens.push([anchor, x]);
    });
  });
  /* Which group sits inside which: chosen by hand, or else the smallest bigger group that contains all its starting people. */
  fs.forEach(f => {
    let pr = null;
    if (f.parent === '') pr = null;
    else if (f.parent && f.parent !== f.id && M.famById.has(f.parent)) pr = f.parent;
    else {
      const mine = f.origins.filter(o => M.nodes.has(o));
      if (mine.length) {
        let bs = 1e9;
        const fm = M.fam.get(f.id);
        fs.forEach(g => {
          if (g === f) return;
          const gm = M.fam.get(g.id);
          if (gm.size > fm.size && gm.size < bs && mine.every(o => gm.has(o))) {
            pr = g.id;
            bs = gm.size;
          }
        });
      }
    }
    M.famParent.set(f.id, pr);
  });
  fs.forEach(f => {
    const seen = new Set([f.id]);
    let x = M.famParent.get(f.id);
    while (x) {
      if (seen.has(x)) {
        M.famParent.set(f.id, null);
        break;
      }
      seen.add(x);
      x = M.famParent.get(x);
    }
  });
  fs.forEach(f => {
    let d = 1,
      x = M.famParent.get(f.id);
    while (x && d < 30) {
      d++;
      x = M.famParent.get(x);
    }
    M.famDepth.set(f.id, d);
  });
  fs.slice()
    .sort((a, b) => M.famDepth.get(b.id) - M.famDepth.get(a.id))
    .forEach(f => {
      const pr = M.famParent.get(f.id);
      if (pr) {
        const pm = M.fam.get(pr);
        M.fam.get(f.id).forEach(x => pm.add(x));
      }
    });
  fs.forEach(f => {
    const ex = new Set(f.excl);
    const m = M.fam.get(f.id);
    ex.forEach(x => {
      if (!f.manual.includes(x)) m.delete(x);
    });
  });
  fs.forEach(f =>
    M.fam.get(f.id).forEach(x => {
      (M.famAll.get(x) || M.famAll.set(x, []).get(x)).push(f.id);
    })
  );
  M.famAll.forEach((arr, x) => {
    arr.sort((a, b) => M.famDepth.get(b) - M.famDepth.get(a) || M.fam.get(a).size - M.fam.get(b).size);
    M.famOf.set(x, arr[0]);
  });
}
const roots = () => S.nodes.filter(n => !M.par.has(n.id));
const ancestors = id => {
  const out = [];
  let p = M.par.get(id),
    g = 0;
  while (p && g++ < 200) {
    out.push(p);
    p = M.par.get(p);
  }
  return out;
};
const dcMemo = new Map();
function descCount(id) {
  if (dcMemo.has(id)) return dcMemo.get(id);
  let c = 0;
  (M.kids.get(id) || []).forEach(k => {
    c += 1 + descCount(k);
  });
  dcMemo.set(id, c);
  return c;
}
/* Bar colour: the person's own colour, else their first circle, else their group (the most specific one), else automatic. */
const colorOf = it => {
  if (it.color) return it.color;
  const c = (it.circles || []).map(id => M.circles.get(id)).find(Boolean);
  if (c && c.color) return c.color;
  const fid = M.famOf && M.famOf.get(it.id),
    f = fid && M.famById && M.famById.get(fid);
  if (f && f.color) return f.color;
  return it.id && it.id.indexOf('ev') === 0 ? 'var(--accent)' : 'var(--faint)';
};
const ctxOf = n => {
  const p = M.par.get(n.id);
  if (!p) return 'top of a tree';
  const ty = M.treeType.get(n.id);
  return (
    (ty === 'spouse'
      ? 'spouse of '
      : ty === 'link'
        ? 'linked to '
        : ty === 'descendant'
          ? 'descendant of '
          : ty === 'census'
            ? 'listed with the group of '
            : ty === 'reverse'
              ? 'parent of '
              : 'child of ') + M.nodes.get(p).name
  );
};
const hasGen = n => n && typeof n.gen === 'number' && isFinite(n.gen);
const genOf = (id, skipSelf) => {
  let n = 0,
    x = id,
    g = 0;
  for (;;) {
    const nd = M.nodes.get(x);
    if (!(skipSelf && x === id) && hasGen(nd)) return nd.gen + n;
    if (!M.par.has(x) || g++ > 500) return n;
    const ty = M.treeType.get(x);
    if (ty === 'child' || ty === 'legal' || ty === 'descendant' || ty === 'census') n++;
    else if (ty === 'reverse') n--;
    x = M.par.get(x);
  }
};

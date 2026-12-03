/* ---------- Index ---------- */
let index;
function reindex() {
  index = {
    nodes: new Map(),
    events: new Map(),
    tags: new Map(),
    circles: new Map(),
    kids: new Map(),
    par: new Map(),
    treeEdge: new Set(),
    inc: new Map(),
  };
  state.nodes.forEach(n => index.nodes.set(n.id, n));
  state.events.forEach(e => index.events.set(e.id, e));
  state.tags.forEach(t => index.tags.set(t.id, t));
  state.circles.forEach(c => index.circles.set(c.id, c));
  const valid = e => index.nodes.has(e.a) && index.nodes.has(e.b) && e.a !== e.b;
  state.edges.forEach(e => {
    if (!valid(e)) return;
    (index.inc.get(e.a) || index.inc.set(e.a, []).get(e.a)).push(e);
    (index.inc.get(e.b) || index.inc.set(e.b, []).get(e.b)).push(e);
  });
  index.treeType = new Map();
  const canAdopt = (p, c) => {
    if (p === c || index.par.has(c)) return false;
    let x = p,
      g = 0;
    while (x && g++ < 500) {
      if (x === c) return false;
      x = index.par.get(x);
    }
    return true;
  };
  const take = (e, p, c) => {
    index.par.set(c, p);
    index.treeEdge.add(e.id);
    index.treeType.set(c, e.type);
    (index.kids.get(p) || index.kids.set(p, []).get(p)).push(c);
  };
  /* 1. Blood parents first. */
  state.edges.forEach(e => {
    if (valid(e) && e.type === 'child' && canAdopt(e.a, e.b)) take(e, e.a, e.b);
  });
  /* A descendant (some generations down, not necessarily a child) hangs under their ancestor the same way. */
  state.edges.forEach(e => {
    if (valid(e) && e.type === 'descendant' && canAdopt(e.a, e.b)) take(e, e.a, e.b);
  });
  /* 2. Anyone still parentless who is tied to the tree by a spouse or other link hangs beside that person, so in-laws
        sit next to their partner instead of floating off as a separate root. Repeats until nothing more can attach. */
  const attach = needAnchorParent => {
    let any = true,
      guard = 0;
    while (any && guard++ < 50) {
      any = false;
      state.edges.forEach(e => {
        if (!valid(e) || (e.type !== 'spouse' && e.type !== 'link')) return;
        const aP = index.par.has(e.a),
          bP = index.par.has(e.b);
        if (!bP && (aP || !needAnchorParent) && canAdopt(e.a, e.b) && (aP || !index.par.has(e.b))) {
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
  state.edges.forEach(e => {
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
    while (index.par.has(x) && g++ < 900) x = index.par.get(x);
    return x;
  };
  const szMemo = new Map();
  const sz = id => {
    if (szMemo.has(id)) return szMemo.get(id);
    let c = 1;
    (index.kids.get(id) || []).forEach(k => {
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
    while (index.par.has(x) && g++ < 900) {
      x = index.par.get(x);
      path.push(x);
    }
    const old = path.map(n => index.treeType.get(n));
    for (let i = 0; i < path.length - 1; i++) {
      const k = index.kids.get(path[i + 1]);
      if (k) {
        const j = k.indexOf(path[i]);
        if (j >= 0) k.splice(j, 1);
      }
    }
    for (let i = 1; i < path.length; i++) {
      index.par.set(path[i], path[i - 1]);
      index.treeType.set(path[i], revT(old[i - 1]));
      const k = index.kids.get(path[i - 1]) || index.kids.set(path[i - 1], []).get(path[i - 1]);
      k.unshift(path[i]);
    }
    index.par.set(X, Y);
    index.treeType.set(X, e.type === 'legal' || e.type === 'descendant' ? (X === e.b ? e.type : 'reverse') : e.type);
    index.treeEdge.add(e.id);
    (index.kids.get(Y) || index.kids.set(Y, []).get(Y)).push(X);
    szMemo.clear();
  };
  const joiners = state.edges.filter(
    e => valid(e) && (e.type === 'spouse' || e.type === 'link' || e.type === 'legal' || e.type === 'descendant')
  );
  for (let pass = 0; pass < 2; pass++) {
    for (let guard = 0; guard < 60; guard++) {
      szMemo.clear();
      const rs = state.nodes.filter(n => !index.par.has(n.id));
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
  computeGroups(valid);
  /* Date check: a child dated before a parent. */
  index.issues = [];
  index.issuesOf = new Map();
  index.issueEdges = new Set();
  index.issueNodes = new Set();
  const note = (id, m) => (index.issuesOf.get(id) || index.issuesOf.set(id, []).get(id)).push(m);
  state.edges.forEach(e => {
    if (!valid(e) || (e.type !== 'child' && e.type !== 'legal' && e.type !== 'descendant')) return;
    const P = index.nodes.get(e.a),
      C = index.nodes.get(e.b);
    if (P.s == null || C.s == null || C.s >= P.s) return;
    index.issues.push({ edge: e.id, parent: P.id, child: C.id });
    index.issueEdges.add(e.id);
    index.issueNodes.add(C.id);
    note(
      C.id,
      'Dated ' + formatDecimalYear(C.s) + ', before their parent ' + P.name + ' (' + formatDecimalYear(P.s) + ').'
    );
    note(
      P.id,
      'Their child ' +
        C.name +
        ' is dated ' +
        formatDecimalYear(C.s) +
        ', before them (' +
        formatDecimalYear(P.s) +
        ').'
    );
  });
}
/* A group is its starting people plus everyone descended from them by blood (parent, descendant or legal-child lines).
   Spouses do not join. People added by hand join too, and a group inside another adds its members to the outer one. */
function computeGroups(valid) {
  index.fam = new Map();
  index.famOf = new Map();
  index.famAll = new Map();
  index.famParent = new Map();
  index.famDepth = new Map();
  index.cens = [];
  index.famById = new Map();
  const fs = state.families;
  fs.forEach(f => index.famById.set(f.id, f));
  const adj = new Map();
  state.edges.forEach(e => {
    if (valid(e) && (e.type === 'child' || e.type === 'descendant' || e.type === 'legal'))
      (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b);
  });
  fs.forEach(f => {
    const ex = new Set(f.excl);
    const mem = new Set();
    const st = f.origins.filter(o => index.nodes.has(o) && !ex.has(o)).concat(f.manual.filter(o => index.nodes.has(o)));
    while (st.length) {
      const x = st.pop();
      if (mem.has(x)) continue;
      mem.add(x);
      (adj.get(x) || []).forEach(c => {
        if (!ex.has(c) && !mem.has(c)) st.push(c);
      });
    }
    index.fam.set(f.id, mem);
  });
  /* People added by hand with no connections hang beside their group's first starting person, at their estimated generation. */
  fs.forEach(f => {
    const anchor = f.origins.find(o => index.nodes.has(o));
    if (!anchor) return;
    f.manual.forEach(x => {
      if (
        x === anchor ||
        !index.nodes.has(x) ||
        index.par.has(x) ||
        (index.inc.get(x) || []).length ||
        (index.kids.get(x) || []).length
      )
        return;
      index.par.set(x, anchor);
      index.treeType.set(x, 'census');
      (index.kids.get(anchor) || index.kids.set(anchor, []).get(anchor)).push(x);
      index.cens.push([anchor, x]);
    });
  });
  /* Which group sits inside which: chosen by hand, or else the smallest bigger group that contains all its starting people. */
  fs.forEach(f => {
    let pr = null;
    if (f.parent === '') pr = null;
    else if (f.parent && f.parent !== f.id && index.famById.has(f.parent)) pr = f.parent;
    else {
      const mine = f.origins.filter(o => index.nodes.has(o));
      if (mine.length) {
        let bs = 1e9;
        const fm = index.fam.get(f.id);
        fs.forEach(g => {
          if (g === f) return;
          const gm = index.fam.get(g.id);
          if (gm.size > fm.size && gm.size < bs && mine.every(o => gm.has(o))) {
            pr = g.id;
            bs = gm.size;
          }
        });
      }
    }
    index.famParent.set(f.id, pr);
  });
  fs.forEach(f => {
    const seen = new Set([f.id]);
    let x = index.famParent.get(f.id);
    while (x) {
      if (seen.has(x)) {
        index.famParent.set(f.id, null);
        break;
      }
      seen.add(x);
      x = index.famParent.get(x);
    }
  });
  fs.forEach(f => {
    let d = 1,
      x = index.famParent.get(f.id);
    while (x && d < 30) {
      d++;
      x = index.famParent.get(x);
    }
    index.famDepth.set(f.id, d);
  });
  fs.slice()
    .sort((a, b) => index.famDepth.get(b.id) - index.famDepth.get(a.id))
    .forEach(f => {
      const pr = index.famParent.get(f.id);
      if (pr) {
        const pm = index.fam.get(pr);
        index.fam.get(f.id).forEach(x => pm.add(x));
      }
    });
  fs.forEach(f => {
    const ex = new Set(f.excl);
    const m = index.fam.get(f.id);
    ex.forEach(x => {
      if (!f.manual.includes(x)) m.delete(x);
    });
  });
  fs.forEach(f =>
    index.fam.get(f.id).forEach(x => {
      (index.famAll.get(x) || index.famAll.set(x, []).get(x)).push(f.id);
    })
  );
  index.famAll.forEach((arr, x) => {
    arr.sort((a, b) => index.famDepth.get(b) - index.famDepth.get(a) || index.fam.get(a).size - index.fam.get(b).size);
    index.famOf.set(x, arr[0]);
  });
}
const rootPeople = () => state.nodes.filter(n => !index.par.has(n.id));
const ancestors = id => {
  const out = [];
  let p = index.par.get(id),
    g = 0;
  while (p && g++ < 200) {
    out.push(p);
    p = index.par.get(p);
  }
  return out;
};
const descendantCountCache = new Map();
function descendantCount(id) {
  if (descendantCountCache.has(id)) return descendantCountCache.get(id);
  let c = 0;
  (index.kids.get(id) || []).forEach(k => {
    c += 1 + descendantCount(k);
  });
  descendantCountCache.set(id, c);
  return c;
}
/* Bar colour: the person's own colour, else their first circle, else their group (the most specific one), else automatic. */
const itemColor = item => {
  if (item.color) return item.color;
  const c = (item.circles || []).map(id => index.circles.get(id)).find(Boolean);
  if (c && c.color) return c.color;
  const fid = index.famOf && index.famOf.get(item.id),
    f = fid && index.famById && index.famById.get(fid);
  if (f && f.color) return f.color;
  return item.id && item.id.indexOf('ev') === 0 ? 'var(--accent)' : 'var(--faint)';
};
const placeInTreeText = person => {
  const p = index.par.get(person.id);
  if (!p) return 'top of a tree';
  const ty = index.treeType.get(person.id);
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
              : 'child of ') + index.nodes.get(p).name
  );
};
const hasGenerationOverride = person => person && typeof person.gen === 'number' && isFinite(person.gen);
const generationOf = (id, ignoreOwnOverride) => {
  let n = 0,
    x = id,
    g = 0;
  for (;;) {
    const nd = index.nodes.get(x);
    if (!(ignoreOwnOverride && x === id) && hasGenerationOverride(nd)) return nd.gen + n;
    if (!index.par.has(x) || g++ > 500) return n;
    const ty = index.treeType.get(x);
    if (ty === 'child' || ty === 'legal' || ty === 'descendant' || ty === 'census') n++;
    else if (ty === 'reverse') n--;
    x = index.par.get(x);
  }
};

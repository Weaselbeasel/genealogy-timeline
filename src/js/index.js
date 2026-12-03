/* Lookups rebuilt from `state` after every change: who hangs under whom in the drawn tree, group membership and date
   problems. Nothing here is saved. */

/**
 * @typedef {object} Index
 * @property {Map<string, Person>} nodes
 * @property {Map<string, TimelineEvent>} events
 * @property {Map<string, object>} tags
 * @property {Map<string, object>} circles
 * @property {Map<string, Edge[]>} edgesOf every usable edge touching a person
 * @property {Map<string, string>} parentOf the person each person hangs under in the drawn tree
 * @property {Map<string, string[]>} childrenOf the reverse of parentOf
 * @property {Map<string, string>} placementOf how each person hangs under their tree parent (TREE_PLACEMENT)
 * @property {Set<string>} treeEdgeIds edges drawn as tree branches; the rest are drawn as cross links
 * @property {Map<string, Set<string>>} groupMembers
 * @property {Map<string, string[]>} groupsOf every group a person is in, most specific first
 * @property {Map<string, string>} mainGroupOf the most specific group a person is in
 * @property {Map<string, string|null>} groupParentOf the group each group sits inside
 * @property {Map<string, number>} groupDepthOf nesting level, 1 for a top-level group
 * @property {Map<string, Group>} groupsById
 * @property {Array<[string, string]>} censusLinks [first starting person, person added by hand] pairs
 * @property {{edge: string, parent: string, child: string}[]} dateIssues children dated before a parent
 * @property {Map<string, string[]>} dateIssuesOf messages per person
 * @property {Set<string>} dateIssueEdges
 * @property {Set<string>} dateIssuePeople the children in dateIssues
 */
/** @type {Index} */
let index;

/** How many times the side-link pass repeats while people are still being attached. */
const MAX_ATTACH_PASSES = 50;
/** How many separate trees one round of joining may merge into the main one. */
const MAX_JOINS_PER_ROUND = 60;
/** Round 1 joins trees to the largest; round 2 also joins smaller trees to each other. */
const JOIN_ROUNDS = 2;
const MAX_GROUP_NESTING = 30;

/** An edge between two different people who both exist. */
const isUsableEdge = edge => index.nodes.has(edge.a) && index.nodes.has(edge.b) && edge.a !== edge.b;

function reindex() {
  index = buildLookups();
  assignTreeParents();
  joinSeparateTrees();
  computeGroups();
  findDateIssues();
}

function buildLookups() {
  const lookups = {
    nodes: new Map(),
    events: new Map(),
    tags: new Map(),
    circles: new Map(),
    childrenOf: new Map(),
    parentOf: new Map(),
    treeEdgeIds: new Set(),
    edgesOf: new Map(),
    placementOf: new Map(),
  };
  state.nodes.forEach(n => lookups.nodes.set(n.id, n));
  state.events.forEach(e => lookups.events.set(e.id, e));
  state.tags.forEach(t => lookups.tags.set(t.id, t));
  state.circles.forEach(c => lookups.circles.set(c.id, c));
  state.edges.forEach(edge => {
    if (!lookups.nodes.has(edge.a) || !lookups.nodes.has(edge.b) || edge.a === edge.b) return;
    listIn(lookups.edgesOf, edge.a).push(edge);
    listIn(lookups.edgesOf, edge.b).push(edge);
  });
  return lookups;
}

/** child may hang under parent: it has no tree parent yet and parent is not already below it. */
function canAdopt(parent, child) {
  if (parent === child || index.parentOf.has(child)) return false;
  let x = parent,
    steps = 0;
  while (x && steps++ < MAX_TREE_DEPTH) {
    if (x === child) return false;
    x = index.parentOf.get(x);
  }
  return true;
}
function hangUnder(edge, parent, child) {
  index.parentOf.set(child, parent);
  index.treeEdgeIds.add(edge.id);
  index.placementOf.set(child, edge.type);
  listIn(index.childrenOf, parent).push(child);
}
function hangByType(type) {
  state.edges.forEach(edge => {
    if (isUsableEdge(edge) && edge.type === type && canAdopt(edge.a, edge.b)) hangUnder(edge, edge.a, edge.b);
  });
}

/** Anyone still parentless who is tied to the tree by a spouse or other link hangs beside that person, so in-laws sit
    next to their partner instead of floating off as a separate root. Repeats until nothing more can attach.
    @param {boolean} onlyBesidePlaced attach only to someone who already hangs under somebody */
function attachSideLinks(onlyBesidePlaced) {
  let attached = true,
    passes = 0;
  while (attached && passes++ < MAX_ATTACH_PASSES) {
    attached = false;
    state.edges.forEach(edge => {
      if (!isUsableEdge(edge) || !isSideLink(edge.type)) return;
      const aPlaced = index.parentOf.has(edge.a),
        bPlaced = index.parentOf.has(edge.b);
      if (!bPlaced && (aPlaced || !onlyBesidePlaced) && canAdopt(edge.a, edge.b)) {
        hangUnder(edge, edge.a, edge.b);
        attached = true;
      } else if (!aPlaced && (bPlaced || !onlyBesidePlaced) && canAdopt(edge.b, edge.a)) {
        hangUnder(edge, edge.b, edge.a);
        attached = true;
      }
    });
  }
}

/** Picks one tree parent for everyone it can, strongest connection first. */
function assignTreeParents() {
  /* Blood parents first. A descendant (some generations down) hangs under their ancestor the same way. */
  hangByType(EDGE_TYPE.CHILD);
  hangByType(EDGE_TYPE.DESCENDANT);
  attachSideLinks(true);
  hangByType(EDGE_TYPE.LEGAL);
  attachSideLinks(true);
  attachSideLinks(false);
}

/** A married-in person who has known parents (say Adah and her father Elon) sits in a separate family tree. Join the
    two: flip that family around so the connected person hangs beside their partner, and their own parents and
    siblings fan out from them as earlier generations, instead of floating as a second root. */
function joinSeparateTrees() {
  const rootOf = id => {
    let x = id,
      steps = 0;
    while (index.parentOf.has(x) && steps++ < MAX_TREE_DEPTH) x = index.parentOf.get(x);
    return x;
  };
  const sizeCache = new Map();
  const subtreeSize = id => {
    if (sizeCache.has(id)) return sizeCache.get(id);
    let size = 1;
    (index.childrenOf.get(id) || []).forEach(child => {
      size += subtreeSize(child);
    });
    sizeCache.set(id, size);
    return size;
  };
  const reversedPlacement = placement => (isDescentLink(placement) ? TREE_PLACEMENT.REVERSE : placement);
  /* Hang `person` under `newParent` through `edge`, turning the path above `person` upside down. */
  const reroot = (edge, person, newParent) => {
    const path = [person];
    let x = person,
      steps = 0;
    while (index.parentOf.has(x) && steps++ < MAX_TREE_DEPTH) {
      x = index.parentOf.get(x);
      path.push(x);
    }
    const oldPlacements = path.map(id => index.placementOf.get(id));
    for (let i = 0; i < path.length - 1; i++) {
      const siblings = index.childrenOf.get(path[i + 1]);
      if (siblings) {
        const at = siblings.indexOf(path[i]);
        if (at >= 0) siblings.splice(at, 1);
      }
    }
    for (let i = 1; i < path.length; i++) {
      index.parentOf.set(path[i], path[i - 1]);
      index.placementOf.set(path[i], reversedPlacement(oldPlacements[i - 1]));
      listIn(index.childrenOf, path[i - 1]).unshift(path[i]);
    }
    index.parentOf.set(person, newParent);
    const directed = edge.type === EDGE_TYPE.LEGAL || edge.type === EDGE_TYPE.DESCENDANT;
    index.placementOf.set(person, directed ? (person === edge.b ? edge.type : TREE_PLACEMENT.REVERSE) : edge.type);
    index.treeEdgeIds.add(edge.id);
    listIn(index.childrenOf, newParent).push(person);
    sizeCache.clear();
  };
  const joiners = state.edges.filter(
    edge =>
      isUsableEdge(edge) &&
      (isSideLink(edge.type) || edge.type === EDGE_TYPE.LEGAL || edge.type === EDGE_TYPE.DESCENDANT)
  );
  for (let round = 0; round < JOIN_ROUNDS; round++) {
    const joinSmallerTrees = round === JOIN_ROUNDS - 1;
    for (let joins = 0; joins < MAX_JOINS_PER_ROUND; joins++) {
      sizeCache.clear();
      const roots = state.nodes.filter(n => !index.parentOf.has(n.id));
      if (roots.length < 2) break;
      const mainRoot = roots.reduce((a, b) => (subtreeSize(b.id) > subtreeSize(a.id) ? b : a)).id;
      let joined = false;
      for (const edge of joiners) {
        const rootA = rootOf(edge.a),
          rootB = rootOf(edge.b);
        if (rootA === rootB) continue;
        if (rootA === mainRoot) reroot(edge, edge.b, edge.a);
        else if (rootB === mainRoot) reroot(edge, edge.a, edge.b);
        else if (joinSmallerTrees) {
          if (subtreeSize(rootA) >= subtreeSize(rootB)) reroot(edge, edge.b, edge.a);
          else reroot(edge, edge.a, edge.b);
        } else continue;
        joined = true;
        break;
      }
      if (!joined) break;
    }
  }
}

/** A group is its starting people plus everyone descended from them (parent, descendant or legal-child lines).
    Spouses do not join. People added by hand join too, and a group inside another adds its members to the outer one. */
function computeGroups() {
  index.groupMembers = new Map();
  index.mainGroupOf = new Map();
  index.groupsOf = new Map();
  index.groupParentOf = new Map();
  index.groupDepthOf = new Map();
  index.censusLinks = [];
  index.groupsById = new Map();
  const groups = state.families;
  groups.forEach(group => index.groupsById.set(group.id, group));
  const descendantsOf = new Map();
  state.edges.forEach(edge => {
    if (isUsableEdge(edge) && isDescentLink(edge.type)) listIn(descendantsOf, edge.a).push(edge.b);
  });
  groups.forEach(group => {
    const excluded = new Set(group.excl);
    const members = new Set();
    const toVisit = group.origins
      .filter(id => index.nodes.has(id) && !excluded.has(id))
      .concat(group.manual.filter(id => index.nodes.has(id)));
    while (toVisit.length) {
      const id = toVisit.pop();
      if (members.has(id)) continue;
      members.add(id);
      (descendantsOf.get(id) || []).forEach(child => {
        if (!excluded.has(child) && !members.has(child)) toVisit.push(child);
      });
    }
    index.groupMembers.set(group.id, members);
  });
  placeCensusMembers(groups);
  nestGroups(groups);
  groups.forEach(group => {
    const members = index.groupMembers.get(group.id);
    group.excl.forEach(id => {
      if (!group.manual.includes(id)) members.delete(id);
    });
  });
  groups.forEach(group => index.groupMembers.get(group.id).forEach(id => listIn(index.groupsOf, id).push(group.id)));
  index.groupsOf.forEach((groupIds, person) => {
    groupIds.sort(
      (a, b) =>
        index.groupDepthOf.get(b) - index.groupDepthOf.get(a) ||
        index.groupMembers.get(a).size - index.groupMembers.get(b).size
    );
    index.mainGroupOf.set(person, groupIds[0]);
  });
}

/** People added by hand with no connections hang beside their group's first starting person, at their estimated
    generation. */
function placeCensusMembers(groups) {
  groups.forEach(group => {
    const anchor = group.origins.find(id => index.nodes.has(id));
    if (!anchor) return;
    group.manual.forEach(id => {
      const connected = (index.edgesOf.get(id) || []).length || (index.childrenOf.get(id) || []).length;
      if (id === anchor || !index.nodes.has(id) || index.parentOf.has(id) || connected) return;
      index.parentOf.set(id, anchor);
      index.placementOf.set(id, TREE_PLACEMENT.CENSUS);
      listIn(index.childrenOf, anchor).push(id);
      index.censusLinks.push([anchor, id]);
    });
  });
}

/** Which group sits inside which: chosen by hand, or else the smallest bigger group that contains all its starting
    people. Inner groups then add their members to the groups around them. */
function nestGroups(groups) {
  groups.forEach(group => {
    let parent = null;
    if (group.parent === '') parent = null;
    else if (group.parent && group.parent !== group.id && index.groupsById.has(group.parent)) parent = group.parent;
    else {
      const origins = group.origins.filter(id => index.nodes.has(id));
      if (origins.length) {
        let bestSize = Infinity;
        const ownSize = index.groupMembers.get(group.id).size;
        groups.forEach(other => {
          if (other === group) return;
          const members = index.groupMembers.get(other.id);
          if (members.size > ownSize && members.size < bestSize && origins.every(id => members.has(id))) {
            parent = other.id;
            bestSize = members.size;
          }
        });
      }
    }
    index.groupParentOf.set(group.id, parent);
  });
  /* A loop of groups inside each other is broken where it is found. */
  groups.forEach(group => {
    const seen = new Set([group.id]);
    let x = index.groupParentOf.get(group.id);
    while (x) {
      if (seen.has(x)) {
        index.groupParentOf.set(group.id, null);
        break;
      }
      seen.add(x);
      x = index.groupParentOf.get(x);
    }
  });
  groups.forEach(group => {
    let depth = 1,
      x = index.groupParentOf.get(group.id);
    while (x && depth < MAX_GROUP_NESTING) {
      depth++;
      x = index.groupParentOf.get(x);
    }
    index.groupDepthOf.set(group.id, depth);
  });
  groups
    .slice()
    .sort((a, b) => index.groupDepthOf.get(b.id) - index.groupDepthOf.get(a.id))
    .forEach(group => {
      const parent = index.groupParentOf.get(group.id);
      if (!parent) return;
      const outer = index.groupMembers.get(parent);
      index.groupMembers.get(group.id).forEach(id => outer.add(id));
    });
}

/** Date check: a child dated before a parent. */
function findDateIssues() {
  index.dateIssues = [];
  index.dateIssuesOf = new Map();
  index.dateIssueEdges = new Set();
  index.dateIssuePeople = new Set();
  state.edges.forEach(edge => {
    if (!isUsableEdge(edge) || !isDescentLink(edge.type)) return;
    const parent = index.nodes.get(edge.a),
      child = index.nodes.get(edge.b);
    if (parent.s == null || child.s == null || child.s >= parent.s) return;
    index.dateIssues.push({ edge: edge.id, parent: parent.id, child: child.id });
    index.dateIssueEdges.add(edge.id);
    index.dateIssuePeople.add(child.id);
    const childDate = formatDecimalYear(child.s),
      parentDate = formatDecimalYear(parent.s);
    listIn(index.dateIssuesOf, child.id).push(
      `Dated ${childDate}, before their parent ${parent.name} (${parentDate}).`
    );
    listIn(index.dateIssuesOf, parent.id).push(
      `Their child ${child.name} is dated ${childDate}, before them (${parentDate}).`
    );
  });
}

const rootPeople = () => state.nodes.filter(n => !index.parentOf.has(n.id));
/** Tree parent, their tree parent, and so on up. */
function ancestors(id) {
  const out = [];
  let x = index.parentOf.get(id),
    steps = 0;
  while (x && steps++ < MAX_TREE_DEPTH) {
    out.push(x);
    x = index.parentOf.get(x);
  }
  return out;
}
const descendantCountCache = new Map();
/** Everyone below a person in the drawn tree. Cached until descendantCountCache is cleared. */
function descendantCount(id) {
  if (descendantCountCache.has(id)) return descendantCountCache.get(id);
  let count = 0;
  (index.childrenOf.get(id) || []).forEach(child => {
    count += 1 + descendantCount(child);
  });
  descendantCountCache.set(id, count);
  return count;
}

/** Bar colour: the item's own colour, else its first circle, else its group (the most specific one), else automatic. */
function itemColor(item) {
  if (item.color) return item.color;
  const circle = (item.circles || []).map(id => index.circles.get(id)).find(Boolean);
  if (circle && circle.color) return circle.color;
  const groupId = index.mainGroupOf && index.mainGroupOf.get(item.id),
    group = groupId && index.groupsById && index.groupsById.get(groupId);
  if (group && group.color) return group.color;
  return index.events.has(item.id) ? 'var(--accent)' : 'var(--faint)';
}

const PLACEMENT_WORDS = {
  [TREE_PLACEMENT.SPOUSE]: 'spouse of ',
  [TREE_PLACEMENT.LINK]: 'linked to ',
  [TREE_PLACEMENT.DESCENDANT]: 'descendant of ',
  [TREE_PLACEMENT.CENSUS]: 'listed with the group of ',
  [TREE_PLACEMENT.REVERSE]: 'parent of ',
};
/** "child of Seth", "spouse of Adam", "top of a tree". */
function placeInTreeText(person) {
  const parent = index.parentOf.get(person.id);
  if (!parent) return 'top of a tree';
  return (PLACEMENT_WORDS[index.placementOf.get(person.id)] || 'child of ') + index.nodes.get(parent).name;
}

const hasGenerationOverride = person => person && typeof person.gen === 'number' && isFinite(person.gen);
/** +1 for a person one generation below the one they hang under, -1 for a married-in person's parent, else 0. */
const generationStep = placement => (isGenerationStep(placement) ? 1 : placement === TREE_PLACEMENT.REVERSE ? -1 : 0);

function walkGeneration(id, ignoreOwnOverride) {
  let generation = 0,
    x = id,
    steps = 0;
  for (;;) {
    const person = index.nodes.get(x);
    if (!(ignoreOwnOverride && x === id) && hasGenerationOverride(person)) return person.gen + generation;
    if (!index.parentOf.has(x) || steps++ > MAX_TREE_DEPTH) return generation;
    generation += generationStep(index.placementOf.get(x));
    x = index.parentOf.get(x);
  }
}
/** A person's generation: counted down from the top of their tree, or from the nearest generation set by hand. */
const generationOf = id => walkGeneration(id, false);
/** The generation a person would have without their own hand-set value. */
const inheritedGenerationOf = id => walkGeneration(id, true);

/* The saved-file format: what each field means, how older files are brought up to date, and the checks every file
   passes on the way in. Short field names are kept because they are in everyone's saved files; renaming one needs
   a new SCHEMA_VERSION and a step in MIGRATIONS. */

/**
 * A person in the tree (state.nodes).
 * @typedef {object} Person
 * @property {string} id
 * @property {string} name
 * @property {'individual'} kind always 'individual' now; older files also had 'family' and 'group' nodes
 * @property {number|null} s start (birth) as a decimal year, see dates.js
 * @property {number|null} e end (death) as a decimal year
 * @property {boolean} sEst the start is an estimate
 * @property {boolean} eEst the end is an estimate
 * @property {string[]} tags tag ids
 * @property {string[]} circles circle ids
 * @property {string} notes
 * @property {string} color own colour (#rrggbb) or '' for automatic
 * @property {string} lane timeline lane name, or ''
 * @property {number} [gen] generation set by hand; everyone below shifts with it
 * @property {boolean} [genEst] the generation was estimated from contemporaries
 */
/**
 * A dated event on the timeline (state.events). Same fields as a person, without kind, gen or connections.
 * @typedef {object} TimelineEvent
 */
/**
 * A connection (state.edges), from a to b.
 * @typedef {object} Edge
 * @property {string} id
 * @property {string} a parent, ancestor or first person
 * @property {string} b child, descendant or second person
 * @property {'child'|'legal'|'descendant'|'spouse'|'link'} type see EDGE_TYPE
 * @property {string} [line] id of a named line (state.lineTypes) that styles this connection
 */
/**
 * A group label (state.families; called "families" in files for history). Its members are its starting people
 * and everyone descended from them, plus people added by hand, minus people removed by hand.
 * @typedef {object} Group
 * @property {string} id
 * @property {string} name
 * @property {string} color #rrggbb
 * @property {string[]} origins starting people
 * @property {string[]} manual people added by hand
 * @property {string[]} excl people removed by hand (with their descendants)
 * @property {string} notes
 * @property {string} [parent] the group this one sits inside: an id, '' for none, missing for automatic
 */
/**
 * A named line style that connections can use (state.lineTypes).
 * @typedef {object} LineType
 * @property {string} id letters, digits, _ and - only
 * @property {string} name
 * @property {string} color #rrggbb
 * @property {string} dash a key of DASH_PATTERNS
 * @property {number} w stroke width
 */
/**
 * A whole saved file.
 * @typedef {object} SavedData
 * @property {number} v SCHEMA_VERSION it was written with
 * @property {Person[]} nodes
 * @property {Edge[]} edges
 * @property {TimelineEvent[]} events
 * @property {{id: string, name: string, cat: string}[]} tags cat is the category, '' for none
 * @property {{id: string, name: string, color: string}[]} circles
 * @property {string[]} lanes timeline lane names, in order
 * @property {string[]} collapsed people whose branch is folded in the tree
 * @property {Group[]} families
 * @property {string[]} famCollapsed groups folded into one name in the tree
 * @property {Object<string, {color?: string, dash?: string}>} lineStyles changes to the built-in lines, keyed as BUILTIN_LINES
 * @property {LineType[]} lineTypes
 */

const groupColor = position => PALETTE[position % PALETTE.length];
const DEFAULT_GROUP_NAME = 'Group';
const DEFAULT_LINE_NAME = 'Line';
const LINE_ID = /^[\w-]+$/;

/** Each step brings a file from the version before `to` up to `to`. Steps run in order, once each. */
const MIGRATIONS = [
  { to: 2, run: repairAdahAndElon },
  { to: 3, run: data => (migrateFamilyNodes(data), migrateFixedLineages(data)) },
];

/**
 * Brings any saved file up to date and makes it safe to use. Changes and returns the same object.
 * @param {object} data parsed JSON from storage, a file or the seed
 * @returns {SavedData}
 */
function normalize(data) {
  ensureCollections(data);
  const from = data.v || 1;
  MIGRATIONS.forEach(step => {
    if (from < step.to) step.run(data);
  });
  sanitize(data);
  data.v = SCHEMA_VERSION;
  return data;
}

function ensureCollections(data) {
  ['nodes', 'edges', 'events', 'tags', 'circles', 'lanes', 'collapsed'].forEach(key => {
    data[key] = data[key] || [];
  });
  ['families', 'famCollapsed', 'lineTypes'].forEach(key => {
    data[key] = Array.isArray(data[key]) ? data[key] : [];
  });
  data.lineStyles = data.lineStyles && typeof data.lineStyles === 'object' ? data.lineStyles : {};
}

/** Version 1 -> 2. A one-off repair for the early Bible example, which had Adah's father Elon recorded as her child,
    and Esau recorded as her parent rather than her husband. Only touches files that contain these exact names. */
function repairAdahAndElon(data) {
  const adah = data.nodes.find(x => x.name === 'Adah (Basemath)'),
    esau = data.nodes.find(x => x.name === 'Esau (Edom)');
  if (!adah) return;
  data.edges.forEach(edge => {
    const other = data.nodes.find(x => x.id === edge.b);
    if (edge.a === adah.id && edge.type === EDGE_TYPE.CHILD && other && other.name === 'Elon') {
      edge.a = other.id;
      edge.b = adah.id;
    } else if (esau && edge.a === esau.id && edge.b === adah.id && edge.type === EDGE_TYPE.CHILD) {
      edge.type = EDGE_TYPE.SPOUSE;
    }
  });
}

/** Version 2 -> 3. Older versions had "family" and "group" nodes. Both are now one thing, a group label: an old
    family node's children become the group's starting people. A group node stays in the tree untouched and gets a
    group of the same name that starts from it. */
function migrateFamilyNodes(data) {
  const oldNodes = data.nodes.filter(n => n.kind === 'family' || n.kind === 'group');
  if (!oldNodes.length) return;
  const removed = new Set(),
    childrenOf = {},
    parentsOf = {};
  oldNodes.forEach(old => {
    childrenOf[old.id] = data.edges.filter(e => e.a === old.id && isDescentLink(e.type)).map(e => e.b);
    parentsOf[old.id] = data.edges.filter(e => e.b === old.id && e.type === EDGE_TYPE.CHILD).map(e => e.a);
  });
  oldNodes.forEach(old => {
    const keepNode = old.kind === 'group';
    data.families.push({
      id: uid('f'),
      name: old.name || DEFAULT_GROUP_NAME,
      color: validColor(old.color, groupColor(data.families.length)),
      origins: keepNode ? [old.id] : childrenOf[old.id].slice(),
      manual: [],
      excl: [],
      notes: old.notes || '',
    });
    if (!keepNode) removed.add(old.id);
  });
  /* A label can start from a person who was itself a label: point it at that label's own starting people instead. */
  const realPeople = (id, seen) => {
    if (!removed.has(id)) return [id];
    if (seen.has(id)) return [];
    seen.add(id);
    return (childrenOf[id] || []).flatMap(child => realPeople(child, seen));
  };
  data.families.forEach(group => {
    const origins = [];
    group.origins.forEach(id =>
      realPeople(id, new Set()).forEach(person => {
        if (!origins.includes(person)) origins.push(person);
      })
    );
    group.origins = origins;
  });
  /* Join each removed node's parents straight to its children. */
  removed.forEach(id => {
    (parentsOf[id] || []).forEach(parent => {
      if (removed.has(parent)) return;
      (childrenOf[id] || []).forEach(child => {
        const exists = data.edges.some(e => e.a === parent && e.b === child && e.type === EDGE_TYPE.CHILD);
        if (!removed.has(child) && !exists)
          data.edges.push({ id: uid('e'), a: parent, b: child, type: EDGE_TYPE.CHILD });
      });
    });
  });
  data.edges = data.edges.filter(e => !removed.has(e.a) && !removed.has(e.b));
  data.nodes = data.nodes.filter(n => !removed.has(n.id));
  data.collapsed = data.collapsed.filter(id => !removed.has(id));
  data.nodes.forEach(n => {
    n.kind = 'individual';
  });
}

/** Version 2 -> 3. Older files coloured some parent lines "legal" or "blood" through a fixed edge.lineage field.
    They become ordinary named lines the user can edit. */
function migrateFixedLineages(data) {
  const OLD_LINEAGES = {
    legal: { name: 'Legal line', color: '#2f9e44' },
    blood: { name: 'Blood line', color: '#2f8fd8' },
  };
  const made = {};
  data.edges.forEach(edge => {
    if (!edge.lineage) return;
    const old = OLD_LINEAGES[edge.lineage];
    if (old) {
      if (!made[edge.lineage]) {
        const style = data.lineStyles[edge.lineage] || {};
        made[edge.lineage] = {
          id: uid('l'),
          name: old.name,
          color: validColor(style.color, old.color),
          dash: style.dash || 'solid',
          w: DEFAULT_LINE_WIDTH,
        };
        data.lineTypes.push(made[edge.lineage]);
      }
      edge.line = made[edge.lineage].id;
    }
    delete edge.lineage;
  });
  delete data.lineStyles.legal;
  delete data.lineStyles.blood;
}

/** Fills in missing fields and drops anything unsafe. Runs on every file, whatever its version. */
function sanitize(data) {
  data.families.forEach((group, i) => {
    group.name = group.name || DEFAULT_GROUP_NAME;
    group.color = validColor(group.color, groupColor(i));
    group.origins = group.origins || [];
    group.manual = group.manual || [];
    group.excl = group.excl || [];
  });
  data.circles.forEach((circle, i) => {
    circle.color = validColor(circle.color, groupColor(i));
  });
  data.lineTypes = data.lineTypes
    .filter(line => line && typeof line.id === 'string' && LINE_ID.test(line.id))
    .map(line => ({
      id: line.id,
      name: line.name || DEFAULT_LINE_NAME,
      color: validColor(line.color, DEFAULT_COLOR),
      dash: line.dash || 'solid',
      w: +line.w || DEFAULT_LINE_WIDTH,
    }));
  data.edges.forEach(edge => {
    if (edge.line && !data.lineTypes.some(line => line.id === edge.line)) delete edge.line;
  });
  const fillItem = item => {
    item.tags = item.tags || [];
    item.circles = item.circles || [];
    item.notes = item.notes || '';
    item.color = item.color || '';
    item.lane = item.lane || '';
    if (item.s === undefined) item.s = null;
    if (item.e === undefined) item.e = null;
    item.sEst = !!item.sEst;
    item.eEst = !!item.eEst;
  };
  data.nodes.forEach(person => {
    person.kind = person.kind || 'individual';
    fillItem(person);
  });
  data.events.forEach(fillItem);
}

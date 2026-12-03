/* Named values used across the app. To change a behaviour (a delay, a limit, a default), change it here rather than
   hunting for a number in the code. Drawing sizes that belong to one view live beside that view
   (DENSITIES in tree-layout.js, TIMELINE_GEOMETRY in timeline-layout.js). */

/* ---------- Saved data ---------- */

/** Version of the saved-file format. Bump it, and add a step to MIGRATIONS in schema.js, whenever the format changes. */
const SCHEMA_VERSION = 3;

/** Where things are kept in the browser. Changing a key would orphan everyone's saved data, so the values stay as they are. */
const STORAGE_KEYS = Object.freeze({
  /** The tree itself. "prototype" is historical; the key is kept so existing saves still load. */
  state: 'gtm-prototype-v1',
  /** Safety copies listed under Data, Earlier versions. */
  backups: 'gtm-backups-v1',
  /** View preferences: columns, row spacing, pack, all connections. */
  prefs: 'gtm-prefs-v1',
  /** Saved data that could not be read when the app opened, kept aside instead of being overwritten. */
  unreadable: 'gtm-unreadable-v1',
});

/** How many safety copies are kept, and the most text they may take up together (browsers allow about 5 MB). */
const MAX_BACKUPS = 4;
const MAX_BACKUP_CHARS = 3.2e6;
/** How many unreadable saves are kept aside. */
const MAX_UNREADABLE_COPIES = 3;

/* ---------- Connections ---------- */

/** The kinds of connection stored on each edge (edge.type). Edges run from a (the parent, ancestor or first person) to b. */
const EDGE_TYPE = Object.freeze({
  CHILD: 'child',
  LEGAL: 'legal',
  DESCENDANT: 'descendant',
  SPOUSE: 'spouse',
  LINK: 'link',
});

/** How a person hangs under the one above them in the drawn tree (index.placementOf): an edge type, or one of two extras.
    REVERSE: a married-in person's own parent, drawn beside them as an earlier generation.
    CENSUS: someone added to a group by hand, with no connections, drawn beside the group's first starting person. */
const TREE_PLACEMENT = Object.freeze({ ...EDGE_TYPE, REVERSE: 'reverse', CENSUS: 'census' });

/** Edges that run from a parent or ancestor down to a child or descendant. They define generations and group membership. */
const DESCENT_TYPES = Object.freeze([EDGE_TYPE.CHILD, EDGE_TYPE.LEGAL, EDGE_TYPE.DESCENDANT]);
/** Edges between people of the same generation. */
const SIDE_TYPES = Object.freeze([EDGE_TYPE.SPOUSE, EDGE_TYPE.LINK]);

const isDescentLink = type => DESCENT_TYPES.includes(type);
const isSideLink = type => SIDE_TYPES.includes(type);
/** Placements that put a person one generation below the one above them. */
const isGenerationStep = placement => isDescentLink(placement) || placement === TREE_PLACEMENT.CENSUS;

/** Stops a walk up or down the tree if the data ever holds a loop. No real tree comes close. */
const MAX_TREE_DEPTH = 1000;

/* ---------- Colours ---------- */

/** Colours from files are only accepted in this form, so a shared file cannot slip styling in through a colour field. */
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
/** A person's own colour may also be written in short or alpha form. */
const ANY_HEX_COLOR = /^#[0-9a-f]{3,8}$/i;
/** Used when a colour is missing or not valid. */
const DEFAULT_COLOR = '#5b8a9a';

/** Colours handed out in turn to new groups and to circles from older files. */
const PALETTE = Object.freeze(['#c0507f', '#2f8fd8', '#2f9e44', '#d08a1e', '#7b5fc4', '#1f9d99', '#c4533a', '#6b8e23']);
/** New lines take the same colours, starting with green, blue and pink so the first few lines look distinct from groups. */
const LINE_PALETTE = Object.freeze([
  '#2f9e44',
  '#2f8fd8',
  '#c0507f',
  '#d08a1e',
  '#7b5fc4',
  '#1f9d99',
  '#c4533a',
  '#6b8e23',
]);
/** Colours handed out in turn to new circles. */
const CIRCLE_PALETTE = Object.freeze([
  '#c8553d',
  '#2a9d8f',
  '#4a7fd0',
  '#d9a21b',
  '#8c5bc2',
  '#e07a2f',
  '#5b9a3c',
  '#c2407f',
]);
/** Tag categories get a colour from their name, so the same category always has the same colour. */
const TAG_CATEGORY_PALETTE = Object.freeze([
  '#2a9d8f',
  '#c8553d',
  '#4a7fd0',
  '#b98a12',
  '#8c5bc2',
  '#5b9a3c',
  '#c2407f',
  '#d9622b',
]);
/** Spouse lines on the timeline when no colour has been chosen. */
const SPOUSE_LINE_COLOR = '#d64545';

/* ---------- Lines ---------- */

const DEFAULT_LINE_WIDTH = 2.4;
const LINE_WIDTHS = Object.freeze([
  { width: 1.5, label: 'Thin' },
  { width: DEFAULT_LINE_WIDTH, label: 'Medium' },
  { width: 3.6, label: 'Thick' },
]);

/* ---------- Timing (milliseconds) ---------- */

/** Edits are written to the browser this long after the last change (and straight away when the page is hidden). */
const SAVE_DEBOUNCE_MS = 350;
const SEARCH_DEBOUNCE_MS = 180;
const RESIZE_DEBOUNCE_MS = 60;
const TIMELINE_MESSAGE_MS = 4500;
/** How long a Delete button stays armed for its second click. */
const DELETE_CONFIRM_MS = 3000;
/** How long the browser download link is kept before it is tidied away. */
const DOWNLOAD_LINK_LIFETIME_MS = 1500;
const TOAST_MS = 8000;
const TOAST_WITH_UNDO_MS = 12000;
const TOAST_AFTER_IMPORT_MS = 15000;

/* ---------- Lists ---------- */

const MAX_SEARCH_RESULTS = 8;
const MAX_DATE_ISSUES_LISTED = 40;
const MAX_CONNECTIONS_LISTED = 60;
/** Characters of a name shown in the tree, and on the "Use …" button in the group editor. */
const MAX_NAME_CHARS_IN_TREE = 30;
const MAX_NAME_CHARS_ON_BUTTON = 18;

/* ---------- Ids ---------- */

/** Random characters in a new id when crypto.randomUUID is not available (older browsers). */
const FALLBACK_ID_CHARS = 6;
const BASE36 = 36;

/* ---------- Screen ---------- */

/** Below this width the side panels slide over the canvas instead of sitting beside it. Matches the stylesheet. */
const NARROW_LAYOUT_QUERY = '(max-width:1180px)';
/** A pointer must move this far before a press counts as a drag rather than a click. */
const DRAG_THRESHOLD_PX = 5;
/** Mouse wheels that scroll by lines are converted at this many pixels a line. */
const WHEEL_LINE_PX = 16;
const WHEEL_DELTA_MODE = Object.freeze({ PIXEL: 0, LINE: 1, PAGE: 2 });
/** Caps on a single wheel or trackpad step, so a fast flick cannot fling the view away. */
const WHEEL_MAX_PAN_PX = 120;
const WHEEL_MAX_ZOOM_DELTA = 40;
/** How strongly one wheel step zooms. */
const WHEEL_ZOOM_RATE = 0.012;

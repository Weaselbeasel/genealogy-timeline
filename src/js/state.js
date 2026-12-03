/* The working data, saving it in the browser, and the view settings. */

/** What happened to the browser's saved copy when the app opened: 'none' (nothing saved), 'loaded', or 'unreadable'. */
let startupLoad = 'none';
/** True when saved data could not be read and there was no room to keep a copy of it. Saving then waits until the
    user has downloaded that data from the Data dialog, so it is never overwritten unseen. */
let saveBlocked = false;

/** Reads the saved tree. If it is there but cannot be read, keeps a copy aside instead of letting the next save
    overwrite it. */
function loadSaved() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEYS.state);
  } catch (e) {
    return null; /* storage is switched off; nothing to lose */
  }
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.nodes) && Array.isArray(data.edges)) {
      const ready = normalize(data);
      startupLoad = 'loaded';
      return ready;
    }
  } catch (e) {
    /* falls through to keeping a copy */
  }
  startupLoad = 'unreadable';
  if (!keepUnreadableCopy(raw)) saveBlocked = true;
  return null;
}

/** @returns {{t: number, data: string}[]} newest first */
function readUnreadableCopies() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.unreadable) || '[]');
    return Array.isArray(list) ? list.filter(x => x && typeof x.data === 'string') : [];
  } catch (e) {
    return [];
  }
}
function keepUnreadableCopy(raw) {
  try {
    const list = [{ t: Date.now(), data: raw }].concat(readUnreadableCopies()).slice(0, MAX_UNREADABLE_COPIES);
    localStorage.setItem(STORAGE_KEYS.unreadable, JSON.stringify(list));
    return true;
  } catch (e) {
    return false;
  }
}

/** @type {SavedData} */
// eslint-disable-next-line prefer-const -- replaced by loadData() in data.js
let state = loadSaved() || normalize(clone(SEED));
/** People whose branch is folded in the tree. Written back to state.collapsed on save. */
// eslint-disable-next-line prefer-const -- replaced by actions and loadData()
let collapsedIds = new Set(state.collapsed);

const STATUS_TEXT = {
  saved: 'Saved in this browser',
  failed: 'Not saved. Download a backup from the Data button.',
  blocked: 'Not saved: earlier saved data could not be read. Download it from the Data button first.',
};
function setStatus(text) {
  const el = $('#status');
  if (el) el.textContent = text;
}

let saveTimerId = null;
let savePending = false;
function saveNow() {
  clearTimeout(saveTimerId);
  savePending = false;
  if (saveBlocked) {
    setStatus(STATUS_TEXT.blocked);
    return;
  }
  try {
    state.collapsed = Array.from(collapsedIds);
    localStorage.setItem(STORAGE_KEYS.state, JSON.stringify(state));
    setStatus(STATUS_TEXT.saved);
  } catch (e) {
    setStatus(STATUS_TEXT.failed);
  }
}
/** Saves shortly after the last change, so a burst of edits is written once. */
function save() {
  clearTimeout(saveTimerId);
  savePending = true;
  saveTimerId = setTimeout(saveNow, SAVE_DEBOUNCE_MS);
}
/* Never lose the last edit: write straight away when the page is hidden, closed or switched away from. */
window.addEventListener('pagehide', function () {
  if (savePending) saveNow();
});
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden' && savePending) saveNow();
});

/** The first window the timeline shows (years). */
const TIMELINE_START_WINDOW = Object.freeze({ t0: -4090, t1: -1690 });
/** Where the tree starts: pan offset in pixels and zoom. */
const TREE_START_VIEW = Object.freeze({ x: 24, y: 0, k: 0.85 });

/** View settings and what is selected. Nothing here is saved with the tree; four settings are saved as preferences. */
const UI = {
  /* Selection */
  /** @type {string|null} id of the selected person or event */
  selectedId: null,
  /** @type {'node'|'event'|null} */
  selectedKind: null,
  /** Which canvas is showing. @type {'tree'|'timeline'} */
  view: 'tree',

  /* Search and filters (left panel) */
  search: '',
  /** @type {string|null} */
  tagFilter: null,
  /** @type {string|null} */
  circleFilter: null,
  /** Group highlighted in the left panel. @type {string|null} */
  highlightedGroupId: null,

  /* Groups */
  /** Group shown on its own ("show only"). @type {string|null} */
  focusedGroupId: null,
  /** Fold every group at this nesting level into one name; 0 for none. */
  groupFoldLevel: 0,
  /** Tint people in the tree with their group's colour. */
  tintGroups: true,
  /** Text in the groups search box. */
  groupSearch: '',
  /** Group whose fold or show-only was changed last, to keep it on screen. @type {string|null} */
  lastGroupId: null,
  /** Group open in the group editor. @type {string|null} */
  editingGroupId: null,
  /** Names typed into the group editor's census box. */
  groupDialogNames: '',
  /** People chosen in the group editor as listed alongside the census names. @type {string[]} */
  groupDialogContemporaries: [],
  /** People chosen in the details panel to estimate the selected person's generation. @type {string[]} */
  contemporaries: [],

  /* Tree */
  /** 'gen' lines each generation up in a column; 'depth' keeps each branch tight. Saved as a preference. */
  columnMode: 'gen',
  /** A key of DENSITIES. Saved as a preference. */
  densityName: 'comfortable',
  /** Slide branches together to share empty rows. Saved as a preference. */
  pack: true,
  /** Pan (x, y in pixels) and zoom (k). */
  tree: { ...TREE_START_VIEW },

  /* Timeline */
  /** First and last year shown. */
  tl: { ...TIMELINE_START_WINDOW },
  /** @type {'none'|'lane'|'circle'|'group'|'lineage'} */
  timelineGroupBy: 'none',
  showPeople: true,
  showEvents: true,
  /** Timeline group headings folded shut, by key. @type {Object<string, boolean>} */
  collapsedTimelineGroups: {},
  /** Draw every connection, not just the selected person's. Saved as a preference. */
  timelineAllConnections: false,
  /** Person or event the timeline is centred on. @type {string|null} */
  timelineFocusId: null,
  /** @type {'node'|'event'} */
  timelineFocusKind: 'node',
  timelineBannerMinimised: false,
  /** Scroll the focused row into view on the next draw. */
  timelineScrollToFocus: false,
  /** A short message shown in the timeline banner. */
  timelineMessage: '',

  /* Editing in the left panel */
  /** @type {string|null} built-in line key or line id being edited */
  editingLineId: null,
  /** @type {string|null} */
  editingCircleId: null,
  /** Circle whose Delete button is waiting for its second click. @type {string|null} */
  confirmDeleteCircleId: null,
};

/* The stored preference names are kept from earlier versions so existing preferences still load. */
function loadPrefs() {
  try {
    const prefs = JSON.parse(localStorage.getItem(STORAGE_KEYS.prefs) || 'null');
    if (!prefs) return;
    if (prefs.cols === 'depth' || prefs.cols === 'gen') UI.columnMode = prefs.cols;
    if (DENSITIES[prefs.dens]) UI.densityName = prefs.dens;
    if (typeof prefs.pack === 'boolean') UI.pack = prefs.pack;
    if (typeof prefs.tlLinks === 'boolean') UI.timelineAllConnections = prefs.tlLinks;
  } catch (e) {
    /* unreadable preferences: keep the defaults */
  }
}
function savePrefs() {
  try {
    const prefs = { cols: UI.columnMode, dens: UI.densityName, pack: UI.pack, tlLinks: UI.timelineAllConnections };
    localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(prefs));
  } catch (e) {
    /* preferences are a convenience; nothing to do */
  }
}

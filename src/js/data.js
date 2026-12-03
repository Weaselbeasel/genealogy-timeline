/* The Data dialog: export, import, safety copies with undo, and saved data that could not be read. */

const NOT_AN_EXPORT = 'This does not look like a Genealogy Timeline Maker export.';
const JSON_TYPE = 'application/json';
const TEXT_TYPE = 'text/plain';

/** The tree as it is saved and downloaded. */
const exportJson = () => JSON.stringify(Object.assign({}, state, { collapsed: Array.from(collapsedIds) }), null, 1);

/** "genealogy-timeline-2026-12-03.json" */
function datedFileName(prefix, extension) {
  const today = new Date();
  const twoDigits = n => String(n).padStart(2, '0');
  return `${prefix}-${today.getFullYear()}-${twoDigits(today.getMonth() + 1)}-${twoDigits(today.getDate())}.${extension}`;
}

/** Saves a file: the claude.ai download capability when present, the share sheet on iPad and iPhone, else a normal
    browser download. @returns {Promise<'saved'|'declined'|'started'|'failed'>} */
async function saveFile(name, text, type = JSON_TYPE) {
  return (
    (await saveThroughClaude(name, text)) ||
    (await saveThroughShareSheet(name, text, type)) ||
    browserDownload(name, text, type)
  );
}
/** Inside claude.ai: its own download prompt. Null when not available. */
async function saveThroughClaude(name, text) {
  try {
    const downloads =
      window.claude && typeof window.claude.use === 'function' && (await window.claude.use('downloads'));
    if (!downloads) return null;
    try {
      await downloads.save({ filename: name, data: text });
      return 'saved';
    } catch (err) {
      return err && err.code === 'declined' ? 'declined' : 'failed';
    }
  } catch (e) {
    return null;
  }
}
/** On iPad and iPhone: the share sheet, which offers Save to Files. Null when not available. */
async function saveThroughShareSheet(name, text, type) {
  try {
    const file = typeof File === 'function' ? new File([text], name, { type }) : null;
    const isAppleTouch =
      navigator.maxTouchPoints > 1 && /Mac|iPad|iPhone/.test(navigator.platform || navigator.userAgent || '');
    if (!isAppleTouch || !file || !navigator.canShare || !navigator.canShare({ files: [file] })) return null;
    await navigator.share({ files: [file], title: name });
    return 'saved';
  } catch (err) {
    return err && err.name === 'AbortError' ? 'declined' : null;
  }
}
/** Everywhere else: an ordinary download link. */
function browserDownload(name, text, type) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      link.remove();
    }, DOWNLOAD_LINK_LIFETIME_MS);
    return 'started';
  } catch (e) {
    return 'failed';
  }
}
const DOWNLOAD_MESSAGES = {
  saved: name => 'Saved ' + name + '.',
  declined: () => 'Download cancelled.',
  started: name => 'Download started: ' + name,
  failed: () => 'Could not create the file here. Select the text above and copy it instead.',
};
function downloadCurrentData() {
  const name = datedFileName('genealogy-timeline', 'json');
  saveFile(name, exportJson()).then(result => {
    $('#dlgMsg').textContent = DOWNLOAD_MESSAGES[result](name);
  });
}

function openDataDialog() {
  pendingImport = null;
  $('#dlgText').value = exportJson();
  $('#dlgMsg').textContent = '';
  renderImportConfirm();
  renderBackups();
  $('#dlg').hidden = false;
}

/* ---------- Toasts ---------- */

let toastTimerId = null;
/**
 * A message at the bottom of the window, with optional buttons.
 * @param {string} message
 * @param {{label: string, act: string, i?: number}[]} [actions] buttons, each running an action (and passing i)
 * @param {number} [durationMs]
 */
function showToast(message, actions, durationMs) {
  const toast = $('#toast');
  const buttons = (actions || []).map(
    action =>
      html`<button class="btn sm" data-act="${action.act}" ${action.i != null ? html` data-i="${action.i}"` : ''}>${action.label}</button>`
  );
  toast.innerHTML = html`<span>${message}</span>${buttons}<button class="icon u-inherit-color" data-act="toast-x" aria-label="Dismiss">&times;</button>`;
  toast.hidden = false;
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    toast.hidden = true;
  }, durationMs || TOAST_MS);
}

/* ---------- Safety copies ---------- */

function formatTimestamp(timestamp) {
  try {
    return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch (e) {
    return new Date(timestamp).toString();
  }
}
/** @returns {{t: number, label: string, people: number, events: number, data: string}[]} newest first */
function readBackups() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.backups) || '[]');
    return Array.isArray(list) ? list.filter(x => x && typeof x.data === 'string') : [];
  } catch (e) {
    return [];
  }
}
/** Keeps the last few versions in this browser. Returns false if the browser had no room. */
function saveSafetyCopy(label) {
  if (!state.nodes.length && !state.events.length) return true;
  const copy = { t: Date.now(), label, people: state.nodes.length, events: state.events.length, data: exportJson() };
  const list = [copy].concat(readBackups()).slice(0, MAX_BACKUPS);
  while (list.length > 1 && list.reduce((total, x) => total + x.data.length, 0) > MAX_BACKUP_CHARS) list.pop();
  for (;;) {
    try {
      localStorage.setItem(STORAGE_KEYS.backups, JSON.stringify(list));
      return true;
    } catch (e) {
      if (list.length <= 1) return false;
      list.pop();
    }
  }
}
const peopleAndEvents = (people, events) =>
  `${people} ${plural(people, 'person', 'people')}, ${events} ${plural(events, 'event', 'events')}`;

function renderBackups() {
  const el = $('#dlgBackups');
  if (!el) return;
  const list = readBackups();
  const rows = list.length
    ? list.map(
        (backup, i) =>
          html`<div class="bk"><span class="nm">${formatTimestamp(backup.t)}<div class="sub">${backup.label} · ${peopleAndEvents(backup.people, backup.events)}</div></span><button class="btn sm" data-act="restore-backup" data-i="${i}">Restore</button></div>`
      )
    : html`<div class="note">None yet.</div>`;
  el.innerHTML = html`<h2>Earlier versions</h2><div class="note">A copy of your data is saved here automatically before anything replaces it. The last ${Math.max(list.length, MAX_BACKUPS)} are kept in this browser only.</div>${rows}${unreadableHtml()}`;
}
function restoreBackup(backupIndex) {
  const backup = readBackups()[backupIndex];
  if (!backup) return;
  let data;
  try {
    data = JSON.parse(backup.data);
  } catch (e) {
    $('#dlgMsg').textContent = 'That copy could not be read.';
    return;
  }
  if (!saveSafetyCopy('Before restoring ' + formatTimestamp(backup.t))) {
    $('#dlgMsg').textContent =
      'This browser has no room for a safety copy of what you have now, so nothing was changed. Download it first.';
    return;
  }
  loadData(data);
  renderBackups();
  if (!$('#dlg').hidden) $('#dlgText').value = exportJson();
  showToast(
    'Restored the version from ' + formatTimestamp(backup.t) + '.',
    [{ label: 'Undo', act: 'restore-backup', i: 0 }],
    TOAST_WITH_UNDO_MS
  );
}

/* ---------- Saved data that could not be read ---------- */

/** Unreadable saves kept aside, and (while saving is blocked) the one still in place. */
function unreadableHtml() {
  const copies = readUnreadableCopies();
  if (!copies.length && !saveBlocked) return '';
  const rows = copies.map(
    (copy, i) =>
      html`<div class="bk"><span class="nm">${formatTimestamp(copy.t)}<div class="sub">${copy.data.length} characters</div></span><button class="btn sm" data-act="download-unreadable" data-i="${i}">Download</button></div>`
  );
  if (saveBlocked)
    rows.unshift(
      html`<div class="bk"><span class="nm">Saved in this browser<div class="sub">Changes are not saved until this is downloaded</div></span><button class="btn sm" data-act="download-unreadable" data-i="-1">Download</button></div>`
    );
  return html`<h2>Saved data that could not be read</h2><div class="note">When the app opened, the tree saved in this browser could not be read, so it started without it. Download a copyto repair it or ask for help; it can then be loaded here.</div>${rows}`;
}
/** The tree as saved in this browser, as raw text. */
function savedText() {
  try {
    return localStorage.getItem(STORAGE_KEYS.state) || '';
  } catch (e) {
    return '';
  }
}
/** Downloads an unreadable save (copyIndex -1 for the one still in place, which also lets saving start again). */
function downloadUnreadable(copyIndex) {
  const text = copyIndex < 0 ? savedText() : (readUnreadableCopies()[copyIndex] || {}).data || '';
  const name = datedFileName('genealogy-timeline-unreadable', 'txt');
  saveFile(name, text, TEXT_TYPE).then(result => {
    $('#dlgMsg').textContent = DOWNLOAD_MESSAGES[result](name);
    if (copyIndex < 0 && (result === 'saved' || result === 'started')) {
      saveBlocked = false;
      save();
      renderBackups();
    }
  });
}
/** Tells the user, once, that saved data could not be read when the app opened. */
function reportUnreadableSave() {
  if (startupLoad !== 'unreadable') return;
  if (saveBlocked) setStatus(STATUS_TEXT.blocked);
  showToast(
    'The tree saved in this browser could not be read, so the app opened without it. A copy is kept under Data.',
    [{ label: 'Open Data', act: 'open-data' }],
    TOAST_AFTER_IMPORT_MS
  );
}

/* ---------- Importing ---------- */

/** An import waiting for the user to confirm. @type {{d: object, label: string, kind: 'import'|'reset', failed: boolean}|null} */
let pendingImport = null;

function stageImport(data, label, kind) {
  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error(NOT_AN_EXPORT);
  pendingImport = { d: data, label, kind: kind || 'import', failed: false };
  $('#dlgMsg').textContent = '';
  renderImportConfirm();
}
function countsText(people, events, groups) {
  return peopleAndEvents(people, events) + (groups ? ' and ' + groups + ' ' + plural(groups, 'group', 'groups') : '');
}
function renderImportConfirm() {
  const el = $('#dlgConfirm');
  if (!el) return;
  if (!pendingImport) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  let incoming = pendingImport.d;
  try {
    incoming = normalize(clone(incoming));
  } catch (e) {
    /* counted as it is */
  }
  const mine = countsText(state.nodes.length, state.events.length, state.families.length),
    theirs = countsText(incoming.nodes.length, (incoming.events || []).length, (incoming.families || []).length);
  const erasing = pendingImport.kind === 'reset' && STARTS_BLANK,
    failed = pendingImport.failed;
  el.hidden = false;
  el.innerHTML = html`<b>${erasing ? 'Erase everything?' : 'Replace everything you have now?'}</b><div>You have <b>${mine}</b>. ${
    erasing
      ? 'This will leave an empty tree.'
      : html`Loading ${pendingImport.label} will replace them with <b>${theirs}</b>.`
  }</div><div class="note u-flush">${
    failed
      ? html`<b>This browser has no room for a safety copy.</b> Download your current data first, or replace without a copy.`
      : 'A copy of your current data is kept in this browser first, so you can undo this afterwards.'
  }</div><div class="row"><button class="btn" data-act="download">Download current data first</button><span class="grow"></span><button class="btn" data-act="import-cancel">Cancel</button><button class="btn danger" data-act="import-ok" ${failed ? ' data-force="1"' : ''}>${failed ? 'Replace without a copy' : erasing ? 'Erase everything' : 'Replace'}</button></div>`;
}
function confirmImport(force) {
  if (!pendingImport) return;
  const pending = pendingImport,
    copied = saveSafetyCopy('Before loading ' + pending.label);
  if (!copied && !force) {
    pending.failed = true;
    renderImportConfirm();
    return;
  }
  try {
    loadData(clone(pending.d));
  } catch (err) {
    pendingImport = null;
    renderImportConfirm();
    $('#dlgMsg').textContent = 'Could not load: ' + err.message;
    return;
  }
  pendingImport = null;
  renderImportConfirm();
  $('#dlg').hidden = true;
  showToast(
    'Loaded ' + pending.label + '.',
    copied ? [{ label: 'Undo', act: 'restore-backup', i: 0 }] : [],
    TOAST_AFTER_IMPORT_MS
  );
}
function cancelImport() {
  pendingImport = null;
  renderImportConfirm();
  $('#dlgMsg').textContent = 'Nothing was changed.';
}

/** Replaces everything with new data and starts the view afresh. */
function loadData(data) {
  UI.timelineFocusId = null;
  UI.focusedGroupId = null;
  UI.highlightedGroupId = null;
  UI.groupFoldLevel = 0;
  UI.editingGroupId = null;
  UI.contemporaries = [];
  UI.groupDialogContemporaries = [];
  UI.groupDialogNames = '';
  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error(NOT_AN_EXPORT);
  state = normalize(data);
  applyLineStyles();
  collapsedIds = new Set(state.collapsed);
  UI.selectedId = null;
  UI.selectedKind = null;
  UI.tagFilter = null;
  UI.circleFilter = null;
  UI.search = '';
  $('#q').value = '';
  reindex();
  renderAll();
  syncView();
  showInitialTree();
  save();
}

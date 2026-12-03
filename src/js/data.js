/* ---------- Data dialog ---------- */
const exportJson = () => JSON.stringify(Object.assign({}, state, { collapsed: Array.from(collapsedIds) }), null, 1);
/* Saves a file: the claude.ai download capability when present, the share sheet on iPad/iPhone, else a normal browser download. */
async function saveFile(name, text) {
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const d = await window.claude.use('downloads');
      if (d) {
        try {
          await d.save({ filename: name, data: text });
          return 'saved';
        } catch (err) {
          return err && err.code === 'declined' ? 'declined' : 'failed';
        }
      }
    }
  } catch (_) {}
  try {
    const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
    const ios = navigator.maxTouchPoints > 1 && /Mac|iPad|iPhone/.test(navigator.platform || navigator.userAgent || '');
    if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return 'saved';
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return 'declined';
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
    return 'started';
  } catch (_) {
    return 'failed';
  }
}
function openDataDialog() {
  pendingImport = null;
  $('#dlgText').value = exportJson();
  $('#dlgMsg').textContent = '';
  renderImportConfirm();
  renderBackups();
  $('#dlg').hidden = false;
}

/* ---------- Safety copies, confirmation and undo ---------- */
const BKEY = 'gtm-backups-v1';
let pendingImport = null,
  toastTimerId = null;
function showToast(message, actions, durationMs) {
  const t = $('#toast');
  t.innerHTML =
    '<span>' +
    esc(message) +
    '</span>' +
    (actions || [])
      .map(
        a =>
          '<button class="btn sm" data-act="' +
          a.act +
          '"' +
          (a.i != null ? ' data-i="' + a.i + '"' : '') +
          '>' +
          esc(a.label) +
          '</button>'
      )
      .join('') +
    '<button class="icon" data-act="toast-x" aria-label="Dismiss" style="color:inherit">&times;</button>';
  t.hidden = false;
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    t.hidden = true;
  }, durationMs || 8000);
}
const formatTimestamp = timestamp => {
  try {
    return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch (e) {
    return new Date(timestamp).toString();
  }
};
function readBackups() {
  try {
    const a = JSON.parse(localStorage.getItem(BKEY) || '[]');
    return Array.isArray(a) ? a.filter(x => x && typeof x.data === 'string') : [];
  } catch (e) {
    return [];
  }
}
/* Keeps the last few versions in this browser. Returns false if the browser had no room. */
function saveSafetyCopy(label) {
  if (!state.nodes.length && !state.events.length) return true;
  const rec = {
    t: Date.now(),
    label: label,
    people: state.nodes.length,
    events: state.events.length,
    data: exportJson(),
  };
  let list = [rec].concat(readBackups()).slice(0, 4);
  while (list.length > 1 && list.reduce((n, x) => n + x.data.length, 0) > 3.2e6) list.pop();
  for (;;) {
    try {
      localStorage.setItem(BKEY, JSON.stringify(list));
      return true;
    } catch (e) {
      if (list.length <= 1) return false;
      list.pop();
    }
  }
}
function stageImport(data, label, kind) {
  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges))
    throw new Error('This does not look like a Genealogy Timeline Maker export.');
  pendingImport = { d: data, label: label, kind: kind || 'import', failed: false };
  $('#dlgMsg').textContent = '';
  renderImportConfirm();
}
function renderImportConfirm() {
  const el = $('#dlgConfirm');
  if (!el) return;
  if (!pendingImport) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  let d = pendingImport.d;
  try {
    d = normalize(clone(d));
  } catch (e) {}
  const cnt = (p, e, g) =>
    p +
    ' ' +
    (p === 1 ? 'person' : 'people') +
    ', ' +
    e +
    ' event' +
    (e === 1 ? '' : 's') +
    (g ? ' and ' + g + ' group' + (g === 1 ? '' : 's') : '');
  const mine = cnt(state.nodes.length, state.events.length, state.families.length),
    theirs = cnt(d.nodes.length, (d.events || []).length, (d.families || []).length);
  const clear = pendingImport.kind === 'reset' && STARTS_BLANK;
  el.hidden = false;
  el.innerHTML =
    '<b>' +
    (clear ? 'Erase everything?' : 'Replace everything you have now?') +
    '</b>' +
    '<div>You have <b>' +
    esc(mine) +
    '</b>. ' +
    (clear
      ? 'This will leave an empty tree.'
      : 'Loading ' + esc(pendingImport.label) + ' will replace them with <b>' + esc(theirs) + '</b>.') +
    '</div>' +
    '<div class="note" style="margin:0">' +
    (pendingImport.failed
      ? '<b>This browser has no room for a safety copy.</b> Download your current data first, or replace without a copy.'
      : 'A copy of your current data is kept in this browser first, so you can undo this afterwards.') +
    '</div>' +
    '<div class="row"><button class="btn" data-act="download">Download current data first</button><span class="grow"></span><button class="btn" data-act="import-cancel">Cancel</button>' +
    '<button class="btn danger" data-act="import-ok"' +
    (pendingImport.failed ? ' data-force="1"' : '') +
    '>' +
    (pendingImport.failed ? 'Replace without a copy' : clear ? 'Erase everything' : 'Replace') +
    '</button></div>';
}
function renderBackups() {
  const el = $('#dlgBackups');
  if (!el) return;
  const list = readBackups();
  el.innerHTML =
    '<h2>Earlier versions</h2><div class="note">A copy of your data is saved here automatically before anything replaces it. The last ' +
    Math.max(list.length, 4) +
    ' are kept in this browser only.</div>' +
    (list.length
      ? list
          .map(
            (b, i) =>
              '<div class="bk"><span class="nm">' +
              esc(formatTimestamp(b.t)) +
              '<div class="sub">' +
              esc(b.label) +
              ' · ' +
              b.people +
              ' ' +
              (b.people === 1 ? 'person' : 'people') +
              ', ' +
              b.events +
              ' event' +
              (b.events === 1 ? '' : 's') +
              '</div></div><button class="btn sm" data-act="restore-backup" data-i="' +
              i +
              '">Restore</button></div>'
          )
          .join('')
      : '<div class="note">None yet.</div>');
}
function restoreBackup(backupIndex) {
  const list = readBackups(),
    b = list[backupIndex];
  if (!b) return;
  let d;
  try {
    d = JSON.parse(b.data);
  } catch (e) {
    $('#dlgMsg').textContent = 'That copy could not be read.';
    return;
  }
  const ok = saveSafetyCopy('Before restoring ' + formatTimestamp(b.t));
  if (!ok) {
    $('#dlgMsg').textContent =
      'This browser has no room for a safety copy of what you have now, so nothing was changed. Download it first.';
    return;
  }
  loadData(d);
  renderBackups();
  if (!$('#dlg').hidden) $('#dlgText').value = exportJson();
  showToast(
    'Restored the version from ' + formatTimestamp(b.t) + '.',
    [{ label: 'Undo', act: 'restore-backup', i: 0 }],
    12000
  );
}
function loadData(data) {
  UI.tlFocus = null;
  UI.famFocus = null;
  UI.fFam = null;
  UI.famLevel = 0;
  UI.famEdit = null;
  UI.along = [];
  UI.fdAlong = [];
  UI.fdText = '';
  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges))
    throw new Error('This does not look like a Genealogy Timeline Maker export.');
  state = normalize(data);
  applyLineStyles();
  collapsedIds = new Set(state.collapsed);
  UI.sel = null;
  UI.kind = null;
  UI.fTag = null;
  UI.fCircle = null;
  UI.q = '';
  $('#q').value = '';
  reindex();
  renderAll();
  syncView();
  showInitialTree();
  save();
}

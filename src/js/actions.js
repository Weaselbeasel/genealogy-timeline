/* ---------- Actions ---------- */
function handleAction(actionName, button, event) {
  switch (actionName) {
    case 'view':
      UI.view = button.dataset.v;
      syncView();
      renderInspector();
      if (UI.view === 'timeline') requestAnimationFrame(drawTimeline);
      break;
    case 'f-tag':
      UI.fTag = UI.fTag === button.dataset.id ? null : button.dataset.id;
      renderRail();
      renderCanvas();
      break;
    case 'f-circle':
      UI.fCircle = UI.fCircle === button.dataset.id ? null : button.dataset.id;
      renderRail();
      renderCanvas();
      break;
    case 'clear-filters':
      UI.q = '';
      UI.fTag = null;
      UI.fCircle = null;
      UI.fFam = null;
      $('#q').value = '';
      renderRail();
      renderCanvas();
      break;
    case 'expand-all':
      state.famCollapsed = [];
      UI.famLevel = 0;
      UI.famFocus = null;
      collapsedIds.clear();
      drawTree();
      fitTree();
      save();
      break;
    case 'collapse-all':
      collapsedIds = new Set(
        state.nodes.filter(n => (index.kids.get(n.id) || []).length && index.par.has(n.id)).map(n => n.id)
      );
      drawTree();
      fitTree();
      save();
      break;
    case 'fit':
      fitTree();
      break;
    case 'zoom-in':
      zoomTree(1.25);
      break;
    case 'zoom-out':
      zoomTree(0.8);
      break;
    case 'g-fit':
      fitTimelineToData();
      drawTimeline();
      break;
    case 'g-all':
      UI.tl = { t0: -4150, t1: TODAY + 60 };
      drawTimeline();
      break;
    case 'g-in':
      zoomTimeline(1.4);
      break;
    case 'g-out':
      zoomTimeline(1 / 1.4);
      break;
    case 'show-nodes':
      UI.showNodes = !UI.showNodes;
      button.classList.toggle('on', UI.showNodes);
      drawTimeline();
      break;
    case 'show-events':
      UI.showEvents = !UI.showEvents;
      button.classList.toggle('on', UI.showEvents);
      drawTimeline();
      break;
    case 'toggle-group':
      UI.gc[button.dataset.key] = !UI.gc[button.dataset.key];
      drawTimeline();
      break;
    case 'pick':
      selectItem(button.dataset.k, button.dataset.id);
      break;
    case 'go':
      UI.q = UI.q;
      selectItem('node', button.dataset.id, true);
      break;
    case 'add-person':
      addPerson();
      break;
    case 'add-group':
    case 'fam-new':
      newGroup(UI.kind === 'node' && UI.sel && index.nodes.has(UI.sel) ? UI.sel : null);
      break;
    case 'fam-from':
      newGroup(UI.sel);
      break;
    case 'add-event':
      addEvent();
      break;
    case 'add-circle': {
      const i = $('#newCircle');
      const name = (i.value || '').trim();
      if (!name) {
        i.focus();
        break;
      }
      const pal = ['#c8553d', '#2a9d8f', '#4a7fd0', '#d9a21b', '#8c5bc2', '#e07a2f', '#5b9a3c', '#c2407f'];
      state.circles.push({ id: uid('c'), name: name, color: pal[state.circles.length % pal.length] });
      reindex();
      renderRail();
      renderInspector();
      save();
      break;
    }
    case 'edit-circle':
      UI.editCircle = button.dataset.id;
      UI.delCircle = null;
      renderRail();
      {
        const i = document.querySelector('.cc-name');
        if (i) {
          i.focus();
          i.select();
        }
      }
      break;
    case 'done-circle':
      UI.editCircle = null;
      UI.delCircle = null;
      renderRail();
      renderInspector();
      break;
    case 'del-circle': {
      const id = button.dataset.id;
      if (UI.delCircle !== id) {
        UI.delCircle = id;
        renderRail();
        break;
      }
      state.circles = state.circles.filter(c => c.id !== id);
      state.nodes.concat(state.events).forEach(x => {
        x.circles = (x.circles || []).filter(c => c !== id);
      });
      if (UI.fCircle === id) UI.fCircle = null;
      UI.editCircle = null;
      UI.delCircle = null;
      reindex();
      renderRail();
      renderInspector();
      renderCanvas(true);
      save();
      break;
    }
    case 'tog-circle': {
      const it = selectedItem();
      if (!it) break;
      const i = it.circles.indexOf(button.dataset.id);
      if (i < 0) it.circles.push(button.dataset.id);
      else it.circles.splice(i, 1);
      renderInspector();
      renderRail();
      renderCanvas();
      save();
      break;
    }
    case 'rm-tag': {
      const it = selectedItem();
      if (!it) break;
      it.tags = it.tags.filter(t => t !== button.dataset.id);
      renderInspector();
      renderRail();
      save();
      break;
    }
    case 'clr-gen': {
      const it = selectedItem();
      if (!it) break;
      delete it.gen;
      delete it.genEst;
      renderInspector();
      touched(true);
      drawTree();
      break;
    }
    case 'clr-color': {
      const it = selectedItem();
      if (!it) break;
      it.color = '';
      renderInspector();
      touched();
      break;
    }
    case 'edit-line':
      UI.editLine = UI.editLine === button.dataset.id ? null : button.dataset.id;
      renderLegend();
      break;
    case 'line-new': {
      const l = newLine();
      UI.editLine = l.id;
      applyLineStyles();
      renderLegend();
      save();
      const i = document.querySelector('[data-lname]');
      if (i) {
        i.focus();
        i.select();
      }
      break;
    }
    case 'line-del': {
      const id = button.dataset.id;
      if (lineUsageCounts()['L' + id]) break;
      state.lineTypes = state.lineTypes.filter(l => l.id !== id);
      UI.editLine = null;
      applyLineStyles();
      renderLegend();
      renderInspector();
      renderCanvas(true);
      save();
      break;
    }
    case 'reset-line':
      delete state.lineStyles[button.dataset.id];
      applyLineStyles();
      renderLegend();
      save();
      break;
    case 'fam-hl': {
      UI.fFam = UI.fFam === button.dataset.id ? null : button.dataset.id;
      renderRail();
      renderCanvas(true);
      if (UI.fFam && UI.view === 'tree') fitGroup(UI.fFam);
      break;
    }
    case 'fam-col': {
      const i = state.famCollapsed.indexOf(button.dataset.id);
      if (i >= 0) state.famCollapsed.splice(i, 1);
      else state.famCollapsed.push(button.dataset.id);
      UI.lastFam = button.dataset.id;
      drawTree();
      if (!centerOnGroup(button.dataset.id)) fitTree();
      save();
      break;
    }
    case 'fam-focus': {
      const on = UI.famFocus !== button.dataset.id;
      UI.famFocus = on ? button.dataset.id : null;
      UI.lastFam = button.dataset.id;
      renderRail();
      if (UI.view === 'timeline') {
        drawTimeline();
        break;
      }
      drawTree();
      if (on || !centerOnGroup(button.dataset.id)) fitTree();
      break;
    }
    case 'fam-edit':
      UI.famEdit = button.dataset.id;
      UI.fdAlong = [];
      UI.fdText = '';
      renderGroupDialog();
      $('#famDlg').hidden = false;
      break;
    case 'fam-done':
      $('#famDlg').hidden = true;
      UI.famEdit = null;
      break;
    case 'fam-del': {
      if (!button.dataset.armed) {
        button.dataset.armed = '1';
        button.textContent = 'Click again to delete';
        break;
      }
      const id = UI.famEdit;
      state.families = state.families.filter(f => f.id !== id);
      state.families.forEach(f => {
        if (f.parent === id) delete f.parent;
      });
      state.famCollapsed = state.famCollapsed.filter(x => x !== id);
      if (UI.famFocus === id) UI.famFocus = null;
      if (UI.fFam === id) UI.fFam = null;
      UI.famEdit = null;
      $('#famDlg').hidden = true;
      groupsChanged();
      break;
    }
    case 'fam-rm-origin': {
      const f = groupById(UI.famEdit);
      if (f) {
        f.origins = f.origins.filter(x => x !== button.dataset.id);
        groupsChanged();
      }
      break;
    }
    case 'fam-use-sel': {
      const f = groupById(UI.famEdit);
      if (f && UI.sel && !f.origins.includes(UI.sel)) {
        f.origins.push(UI.sel);
        groupsChanged();
      }
      break;
    }
    case 'fam-add-origin': {
      const f = groupById(UI.famEdit);
      if (f && !f.origins.includes(button.dataset.id)) {
        f.origins.push(button.dataset.id);
        groupsChanged();
      }
      break;
    }
    case 'fam-rm-manual': {
      const f = groupById(UI.famEdit);
      if (f) {
        f.manual = f.manual.filter(x => x !== button.dataset.id);
        groupsChanged();
      }
      break;
    }
    case 'fam-restore': {
      const f = groupById(UI.famEdit);
      if (f) {
        f.excl = f.excl.filter(x => x !== button.dataset.id);
        groupsChanged();
      }
      break;
    }
    case 'fd-add-along':
      if (!UI.fdAlong.includes(button.dataset.id)) UI.fdAlong.push(button.dataset.id);
      renderGroupDialog();
      break;
    case 'fd-rm-along':
      UI.fdAlong = UI.fdAlong.filter(x => x !== button.dataset.id);
      renderGroupDialog();
      break;
    case 'fam-add-people': {
      const f = groupById(UI.famEdit);
      const names = parseNames(UI.fdText);
      if (!f || !names.length) break;
      const est = UI.fdAlong.length ? estimateGenerationFrom(UI.fdAlong) : null;
      names.forEach(nm => {
        const n = {
          id: uid('n'),
          name: nm,
          kind: 'individual',
          tags: [],
          circles: [],
          notes: '',
          color: '',
          lane: '',
          s: null,
          e: null,
          sEst: false,
          eEst: false,
        };
        if (est) {
          n.gen = est.gen;
          n.genEst = true;
          if (est.s != null) {
            n.s = est.s;
            n.sEst = true;
          }
        }
        state.nodes.push(n);
        f.manual.push(n.id);
      });
      UI.fdText = '';
      groupsChanged();
      break;
    }
    case 'fam-leave': {
      const f = groupById(button.dataset.id),
        id = UI.sel;
      if (!f || !id) break;
      if (f.manual.includes(id)) f.manual = f.manual.filter(x => x !== id);
      else if (!f.excl.includes(id)) f.excl.push(id);
      groupsChanged();
      break;
    }
    case 'ins-add-along':
      if (!UI.along.includes(button.dataset.id)) UI.along.push(button.dataset.id);
      renderInspector();
      break;
    case 'ins-rm-along':
      UI.along = UI.along.filter(x => x !== button.dataset.id);
      renderInspector();
      break;
    case 'ins-apply-along': {
      const it = selectedItem();
      const est = UI.along.length ? estimateGenerationFrom(UI.along) : null;
      if (!it || !est) break;
      it.gen = est.gen;
      it.genEst = true;
      if (it.s == null && est.s != null) {
        it.s = est.s;
        it.sEst = true;
      }
      UI.along = [];
      groupsChanged();
      break;
    }
    case 'rm-edge':
      state.edges = state.edges.filter(x => x.id !== button.dataset.id);
      renderInspector();
      renderCanvas();
      save();
      break;
    case 'add-edge':
      addConnection(button.dataset.id);
      break;
    case 'clr': {
      const it = selectedItem();
      if (!it) break;
      const k = button.dataset.k;
      it[k] = null;
      it[k + 'Est'] = false;
      renderInspector();
      touched(true);
      break;
    }
    case 'del':
      if (button.dataset.armed) {
        deleteSelected();
      } else {
        button.dataset.armed = '1';
        button.textContent = 'Click again to delete';
        setTimeout(function () {
          if (button.isConnected) {
            delete button.dataset.armed;
            button.textContent = 'Delete ' + (UI.kind === 'node' ? 'person' : 'event');
          }
        }, 3000);
      }
      break;
    case 'close-insp':
      selectItem(null, null);
      break;
    case 'open-rail':
      document.body.classList.add('rail-open');
      break;
    case 'close-all':
      document.body.classList.remove('rail-open');
      document.body.classList.remove('insp-open');
      break;
    case 'open-data':
      openDataDialog();
      break;
    case 'close-data':
      $('#dlg').hidden = true;
      break;
    case 'download': {
      const d = new Date();
      const p2 = n => (n < 10 ? '0' : '') + n;
      const name =
        'genealogy-timeline-' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + '.json';
      saveFile(name, exportJson()).then(function (r) {
        $('#dlgMsg').textContent =
          r === 'saved'
            ? 'Saved ' + name + '.'
            : r === 'declined'
              ? 'Download cancelled.'
              : r === 'started'
                ? 'Download started: ' + name
                : 'Could not create the file here. Select the text above and copy it instead.';
      });
      break;
    }
    case 'pack': {
      UI.pack = !UI.pack;
      button.classList.toggle('on', UI.pack);
      button.setAttribute('aria-pressed', UI.pack);
      savePrefs();
      drawTree();
      if (UI.kind === 'node' && UI.sel) centerTreeOn(UI.sel);
      else fitTree();
      break;
    }
    case 'tl-links':
      UI.tlLinks = !UI.tlLinks;
      savePrefs();
      drawTimeline();
      break;
    case 'tl-unfocus':
      UI.tlFocus = null;
      drawTimeline();
      renderInspector();
      break;
    case 'tl-bn': {
      UI.tlBnMin = !UI.tlBnMin;
      drawTimeline();
      if (event && event.detail === 0) {
        const t = $('#tlBanner .bn-tg');
        if (t) t.focus();
      }
      break;
    }
    case 'focus': {
      if (!UI.sel) break;
      if (UI.view === 'timeline') {
        focusTimelineOn(UI.sel, UI.kind);
        break;
      }
      if (UI.kind !== 'node') break;
      const keep = new Set([UI.sel].concat(ancestors(UI.sel)));
      collapsedIds = new Set(
        state.nodes.filter(n => (index.kids.get(n.id) || []).length && !keep.has(n.id)).map(n => n.id)
      );
      document.body.classList.remove('insp-open');
      drawTree();
      centerTreeOn(UI.sel, 0.9);
      save();
      break;
    }
    case 'load-text':
      try {
        stageImport(JSON.parse($('#dlgText').value), 'the pasted text');
      } catch (err) {
        $('#dlgMsg').textContent = 'Could not load: ' + err.message;
      }
      break;
    case 'import-cancel':
      pendingImport = null;
      renderImportConfirm();
      $('#dlgMsg').textContent = 'Nothing was changed.';
      break;
    case 'import-ok': {
      if (!pendingImport) break;
      const p = pendingImport,
        ok = saveSafetyCopy('Before loading ' + p.label);
      if (!ok && !button.dataset.force) {
        p.failed = true;
        renderImportConfirm();
        break;
      }
      try {
        loadData(clone(p.d));
      } catch (err) {
        pendingImport = null;
        renderImportConfirm();
        $('#dlgMsg').textContent = 'Could not load: ' + err.message;
        break;
      }
      pendingImport = null;
      renderImportConfirm();
      $('#dlg').hidden = true;
      showToast('Loaded ' + p.label + '.', ok ? [{ label: 'Undo', act: 'restore-backup', i: 0 }] : [], 15000);
      break;
    }
    case 'restore-backup':
      restoreBackup(+button.dataset.i || 0);
      break;
    case 'toast-x':
      $('#toast').hidden = true;
      break;
    case 'reset':
      stageImport(clone(SEED), STARTS_BLANK ? 'a clear start' : 'the sample data', 'reset');
      break;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || (b.id === 'scrim' && false)) return;
  if (b.closest('#treeSvg')) return;
  handleAction(b.dataset.act, b, e);
});
let searchTimerId = null;
$('#q').addEventListener('input', e => {
  UI.q = e.target.value.trim();
  clearTimeout(searchTimerId);
  searchTimerId = setTimeout(() => {
    renderRail();
    renderCanvas();
  }, 180);
});
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('gtm-prefs-v1') || 'null');
    if (p) {
      if (p.cols === 'depth' || p.cols === 'gen') UI.cols = p.cols;
      if (DENSITIES[p.dens]) UI.dens = p.dens;
      if (typeof p.pack === 'boolean') UI.pack = p.pack;
      if (typeof p.tlLinks === 'boolean') UI.tlLinks = p.tlLinks;
    }
  } catch (e) {}
}
function savePrefs() {
  try {
    localStorage.setItem(
      'gtm-prefs-v1',
      JSON.stringify({ cols: UI.cols, dens: UI.dens, pack: UI.pack, tlLinks: UI.tlLinks })
    );
  } catch (e) {}
}
$('#secCircles').addEventListener('input', e => {
  const t = e.target;
  if (!t.classList.contains('cc-col')) return;
  const c = state.circles.find(x => x.id === t.dataset.cid);
  if (!c) return;
  c.color = t.value;
  reindex();
  renderCanvas(true);
  renderInspector();
  save();
});
$('#secCircles').addEventListener('change', e => {
  const t = e.target;
  if (!t.classList.contains('cc-name')) return;
  const c = state.circles.find(x => x.id === t.dataset.cid);
  if (!c) return;
  c.name = (t.value || '').trim() || c.name;
  reindex();
  renderRail();
  renderInspector();
  renderCanvas(true);
  save();
});
$('#secCircles').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.classList.contains('cc-name')) e.target.blur();
});
$('#legend').addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.lcol;
  if (!k) return;
  const ul = lineById(k);
  if (ul) ul.color = e.target.value;
  else (state.lineStyles[k] = state.lineStyles[k] || {}).color = e.target.value;
  applyLineStyles();
  const sv = document.querySelector('.lg [data-act=edit-line][data-id="' + k + '"]');
  const ln = sv && sv.parentNode.querySelector('line');
  if (ln) ln.style.stroke = e.target.value;
  save();
});
$('#legend').addEventListener('change', e => {
  const d = e.target.dataset || {};
  if (d.ldash !== undefined) {
    const ul = lineById(d.ldash);
    if (ul) ul.dash = e.target.value || 'solid';
    else {
      const o = (state.lineStyles[d.ldash] = state.lineStyles[d.ldash] || {});
      if (e.target.value) o.dash = e.target.value;
      else delete o.dash;
    }
  } else if (d.lw !== undefined) {
    const ul = lineById(d.lw);
    if (ul) ul.w = +e.target.value;
  } else if (d.lname !== undefined) {
    const ul = lineById(d.lname);
    if (ul) ul.name = e.target.value.trim() || 'Line';
  } else return;
  applyLineStyles();
  renderLegend();
  renderInspector();
  save();
});
$('#cols').addEventListener('change', e => {
  UI.cols = e.target.value;
  savePrefs();
  drawTree();
  fitTree();
});
$('#dens').addEventListener('change', e => {
  UI.dens = e.target.value;
  savePrefs();
  setDensity(UI.dens);
  drawTree();
  if (UI.kind === 'node' && UI.sel) centerTreeOn(UI.sel);
  else fitTree();
});
/* Open the tree down to N levels: everything deeper is folded into its parent, with a +N badge. */
$('#lvl').addEventListener('change', e => {
  const n = parseInt(e.target.value, 10);
  e.target.value = '';
  if (!n) return;
  reindex();
  const depth = id => {
    let d = 0,
      x = id,
      g = 0;
    while (index.par.has(x) && g++ < 900) {
      d++;
      x = index.par.get(x);
    }
    return d;
  };
  collapsedIds = new Set(
    state.nodes.filter(x => (index.kids.get(x.id) || []).length && depth(x.id) >= n - 1).map(x => x.id)
  );
  drawTree();
  fitTree();
  save();
});
$('#grp').addEventListener('change', e => {
  UI.group = e.target.value;
  drawTimeline();
});
$('#dlgFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      stageImport(JSON.parse(r.result), f.name);
    } catch (err) {
      $('#dlgMsg').textContent = 'Could not load: ' + err.message;
    }
  };
  r.readAsText(f);
  e.target.value = '';
});
$('#famDlg').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'fdQ')
    $('#fdRes').innerHTML = personSearchResults(
      t.value,
      'fam-add-origin',
      new Set((groupById(UI.famEdit) || { origins: [] }).origins)
    );
  else if (t.id === 'fdAQ') $('#fdARes').innerHTML = personSearchResults(t.value, 'fd-add-along', new Set(UI.fdAlong));
  else if (t.id === 'fdText') {
    UI.fdText = t.value;
    const n = parseNames(t.value).length,
      bt = document.querySelector('[data-act=fam-add-people]');
    if (bt) {
      bt.disabled = !n;
      bt.textContent = 'Add ' + (n || '') + ' ' + (n === 1 ? 'person' : 'people');
    }
  }
});
$('#famDlg').addEventListener('change', e => {
  const t = e.target,
    f = groupById(UI.famEdit);
  if (!f) return;
  if (t.id === 'famName') {
    f.name = t.value.trim() || 'Group';
    groupsChanged();
  } else if (t.id === 'famColor') {
    f.color = t.value;
    renderRail();
    drawTree();
    save();
  } else if (t.id === 'famParent') {
    if (t.value === 'auto') delete f.parent;
    else if (t.value === 'none') f.parent = '';
    else f.parent = t.value;
    groupsChanged();
  }
});
$('#famDlg').addEventListener('click', e => {
  if (e.target.id === 'famDlg') {
    $('#famDlg').hidden = true;
    UI.famEdit = null;
  }
});
$('#secFams').addEventListener('input', e => {
  if (e.target.id === 'famQ') {
    UI.famQ = e.target.value;
    updateGroupList();
  }
});
$('#secFams').addEventListener('keydown', e => {
  if (e.target.id === 'famQ' && e.key === 'Escape' && e.target.value) {
    e.target.value = '';
    UI.famQ = '';
    updateGroupList();
    e.stopPropagation();
  }
});
$('#secFams').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'famLvl') {
    UI.famLevel = +t.value || 0;
    drawTree();
    if (UI.famLevel || !centerOnGroup(UI.lastFam)) fitTree();
  } else if (t.id === 'famTint') {
    UI.famTint = t.checked;
    drawTree();
  }
});
$('#insp').addEventListener('change', e => {
  if (e.target.id === 'famJoin' && e.target.value) {
    const f = groupById(e.target.value);
    const id = UI.sel;
    if (f && id) {
      f.excl = f.excl.filter(x => x !== id);
      if (!(index.fam.get(f.id) || new Set()).has(id) || true) {
        if (!f.manual.includes(id)) f.manual.push(id);
      }
      groupsChanged();
    }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (pendingImport) {
      pendingImport = null;
      renderImportConfirm();
    }
    $('#dlg').hidden = true;
    $('#famDlg').hidden = true;
    UI.famEdit = null;
    document.body.classList.remove('rail-open');
  }
});
if (typeof ResizeObserver !== 'undefined') {
  let t = null;
  new ResizeObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (UI.view === 'timeline') drawTimeline();
    }, 60);
  }).observe($('#canvas'));
}

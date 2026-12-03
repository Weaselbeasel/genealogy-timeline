/* ---------- Actions ---------- */
function act(a, b, e) {
  switch (a) {
    case 'view':
      UI.view = b.dataset.v;
      syncView();
      renderInsp();
      if (UI.view === 'timeline') requestAnimationFrame(drawGantt);
      break;
    case 'f-tag':
      UI.fTag = UI.fTag === b.dataset.id ? null : b.dataset.id;
      renderRail();
      renderCanvas();
      break;
    case 'f-circle':
      UI.fCircle = UI.fCircle === b.dataset.id ? null : b.dataset.id;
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
      S.famCollapsed = [];
      UI.famLevel = 0;
      UI.famFocus = null;
      COL.clear();
      drawTree();
      fitTree();
      save();
      break;
    case 'collapse-all':
      COL = new Set(S.nodes.filter(n => (M.kids.get(n.id) || []).length && M.par.has(n.id)).map(n => n.id));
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
      fitData();
      drawGantt();
      break;
    case 'g-all':
      UI.tl = { t0: -4150, t1: TODAY + 60 };
      drawGantt();
      break;
    case 'g-in':
      zoomTl(1.4);
      break;
    case 'g-out':
      zoomTl(1 / 1.4);
      break;
    case 'show-nodes':
      UI.showNodes = !UI.showNodes;
      b.classList.toggle('on', UI.showNodes);
      drawGantt();
      break;
    case 'show-events':
      UI.showEvents = !UI.showEvents;
      b.classList.toggle('on', UI.showEvents);
      drawGantt();
      break;
    case 'toggle-group':
      UI.gc[b.dataset.key] = !UI.gc[b.dataset.key];
      drawGantt();
      break;
    case 'pick':
      select(b.dataset.k, b.dataset.id);
      break;
    case 'go':
      UI.q = UI.q;
      select('node', b.dataset.id, true);
      break;
    case 'add-person':
      addNode();
      break;
    case 'add-group':
    case 'fam-new':
      newFamily(UI.kind === 'node' && UI.sel && M.nodes.has(UI.sel) ? UI.sel : null);
      break;
    case 'fam-from':
      newFamily(UI.sel);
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
      S.circles.push({ id: uid('c'), name: name, color: pal[S.circles.length % pal.length] });
      reindex();
      renderRail();
      renderInsp();
      save();
      break;
    }
    case 'edit-circle':
      UI.editCircle = b.dataset.id;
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
      renderInsp();
      break;
    case 'del-circle': {
      const id = b.dataset.id;
      if (UI.delCircle !== id) {
        UI.delCircle = id;
        renderRail();
        break;
      }
      S.circles = S.circles.filter(c => c.id !== id);
      S.nodes.concat(S.events).forEach(x => {
        x.circles = (x.circles || []).filter(c => c !== id);
      });
      if (UI.fCircle === id) UI.fCircle = null;
      UI.editCircle = null;
      UI.delCircle = null;
      reindex();
      renderRail();
      renderInsp();
      renderCanvas(true);
      save();
      break;
    }
    case 'tog-circle': {
      const it = curItem();
      if (!it) break;
      const i = it.circles.indexOf(b.dataset.id);
      if (i < 0) it.circles.push(b.dataset.id);
      else it.circles.splice(i, 1);
      renderInsp();
      renderRail();
      renderCanvas();
      save();
      break;
    }
    case 'rm-tag': {
      const it = curItem();
      if (!it) break;
      it.tags = it.tags.filter(t => t !== b.dataset.id);
      renderInsp();
      renderRail();
      save();
      break;
    }
    case 'clr-gen': {
      const it = curItem();
      if (!it) break;
      delete it.gen;
      delete it.genEst;
      renderInsp();
      touched(true);
      drawTree();
      break;
    }
    case 'clr-color': {
      const it = curItem();
      if (!it) break;
      it.color = '';
      renderInsp();
      touched();
      break;
    }
    case 'edit-line':
      UI.editLine = UI.editLine === b.dataset.id ? null : b.dataset.id;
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
      const id = b.dataset.id;
      if (lineUse()['L' + id]) break;
      S.lineTypes = S.lineTypes.filter(l => l.id !== id);
      UI.editLine = null;
      applyLineStyles();
      renderLegend();
      renderInsp();
      renderCanvas(true);
      save();
      break;
    }
    case 'reset-line':
      delete S.lineStyles[b.dataset.id];
      applyLineStyles();
      renderLegend();
      save();
      break;
    case 'fam-hl': {
      UI.fFam = UI.fFam === b.dataset.id ? null : b.dataset.id;
      renderRail();
      renderCanvas(true);
      if (UI.fFam && UI.view === 'tree') fitGroup(UI.fFam);
      break;
    }
    case 'fam-col': {
      const i = S.famCollapsed.indexOf(b.dataset.id);
      if (i >= 0) S.famCollapsed.splice(i, 1);
      else S.famCollapsed.push(b.dataset.id);
      UI.lastFam = b.dataset.id;
      drawTree();
      if (!centerOnGroup(b.dataset.id)) fitTree();
      save();
      break;
    }
    case 'fam-focus': {
      const on = UI.famFocus !== b.dataset.id;
      UI.famFocus = on ? b.dataset.id : null;
      UI.lastFam = b.dataset.id;
      renderRail();
      if (UI.view === 'timeline') {
        drawGantt();
        break;
      }
      drawTree();
      if (on || !centerOnGroup(b.dataset.id)) fitTree();
      break;
    }
    case 'fam-edit':
      UI.famEdit = b.dataset.id;
      UI.fdAlong = [];
      UI.fdText = '';
      renderFamDlg();
      $('#famDlg').hidden = false;
      break;
    case 'fam-done':
      $('#famDlg').hidden = true;
      UI.famEdit = null;
      break;
    case 'fam-del': {
      if (!b.dataset.armed) {
        b.dataset.armed = '1';
        b.textContent = 'Click again to delete';
        break;
      }
      const id = UI.famEdit;
      S.families = S.families.filter(f => f.id !== id);
      S.families.forEach(f => {
        if (f.parent === id) delete f.parent;
      });
      S.famCollapsed = S.famCollapsed.filter(x => x !== id);
      if (UI.famFocus === id) UI.famFocus = null;
      if (UI.fFam === id) UI.fFam = null;
      UI.famEdit = null;
      $('#famDlg').hidden = true;
      famChanged();
      break;
    }
    case 'fam-rm-origin': {
      const f = famById(UI.famEdit);
      if (f) {
        f.origins = f.origins.filter(x => x !== b.dataset.id);
        famChanged();
      }
      break;
    }
    case 'fam-use-sel': {
      const f = famById(UI.famEdit);
      if (f && UI.sel && !f.origins.includes(UI.sel)) {
        f.origins.push(UI.sel);
        famChanged();
      }
      break;
    }
    case 'fam-add-origin': {
      const f = famById(UI.famEdit);
      if (f && !f.origins.includes(b.dataset.id)) {
        f.origins.push(b.dataset.id);
        famChanged();
      }
      break;
    }
    case 'fam-rm-manual': {
      const f = famById(UI.famEdit);
      if (f) {
        f.manual = f.manual.filter(x => x !== b.dataset.id);
        famChanged();
      }
      break;
    }
    case 'fam-restore': {
      const f = famById(UI.famEdit);
      if (f) {
        f.excl = f.excl.filter(x => x !== b.dataset.id);
        famChanged();
      }
      break;
    }
    case 'fd-add-along':
      if (!UI.fdAlong.includes(b.dataset.id)) UI.fdAlong.push(b.dataset.id);
      renderFamDlg();
      break;
    case 'fd-rm-along':
      UI.fdAlong = UI.fdAlong.filter(x => x !== b.dataset.id);
      renderFamDlg();
      break;
    case 'fam-add-people': {
      const f = famById(UI.famEdit);
      const names = parseNames(UI.fdText);
      if (!f || !names.length) break;
      const est = UI.fdAlong.length ? estimateFrom(UI.fdAlong) : null;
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
        S.nodes.push(n);
        f.manual.push(n.id);
      });
      UI.fdText = '';
      famChanged();
      break;
    }
    case 'fam-leave': {
      const f = famById(b.dataset.id),
        id = UI.sel;
      if (!f || !id) break;
      if (f.manual.includes(id)) f.manual = f.manual.filter(x => x !== id);
      else if (!f.excl.includes(id)) f.excl.push(id);
      famChanged();
      break;
    }
    case 'ins-add-along':
      if (!UI.along.includes(b.dataset.id)) UI.along.push(b.dataset.id);
      renderInsp();
      break;
    case 'ins-rm-along':
      UI.along = UI.along.filter(x => x !== b.dataset.id);
      renderInsp();
      break;
    case 'ins-apply-along': {
      const it = curItem();
      const est = UI.along.length ? estimateFrom(UI.along) : null;
      if (!it || !est) break;
      it.gen = est.gen;
      it.genEst = true;
      if (it.s == null && est.s != null) {
        it.s = est.s;
        it.sEst = true;
      }
      UI.along = [];
      famChanged();
      break;
    }
    case 'rm-edge':
      S.edges = S.edges.filter(x => x.id !== b.dataset.id);
      renderInsp();
      renderCanvas();
      save();
      break;
    case 'add-edge':
      addEdge(b.dataset.id);
      break;
    case 'clr': {
      const it = curItem();
      if (!it) break;
      const k = b.dataset.k;
      it[k] = null;
      it[k + 'Est'] = false;
      renderInsp();
      touched(true);
      break;
    }
    case 'del':
      if (b.dataset.armed) {
        deleteCurrent();
      } else {
        b.dataset.armed = '1';
        b.textContent = 'Click again to delete';
        setTimeout(function () {
          if (b.isConnected) {
            delete b.dataset.armed;
            b.textContent = 'Delete ' + (UI.kind === 'node' ? 'person' : 'event');
          }
        }, 3000);
      }
      break;
    case 'close-insp':
      select(null, null);
      break;
    case 'open-rail':
      document.body.classList.add('rail-open');
      break;
    case 'close-all':
      document.body.classList.remove('rail-open');
      document.body.classList.remove('insp-open');
      break;
    case 'open-data':
      openData();
      break;
    case 'close-data':
      $('#dlg').hidden = true;
      break;
    case 'download': {
      const d = new Date();
      const p2 = n => (n < 10 ? '0' : '') + n;
      const name =
        'genealogy-timeline-' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + '.json';
      saveFile(name, exportText()).then(function (r) {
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
      b.classList.toggle('on', UI.pack);
      b.setAttribute('aria-pressed', UI.pack);
      savePrefs();
      drawTree();
      if (UI.kind === 'node' && UI.sel) centerOn(UI.sel);
      else fitTree();
      break;
    }
    case 'tl-links':
      UI.tlLinks = !UI.tlLinks;
      savePrefs();
      drawGantt();
      break;
    case 'tl-unfocus':
      UI.tlFocus = null;
      drawGantt();
      renderInsp();
      break;
    case 'tl-bn': {
      UI.tlBnMin = !UI.tlBnMin;
      drawGantt();
      if (e && e.detail === 0) {
        const t = $('#tlBanner .bn-tg');
        if (t) t.focus();
      }
      break;
    }
    case 'focus': {
      if (!UI.sel) break;
      if (UI.view === 'timeline') {
        tlFocusOn(UI.sel, UI.kind);
        break;
      }
      if (UI.kind !== 'node') break;
      const keep = new Set([UI.sel].concat(ancestors(UI.sel)));
      COL = new Set(S.nodes.filter(n => (M.kids.get(n.id) || []).length && !keep.has(n.id)).map(n => n.id));
      document.body.classList.remove('insp-open');
      drawTree();
      centerOn(UI.sel, 0.9);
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
      PEND = null;
      renderConfirm();
      $('#dlgMsg').textContent = 'Nothing was changed.';
      break;
    case 'import-ok': {
      if (!PEND) break;
      const p = PEND,
        ok = snapshot('Before loading ' + p.label);
      if (!ok && !b.dataset.force) {
        p.failed = true;
        renderConfirm();
        break;
      }
      try {
        loadData(clone(p.d));
      } catch (err) {
        PEND = null;
        renderConfirm();
        $('#dlgMsg').textContent = 'Could not load: ' + err.message;
        break;
      }
      PEND = null;
      renderConfirm();
      $('#dlg').hidden = true;
      toast('Loaded ' + p.label + '.', ok ? [{ label: 'Undo', act: 'restore-backup', i: 0 }] : [], 15000);
      break;
    }
    case 'restore-backup':
      restoreBackup(+b.dataset.i || 0);
      break;
    case 'toast-x':
      $('#toast').hidden = true;
      break;
    case 'reset':
      stageImport(clone(SEED), BLANK ? 'a clear start' : 'the sample data', 'reset');
      break;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || (b.id === 'scrim' && false)) return;
  if (b.closest('#treeSvg')) return;
  act(b.dataset.act, b, e);
});
let qTimer = null;
$('#q').addEventListener('input', e => {
  UI.q = e.target.value.trim();
  clearTimeout(qTimer);
  qTimer = setTimeout(() => {
    renderRail();
    renderCanvas();
  }, 180);
});
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('gtm-prefs-v1') || 'null');
    if (p) {
      if (p.cols === 'depth' || p.cols === 'gen') UI.cols = p.cols;
      if (DENS[p.dens]) UI.dens = p.dens;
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
  const c = S.circles.find(x => x.id === t.dataset.cid);
  if (!c) return;
  c.color = t.value;
  reindex();
  renderCanvas(true);
  renderInsp();
  save();
});
$('#secCircles').addEventListener('change', e => {
  const t = e.target;
  if (!t.classList.contains('cc-name')) return;
  const c = S.circles.find(x => x.id === t.dataset.cid);
  if (!c) return;
  c.name = (t.value || '').trim() || c.name;
  reindex();
  renderRail();
  renderInsp();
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
  else (S.lineStyles[k] = S.lineStyles[k] || {}).color = e.target.value;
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
      const o = (S.lineStyles[d.ldash] = S.lineStyles[d.ldash] || {});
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
  renderInsp();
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
  if (UI.kind === 'node' && UI.sel) centerOn(UI.sel);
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
    while (M.par.has(x) && g++ < 900) {
      d++;
      x = M.par.get(x);
    }
    return d;
  };
  COL = new Set(S.nodes.filter(x => (M.kids.get(x.id) || []).length && depth(x.id) >= n - 1).map(x => x.id));
  drawTree();
  fitTree();
  save();
});
$('#grp').addEventListener('change', e => {
  UI.group = e.target.value;
  drawGantt();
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
    $('#fdRes').innerHTML = personResults(
      t.value,
      'fam-add-origin',
      new Set((famById(UI.famEdit) || { origins: [] }).origins)
    );
  else if (t.id === 'fdAQ') $('#fdARes').innerHTML = personResults(t.value, 'fd-add-along', new Set(UI.fdAlong));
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
    f = famById(UI.famEdit);
  if (!f) return;
  if (t.id === 'famName') {
    f.name = t.value.trim() || 'Group';
    famChanged();
  } else if (t.id === 'famColor') {
    f.color = t.value;
    renderRail();
    drawTree();
    save();
  } else if (t.id === 'famParent') {
    if (t.value === 'auto') delete f.parent;
    else if (t.value === 'none') f.parent = '';
    else f.parent = t.value;
    famChanged();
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
    updateFamList();
  }
});
$('#secFams').addEventListener('keydown', e => {
  if (e.target.id === 'famQ' && e.key === 'Escape' && e.target.value) {
    e.target.value = '';
    UI.famQ = '';
    updateFamList();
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
    const f = famById(e.target.value);
    const id = UI.sel;
    if (f && id) {
      f.excl = f.excl.filter(x => x !== id);
      if (!(M.fam.get(f.id) || new Set()).has(id) || true) {
        if (!f.manual.includes(id)) f.manual.push(id);
      }
      famChanged();
    }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (PEND) {
      PEND = null;
      renderConfirm();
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
      if (UI.view === 'timeline') drawGantt();
    }, 60);
  }).observe($('#canvas'));
}

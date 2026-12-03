/* ---------- Filters ---------- */
const filtersActive = () => !!(UI.q || UI.fTag || UI.fCircle || UI.fFam);
function itemMatches(item) {
  if (UI.fTag && !item.tags.includes(UI.fTag)) return false;
  if (UI.fCircle && !item.circles.includes(UI.fCircle)) return false;
  if (UI.fFam && !(index.fam.get(UI.fFam) || new Set()).has(item.id)) return false;
  if (UI.q && item.name.toLowerCase().indexOf(UI.q.toLowerCase()) < 0) return false;
  return true;
}
function idsOpenedByFilters() {
  const s = new Set();
  if (!filtersActive()) return s;
  state.nodes.forEach(n => {
    if (itemMatches(n)) {
      let p = index.par.get(n.id),
        g = 0;
      while (p && !s.has(p) && g++ < 200) {
        s.add(p);
        p = index.par.get(p);
      }
    }
  });
  return s;
}

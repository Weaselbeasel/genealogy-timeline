/* ---------- Filters ---------- */
const filtersOn = () => !!(UI.q || UI.fTag || UI.fCircle || UI.fFam);
function itemMatches(it) {
  if (UI.fTag && !it.tags.includes(UI.fTag)) return false;
  if (UI.fCircle && !it.circles.includes(UI.fCircle)) return false;
  if (UI.fFam && !(M.fam.get(UI.fFam) || new Set()).has(it.id)) return false;
  if (UI.q && it.name.toLowerCase().indexOf(UI.q.toLowerCase()) < 0) return false;
  return true;
}
function forceOpen() {
  const s = new Set();
  if (!filtersOn()) return s;
  S.nodes.forEach(n => {
    if (itemMatches(n)) {
      let p = M.par.get(n.id),
        g = 0;
      while (p && !s.has(p) && g++ < 200) {
        s.add(p);
        p = M.par.get(p);
      }
    }
  });
  return s;
}

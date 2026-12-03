/* ---------- Dates: a signed decimal year. BCE year Y starts at -Y, CE year Y starts at Y-1. There is no year 0. ---------- */
function toP(y, era, m) {
  y = Math.max(1, Math.round(y));
  const f = m > 0 ? (m - 1) / 12 : 0;
  return era === 'BCE' ? -y + f : y - 1 + f;
}
function fromP(p) {
  if (p < 0) {
    const y = Math.ceil(-p - 1e-9);
    const f = p + y;
    return { y: y, era: 'BCE', m: f > 0.001 ? Math.min(12, Math.floor(f * 12 + 1e-6) + 1) : 0 };
  }
  const y = Math.floor(p + 1e-9) + 1;
  const f = p - (y - 1);
  return { y: y, era: 'CE', m: f > 0.001 ? Math.min(12, Math.floor(f * 12 + 1e-6) + 1) : 0 };
}
const fy = d => (d.m ? MON[d.m - 1] + ' ' : '') + d.y;
const fmtP = p => {
  const d = fromP(p);
  return fy(d) + ' ' + d.era;
};
function spanText(it) {
  if (it.s == null) return '';
  const a = fromP(it.s),
    sa = it.sEst ? '≈' : '';
  if (it.e == null) return sa + fy(a) + ' ' + a.era;
  const b = fromP(it.e),
    sb = it.eEst ? '≈' : '';
  return a.era === b.era
    ? sa + fy(a) + '–' + sb + fy(b) + ' ' + a.era
    : sa + fy(a) + ' ' + a.era + '–' + sb + fy(b) + ' ' + b.era;
}
function durText(it) {
  if (it.s == null || it.e == null) return '';
  const d = it.e - it.s;
  if (d < 0) return '';
  return d >= 1.5 ? Math.round(d) + ' yrs' : (Math.round(d * 12) || 1) + ' mo';
}
const now = new Date();
const TODAY = now.getFullYear() - 1 + now.getMonth() / 12;

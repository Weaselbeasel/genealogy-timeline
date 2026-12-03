/* ---------- Dates: a signed decimal year. BCE year Y starts at -Y, CE year Y starts at Y-1. There is no year 0. ---------- */
function toDecimalYear(year, era, month) {
  year = Math.max(1, Math.round(year));
  const f = month > 0 ? (month - 1) / 12 : 0;
  return era === 'BCE' ? -year + f : year - 1 + f;
}
function fromDecimalYear(decimalYear) {
  if (decimalYear < 0) {
    const y = Math.ceil(-decimalYear - 1e-9);
    const f = decimalYear + y;
    return { y: y, era: 'BCE', m: f > 0.001 ? Math.min(12, Math.floor(f * 12 + 1e-6) + 1) : 0 };
  }
  const y = Math.floor(decimalYear + 1e-9) + 1;
  const f = decimalYear - (y - 1);
  return { y: y, era: 'CE', m: f > 0.001 ? Math.min(12, Math.floor(f * 12 + 1e-6) + 1) : 0 };
}
const formatYear = date => (date.m ? MONTH_NAMES[date.m - 1] + ' ' : '') + date.y;
const formatDecimalYear = decimalYear => {
  const d = fromDecimalYear(decimalYear);
  return formatYear(d) + ' ' + d.era;
};
function dateSpanText(item) {
  if (item.s == null) return '';
  const a = fromDecimalYear(item.s),
    sa = item.sEst ? '≈' : '';
  if (item.e == null) return sa + formatYear(a) + ' ' + a.era;
  const b = fromDecimalYear(item.e),
    sb = item.eEst ? '≈' : '';
  return a.era === b.era
    ? sa + formatYear(a) + '–' + sb + formatYear(b) + ' ' + a.era
    : sa + formatYear(a) + ' ' + a.era + '–' + sb + formatYear(b) + ' ' + b.era;
}
function durationText(item) {
  if (item.s == null || item.e == null) return '';
  const d = item.e - item.s;
  if (d < 0) return '';
  return d >= 1.5 ? Math.round(d) + ' yrs' : (Math.round(d * 12) || 1) + ' mo';
}
const startupDate = new Date();
const TODAY = startupDate.getFullYear() - 1 + startupDate.getMonth() / 12;

/* Dates are stored as a signed decimal year. BCE year Y starts at -Y, CE year Y starts at Y-1. There is no year 0.
   A month adds (month - 1) / 12, so 1 CE March is 0.1667 and 1 BCE March is -0.8333. */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_PER_YEAR = 12;
/** Absorbs floating-point error when turning a decimal year back into a whole year and month. */
const YEAR_ROUNDING = 1e-9;
const MONTH_ROUNDING = 1e-6;
/** A fraction of a year smaller than this means no month was given. */
const MONTH_PRESENT_FROM = 0.001;
/** Spans shorter than this are shown in months. */
const SHOW_YEARS_FROM = 1.5;
const ESTIMATE_MARK = '≈';

/**
 * @param {number} year whole year, 1 or more
 * @param {'BCE'|'CE'} era
 * @param {number} month 1-12, or 0 for no month
 * @returns {number} decimal year
 */
function toDecimalYear(year, era, month) {
  year = Math.max(1, Math.round(year));
  const fraction = month > 0 ? (month - 1) / MONTHS_PER_YEAR : 0;
  return era === 'BCE' ? -year + fraction : year - 1 + fraction;
}

const monthFromFraction = fraction =>
  fraction > MONTH_PRESENT_FROM
    ? Math.min(MONTHS_PER_YEAR, Math.floor(fraction * MONTHS_PER_YEAR + MONTH_ROUNDING) + 1)
    : 0;

/**
 * @param {number} decimalYear
 * @returns {{y: number, era: 'BCE'|'CE', m: number}} whole year, era and month (0 when none)
 */
function fromDecimalYear(decimalYear) {
  if (decimalYear < 0) {
    const year = Math.ceil(-decimalYear - YEAR_ROUNDING);
    return { y: year, era: 'BCE', m: monthFromFraction(decimalYear + year) };
  }
  const year = Math.floor(decimalYear + YEAR_ROUNDING) + 1;
  return { y: year, era: 'CE', m: monthFromFraction(decimalYear - (year - 1)) };
}

const formatYear = date => (date.m ? MONTH_NAMES[date.m - 1] + ' ' : '') + date.y;
const formatDecimalYear = decimalYear => {
  const date = fromDecimalYear(decimalYear);
  return formatYear(date) + ' ' + date.era;
};

/** "≈1200–1150 BCE", "Mar 30 BCE–14 CE" or a single date. Empty when there is no start. */
function dateSpanText(item) {
  if (item.s == null) return '';
  const start = fromDecimalYear(item.s),
    startMark = item.sEst ? ESTIMATE_MARK : '';
  if (item.e == null) return startMark + formatYear(start) + ' ' + start.era;
  const end = fromDecimalYear(item.e),
    endMark = item.eEst ? ESTIMATE_MARK : '';
  return start.era === end.era
    ? startMark + formatYear(start) + '–' + endMark + formatYear(end) + ' ' + start.era
    : startMark + formatYear(start) + ' ' + start.era + '–' + endMark + formatYear(end) + ' ' + end.era;
}

/** "75 yrs" or "8 mo". Empty without both dates, or when the end is before the start. */
function durationText(item) {
  if (item.s == null || item.e == null) return '';
  const years = item.e - item.s;
  if (years < 0) return '';
  return years >= SHOW_YEARS_FROM ? Math.round(years) + ' yrs' : (Math.round(years * MONTHS_PER_YEAR) || 1) + ' mo';
}

const startupDate = new Date();
/** Today as a decimal year, for the timeline's Today line. */
const TODAY = startupDate.getFullYear() - 1 + startupDate.getMonth() / MONTHS_PER_YEAR;

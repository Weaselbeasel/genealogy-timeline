/* Small helpers used everywhere. */

/** Starting data. tools/build.py puts an empty tree here for the app, or the Bible example for the claude.ai page. */
const SEED = /*SEED*/ null;
const STARTS_BLANK = !SEED.nodes.length;
const RESET_LABEL = STARTS_BLANK ? 'Clear all data' : 'Reset to the sample';

const $ = (selector, root) => (root || document).querySelector(selector);
const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Makes any value safe to put inside HTML text or a quoted attribute. */
const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => HTML_ESCAPES[ch]);

/** Text already known to be safe HTML. html`` leaves it as it is instead of escaping it again. */
class SafeHtml {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}
/** Marks markup that was built safely elsewhere (an icon, or the output of another html``) as safe. */
const rawHtml = text => new SafeHtml(String(text));
function htmlValue(value) {
  if (value instanceof SafeHtml) return value.text;
  if (Array.isArray(value)) return value.map(htmlValue).join('');
  if (value == null || value === false) return '';
  return esc(value);
}
/** Builds markup with every inserted value escaped, unless it is itself html`` (or rawHtml). Arrays are joined, and
    null, undefined and false insert nothing, so `${cond && html`…`}` and `${list.map(…)}` work as expected. */
function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => {
    out += htmlValue(value) + strings[i + 1];
  });
  return new SafeHtml(out);
}

/** A new id: a one-letter prefix saying what it is, then random characters. */
function uid(prefix) {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return (
      prefix +
      window.crypto
        .randomUUID()
        .replace(/-/g, '')
        .slice(0, 2 * FALLBACK_ID_CHARS)
    );
  }
  return (
    prefix +
    Math.random()
      .toString(BASE36)
      .slice(2, 2 + FALLBACK_ID_CHARS)
  );
}
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const matchesMedia = query => window.matchMedia && window.matchMedia(query).matches;
const isHexColor = value => typeof value === 'string' && HEX_COLOR.test(value);
const validColor = (value, fallback) => (isHexColor(value) ? value : fallback);
const truncate = (text, maxLength) => (text.length > maxLength ? text.slice(0, maxLength - 1) + '…' : text);
const plural = (count, one, many) => (count === 1 ? one : many);

/** The list stored under key in a Map, created empty on first use. */
function listIn(map, key) {
  let list = map.get(key);
  if (!list) map.set(key, (list = []));
  return list;
}

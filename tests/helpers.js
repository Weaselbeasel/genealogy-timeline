/* Shared test helpers: serve the built app from the repo root, open it in a real browser, load fixtures. */
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

function serve() {
  return new Promise(resolve => {
    const srv = http
      .createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
        const file = path.join(ROOT, rel);
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      })
      .listen(0, '127.0.0.1', () =>
        resolve({ url: 'http://127.0.0.1:' + srv.address().port + '/', close: () => srv.close() })
      );
  });
}

async function start() {
  const server = await serve();
  const browser = await chromium.launch();
  return {
    server,
    browser,
    close: async () => {
      await browser.close();
      server.close();
    },
  };
}

/* Opens a fresh blank copy of the app. page.errs collects script errors, page.external any request that left the site. */
async function open(env, opts = {}) {
  const ctx = await env.browser.newContext({
    viewport: { width: opts.w || 1500, height: opts.h || 900 },
    colorScheme: opts.scheme || 'light',
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  page.errs = [];
  page.external = [];
  page.on('pageerror', e => page.errs.push(e.message));
  page.on('request', r => {
    const u = r.url();
    if (!u.startsWith(env.server.url) && !u.startsWith('data:') && !u.startsWith('blob:')) page.external.push(u);
  });
  await page.goto(env.server.url);
  await page.waitForFunction(() => window.__gtm);
  return page;
}

const fixture = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));
const load = (page, data) => page.evaluate(d => window.__gtm.load(d), data);
const state = page =>
  page.evaluate(() => {
    const S = window.__gtm.S();
    return { nodes: S.nodes.length, edges: S.edges.length, families: S.families.length, events: S.events.length };
  });
const node = (id, name, s, e, extra) =>
  Object.assign(
    {
      id,
      name,
      kind: 'individual',
      tags: [],
      circles: [],
      notes: '',
      color: '',
      lane: '',
      s: s == null ? null : s,
      e: e == null ? null : e,
      sEst: false,
      eEst: false,
    },
    extra || {}
  );
const blankData = (nodes, edges, extra) =>
  Object.assign(
    { nodes: nodes || [], edges: edges || [], events: [], tags: [], circles: [], lanes: [], collapsed: [], v: 2 },
    extra || {}
  );
/** Waits until the app has finished reacting to the last action: no save, search or resize is pending, and two frames
    have been drawn (some redraws wait for the next frame). Use this instead of a fixed pause. */
async function settle(page) {
  await page.waitForFunction(() => window.__gtm.idle());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
const rng = seed => {
  let r = seed >>> 0;
  return () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
};

module.exports = { start, open, fixture, load, state, node, blankData, rng, settle, ROOT };

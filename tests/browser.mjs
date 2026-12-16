// Browser test helpers: a tiny static server for the repo and Playwright pages with the
// game loaded. Browser tests run once per TARGET:
//   dev    dev.html over http (the source modules)
//   built  index.html over http (the published single file)
//   file   index.html opened straight from disk (file://)
// Any console error or uncaught exception on a page fails the test.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AssertionError } from './harness.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DESKTOP = { viewport: { width: 1366, height: 768 } };
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };

export async function serve() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try {
      const body = await readFile(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

let browser = null;
async function getBrowser() {
  if (!browser) {
    const { chromium } = await import('playwright');
    browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  }
  return browser;
}
export async function closeBrowser() {
  await browser?.close();
  browser = null;
}

export function targets(serverUrl) {
  return [
    { name: 'dev', url: serverUrl + 'dev.html' },
    { name: 'built', url: serverUrl + 'index.html' },
    { name: 'file', url: pathToFileURL(join(ROOT, 'index.html')).href },
  ];
}

/**
 * The object a browser test receives.
 *   t.open({ phone: true, query: '?seed=x&speed=20' })  opens the game, resolves once it runs
 *   t.tap(page, id)   taps a target by id: 'card:3', 'play', 'startDay', 'shelf:0', 'panel:buy'...
 *                     (ids come from render.js; window.openingDay.ids() lists what's on screen)
 */
export function browserContext(target) {
  const opened = [];
  const t = {
    target: target.name,
    async open({ phone = false, query = '?seed=test&speed=20' } = {}) {
      const ctx = await (await getBrowser()).newContext(phone ? PHONE : DESKTOP);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      });
      opened.push({ ctx, errors });
      await page.goto(target.url + query);
      await page.waitForFunction(() => window.openingDay && !document.getElementById('boot'), null, { timeout: 15000 });
      page.touch = phone;
      return page;
    },
    async tapAt(page, [x, y]) {
      if (page.touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    },
    async tap(page, id) {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const at = await page.evaluate((id) => window.openingDay.client(id), id);
      if (!at) throw new AssertionError(`nothing to tap called ${id}; on screen: ${await page.evaluate(() => window.openingDay.ids().join(' '))}`);
      await t.tapAt(page, at);
      // Let the game draw the result, so the next look at the screen sees it.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    },
  };
  t.finish = async () => {
    const errors = opened.flatMap((o) => o.errors);
    await Promise.all(opened.map((o) => o.ctx.close()));
    if (errors.length) throw new AssertionError('errors on the page:\n' + errors.join('\n'));
  };
  return t;
}

export async function until(fn, ms = 5000, msg = 'timed out') {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new AssertionError(msg);
    await new Promise((r) => setTimeout(r, 50));
  }
}

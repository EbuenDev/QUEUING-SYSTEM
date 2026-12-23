import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, '../..');

// Every screen is checked at these sizes. The last one is a phone held sideways.
export const SIZES = [
  { width: 360, height: 740 }, { width: 390, height: 812 }, { width: 768, height: 1024 }, { width: 1024, height: 768 },
  { width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 812, height: 375 },
];

// Closes the pages a test opened as soon as it ends. Open pages keep asking the server for updates
// every second, which slows every test after them.
const openContexts = new AsyncLocalStorage();
export function test(name, ...rest) {
  const run = rest.pop();
  nodeTest(name, ...rest, (t) => openContexts.run([], async () => {
    try {
      await run(t);
    } finally {
      await Promise.all(openContexts.getStore().map((context) => context.close()));
    }
  }));
}

async function freePort() {
  return new Promise((done) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

export async function startApp() {
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const php = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', root, resolve(here, 'router.php')], { stdio: 'ignore' });
  for (let i = 0; ; i++) {
    try {
      await fetch(`${baseUrl}/backend/api_postgres.php`);
      break;
    } catch (error) {
      if (i > 50) throw error;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  const browser = await chromium.launch({ channel: 'msedge' });
  return {
    baseUrl,
    browser,
    async stop() {
      await browser.close();
      php.kill();
    },
  };
}

const PATIENTS = { empty: 0, normal: 8, many: 40, long: 8 };

// Each CDN file is downloaded once per test file, so tests do not wait on the network every time.
const cdnFiles = new Map();
async function fromCdnCache(route) {
  const url = route.request().url();
  if (!cdnFiles.has(url)) {
    cdnFiles.set(url, fetch(url).then(async (r) => ({
      status: r.status,
      headers: { 'content-type': r.headers.get('content-type'), 'access-control-allow-origin': '*' },
      body: Buffer.from(await r.arrayBuffer()),
    })));
  }
  try {
    await route.fulfill(await cdnFiles.get(url));
  } catch {
    // No internet, or the page closed first. Either way the page carries on without the file.
    await route.abort().catch(() => {});
  }
}

export async function openStaff(app, options) {
  const { page: name, width, height = 812, scenario = 'normal', section, signedIn = true, touch = false, blockCdn = false } = options;
  const context = await app.browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, timezoneId: 'Asia/Manila' });
  openContexts.getStore()?.push(context);
  await context.addCookies([{ name: 'scenario', value: scenario, url: app.baseUrl }]);
  // Videos are never needed, and the icon and chart CDNs can be cut off to act like a clinic with no internet.
  await context.route(/youtube\.com|ytimg\.com/, (route) => route.abort());
  await context.route(/cdnjs|jsdelivr/, (route) => (blockCdn ? route.abort() : fromCdnCache(route)));
  // PHP's test server answers one request at a time, so page files come straight from disk.
  await context.route(/\/public\//, (route) => {
    const path = resolve(root, `.${decodeURIComponent(new URL(route.request().url()).pathname)}`);
    return (existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 })).catch(() => {});
  });
  if (signedIn) {
    await context.addInitScript(() => {
      if (sessionStorage.getItem('test-signed-in')) return;
      sessionStorage.setItem('test-signed-in', '1');
      sessionStorage.setItem('queue-admin-auth', 'true');
      sessionStorage.setItem('queue-doctor-auth', 'true');
    });
  }
  context.setDefaultTimeout(10000);
  context.setDefaultNavigationTimeout(30000);
  const page = await context.newPage();
  await page.goto(`${app.baseUrl}/public/${name}.html`, { waitUntil: 'domcontentloaded' });
  // `state` is the global in app.js. Wait until the first answer has been stored, then let it draw.
  await page.waitForFunction((total) => state.patients.length === total, PATIENTS[scenario]);
  await page.waitForTimeout(150);
  if (section) await openSection(page, section);
  return page;
}

export async function openSection(page, section) {
  await page.evaluate((s) => document.querySelector(`.nav-item[data-page="${s}"]`).click(), section);
  await page.waitForTimeout(100);
}

export async function parentTag(page, selector) {
  return page.locator(selector).evaluate((el) => el.parentElement.tagName);
}

// Runs act() and returns the change requests it caused. Background reads are left out.
export async function postsFrom(page, act) {
  const posts = [];
  const listen = (request) => {
    if (request.method() !== 'POST' || !request.url().includes('api_postgres.php')) return;
    const body = request.postDataJSON();
    if (!/^(poll|get)-/.test(body.action) && body.action !== 'mark-messages-read') posts.push(body);
  };
  page.on('request', listen);
  await act();
  // Wait for the first request, then a little longer to catch any extra one.
  for (let i = 0; i < 30 && posts.length === 0; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(300);
  page.off('request', listen);
  return posts;
}

// Lists what a person could not read, reach or tap. Pass scopes to check only parts of the page.
export async function layoutProblems(page, scopes = null) {
  return page.evaluate((scopeList) => {
    // The new patient alert covers things for 10 seconds on purpose, and has its own test.
    const alertBox = document.getElementById('admin-notification');
    if (alertBox) alertBox.style.display = 'none';

    const problems = [];
    const name = (el) => {
      const text = (el.getAttribute('aria-label') || el.textContent || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList[0] ? `.${el.classList[0]}` : ''} "${text}"`;
    };
    const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().width > 0;
    // These two boxes scroll sideways on purpose, inside themselves.
    const scrollsInside = (el) => el.closest('.message-quick-replies, .yakap-print-body');

    const width = document.documentElement.clientWidth;
    if (!scopeList && document.documentElement.scrollWidth > width) {
      problems.push(`page is ${document.documentElement.scrollWidth}px wide in a ${width}px window`);
    }
    const areas = scopeList ? scopeList.flatMap((s) => [...document.querySelectorAll(s)]) : [document.body];
    const all = (selector) => areas.flatMap((area) => [...area.querySelectorAll(selector)]).filter(shown);

    for (const el of all('button, a, input, select, textarea, h1, h2, h3, td, li, img')) {
      if (scrollsInside(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.left < -1 || box.right > width + 1) problems.push(`past the edge: ${name(el)}`);
    }
    for (const el of all('button, .btn, select')) {
      const { height } = el.getBoundingClientRect();
      if (height < 43.5) problems.push(`only ${Math.round(height)}px high: ${name(el)}`);
    }
    for (const el of all('input:not([type=checkbox]), select, textarea')) {
      if (parseFloat(getComputedStyle(el).fontSize) < 16) problems.push(`text under 16px: ${name(el)}`);
    }
    for (const el of all('button, a, input, select, textarea')) {
      if (el.disabled) continue;
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!top || !(el.contains(top) || top.contains(el))) problems.push(`covered by ${top ? name(top) : 'the window edge'}: ${name(el)}`);
    }
    window.scrollTo(0, 0);
    if (alertBox) alertBox.style.display = '';
    return problems;
  }, scopes);
}

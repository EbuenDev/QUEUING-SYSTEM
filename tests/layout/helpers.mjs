import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, '../..');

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

export async function openStaff(app, options) {
  const { page: name, width, height = 812, scenario = 'normal', section, signedIn = true, touch = false, blockCdn = false } = options;
  const context = await app.browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, timezoneId: 'Asia/Manila' });
  await context.addCookies([{ name: 'scenario', value: scenario, url: app.baseUrl }]);
  // Videos are never needed, and the icon and chart CDNs can be cut off to act like a clinic with no internet.
  await context.route(/youtube\.com|ytimg\.com/, (route) => route.abort());
  if (blockCdn) await context.route(/cdnjs|jsdelivr/, (route) => route.abort());
  if (signedIn) {
    await context.addInitScript(() => {
      if (sessionStorage.getItem('test-signed-in')) return;
      sessionStorage.setItem('test-signed-in', '1');
      sessionStorage.setItem('queue-admin-auth', 'true');
      sessionStorage.setItem('queue-doctor-auth', 'true');
    });
  }
  const page = await context.newPage();
  const firstState = page.waitForResponse((r) => r.url().includes('api_postgres.php') && r.request().method() === 'GET');
  await page.goto(`${app.baseUrl}/public/${name}.html`);
  await firstState;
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
  await page.waitForTimeout(400);
  page.off('request', listen);
  return posts;
}

import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { layoutProblems, openStaff, startApp, test } from './helpers.mjs';

const WIDTHS = [360, 390, 768, 1024, 1280, 1440, 1920];
const PAGES = ['dashboard', 'queue', 'records', 'followup', 'video', 'history', 'yakap-prescription', 'about'];

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const visibleLabels = (page) => page.locator('#staff-nav button').evaluateAll((buttons) => buttons
  .filter((b) => b.checkVisibility())
  .map((b) => b.querySelector('.nav-label').innerText.trim()));
const isOpen = (page) => page.locator('.admin-sidebar').evaluate((el) => el.classList.contains('is-more-open'));
const box = (page, selector) => page.locator(selector).boundingBox();

describe('admin shell', { concurrency: 3 }, () => {
  for (const width of WIDTHS) {
    test(`shell and sign-in fit at ${width}`, async () => {
      const signedOut = await openStaff(app, { page: 'admin', width, signedIn: false });
      assert.deepEqual(await layoutProblems(signedOut), []);
      const signedIn = await openStaff(app, { page: 'admin', width });
      assert.deepEqual(await layoutProblems(signedIn, ['.admin-header', '.admin-sidebar']), []);
    });
  }

  test('phone bar shows Overview, Queue, Follow-up, History, More', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390 });
    assert.deepEqual(await visibleLabels(page), ['Overview', 'Queue', 'Follow-up', 'History', 'More']);
    const bar = await box(page, '.admin-sidebar');
    assert.equal(Math.round(bar.y + bar.height), 812);
  });

  test('More opens Records, Video, Prescription, About and Logout', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390, touch: true });
    await page.locator('#nav-more-btn').tap();
    assert.equal(await page.locator('#nav-more-btn').getAttribute('aria-expanded'), 'true');
    for (const name of ['records', 'video', 'yakap-prescription', 'about']) {
      assert.ok(await page.locator(`.nav-item[data-page="${name}"]`).isVisible(), name);
    }
    assert.ok(await page.locator('#menu-logout').isVisible());
    assert.deepEqual(await layoutProblems(page, ['.admin-sidebar']), []);
    await page.locator('.nav-item[data-page="records"]').tap();
    assert.ok(await page.locator('#page-records').isVisible());
    assert.equal(await isOpen(page), false);
    assert.equal(await page.locator('#nav-more-btn').getAttribute('aria-expanded'), 'false');
  });

  test('More closes on Escape and on a tap outside, and focus returns to it', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390 });
    const focused = () => page.evaluate(() => document.activeElement.id);
    await page.locator('#nav-more-btn').click();
    await page.keyboard.press('Escape');
    assert.equal(await isOpen(page), false);
    assert.equal(await focused(), 'nav-more-btn');
    await page.locator('#nav-more-btn').click();
    await page.mouse.click(195, 120);
    assert.equal(await isOpen(page), false);
    assert.equal(await focused(), 'nav-more-btn');
  });

  test('Logout from More resets the menu', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390 });
    await page.locator('#nav-more-btn').click();
    await page.locator('#menu-logout').click();
    await page.locator('#confirm-logout-btn').click();
    await page.locator('#login-card').waitFor({ state: 'visible' });
    assert.equal(await isOpen(page), false);
    assert.equal(await page.locator('.admin-sidebar').isVisible(), false);
  });

  test('saved collapsed menu is ignored on phones and tablets', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390 });
    await page.evaluate(() => {
      localStorage.setItem('rhu_sidebar_collapsed', 'true');
      document.querySelector('.admin-sidebar').classList.add('collapsed');
    });
    const label = page.locator('.nav-item[data-page="queue"] .nav-label');
    assert.equal(await label.isVisible(), true, 'phone');
    await page.setViewportSize({ width: 768, height: 1024 });
    assert.equal(await label.isVisible(), true, 'tablet');
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal(await label.isVisible(), false, 'desktop');
  });

  test('all 8 pages can be reached at 812x375', async () => {
    const page = await openStaff(app, { page: 'admin', width: 812, height: 375, touch: true });
    for (const name of PAGES) {
      await page.locator(`.nav-item[data-page="${name}"]`).tap();
      assert.ok(await page.locator(`#page-${name}`).isVisible(), name);
    }
    const main = await box(page, '.admin-main');
    assert.ok(main.width > 600, `content is ${main.width}px wide`);
  });

  test('menu labels are readable without internet icons', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390, blockCdn: true });
    assert.deepEqual(await visibleLabels(page), ['Overview', 'Queue', 'Follow-up', 'History', 'More']);
    assert.deepEqual(await layoutProblems(page, ['.admin-sidebar']), []);
  });

  test('every button shows words when icons cannot load', async () => {
    for (const [width, section] of [[360, 'queue'], [1440, 'queue'], [360, 'yakap-prescription'], [1440, 'yakap-prescription']]) {
      const page = await openStaff(app, { page: 'admin', width, height: 900, section, blockCdn: true });
      const check = async (scope) => {
        const blank = await page.locator(`${scope} button`).evaluateAll((buttons) => buttons.filter((b) => {
          const added = getComputedStyle(b, '::after').content.replace(/^(none|normal)$|"/g, '');
          return b.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !/[\p{L}×]/u.test(b.innerText + added);
        }).map((b) => b.id || b.className));
        assert.deepEqual(blank, [], `${section} ${scope} at ${width}`);
        assert.deepEqual(await layoutProblems(page, [scope]), [], `${section} ${scope} at ${width}`);
        const cut = await page.locator(`${scope} button`).evaluateAll((els) => els.filter((b) => b.checkVisibility() && b.scrollWidth > b.clientWidth + 1).map((b) => b.id || b.className));
        assert.deepEqual(cut, [], `words cut off, ${section} ${scope} at ${width}`);
      };
      await check('.admin-header');
      await check('.admin-main');
      if (width === 1440) {
        await page.locator('.sidebar-toggle-btn').click();
        await page.waitForTimeout(400);
        await check('.admin-sidebar');
      }
      await page.locator('#message-btn').click();
      await page.waitForTimeout(300);
      await check('#message-popup');
    }
  });

  test('buttons show only their icon when icons load', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390, section: 'queue' });
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.btn-tbl-delete'), '::after').content), 'none');
  });

  test('new patient alert sits below the phone header', async () => {
    const page = await openStaff(app, { page: 'admin', width: 390 });
    await page.evaluate(() => document.getElementById('admin-notification').classList.add('visible'));
    await page.waitForTimeout(600);
    const [alert, header, bar] = await Promise.all(['#admin-notification', '.admin-header', '.admin-sidebar'].map((s) => box(page, s)));
    assert.ok(alert.y >= header.y + header.height, 'overlaps the header');
    assert.ok(alert.y + alert.height <= bar.y, 'overlaps the bottom bar');
    assert.ok(alert.x >= 0 && alert.x + alert.width <= 390, 'past the edge');
  });

  for (const scenario of ['normal', 'long']) {
    test(`chat fills the phone screen and its form is reachable (${scenario})`, async () => {
      const page = await openStaff(app, { page: 'admin', width: 390, scenario });
      await page.locator('#message-btn').click();
      await page.waitForTimeout(400);
      const popup = await box(page, '#message-popup');
      assert.equal(Math.round(popup.width), 390);
      assert.equal(Math.round(popup.y + popup.height), 812);
      assert.deepEqual(await layoutProblems(page, ['#message-popup']), []);
    });
  }
});

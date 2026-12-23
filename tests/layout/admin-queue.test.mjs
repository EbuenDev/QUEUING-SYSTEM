import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { layoutProblems, openStaff, postsFrom, SIZES, startApp } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const CARDS = ['.card-current-patient', '.card-next-patient', '.card-add-patient', '.card-waiting-list'];
const openQueue = (options) => openStaff(app, { page: 'admin', section: 'queue', ...options });

describe('admin queue', { concurrency: 4 }, () => {
  for (const scenario of ['empty', 'normal', 'many', 'long']) {
    test(`queue has no layout problems (${scenario})`, async () => {
      const page = await openQueue({ width: 360, scenario });
      for (const size of SIZES) {
        await page.setViewportSize(size);
        assert.deepEqual(await layoutProblems(page), [], `${size.width}x${size.height}`);
      }
    });
  }

  test('phone order is current, next, add, waiting', async () => {
    const page = await openQueue({ width: 390 });
    const tops = await page.evaluate((cards) => cards.map((c) => document.querySelector(c).getBoundingClientRect().top), CARDS);
    assert.deepEqual(tops, [...tops].sort((a, b) => a - b));
    const inHtml = await page.locator('.admin-queue-dashboard > .card').evaluateAll((els) => els.map((el) => `.${el.classList[2]}`));
    assert.deepEqual(inHtml, CARDS);
  });

  test('desktop keeps two columns: add and current on the left, next and waiting on the right', async () => {
    const page = await openQueue({ width: 1440 });
    const [current, next, add, waiting] = await Promise.all(CARDS.map((c) => page.locator(c).boundingBox()));
    assert.equal(add.x, current.x);
    assert.equal(next.x, waiting.x);
    assert.ok(next.x > add.x + add.width);
    assert.ok(current.y > add.y && waiting.y > next.y);
  });

  test('add form is closed on phones, open from 768', async () => {
    const page = await openQueue({ width: 390 });
    const toggle = page.locator('#add-patient-toggle');
    assert.equal(await page.locator('#patient-form').isVisible(), false);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await toggle.click();
    assert.equal(await page.locator('#patient-form').isVisible(), true);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'patient-name');
    await toggle.click();
    assert.equal(await page.locator('#patient-form').isVisible(), false);
    await page.setViewportSize({ width: 768, height: 1024 });
    assert.equal(await page.locator('#patient-form').isVisible(), true);
    assert.equal(await toggle.isVisible(), false);
  });

  test('typed name and open form survive a refresh', async () => {
    const page = await openQueue({ width: 390 });
    await page.locator('#add-patient-toggle').click();
    await page.locator('#patient-name').fill('Half typed na');
    for (let i = 0; i < 2; i++) await page.waitForResponse((r) => r.url().includes('api_postgres.php'));
    await page.evaluate(() => renderAdminQueue());
    assert.equal(await page.locator('#patient-name').inputValue(), 'Half typed na');
    assert.equal(await page.locator('#patient-form').isVisible(), true);
  });

  test('phone can add, serve, skip and prioritize', async () => {
    const page = await openQueue({ width: 390, touch: true });
    await page.locator('#add-patient-toggle').tap();
    await page.locator('#patient-name').fill('Phone Sample');
    const [added] = await postsFrom(page, () => page.locator('.mockup-btn-add').tap());
    assert.equal(added.name, 'Phone Sample');
    for (const [button, action] of [['serve', 'serve'], ['skip', 'skip'], ['prioritize', 'prioritize-patient']]) {
      const posts = await postsFrom(page, () => page.locator(`#patient-list [data-id="p2"] [data-action="${button}"]`).tap());
      assert.deepEqual(posts.map((p) => [p.action, p.id]), [[action, 'p2']]);
    }
  });

  test('row cards label the queue number, patient, priority and status', async () => {
    const page = await openQueue({ width: 390 });
    const labels = await page.locator('#patient-list tr').first().locator('td[data-label]').evaluateAll((cells) => cells.map((c) => c.dataset.label));
    assert.deepEqual(labels, ['Queue No.', 'Patient', 'Priority', 'Status']);
  });

  test('row buttons have names', async () => {
    const page = await openQueue({ width: 390 });
    const names = await page.locator('.mockup-tbl-btn').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')));
    assert.ok(names.length > 0);
    assert.ok(names.every((n) => n?.trim()), JSON.stringify(names));
  });

  test('drag hint shows only with a mouse', async () => {
    const mouse = await openQueue({ width: 1440 });
    assert.equal(await mouse.locator('.priority-badge-info').isVisible(), true);
    assert.equal(await mouse.locator('.drag-handle').first().isVisible(), true);
    const touch = await openQueue({ width: 768, touch: true });
    assert.equal(await touch.locator('.priority-badge-info').isVisible(), false);
    assert.equal(await touch.locator('.drag-handle').first().isVisible(), false);
  });
});

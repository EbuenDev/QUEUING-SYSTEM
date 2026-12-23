import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { openStaff, startApp, test } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const CARDS = '#current-serving, #next-patient, #waiting-list li, #followup-list li';

describe('waiting room', () => {
  test('shows names in queue order and never a queue number', async () => {
    const page = await openStaff(app, { page: 'index', width: 1920, height: 1080 });
    const texts = await page.locator(CARDS).evaluateAll((els) => els.map((el) => el.textContent.trim()));
    const expected = await page.evaluate(() => {
      const names = (status) => state.patients.filter((p) => p.status === status).map((p) => p.name);
      const waiting = names('waiting');
      return [names('serving')[0], waiting[0], ...waiting, ...names('follow-up')];
    });
    assert.deepEqual(texts, expected);
  });

  test('shows no number placeholder when nobody is in the queue', async () => {
    const page = await openStaff(app, { page: 'index', width: 1920, height: 1080, scenario: 'empty' });
    assert.equal(await page.locator('#current-serving').innerText(), 'No patient');
    assert.equal(await page.locator('#next-patient').innerText(), 'No patient');
  });

  test('names are large, and long ones stay inside their card', async () => {
    const page = await openStaff(app, { page: 'index', width: 1920, height: 1080, scenario: 'long' });
    const sizes = await page.locator('.patient-name').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    assert.ok(sizes[0] >= 40 && Math.min(...sizes) >= 24, `text sizes: ${sizes}`);
    for (const width of [1920, 1366, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const outside = await page.locator('.patient-name').evaluateAll((els) => els.filter((el) => {
        const card = el.closest('li, .queue-card').getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        return text.left < card.left - 1 || text.right > card.right + 1 || el.scrollWidth > el.clientWidth + 1;
      }).length);
      assert.equal(outside, 0, `${outside} names stick out at ${width}`);
    }
  });

  test('admin still shows the queue number on every row', async () => {
    const page = await openStaff(app, { page: 'admin', width: 1440, height: 900, section: 'queue' });
    const missing = await page.evaluate(() => [...document.querySelectorAll('#patient-list .draggable-row')]
      .filter((row) => !row.innerText.includes(`#${state.patients.find((p) => p.id === row.dataset.id).queueNumber}`)).length);
    assert.ok(await page.locator('#patient-list .draggable-row').count() > 0);
    assert.equal(missing, 0);
  });
});

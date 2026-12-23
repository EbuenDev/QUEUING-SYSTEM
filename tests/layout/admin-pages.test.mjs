import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { layoutProblems, openSection, openStaff, SIZES, startApp, test } from './helpers.mjs';

const SECTION_GROUPS = [['dashboard', 'followup', 'history', 'records', 'video'], ['yakap-prescription', 'about']];

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const open = (options) => openStaff(app, { page: 'admin', ...options });
const box = (page, selector) => page.locator(selector).boundingBox();
const inView = async (page, selector) => {
  const [b, view] = [await box(page, selector), page.viewportSize()];
  return Boolean(b) && b.x >= 0 && b.y >= 0 && b.x + b.width <= view.width && b.y + b.height <= view.height;
};

describe('admin pages', { concurrency: 3 }, () => {
  for (const scenario of ['empty', 'normal', 'many', 'long']) {
    for (const sections of SECTION_GROUPS) {
      test(`${sections.join(', ')} have no layout problems (${scenario})`, async () => {
        const page = await open({ width: 360, scenario });
        for (const section of sections) {
          await openSection(page, section);
          for (const size of SIZES) {
            await page.setViewportSize(size);
            assert.deepEqual(await layoutProblems(page), [], `${section} at ${size.width}x${size.height}`);
          }
        }
      });
    }
  }

  test('overview cards: 2 per row at 390, 4 at 1440', async () => {
    const page = await open({ width: 390 });
    const firstRow = () => page.locator('#page-dashboard .stat-card').evaluateAll((cards) => {
      const tops = cards.map((c) => c.getBoundingClientRect().top);
      return tops.filter((t) => t === tops[0]).length;
    });
    assert.equal(await firstRow(), 2);
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal(await firstRow(), 4);
  });

  test('chart is not wider than its card after the window shrinks', async () => {
    const page = await open({ width: 1440 });
    await page.setViewportSize({ width: 390, height: 812 });
    await page.waitForTimeout(500);
    const [chart, card] = [await box(page, '#consultation-chart'), await box(page, '.chart-card')];
    assert.ok(chart.width > 200 && chart.x >= card.x && chart.x + chart.width <= card.x + card.width);
  });

  test('video preview keeps 16:9 and sits beside the details only on desktop', async () => {
    const page = await open({ width: 390, section: 'video' });
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const preview = await box(page, '#video-preview-container');
      assert.ok(Math.abs(preview.width / preview.height - 16 / 9) < 0.02, `${width}: ${preview.width}x${preview.height}`);
      const details = await box(page, '.video-details-card');
      assert.equal(details.x > preview.x, width >= 1024, `side by side at ${width}`);
    }
  });

  for (const [width, height] of [[390, 812], [812, 375]]) {
    test(`edit checkup and follow-up pop-ups keep Save and Cancel in view at ${width}x${height}`, async () => {
      const page = await open({ width, height, section: 'history' });
      await page.locator('#consultation-history [data-action="edit-history"]').first().click();
      for (const button of ['#edit-history-form [type=submit]', '#cancel-history-edit-btn']) assert.ok(await inView(page, button), button);
      assert.deepEqual(await layoutProblems(page, ['#edit-history-modal']), []);
      await page.locator('#cancel-history-edit-btn').click();

      await openSection(page, 'queue');
      await page.locator('#admin-followup-btn').click();
      for (const button of ['#followup-form [type=submit]', '#cancel-followup-btn']) assert.ok(await inView(page, button), button);
      await page.locator('#cancel-followup-btn').click();

      await page.locator('#patient-list [data-action="edit"]').first().click();
      for (const button of ['#edit-patient-form [type=submit]', '#cancel-edit-btn']) assert.ok(await inView(page, button), button);
      assert.deepEqual(await layoutProblems(page, ['#edit-patient-modal']), []);
    });
  }

  test('prescription cards label every value and name every button', async () => {
    const page = await open({ width: 390, section: 'yakap-prescription' });
    const row = page.locator('#admin-yakap-prescriptions-table-body tr').first();
    const labels = await row.locator('td[data-label]').evaluateAll((cells) => cells.map((c) => c.dataset.label));
    assert.deepEqual(labels, ['Rx Number', 'Patient', 'Queue #', 'Uploaded', 'Doctor', 'Status']);
    const names = await row.locator('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label') || b.innerText.trim()));
    assert.deepEqual(names, ['Print (Half A4)', 'View Full PNG', 'Delete Prescription']);
  });

  test('prescriptions are a table on desktop, and nothing scrolls sideways on tablets', async () => {
    const page = await open({ width: 768, section: 'yakap-prescription', scenario: 'long' });
    const spare = () => page.locator('.queue-table-wrap').evaluate((el) => el.clientWidth - el.scrollWidth);
    assert.ok(await spare() >= 0);
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.ok(await page.locator('.yakap-table thead').isVisible());
    assert.ok(await spare() >= 0);
  });

  test('print window and image viewer keep their buttons reachable', async () => {
    const page = await open({ width: 390, section: 'yakap-prescription' });
    const buttons = {
      '#yakap-half-a4-print-modal': ['#btn-print-mode-single', '#btn-print-mode-dual', '#btn-trigger-half-a4-print', '#btn-close-print-modal'],
      '#yakap-image-view-modal': ['#btn-download-rx-png', '#btn-close-view-modal'],
    };
    for (const [modal, opener] of [['#yakap-half-a4-print-modal', '.btn-print-half-a4'], ['#yakap-image-view-modal', '.btn-view-rx-png']]) {
      await page.locator(opener).first().click();
      await page.waitForTimeout(400);
      for (const [width, height] of [[390, 812], [768, 1024], [812, 375], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const button of buttons[modal]) assert.ok(await inView(page, button), `${button} at ${width}x${height}`);
        assert.deepEqual(await layoutProblems(page, [modal]), [], `${modal} at ${width}x${height}`);
        const image = await box(page, modal === '#yakap-half-a4-print-modal' ? '.yakap-print-body' : '.yakap-view-body');
        assert.ok(image.height >= 100, `preview is ${image.height}px high at ${width}x${height}`);
      }
      await page.setViewportSize({ width: 390, height: 812 });
      await page.locator(buttons[modal].at(-1)).click();
      await page.waitForTimeout(400);
    }
  });
});

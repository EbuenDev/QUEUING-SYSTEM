import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { after, before } from 'node:test';
import { openStaff, root, startApp, test } from './helpers.mjs';

const file = `${root}/tests/layout/print-baseline.json`;
const updating = process.env.UPDATE_BASELINE === '1';
const baseline = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};

let app;
before(async () => { app = await startApp(); });
after(async () => {
  if (updating) writeFileSync(file, `${JSON.stringify(baseline, null, 2)}\n`);
  await app.stop();
});

function check(name, actual) {
  if (updating) baseline[name] = actual;
  assert.deepEqual(actual, baseline[name]);
}

for (const mode of ['single', 'dual']) {
  test(`prescription print is unchanged (${mode})`, async () => {
    const page = await openStaff(app, { page: 'admin', width: 1123, height: 794, section: 'yakap-prescription' });
    await page.evaluate(() => document.querySelector('.btn-print-half-a4').click());
    await page.waitForTimeout(100);
    await page.evaluate((m) => document.getElementById(`btn-print-mode-${m}`).click(), mode);
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(400);
    check(mode, await page.evaluate(() => {
      const sheet = ['#yakap-printable-a4', '.yakap-a4-half-left', '#yakap-print-png-img', '#yakap-right-duplicate-frame', '#yakap-print-png-img-copy'];
      const boxes = Object.fromEntries(sheet.map((selector) => {
        const el = document.querySelector(selector);
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return [selector, { box: [box.x, box.y, box.width, box.height].map(Math.round), border: style.border, opacity: style.opacity, transform: style.transform, visibility: style.visibility }];
      }));
      const modal = getComputedStyle(document.getElementById('yakap-half-a4-print-modal'));
      const visible = [...document.querySelectorAll('body *')].filter((el) => getComputedStyle(el).visibility === 'visible' && el.getClientRects().length).map((el) => el.id || el.className);
      return { boxes, modal: { opacity: modal.opacity, transform: modal.transform, background: modal.backgroundColor }, visible };
    }));
  });
}

test('consultation print is unchanged', async () => {
  const page = await openStaff(app, { page: 'admin', width: 1440, section: 'queue' });
  check('consultation', await page.evaluate(() => {
    let html = '';
    window.open = () => ({ document: { write: (text) => { html += text; }, close() {} }, focus() {}, print() {} });
    document.getElementById('print-consultation-btn').click();
    return html.replace(/\r\n/g, '\n');
  }));
});

// The browser repeats the print window on every sheet, so a second page is a second prescription.
test('a prescription prints on exactly one sheet', async () => {
  for (const [width, height] of [[1440, 900], [768, 1024], [390, 812]]) {
    const page = await openStaff(app, { page: 'admin', width, height, section: 'yakap-prescription' });
    await page.evaluate(() => document.querySelector('.btn-print-half-a4').click());
    for (const mode of ['single', 'dual']) {
      await page.evaluate((m) => document.getElementById(`btn-print-mode-${m}`).click(), mode);
      await page.waitForTimeout(300);
      const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
      assert.equal(pdf.match(/\/Type\s*\/Page\b(?!s)/g).length, 1, `${mode} at ${width}x${height}`);
    }
  }
});

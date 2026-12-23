import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before } from 'node:test';
import { openStaff, parentTag, root, startApp, test } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

test('no page contains merge conflict markers', () => {
  for (const file of ['index', 'admin', 'doctor', 'bhw', 'superadmin']) {
    const markers = readFileSync(`${root}/public/${file}.html`, 'utf8').match(/^(<{7}|={7}|>{7})/gm);
    assert.equal(markers, null, file);
  }
});

test('doctor pop-ups are separate blocks', async () => {
  const doctor = await openStaff(app, { page: 'doctor', width: 1440 });
  for (const id of ['yakap-half-a4-print-modal', 'yakap-simple-popup', 'logout-confirm-modal']) {
    assert.equal(await parentTag(doctor, `#${id}`), 'BODY', id);
  }
});

test('admin alert and footer are not inside the logout pop-up', async () => {
  const admin = await openStaff(app, { page: 'admin', width: 1440 });
  for (const selector of ['#admin-notification', '.site-credit']) {
    assert.equal(await admin.locator(`#logout-confirm-modal ${selector}`).count(), 0, selector);
    assert.equal(await admin.locator(selector).count(), 1, selector);
  }
});

// With viewport-fit=cover a phone held sideways puts the menu under its camera notch.
test('admin page leaves the notch area to the browser', () => {
  assert.doesNotMatch(readFileSync(`${root}/public/admin.html`, 'utf8'), /viewport-fit=cover/);
});

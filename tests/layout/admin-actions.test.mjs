import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { openStaff, postsFrom, startApp, test } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const openAdmin = (section) => openStaff(app, { page: 'admin', width: 1440, height: 900, section });

describe('admin actions', { concurrency: 3 }, () => {
  test('Add Patient sends every field', async () => {
    const page = await openAdmin('queue');
    const posts = await postsFrom(page, async () => {
      await page.fill('#patient-name', 'New Test Patient');
      await page.fill('#patient-philhealth-id', '00-123456789-0');
      await page.selectOption('#patient-status', 'senior');
      await page.selectOption('#philhealth-status', 'registered');
      await page.click('.mockup-btn-add');
    });
    assert.deepEqual(posts, [{ action: 'add', name: 'New Test Patient', philHealthId: '00-123456789-0', patientStatus: 'senior', philHealthStatus: 'registered' }]);
  });

  for (const [button, expected] of [
    ['#admin-serve-next-btn', { action: 'serve-next' }],
    ['#admin-recall-btn', { action: 'recall', id: 'p0' }],
    ['#admin-skip-btn', { action: 'skip', id: 'p0' }],
    ['#admin-finish-btn', { action: 'finish', id: 'p0', consultationDetails: '', icdCode: '' }],
    ['#reset-btn', { action: 'reset' }],
    ['#patient-list [data-id="p2"] [data-action="prioritize"]', { action: 'prioritize-patient', id: 'p2' }],
    ['#patient-list [data-id="p2"] [data-action="serve"]', { action: 'serve', id: 'p2' }],
    ['#patient-list [data-id="p2"] [data-action="skip"]', { action: 'skip', id: 'p2' }],
    ['#patient-list [data-id="p2"] [data-action="delete"]', { action: 'delete', id: 'p2' }],
  ]) {
    test(`${button} sends ${expected.action}`, async () => {
      const page = await openAdmin('queue');
      assert.deepEqual(await postsFrom(page, () => page.click(button)), [expected]);
    });
  }

  test('Send to Follow-up sends the reason', async () => {
    const page = await openAdmin('queue');
    const posts = await postsFrom(page, async () => {
      await page.click('#admin-followup-btn');
      await page.selectOption('#followup-reason', 'Laboratory');
      await page.click('#followup-form button[type="submit"]');
    });
    assert.deepEqual(posts, [{ action: 'send-to-followup', id: 'p0', followUpReason: 'Laboratory' }]);
  });

  test('Edit saves the changed patient', async () => {
    const page = await openAdmin('queue');
    const posts = await postsFrom(page, async () => {
      await page.click('#patient-list [data-id="p2"] [data-action="edit"]');
      await page.waitForTimeout(100);
      await page.fill('#edit-patient-name', 'Changed Name');
      await page.click('#edit-patient-form button[type="submit"]');
    });
    assert.deepEqual(posts, [{ action: 'edit', id: 'p2', name: 'Changed Name', philHealthId: '00-000000002-0', patientStatus: 'pwd', philHealthStatus: 'other-facility' }]);
  });

  test('dragging row 4 above row 2 sends the new order', async () => {
    const page = await openAdmin('queue');
    const posts = await postsFrom(page, () =>
      page.dragAndDrop('#patient-list tr[data-id="p3"]', '#patient-list tr[data-id="p1"]', { sourcePosition: { x: 12, y: 12 }, targetPosition: { x: 12, y: 4 } }));
    assert.deepEqual(posts, [{ action: 'reorder-queue', patientIds: ['p0', 'p3', 'p1', 'p2', 'p4', 'p5', 'p6', 'p7'] }]);
  });

  test('dragging saves the new order without internet, when the chart library is missing', async () => {
    const page = await openStaff(app, { page: 'admin', width: 1440, height: 900, section: 'queue', blockCdn: true });
    const posts = await postsFrom(page, () =>
      page.dragAndDrop('#patient-list tr[data-id="p3"]', '#patient-list tr[data-id="p1"]', { sourcePosition: { x: 12, y: 12 }, targetPosition: { x: 12, y: 4 } }));
    assert.deepEqual(posts.map((post) => post.action), ['reorder-queue']);
  });

  // app.js returns early for buttons without data-action, so these two never worked on the admin page.
  for (const action of ['call-followup', 'ready-for-doctor']) {
    test(`follow-up ${action} sends the patient`, { todo: 'broken before the layout rebuild' }, async () => {
      const page = await openAdmin('followup');
      const posts = await postsFrom(page, () => page.click(`#admin-followup-list [data-doctor-action="${action}"][data-id="p6"]`));
      assert.deepEqual(posts, [{ action, id: 'p6' }]);
    });
  }

  test('history edit saves the checkup', async () => {
    const page = await openAdmin('history');
    const posts = await postsFrom(page, async () => {
      await page.click('#consultation-history [data-id="h1"]');
      await page.fill('#edit-history-icd-code', 'I10');
      await page.click('#edit-history-form button[type="submit"]');
    });
    assert.deepEqual(posts, [{ action: 'edit-history', id: 'h1', icdCode: 'I10', consultationDetails: 'Sample notes for layout check only' }]);
  });

  test('chat sends the message', async () => {
    const page = await openAdmin();
    const posts = await postsFrom(page, async () => {
      await page.click('#message-btn');
      await page.fill('#message-input', 'Hello doctor');
      await page.click('#message-send-btn');
    });
    assert.equal(posts.length, 1);
    assert.equal(posts[0].action, 'send-message');
    assert.equal(posts[0].message, 'Hello doctor');
  });

  test('video save sends the playlist', async () => {
    const page = await openAdmin('video');
    const posts = await postsFrom(page, async () => {
      await page.fill('#video-playlist-url', 'https://www.youtube.com/playlist?list=PLnew');
      await page.fill('#video-playlist-title', 'New Videos');
      await page.click('#video-save-btn');
    });
    const saved = posts.find((p) => p.action === 'save-video-config');
    assert.equal(saved.playlistUrl, 'https://www.youtube.com/playlist?list=PLnew');
    assert.equal(saved.playlistTitle, 'New Videos');
  });

  test('video pause sends a remote command', async () => {
    const page = await openAdmin('video');
    const posts = await postsFrom(page, () => page.click('#video-remote-toggle-btn'));
    assert.equal(posts[0].action, 'video-control');
    assert.equal(posts[0].command, 'pause');
  });

  test('prescription delete sends its id', async () => {
    const page = await openAdmin('yakap-prescription');
    page.on('dialog', (dialog) => dialog.accept());
    const posts = await postsFrom(page, () => page.click('.btn-delete-rx[data-rx-id="rx0"]'));
    assert.deepEqual(posts, [{ action: 'delete-prescription', id: 'rx0' }]);
  });

  test('logout returns to sign-in', async () => {
    const page = await openAdmin();
    await page.evaluate(() => document.getElementById('menu-logout').click());
    await Promise.all([page.waitForEvent('load'), page.click('#confirm-logout-btn')]);
    await page.waitForSelector('#login-card', { state: 'visible' });
    assert.equal(await page.isVisible('#admin-panel'), false);
  });
});

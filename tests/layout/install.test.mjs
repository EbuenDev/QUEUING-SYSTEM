import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { startApp, test } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

for (const [name, title] of [['admin', 'RHU Admin'], ['doctor', 'RHU Doctor'], ['bhw', 'RHU BHW'], ['index', 'RHU Queue']]) {
  test(`${name} page can be installed as its own app`, async () => {
    const context = await app.browser.newContext();
    try {
      const page = await context.newPage();
      await page.route(/youtube|cdnjs|jsdelivr/, (route) => route.abort());
      await page.goto(`${app.baseUrl}/public/${name}.html`, { waitUntil: 'domcontentloaded' });
      const cdp = await context.newCDPSession(page);
      const { url, errors, data } = await cdp.send('Page.getAppManifest');
      assert.deepEqual(errors, []);
      const manifest = JSON.parse(data);
      assert.equal(manifest.name, title);
      assert.equal(manifest.display, 'standalone');
      assert.equal(new URL(manifest.start_url, url).pathname, `/public/${name}.html`);

      // The browser's own list of reasons it would refuse to install. Private windows are always refused.
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito'), []);

      // Every icon must exist in the size it claims. iPhones use the apple-touch-icon.
      const apple = await page.locator('link[rel="apple-touch-icon"]').evaluate((link) => link.href);
      const icons = [...manifest.icons.map((icon) => [new URL(icon.src, url).href, icon.sizes]), [apple, '180x180']];
      for (const [src, size] of icons) {
        const real = await page.evaluate(async (s) => { const i = new Image(); i.src = s; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, src);
        assert.equal(real, size, src);
      }
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'), title);
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute('content'), 'yes');
    } finally {
      await context.close();
    }
  });
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe } from 'node:test';
import { openStaff, root, startApp, test } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const V = 'jNQXAC9IVRw';
const VIDEO_LINKS = [
  `https://www.youtube.com/watch?v=${V}`, `youtube.com/watch?v=${V}`, `https://m.youtube.com/watch?v=${V}&pp=ygUE`,
  `https://www.youtube.com/watch?app=desktop&v=${V}&t=90s`, `https://music.youtube.com/watch?v=${V}&si=x`,
  `https://youtu.be/${V}?si=abc`, `youtu.be/${V}`, `https://www.youtube.com/shorts/${V}?feature=share`,
  `https://www.youtube.com/live/${V}?si=x`, `https://www.youtube.com/embed/${V}?si=x`, `https://www.youtube-nocookie.com/embed/${V}`,
  `https://www.youtube.com/v/${V}`, `https://www.youtube.com/e/${V}`, `https://www.youtube.com/watch/${V}`,
  `https://www.youtube.com/attribution_link?a=x&u=%2Fwatch%3Fv%3D${V}%26feature%3Dshare`,
  `https://www.youtube.com/redirect?q=https%3A%2F%2Fyoutu.be%2F${V}`,
  `https://www.youtube.com/watch?v=${V}&list=RD${V}&start_radio=1`, `https://www.youtube.com/watch?v=${V}&list=WL&index=2`,
  `<iframe width="560" height="315" src="https://www.youtube.com/embed/${V}?si=x&amp;start=5" title="x"></iframe>`, V,
];

function readLinks(links) {
  return JSON.parse(execFileSync('php', [`${root}/tests/layout/youtube-links.php`, JSON.stringify(links)], { encoding: 'utf8' }));
}

test('server reads the video from every kind of YouTube video link', () => {
  assert.deepEqual(readLinks(VIDEO_LINKS), VIDEO_LINKS.map(() => V));
});

test('server reads playlists, channels, live pages and clips', () => {
  const channel = 'CHANvideo01,CHANvideo02';
  const cases = {
    'https://www.youtube.com/playlist?list=PLabcdefgh12&si=x': 'PLAYvideo01,PLAYvideo02',
    '<iframe src="https://www.youtube.com/embed/videoseries?si=x&amp;list=PLabcdefgh12"></iframe>': 'PLAYvideo01,PLAYvideo02',
    'https://www.youtube.com/@clinic': channel,
    'https://www.youtube.com/@clinic/videos': channel,
    'https://www.youtube.com/c/clinic': channel,
    'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv?si=x': channel,
    'https://www.youtube.com/@clinic/live': 'LIVEvideo01',
    'https://www.youtube.com/embed/live_stream?channel=UCabcdefghijklmnopqrstuv': 'LIVEvideo01',
    'https://youtube.com/clip/UgkxTest?si=x': 'CLIPvideo01',
  };
  assert.deepEqual(readLinks(Object.keys(cases)), Object.values(cases));
});

test('server refuses links that are not a video', () => {
  assert.deepEqual(readLinks(['https://www.youtube.com/results?search_query=x', 'https://www.youtube.com/', 'https://example.com/@clinic', 'hello']), [null, null, null, null]);
});

describe('player', () => {
  test('admin preview reads every kind of YouTube video link', async () => {
    const page = await openStaff(app, { page: 'admin', width: 1440 });
    const found = await page.evaluate((links) => links.map((link) => parseMediaConfig(link, link).videoId), VIDEO_LINKS);
    assert.deepEqual(found, VIDEO_LINKS.map(() => V));
    assert.deepEqual(await page.evaluate(() => {
      const link = 'https://www.youtube.com/embed/videoseries?list=PLabcdefgh12';
      const { videoId, listId } = parseMediaConfig(link, link);
      return [videoId, listId];
    }), ['', 'PLabcdefgh12']);
  });

  // Runs the waiting room with a stand-in for YouTube's player that only writes down what it is told.
  async function withPlayer(playlistId, playlistUrl, events) {
    const page = await openStaff(app, { page: 'index', width: 1280, height: 720 });
    return page.evaluate(([id, url, list]) => {
      const calls = [];
      window.YT = { Player: class {
        constructor(el, config) { this.config = config; }
        seekTo(t) { calls.push(`seekTo ${t}`); }
        playVideo() {}
        nextVideo() { calls.push('nextVideo'); }
        loadVideoById(v) { calls.push(`load ${v}`); }
        destroy() {}
      } };
      state.videoConfig = { playlistId: id, playlistUrl: url, playlistTitle: 'Test', isEnabled: true };
      recreateYouTubePlayer(true);
      for (const [name, data] of list) youtubePlayer.config.events[name]({ data, target: youtubePlayer });
      const placeholder = document.getElementById('youtube-placeholder');
      return { calls, message: placeholder && !placeholder.hidden ? placeholder.innerText.trim() : '' };
    }, [playlistId, playlistUrl, events]);
  }

  test('a playlist moves on when a video ends, and a single video repeats', async () => {
    const list = await withPlayer(`${V},M7lc1UVf-VE`, 'https://www.youtube.com/playlist?list=PLabcdefgh12', [['onStateChange', 0]]);
    assert.deepEqual(list.calls, ['nextVideo']);
    assert.deepEqual((await withPlayer(V, `https://youtu.be/${V}`, [['onStateChange', 0]])).calls, ['seekTo 0']);
  });

  test('a video that cannot play is skipped when there are others', async () => {
    const result = await withPlayer(`${V},M7lc1UVf-VE`, `https://youtu.be/${V} https://youtu.be/M7lc1UVf-VE`, [['onError', 150]]);
    assert.deepEqual(result, { calls: ['load M7lc1UVf-VE'], message: '' });
  });

  test('a blocked video explains that the page was opened by IP address', async () => {
    const { message } = await withPlayer(V, `https://youtu.be/${V}`, [['onError', 150]]);
    assert.match(message, /computer name/);
  });

  test('YouTube\'s own error does not cover the explanation, also after the next refresh', async () => {
    const page = await openStaff(app, { page: 'index', width: 1280, height: 720 });
    const shown = await page.evaluate((id) => {
      window.YT = { Player: class { constructor(el, config) { this.config = config; } destroy() {} } };
      state.videoConfig = { playlistId: id, playlistUrl: '', isEnabled: true };
      recreateYouTubePlayer(true);
      youtubePlayer.config.events.onError({ data: 150 });
      const visible = () => [document.getElementById('youtube-player').checkVisibility(), document.getElementById('youtube-placeholder').checkVisibility()];
      const first = visible();
      initYouTubePlayer();
      return [first, visible()];
    }, V);
    assert.deepEqual(shown, [[false, true], [false, true]]);
  });

  test('a removed video says so', async () => {
    const { message } = await withPlayer(V, `https://youtu.be/${V}`, [['onError', 100]]);
    assert.match(message, /removed or private/);
  });

  test('admin sees why a link was refused', async () => {
    const page = await openStaff(app, { page: 'admin', width: 1440, section: 'video' });
    await page.route(/api_postgres\.php/, (route) => (route.request().postData()?.includes('save-video-config')
      ? route.fulfill({ status: 400, json: { success: false, message: 'This link is not a video.' } }) : route.fallback()));
    const dialog = page.waitForEvent('dialog');
    await page.fill('#video-playlist-url', 'https://www.youtube.com/results?search_query=x');
    page.click('#video-save-btn').catch(() => {});
    const shown = await dialog;
    assert.equal(shown.message(), 'This link is not a video.');
    await shown.dismiss();
  });
});

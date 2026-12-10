import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAppFixture, videoRow } from './app-test-fixture.mjs';

const firstId = 'aaaaaaaaaaa';
const secondId = 'bbbbbbbbbbb';
const thirdId = 'ccccccccccc';
const tiktokId = '7123456789012345678';

test('anniversary showcase groups every matching post and plays the earliest song in a stream', async t => {
  const tiktokUrl = `https://www.tiktok.com/@riko14218/video/${tiktokId}`;
  const fromLastYear = { '公開月': '2025-09-09' };
  const fromTwoYearsAgo = { '公開月': '2024-09-09' };
  const stream = { ...fromTwoYearsAgo, '動画種別': '歌枠', waku_name: 'Anniversary stream' };
  const app = await createAppFixture(t, [
    videoRow(firstId, { ...stream, start: '10:00' }),
    videoRow(firstId, { ...stream, start: '02:00' }),
    videoRow(secondId, { ...fromLastYear, Shorts: 'TRUE', '担当区分': 'VOCAL' }),
    videoRow(tiktokUrl, { ...fromLastYear, platform: 'TikTok', title: secondId }),
    videoRow(thirdId, fromLastYear),
    videoRow('ddddddddddd', fromLastYear),
    videoRow('eeeeeeeeeee', fromTwoYearsAgo),
    videoRow('fffffffffff', { '公開月': '2026-09-09' }),
    videoRow('ggggggggggg', { '公開月': '2025-09-10' })
  ]);
  const { document, window } = app;
  const showcase = document.getElementById('videoAnniversaries');
  const cards = () => [...showcase.querySelectorAll('button')];
  assert.equal(showcase.hidden, false);
  assert.deepEqual([...showcase.querySelectorAll('h2')].map(heading => heading.textContent),
    ['公開から1年！', '公開から2年！']);
  assert.equal(cards().length, 6);
  assert.equal(showcase.querySelector('img').src, `https://i.ytimg.com/vi/${secondId}/mqdefault.jpg`);
  const tiktok = cards().find(button => button.querySelector('.video-anniversary-placeholder').textContent === 'TikTok');
  assert.ok(tiktok);
  assert.equal(tiktok.querySelector('img'), null);
  const streamButton = cards().find(button => button.textContent.includes('Anniversary stream'));
  assert.equal(streamButton.getAttribute('aria-label'), 'Anniversary streamを再生');
  const firstSong = document.querySelector(`[data-video-key="${firstId}__120"]`);
  const laterSong = document.querySelector(`[data-video-key="${firstId}__600"]`);
  assert.equal(firstSong.querySelector('.video-anniversary-badge').textContent, '2周年');
  assert.equal(laterSong.querySelector('.video-anniversary-badge'), null);
  assert.equal(document.querySelectorAll('.video-anniversary-badge').length, 6);

  app.youtube.ready();
  streamButton.click();
  assert.equal(window.nowPlayingKey, `${firstId}__120`);
  assert.equal(app.youtube.commands.at(-1).startSeconds, 120);
  assert.equal(document.activeElement, firstSong.querySelector('.video-card-play-button'));
  tiktok.click();
  assert.equal(window.nowPlayingKey, `${tiktokUrl}__0`);
  assert.match(document.querySelector('.tiktok-player-iframe').src, new RegExp(tiktokId));

  window.applySearchQuery(secondId, { scrollAfterUpdate: false });
  assert.equal(showcase.hidden, true);
  assert.equal(document.querySelectorAll('.video-anniversary-badge').length, 2);
  window.applySearchQuery('', { scrollAfterUpdate: false });
  assert.equal(showcase.hidden, false);
  window.FilterState.setState({ include: { role: ['VOCAL'] } });
  window.applyFilters({ scrollAfterUpdate: false });
  assert.equal(showcase.hidden, false);
  assert.match(document.getElementById('activeTagChipsInner').textContent, /VOCAL/);
  window.FilterState.setTagState('role', 'VOCAL', 'exclude');
  window.applyFilters({ scrollAfterUpdate: false });
  assert.equal(showcase.hidden, false);
  assert.equal(cards().length, 6);
  assert.equal(document.querySelector(`[data-video-key="${secondId}__0"]`), null);
  const dialog = document.getElementById('anniversaryPlaybackDialog');
  const cancel = document.getElementById('cancelAnniversaryPlayback');
  const confirm = document.getElementById('confirmAnniversaryPlayback');
  window.FilterState.setState({ include: { platform: 'tiktok' }, sortOrder: 'asc' });
  window.applyFilters({ scrollAfterUpdate: false });
  const previousKey = window.nowPlayingKey;
  cards()[0].click();
  assert.equal(dialog.open, true);
  assert.equal(document.activeElement, cancel);
  assert.equal(window.nowPlayingKey, previousKey);
  cancel.click();
  assert.equal(dialog.open, false);
  assert.equal(document.activeElement, cards()[0]);
  assert.equal(window.nowPlayingKey, previousKey);
  assert.equal(window.FilterState.isTagIncluded('platform', 'tiktok'), true);
  assert.equal(window.FilterState.isTagExcluded('role', 'VOCAL'), true);
  cards()[0].click();
  dialog.dispatchEvent(new window.Event('cancel', { cancelable: true }));
  assert.equal(dialog.open, false);
  assert.equal(window.nowPlayingKey, previousKey);
  cards()[0].click();
  confirm.click();
  assert.equal(dialog.open, false);
  assert.equal(window.nowPlayingKey, `${secondId}__0`);
  assert.equal(document.activeElement, document.querySelector(`[data-video-key="${secondId}__0"] .video-card-play-button`));
  assert.equal(window.FilterState.isTagIncluded('platform', 'tiktok'), false);
  assert.equal(window.FilterState.isTagExcluded('role', 'VOCAL'), false);
  assert.equal(window.FilterState.getState().sortOrder, 'asc');
  assert.equal(document.getElementById('modalSortOrder').value, 'asc');
});

test('a filtered anniversary stream plays the earliest visible song without resetting tags', async t => {
  const stream = { '公開月': '2025-09-09', '動画種別': '歌枠', waku_name: 'Anniversary stream' };
  const app = await createAppFixture(t, [
    videoRow(firstId, { ...stream, start: '10:00', '担当区分': 'VOCAL' }),
    videoRow(firstId, { ...stream, start: '02:00', '担当区分': 'DANCE' }),
    videoRow(firstId, { ...stream, start: '05:00', '担当区分': 'VOCAL' })
  ]);
  const { document, window } = app;
  app.youtube.ready();
  window.FilterState.setState({ include: { role: ['VOCAL'] } });
  window.applyFilters({ scrollAfterUpdate: false });
  document.querySelector('#videoAnniversaries button').click();
  assert.equal(document.getElementById('anniversaryPlaybackDialog').open, false);
  assert.equal(window.nowPlayingKey, `${firstId}__300`);
  assert.equal(app.youtube.commands.at(-1).startSeconds, 300);
  assert.equal(window.FilterState.isTagIncluded('role', 'VOCAL'), true);
  assert.equal(document.querySelector(`[data-video-key="${firstId}__300"] .video-anniversary-badge`).textContent, '1周年');
  assert.equal(document.querySelector(`[data-video-key="${firstId}__600"] .video-anniversary-badge`), null);
});

test('anniversaries use the date in Japan and skip year-zero and month-only publications', async t => {
  const app = await createAppFixture(t, [
    videoRow(firstId, { '公開月': '2025-09-10' }),
    videoRow(secondId, { '公開月': '2026-09-10' }),
    videoRow(thirdId, { '公開月': '2025-09' })
  ]);
  const { window, document } = app;
  const collect = date => window.VideoAnniversaries.collect(window.allVideos, new Date(date));
  assert.equal(document.getElementById('videoAnniversaries').hidden, true);
  assert.equal(collect('2026-09-09T14:59:00Z').length, 0);
  const match = collect('2026-09-09T15:00:00Z');
  assert.equal(match.length, 1);
  assert.equal(match[0].video.videoId, firstId);
  assert.equal(match[0].years, 1);
});

test('only the Cloudflare preview accepts an anniversary date override', async t => {
  const rows = [videoRow(firstId, { '公開月': '2025-12-24' })];
  for (const [host, hidden] of [
    ['branch.shigarikosong-github-io.pages.dev', false],
    ['shigarikosong.github.io', true]
  ]) {
    const app = await createAppFixture(t, rows, { url: `https://${host}/?anniversaryDate=2026-12-24` });
    assert.equal(app.document.getElementById('videoAnniversaries').hidden, hidden);
  }
});

for (const mobile of [false, true]) {
  test(`${mobile ? 'mobile' : 'desktop'} search applies immediately without repeating on change`, async t => {
    const app = await createAppFixture(t, [
      videoRow(firstId, { title: 'Keep Alpha' }),
      videoRow(secondId, { title: 'Keep Beta' }),
      videoRow(thirdId, { title: 'Other' })
    ], { mobile });
    const { window, document } = app;
    const input = document.getElementById(mobile ? 'mobileSearchInput' : 'searchInput');
    const otherInput = document.getElementById(mobile ? 'searchInput' : 'mobileSearchInput');
    let updates = 0;
    window.addEventListener('videoListRendered', () => { updates++; });
    input.focus();
    input.value = 'Keep';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(updates, 1, 'input applies synchronously, without a debounce');
    assert.equal(otherInput.value, 'Keep');
    assert.deepEqual(app.visibleKeys(), [`${firstId}__0`, `${secondId}__0`]);
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(updates, 1, 'committing an applied value does not update again');

    input.value = 'Keep Beta';
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(updates, 2, 'change-only input is still supported');
    assert.deepEqual(app.visibleKeys(), [`${secondId}__0`]);

    window.applySearchQuery('Keep', { scrollAfterUpdate: false });
    assert.equal(updates, 3);
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(updates, 3, 'programmatic searches also update the applied-value snapshot');
    document.getElementById(mobile ? 'clearMobileSearchInput' : 'clearSearchInput').click();
    assert.equal(updates, 4);
    assert.equal(input.value, '');
    assert.equal(otherInput.value, '');
    assert.equal(document.activeElement, input);
    assert.equal(app.visibleKeys().length, 3);
  });
}

test('unchanged search results reuse cards and widths while updating search controls and scroll', async t => {
  const app = await createAppFixture(t, [
    videoRow(firstId, { title: 'Keep Alpha' }), videoRow(secondId, { title: 'Keep Beta' })
  ]);
  const { window, document } = app;
  window.FilterState.setTagState('platform', 'youtube', 'include');
  window.applyFilters({ scrollAfterUpdate: false });
  const cards = Array.from(document.querySelectorAll('#videoList [data-video-key]'));
  const title = cards[0].querySelector('.video-title');
  title.focus();
  let widthUpdates = 0;
  const measureWidths = window.updateVideoSearchActionOverflow;
  window.updateVideoSearchActionOverflow = () => { widthUpdates++; measureWidths(); };
  const scrollRequests = [];
  window.requestSettledFilterScroll = options => scrollRequests.push(options);
  let notifications = 0;
  window.addEventListener('videoListRendered', () => { notifications++; });

  window.applySearchQuery('Keep', { sourceVideoKey: `${firstId}__0` });
  window.applySearchQuery('Keep OR absent', { scrollAfterUpdate: false });
  assert.deepEqual(Array.from(document.querySelectorAll('#videoList [data-video-key]')), cards);
  assert.equal(widthUpdates, 0);
  assert.equal(document.activeElement, title);
  assert.equal(document.getElementById('searchInput').value, 'Keep OR absent');
  assert.equal(document.getElementById('mobileSearchInput').value, 'Keep OR absent');
  assert.equal(document.getElementById('clearSearchInput').classList.contains('hidden'), false);
  assert.match(document.getElementById('activeTagChipsInner').textContent, /YouTube/);
  assert.match(document.getElementById('songCount').textContent, /2\D+2/);
  assert.equal(notifications, 2, 'list-update consumers are notified even when cards are reused');
  assert.equal(scrollRequests.length, 1);
  assert.equal(scrollRequests[0].sourceVideoKey, `${firstId}__0`);

  window.applySearchQuery('Alpha', { scrollAfterUpdate: false });
  assert.equal(widthUpdates, 1);
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`]);
  assert.notEqual(document.querySelector('#videoList [data-video-key]'), cards[0]);
  assert.equal(document.activeElement, document.querySelector('#videoList .video-title'));
});

test('tag changes refresh card state even when the same rows remain visible', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { '担当区分': 'VOCAL', '3D': 'TRUE' })]);
  const { window, document } = app;
  const originalCard = document.querySelector('#videoList [data-video-key]');
  window.FilterState.setTagState('role', 'VOCAL', 'include');
  window.applyFilters({ scrollAfterUpdate: false });
  const includedCard = document.querySelector('#videoList [data-video-key]');
  assert.notEqual(includedCard, originalCard);
  assert.match(includedCard.querySelector('[data-filter-value="VOCAL"]').getAttribute('aria-label'), /選択中/);
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`]);

  window.FilterState.setTagState('role', 'VOCAL', 'none');
  window.FilterState.setTagState('format', '3D', 'include');
  window.applyFilters({ scrollAfterUpdate: false });
  const flagCard = document.querySelector('#videoList [data-video-key]');
  assert.notEqual(flagCard, includedCard);
  assert.equal(flagCard.querySelector('[data-filter-value="VOCAL"]').getAttribute('aria-label'), null);
  assert.match(flagCard.querySelector('[data-filter-value="3D"]').getAttribute('aria-label'), /選択中/);

  window.FilterState.setTagState('role', 'DANCE', 'exclude');
  window.applyFilters({ scrollAfterUpdate: false });
  assert.notEqual(document.querySelector('#videoList [data-video-key]'), flagCard);
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`]);
  assert.match(document.getElementById('activeTagChipsInner').textContent, /DANCE/);
  window.resetAllFilters();
  assert.equal(document.querySelector('#videoList [data-filter-value="3D"]').getAttribute('aria-label'), null);
  assert.equal(document.getElementById('activeTagChipsInner').textContent, '');
});

test('video cards place Riko Part tags before other primary tags', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, {
    'カテゴリ': 'コラボ',
    platform: 'YouTube',
    '動画種別': '歌枠',
    '担当区分': 'VOCAL'
  })]);
  const tags = [...app.document.querySelectorAll('#videoList .video-card-tag-row [data-filter-group]')];

  assert.deepEqual(tags.map(tag => tag.dataset.filterGroup), ['role', 'category', 'platform', 'format']);
  assert.deepEqual(tags.map(tag => tag.textContent), ['VOCAL', 'コラボ', 'YouTube', '歌枠']);
});

test('same-count result replacements and sorting rebuild cards and preserve playback order', async t => {
  const app = await createAppFixture(t, [
    videoRow(firstId, { title: 'Keep Zulu' }),
    videoRow(secondId, { title: 'Keep Alpha' }),
    videoRow(thirdId, { title: 'Other' })
  ]);
  const { window, document } = app;
  window.applySearchQuery('Zulu', { scrollAfterUpdate: false });
  const firstCard = document.querySelector('#videoList [data-video-key]');
  window.applySearchQuery('Other', { scrollAfterUpdate: false });
  assert.notEqual(document.querySelector('#videoList [data-video-key]'), firstCard);
  assert.deepEqual(app.visibleKeys(), [`${thirdId}__0`]);
  window.applySearchQuery('Keep', { scrollAfterUpdate: false });
  window.FilterState.setState({ sortOrder: 'title' });
  window.applyFilters({ scrollAfterUpdate: false });
  assert.deepEqual(app.visibleKeys(), [`${secondId}__0`, `${firstId}__0`]);
  assert.deepEqual(Array.from(window.currentFilteredVideos, window.getVideoKey), app.visibleKeys());
  app.youtube.ready();
  app.play(`${secondId}__0`);
  window.applySearchQuery('Keep OR missing', { scrollAfterUpdate: false });
  assert.equal(document.querySelector('#videoList .playing').dataset.videoKey, `${secondId}__0`);
  document.getElementById('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, `${firstId}__0`);
});

test('data reloads with existing keys refresh metadata and total counts', async t => {
  const rows = [videoRow(firstId, { title: 'Original' })];
  const app = await createAppFixture(t, rows);
  const originalCard = app.document.querySelector('#videoList [data-video-key]');
  rows[0].title = 'Updated';
  await app.window.loadVideoData();
  const updatedCard = app.document.querySelector('#videoList [data-video-key]');
  assert.notEqual(updatedCard, originalCard);
  assert.match(updatedCard.textContent, /Updated/);
  rows.push(videoRow(secondId, { title: 'New' }));
  await app.window.loadVideoData();
  assert.match(app.document.getElementById('songCount').textContent, /2\D+2/);
  assert.deepEqual(Array.from(app.window.currentFilteredVideos, app.window.getVideoKey), app.visibleKeys());
});

test('reused cards keep playback highlighting and allow TikTok-only shuffle', async t => {
  const app = await createAppFixture(t, [videoRow(tiktokId, { platform: 'TikTok' })]);
  const { window, document } = app;
  const card = document.querySelector('#videoList [data-video-key]');
  app.play(`${tiktokId}__0`);
  window.applySearchQuery('TikTok', { scrollAfterUpdate: false });
  assert.equal(document.querySelector('#videoList [data-video-key]'), card);
  assert.equal(card.classList.contains('playing'), true);
  document.getElementById('repeatModeBtn').click();
  document.getElementById('randomModeBtn').click();
  window.applyFilters({ scrollAfterUpdate: false });
  assert.equal(document.getElementById('autoPlayNotice'), null);
  assert.equal(document.querySelector('#videoList [data-video-key]'), card);
  document.getElementById('randomModeBtn').click();
  window.applyFilters({ scrollAfterUpdate: false });
  assert.equal(document.getElementById('autoPlayNotice'), null);
  document.getElementById('closePlayerBtn').click();
  window.applyFilters({ scrollAfterUpdate: false });
  assert.equal(document.querySelector('#videoList [data-video-key]'), card);
  assert.equal(card.classList.contains('playing'), false);
});

test('empty results still update search controls and recover to the full list', async t => {
  const app = await createAppFixture(t, [videoRow(firstId)]);
  app.window.applySearchQuery('absent one', { scrollAfterUpdate: false });
  app.window.applySearchQuery('absent two', { scrollAfterUpdate: false });
  assert.deepEqual(app.visibleKeys(), []);
  assert.equal(app.document.getElementById('searchInput').value, 'absent two');
  assert.equal(app.document.getElementById('clearSearchInput').classList.contains('hidden'), false);
  assert.match(app.document.getElementById('songCount').textContent, /1\D+0/);
  app.window.clearSearchQuery({ scrollAfterUpdate: false });
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`]);
  assert.equal(app.document.getElementById('clearSearchInput').classList.contains('hidden'), true);
  assert.equal(app.document.getElementById('activeTagChipsInner').textContent, '');
});

test('member disclosure and explicit collab-order renders are not hidden by card reuse', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, {
    title: 'Keep', 'コラボライバー': 'Member A,Member B', 'コラボユニット': 'Unit'
  })]);
  const { window, document } = app;
  const card = document.querySelector('#videoList [data-video-key]');
  const toggle = card.querySelector('.collab-member-toggle');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  window.applySearchQuery('Keep', { scrollAfterUpdate: false });
  const refreshed = document.querySelector('#videoList [data-video-key]');
  assert.notEqual(refreshed, card);
  assert.equal(refreshed.querySelector('.collab-member-toggle').getAttribute('aria-expanded'), 'false');
  window.isCollabTagOrderReady = true;
  window.sortCollabTagValues = values => [...values].reverse();
  window.dispatchEvent(new window.CustomEvent('collabTagOrderReady'));
  const reordered = document.querySelector('#videoList [data-video-key]');
  assert.notEqual(reordered, refreshed);
  assert.deepEqual(Array.from(reordered.querySelectorAll('[data-collab-member]'), tag => tag.dataset.filterValue),
    ['Member B', 'Member A']);
});

test('sequential controls and a new random session use visible rows after filtering', async t => {
  const app = await createAppFixture(t, [
    videoRow(firstId, { title: 'Keep A', '担当区分': 'VOCAL' }),
    videoRow(secondId, { title: 'Keep B', '担当区分': 'VOCAL' }),
    videoRow(thirdId, { title: 'Keep hidden', '担当区分': 'DANCE' }),
    videoRow('ddddddddddd', { title: 'Other', '担当区分': 'VOCAL' })
  ]);
  const { window, document, youtube } = app;
  youtube.ready();

  window.FilterState.setState({ searchQuery: 'Keep', exclude: { role: ['DANCE'] } });
  window.applyFilters({ scrollAfterUpdate: false });
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`, `${secondId}__0`]);
  assert.deepEqual(Array.from(window.currentFilteredVideos, window.getVideoKey), app.visibleKeys());
  assert.match(document.getElementById('songCount').textContent, /4\D+2/);
  app.play(`${firstId}__0`);
  document.getElementById('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, `${secondId}__0`);

  document.getElementById('prevVideoBtn').click();
  assert.equal(window.nowPlayingKey, `${firstId}__0`);
  document.getElementById('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, `${secondId}__0`);

  window.applySearchQuery('no matching song', { scrollAfterUpdate: false });
  const commandsBefore = youtube.commands.length;
  document.getElementById('randomPlayButton').click();
  document.getElementById('nextVideoBtn').click();
  assert.deepEqual(app.visibleKeys(), []);
  assert.equal(youtube.commands.length, commandsBefore);
});

test('YouTube readiness executes only the latest selected row, including its start time', async t => {
  const app = await createAppFixture(t, [videoRow(firstId), videoRow(firstId, { start: '1:30' })]);
  app.play(`${firstId}__0`);
  app.play(`${firstId}__90`);
  assert.deepEqual(app.youtube.commands, []);
  app.youtube.ready();
  app.youtube.ready();
  assert.deepEqual(app.youtube.commands, [{ type: 'load', videoId: firstId, startSeconds: 90 }]);
  assert.equal(app.window.nowPlayingKey, `${firstId}__90`);
});

for (const cancelBy of ['close', 'tiktok']) {
  test(`pending YouTube playback is cancelled by ${cancelBy}`, async t => {
    const app = await createAppFixture(t, [videoRow(firstId), videoRow(tiktokId, { platform: 'TikTok' })]);
    app.play(`${firstId}__0`);
    if (cancelBy === 'close') app.document.getElementById('closePlayerBtn').click();
    else app.play(`${tiktokId}__0`);
    app.youtube.ready();
    assert.equal(app.youtube.commands.some(command => command.type === 'load' || command.type === 'cue'), false);
    assert.equal(app.window.nowPlayingKey, cancelBy === 'close' ? null : `${tiktokId}__0`);
    assert.equal(app.activeMonitorCount(), 0);
  });
}

test('automatic next skips TikTok and still respects manual-play mode', async t => {
  const app = await createAppFixture(t, [
    videoRow(firstId), videoRow(tiktokId, { platform: 'TikTok' }), videoRow(secondId)
  ], { storage: { playerRepeatMode: 'all', manualPlayTestMode: '1' } });
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.youtube.emitState(app.window.YT.PlayerState.ENDED);
  assert.equal(app.window.nowPlayingKey, `${secondId}__0`);
  assert.deepEqual(app.youtube.commands.filter(command => command.type === 'cue').map(command => command.videoId), [firstId, secondId]);
  assert.equal(app.youtube.commands.some(command => command.type === 'load'), false);
});

for (const manualPlay of ['0', '1']) {
  test(`TikTok card and shuffle use the manual playback setting (${manualPlay})`, async t => {
    const app = await createAppFixture(t, [
      videoRow(firstId), videoRow(tiktokId, { platform: 'TikTok' })
    ], { storage: { playerRepeatMode: 'all', manualPlayTestMode: manualPlay } });
    const { window, document } = app;
    const autoplay = () => new URL(document.querySelector('#tiktokPlayer iframe').src).searchParams.get('autoplay');
    app.play(`${tiktokId}__0`);
    assert.equal(autoplay(), manualPlay === '1' ? '0' : '1');
    app.youtube.ready();
    app.play(`${firstId}__0`);
    document.getElementById('randomModeBtn').click();
    app.youtube.emitState(window.YT.PlayerState.ENDED);
    assert.equal(window.nowPlayingKey, `${tiktokId}__0`);
    assert.equal(autoplay(), manualPlay === '1' ? '0' : '1');
    const frame = document.querySelector('#tiktokPlayer iframe');
    const commands = [];
    frame.contentWindow.postMessage = message => commands.push(message.type);
    for (const value of [3, 1, 2, 1, 0]) {
      window.dispatchEvent(new window.MessageEvent('message', {
        origin: 'https://www.tiktok.com',
        source: frame.contentWindow,
        data: { 'x-tiktok-player': true, type: 'onStateChange', value }
      }));
    }
    assert.deepEqual(commands, manualPlay === '1' ? [] : ['unMute']);
    assert.equal(window.nowPlayingKey, `${firstId}__0`);
  });
}

test('random previous restores history even when the row is filtered out', async t => {
  const app = await createAppFixture(t, [videoRow(firstId), videoRow(secondId)]);
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.document.getElementById('randomModeBtn').click();
  app.document.getElementById('nextVideoBtn').click();
  app.window.applySearchQuery(secondId, { scrollAfterUpdate: false });
  app.document.getElementById('prevVideoBtn').click();
  assert.equal(app.window.nowPlayingKey, `${firstId}__0`);
  assert.deepEqual(app.visibleKeys(), [`${secondId}__0`]);
  assert.ok(app.document.getElementById('nowPlayingFilteredOutNotice'));
});

test('manual shuffle navigation retraces multiple tracks before using the visible queue', async t => {
  const ids = [firstId, secondId, thirdId];
  const app = await createAppFixture(t, ids.map(id => videoRow(id)));
  app.youtube.ready();
  for (const id of ids) app.play(`${id}__0`);
  app.document.getElementById('randomModeBtn').click();
  app.window.applySearchQuery(firstId, { scrollAfterUpdate: false });
  for (const [button, id] of [
    ['prevVideoBtn', secondId], ['prevVideoBtn', firstId],
    ['nextVideoBtn', secondId], ['nextVideoBtn', thirdId], ['nextVideoBtn', firstId]
  ]) {
    app.document.getElementById(button).click();
    assert.equal(app.window.nowPlayingKey, `${id}__0`);
  }
});

test('shuffle disables previous at the start without discarding forward history', async t => {
  const app = await createAppFixture(t, [firstId, secondId, thirdId].map(id => videoRow(id)));
  const { document, window } = app;
  const previous = document.getElementById('prevVideoBtn');
  const next = document.getElementById('nextVideoBtn');
  const shuffle = document.getElementById('randomModeBtn');
  app.youtube.ready();
  app.play(`${firstId}__0`);
  shuffle.click();
  assert.equal(previous.disabled, true);
  assert.equal(next.disabled, false);

  app.play(`${secondId}__0`);
  assert.equal(previous.disabled, false);
  previous.click();
  assert.equal(window.nowPlayingKey, `${firstId}__0`);
  assert.equal(previous.disabled, true);
  previous.click();
  assert.equal(window.nowPlayingKey, `${firstId}__0`);
  next.click();
  assert.equal(window.nowPlayingKey, `${secondId}__0`);
  assert.equal(previous.disabled, false);

  previous.click();
  shuffle.click();
  assert.equal(previous.disabled, false);
  previous.click();
  assert.notEqual(window.nowPlayingKey, `${firstId}__0`);
});

test('automatic shuffle retraces forward history before consuming the fixed queue', async t => {
  const app = await createAppFixture(t, [firstId, secondId, thirdId].map(id => videoRow(id)), {
    storage: { playerRepeatMode: 'all' }
  });
  app.youtube.ready();
  app.document.getElementById('randomPlayButton').click();
  assert.equal(app.window.nowPlayingKey, `${firstId}__0`);
  app.play(`${secondId}__0`);
  app.document.getElementById('prevVideoBtn').click();
  app.window.applySearchQuery(thirdId, { scrollAfterUpdate: false });
  app.youtube.emitState(app.window.YT.PlayerState.ENDED);
  assert.equal(app.window.nowPlayingKey, `${secondId}__0`);
  app.youtube.emitState(app.window.YT.PlayerState.ENDED);
  assert.equal(app.window.nowPlayingKey, `${thirdId}__0`);
  app.window.applySearchQuery(firstId, { scrollAfterUpdate: false });
  app.document.getElementById('nextVideoBtn').click();
  assert.equal(app.window.nowPlayingKey, `${firstId}__0`);
});

test('queue resize fits the expanded player only temporarily and preserves preferences', async t => {
  const app = await createAppFixture(t, [videoRow(firstId)], {
    storage: { playerSizePreference: '400', playerHorizontalPosition: '1' }
  });
  const { window, document } = app;
  const panel = document.getElementById('playbackQueuePanel');
  const stage = document.getElementById('playerStage');
  const dock = document.getElementById('playerStageDock');
  window.innerWidth = 950;
  panel.getBoundingClientRect = () => ({ left: window.innerWidth - 280, width: 268 });
  dock.getBoundingClientRect = () => ({ left: 0, width: window.innerWidth });
  app.youtube.ready();
  app.play(`${firstId}__0`);
  const initial = stage.style.width;
  assert.ok(parseInt(initial, 10) > 646);
  document.getElementById('playbackQueueToggle').click();
  assert.equal(stage.style.width, '646px');
  assert.equal(document.body.classList.contains('is-playback-queue-overlay'), false);
  assert.ok(parseFloat(dock.style.getPropertyValue('--player-stage-offset-x')) < 0);

  window.innerWidth = 1300;
  window.dispatchEvent(new window.Event('resize'));
  await app.flushFrames();
  assert.equal(panel.hidden, false);
  assert.equal(stage.style.width, initial);
  window.innerWidth = 639;
  window.dispatchEvent(new window.Event('resize'));
  await app.flushFrames();
  assert.equal(document.body.classList.contains('is-playback-queue-overlay'), true);
  assert.ok(parseFloat(dock.style.getPropertyValue('--player-stage-offset-x')) >= 0);
  document.getElementById('playbackQueueClose').click();
  assert.equal(panel.hidden, true);
  assert.equal(document.body.classList.contains('is-playback-queue-overlay'), false);
  assert.equal(window.localStorage.getItem('playerSizePreference'), '400');
  assert.equal(window.localStorage.getItem('playerHorizontalPosition'), '1');
});

test('selecting an upcoming queue row skips earlier tracks into clickable history', async t => {
  const ids = Array.from({ length: 14 }, (_, index) => `id${String(index).padStart(9, '0')}`);
  const app = await createAppFixture(t, ids.map(id => videoRow(id)));
  const { document, window, youtube } = app;
  const upcoming = () => [...document.querySelectorAll('#playbackQueueUpcoming button')];
  const history = () => [...document.querySelectorAll('#playbackQueueHistory button')];
  youtube.ready();
  document.getElementById('randomPlayButton').click();
  document.getElementById('nowPlayingWrapper').classList.remove('hidden');
  document.getElementById('playbackQueueToggle').click();
  const original = upcoming().map(row => row.textContent);
  const initialId = window.nowPlayingKey.split('__')[0];
  const playedCount = youtube.commands.length;
  upcoming()[2].click();
  assert.equal(window.nowPlayingKey, `${original[2].split(' / ')[0]}__0`);
  assert.equal(youtube.commands.length, playedCount + 1);
  assert.deepEqual(history().map(row => row.textContent), [`${initialId} / Artist`, ...original.slice(0, 2)]);
  assert.deepEqual(upcoming().slice(0, 7).map(row => row.textContent), original.slice(3));

  history()[0].click();
  assert.equal(window.nowPlayingKey, `${initialId}__0`);
  assert.equal(document.activeElement.id, 'playbackQueueCurrent');
  assert.deepEqual(upcoming().slice(0, 3).map(row => row.textContent), original.slice(0, 3));
});

test('shuffle keeps scheduled tracks and refills only from the current tag results', async t => {
  const app = await createAppFixture(t, [
    videoRow(firstId, { title: 'Old A', '担当区分': 'VOCAL' }),
    videoRow(secondId, { title: 'Old B', '担当区分': 'VOCAL' }),
    videoRow(thirdId, { title: 'New C', '担当区分': 'DANCE' }),
    videoRow('ddddddddddd', { title: 'New D', '担当区分': 'DANCE' })
  ]);
  const { document, window } = app;
  const button = id => document.getElementById(id);
  const upcoming = () => [...document.querySelectorAll('#playbackQueueUpcoming li')].map(li => li.textContent);
  app.youtube.ready();
  button('openFilterModal').click();
  document.querySelector('#modalRoleTags [data-filter-value="VOCAL"]').click();
  button('applyFilters').click();
  await app.flushFrames();
  assert.equal(app.visibleKeys().length, 2);
  button('randomPlayButton').click();
  button('playbackQueueToggle').click();
  assert.deepEqual(upcoming(), ['Old B / Artist']);

  button('openFilterModal').click();
  document.querySelector('#modalRoleTags [data-filter-value="VOCAL"]').click();
  document.querySelector('#modalRoleTags [data-filter-value="DANCE"]').click();
  button('applyFilters').click();
  await app.flushFrames();
  assert.deepEqual(app.visibleKeys(), [`${thirdId}__0`, 'ddddddddddd__0']);
  assert.deepEqual(upcoming(), ['Old B / Artist']);
  button('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, `${secondId}__0`);
  assert.deepEqual(new Set(upcoming()), new Set(['New C / Artist', 'New D / Artist']));

  button('playbackQueueRefresh').click();
  assert.equal(window.nowPlayingKey, `${secondId}__0`);
  assert.deepEqual(new Set(upcoming()), new Set(['New C / Artist', 'New D / Artist']));
  assert.match(button('playbackQueueHistory').textContent, /Old A/);
  app.play(`${thirdId}__0`);
  assert.deepEqual(upcoming(), ['New D / Artist']);
  assert.match(button('playbackQueueHistory').textContent, /Old B/);
  button('randomPlayButton').click();
  assert.equal(button('playbackQueueHistory').textContent, '');
  assert.equal(upcoming().length, 1);

  window.applySearchQuery('No match', { scrollAfterUpdate: false });
  assert.equal(upcoming().length, 1);
  button('nextVideoBtn').click();
  assert.deepEqual(upcoming(), []);
  const current = window.nowPlayingKey;
  button('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, current);
});

test('manual navigation keeps the queue with shuffle off and refresh replaces forward history', async t => {
  const lastId = 'ddddddddddd';
  const app = await createAppFixture(t, [
    videoRow(firstId, { title: 'Old A' }),
    videoRow(secondId, { title: 'Old B' }),
    videoRow(thirdId, { title: 'Old C' }),
    videoRow(lastId, { title: 'New D' })
  ]);
  const { document, window } = app;
  const button = id => document.getElementById(id);
  const upcoming = () => [...document.querySelectorAll('#playbackQueueUpcoming button')];
  app.youtube.ready();
  window.applySearchQuery('Old', { scrollAfterUpdate: false });
  button('randomPlayButton').click();
  button('playbackQueueToggle').click();
  upcoming()[0].click();
  const current = window.nowPlayingKey;
  button('nextVideoBtn').click();
  const forward = window.nowPlayingKey;
  button('prevVideoBtn').click();
  button('randomModeBtn').click();
  window.applySearchQuery('New', { scrollAfterUpdate: false });
  button('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, forward);
  button('prevVideoBtn').click();
  assert.equal(window.nowPlayingKey, current);
  const history = button('playbackQueueHistory').textContent;
  button('playbackQueueRefresh').click();
  assert.equal(window.nowPlayingKey, current);
  assert.equal(button('playbackQueueHistory').textContent, history);
  assert.deepEqual(upcoming().map(row => row.textContent), ['New D / Artist']);
  button('nextVideoBtn').click();
  assert.equal(window.nowPlayingKey, `${lastId}__0`);
});

test('queue marquee marks only rows whose text exceeds the available width', async t => {
  const app = await createAppFixture(t, [videoRow(firstId), videoRow(secondId)]);
  const { document, window } = app;
  document.getElementById('randomPlayButton').click();
  document.getElementById('playbackQueueToggle').click();
  const row = document.querySelector('#playbackQueueUpcoming .playback-queue-row-viewport');
  assert.equal(row.classList.contains('is-overflowing'), false);
  Object.defineProperty(row, 'clientWidth', { value: 160 });
  Object.defineProperty(row.firstElementChild, 'scrollWidth', { value: 256 });
  window.updatePlaybackQueueRowOverflow();
  assert.equal(row.classList.contains('is-overflowing'), true);
  assert.equal(row.style.getPropertyValue('--search-scroll-distance'), '96px');
  assert.equal(row.closest('button').title, row.textContent);
});

test('shuffle queue shows ten distinct upcoming tracks and grows history independently', async t => {
  const ids = Array.from({ length: 14 }, (_, index) => `id${String(index).padStart(9, '0')}`);
  const app = await createAppFixture(t, ids.map(id => videoRow(id)));
  const { document } = app;
  const button = id => document.getElementById(id);
  const upcoming = () => [...document.querySelectorAll('#playbackQueueUpcoming li')].map(li => li.textContent);
  app.youtube.ready();
  app.play(`${ids[0]}__0`);
  button('playbackQueueToggle').click();
  assert.equal(upcoming().length, 0);
  button('randomPlayButton').click();
  assert.equal(new Set(upcoming()).size, 10);
  const initial = upcoming();
  button('nextVideoBtn').click();
  assert.deepEqual(upcoming().slice(0, 9), initial.slice(1));
  assert.equal(upcoming().length, 10);
  for (let index = 0; index < 103; index++) button('nextVideoBtn').click();
  assert.equal(button('playbackQueueHistory').children.length, 100);
  assert.equal(upcoming().length, 10);
  button('closePlayerBtn').click();
  assert.equal(button('playbackQueuePanel').hidden, true);
});

test('mobile tag changes apply once and closing preserves the result', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { '担当区分': 'VOCAL' }), videoRow(secondId, { '担当区分': 'DANCE' })]);
  let renders = 0;
  app.document.getElementById('openFilterModal').click();
  app.window.addEventListener('videoListRendered', () => { renders++; });
  app.document.querySelector('#modalRoleTags [data-filter-value="VOCAL"]').click();
  await app.flushFrames();
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`]);
  assert.equal(renders, 1);
  assert.equal(app.document.getElementById('modalResultVisible').textContent, '1');
  app.document.getElementById('applyFilters').click();
  await app.flushFrames();
  assert.equal(renders, 1);
  assert.deepEqual(app.visibleKeys(), [`${firstId}__0`]);
});

test('queue suppresses overlapping buttons but leaves the live countdown running', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { end: 12 }), videoRow(secondId)], {
    storage: { playerRepeatMode: 'all' }
  });
  const { document, window } = app;
  const style = document.createElement('style');
  style.textContent = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  document.head.append(style);
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.sampleTime(9);
  await app.flushFrames();
  const countdown = document.getElementById('endCountdownControls');
  const display = element => window.getComputedStyle(element).display;
  assert.notEqual(display(countdown), 'none');
  document.getElementById('playbackQueueToggle').click();
  assert.equal(display(countdown), 'none');
  assert.equal(display(document.getElementById('backToTopButton')), 'none');
  assert.equal(display(document.getElementById('nowPlayingFloatingButton')), 'none');
  assert.notEqual(display(document.getElementById('closePlayerBtn')), 'none');
  app.sampleTime(11);
  assert.equal(document.getElementById('endCountdownTime').textContent, '1秒');
  document.getElementById('playbackQueueClose').click();
  assert.notEqual(display(countdown), 'none');
  document.getElementById('playbackQueueToggle').click();
  app.sampleTime(12);
  assert.equal(window.nowPlayingKey, `${secondId}__0`);
});

test('end countdown advances once and closing stops all playback monitors', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { end: 12 }), videoRow(secondId, { end: 60 })], {
    storage: { playerRepeatMode: 'all' }
  });
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.sampleTime(11);
  assert.equal(app.document.getElementById('endCountdownTime').textContent, '1秒');
  app.sampleTime(12);
  assert.equal(app.window.nowPlayingKey, `${secondId}__0`);
  assert.equal(app.youtube.commands.filter(command => command.type === 'load').length, 2);
  assert.equal(app.activeMonitorCount(), 1);
  app.document.getElementById('closePlayerBtn').click();
  assert.equal(app.activeMonitorCount(), 0);
  app.sampleTime(70, 10000);
  assert.equal(app.window.nowPlayingKey, null);
});

test('stale time after switching rows starts a grace period and seeking back resets it', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { end: 50 }), videoRow(firstId, { start: 10, end: 20 })], {
    storage: { playerRepeatMode: 'all' }
  });
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.sampleTime(40);
  app.play(`${firstId}__10`);
  assert.equal(app.window.nowPlayingKey, `${firstId}__10`);
  assert.equal(app.document.getElementById('endCountdownTime').textContent, '10秒');
  app.sampleTime(40, 9000);
  assert.equal(app.document.getElementById('endCountdownTime').textContent, '1秒');
  app.sampleTime(15, 500);
  assert.equal(app.document.getElementById('endCountdownTime').textContent, '5秒');
  app.sampleTime(15, 1000);
  assert.equal(app.window.nowPlayingKey, `${firstId}__10`);
  assert.equal(app.document.getElementById('endCountdownTime').textContent, '5秒');
});

test('seeking beyond end advances only after grace; keep-playing cancels that row only', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { end: 20 }), videoRow(secondId, { end: 60 })], {
    storage: { playerRepeatMode: 'all' }
  });
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.sampleTime(30);
  app.sampleTime(30, 9999);
  assert.equal(app.window.nowPlayingKey, `${firstId}__0`);
  app.sampleTime(30, 1);
  assert.equal(app.window.nowPlayingKey, `${secondId}__0`);

  app.sampleTime(55);
  app.document.getElementById('endCountdownKeepBtn').click();
  app.sampleTime(61, 20000);
  assert.equal(app.window.nowPlayingKey, `${secondId}__0`);
  assert.equal(app.window.getRepeatMode(), 'all');
  app.youtube.emitState(app.window.YT.PlayerState.ENDED);
  assert.equal(app.window.nowPlayingKey, `${firstId}__0`);
});

test('changing repeat mode clears grace and re-enabling all starts a fresh countdown', async t => {
  const app = await createAppFixture(t, [videoRow(firstId, { end: 20 }), videoRow(secondId)], {
    storage: { playerRepeatMode: 'all' }
  });
  app.youtube.ready();
  app.play(`${firstId}__0`);
  app.sampleTime(30);
  app.sampleTime(30, 9000);
  app.document.getElementById('repeatModeBtn').click();
  assert.equal(app.window.getRepeatMode(), 'one');
  assert.equal(app.activeMonitorCount(), 0);
  assert.equal(app.document.getElementById('endCountdownControls').classList.contains('hidden'), true);
  app.sampleTime(30, 20000);
  assert.equal(app.window.nowPlayingKey, `${firstId}__0`);
  app.document.getElementById('repeatModeBtn').click();
  app.document.getElementById('repeatModeBtn').click();
  assert.equal(app.window.getRepeatMode(), 'all');
  assert.equal(app.document.getElementById('endCountdownTime').textContent, '10秒');
});

// ===== 要素の取得 =====
    const fixedPlayerEl = document.getElementById('fixedPlayer');
    const playerIframe = document.getElementById('playerIframe');
    const youtubePlayerEl = document.getElementById('youtubePlayer');
    const tiktokPlayerEl = document.getElementById('tiktokPlayer');
    const fixedPlayerInner = document.getElementById('fixedPlayerInner');
    const playerStageDock = document.getElementById('playerStageDock');
    const playerStage = document.getElementById('playerStage');
    const playerFrameWrapper = document.getElementById('playerFrameWrapper');
    const resizeHandle = document.getElementById('playerResizeHandle');
    const closeBtn = document.getElementById('closePlayerBtn');
    const searchInput = document.getElementById('searchInput');
    const sortOrder = document.getElementById('sortOrder');
    const resetButton = document.getElementById('resetFilters');
    const videoList = document.getElementById('videoList');
    const activeTagChips = document.getElementById('activeTagChips');
    const activeTagChipsInner = document.getElementById('activeTagChipsInner');
    const filterSection = document.getElementById('filterSection');


// ===== プレイヤー状態・localStorage =====
    const REPEAT_MODE_KEY = 'playerRepeatMode';
    const RANDOM_MODE_KEY = 'playerRandomModeEnabled';
    const LEGACY_RANDOM_AUTO_PLAY_KEY = 'randomAutoPlayEnabled';
    const MANUAL_PLAY_TEST_KEY = 'manualPlayTestMode';
    const REPEAT_MODE_ALL = 'all';
    const REPEAT_MODE_ONE = 'one';
    const REPEAT_MODE_OFF = 'off';
    const REPEAT_MODE_SEQUENCE = [REPEAT_MODE_ALL, REPEAT_MODE_ONE, REPEAT_MODE_OFF];

function getRepeatMode() {
  const mode = localStorage.getItem(REPEAT_MODE_KEY);
  return REPEAT_MODE_SEQUENCE.includes(mode) ? mode : REPEAT_MODE_OFF;
}

function setRepeatMode(mode) {
  const nextMode = REPEAT_MODE_SEQUENCE.includes(mode) ? mode : REPEAT_MODE_OFF;
  localStorage.setItem(REPEAT_MODE_KEY, nextMode);
}

function isRandomModeEnabled() {
  const stored = localStorage.getItem(RANDOM_MODE_KEY);
  if (stored !== null) return stored === '1';

  return localStorage.getItem(LEGACY_RANDOM_AUTO_PLAY_KEY) === '1';
}

function setRandomModeEnabled(on) {
  localStorage.setItem(RANDOM_MODE_KEY, on ? '1' : '0');
}

function isManualPlayTestModeEnabled() {
  return localStorage.getItem(MANUAL_PLAY_TEST_KEY) === '1';
}

function setManualPlayTestModeEnabled(on) {
  const enabled = Boolean(on);
  localStorage.setItem(MANUAL_PLAY_TEST_KEY, enabled ? '1' : '0');
  window.dispatchEvent(new CustomEvent('manualPlayTestModeChange', {
    detail: { enabled }
  }));
}

window.isManualPlayTestModeEnabled = isManualPlayTestModeEnabled;
window.setManualPlayTestModeEnabled = setManualPlayTestModeEnabled;

const parseTimeToSeconds = window.VideoNormalizer.parseTimeToSeconds;

window.parseTimeToSeconds = parseTimeToSeconds;

function getVideoKey(video) {
  return `${video?.["videoId"]}__${video?._startSeconds ?? parseTimeToSeconds(video?.["start"], 0)}`;
}

// ===== 再生対象リスト =====
function getSafeVideoList(list) {
  return Array.isArray(list) ? list.filter(Boolean) : [];
}

function getCurrentPlaybackList() {
  return Array.isArray(currentFilteredVideos)
    ? getSafeVideoList(currentFilteredVideos)
    : getSafeVideoList(allVideos);
}

function getVisibleFilteredVideos(videos) {
  const list = getSafeVideoList(videos);
  return window.FilterState?.filterExcludedVideos
    ? window.FilterState.filterExcludedVideos(list)
    : list;
}

function getAdjacentPlaybackList(options = {}) {
  return options.autoPlayableOnly
    ? getAutoPlayableVideos()
    : getSafeVideoList(currentFilteredVideos);
}

function isTikTokVideo(video) {
  return (video?._platform || String(video?.["platform"] || "").toLowerCase()) === "tiktok";
}

function getAutoPlayableVideos() {
  return getCurrentPlaybackList().filter(window.PlaybackTransitionPolicy.isAutoPlayableVideo);
}

function getCurrentVideo() {
  return getCurrentPlaybackList().find(video => getVideoKey(video) === nowPlayingKey) ||
    (currentPlayingVideo && getVideoKey(currentPlayingVideo) === nowPlayingKey ? currentPlayingVideo : null);
}

function showPlaybackUnavailableNotice(message) {
  const countElement = document.getElementById('songCount');
  if (!countElement) return;

  const oldNotice = document.getElementById('autoPlayNotice');
  if (oldNotice) oldNotice.remove();

  const notice = document.createElement('div');
  notice.id = 'autoPlayNotice';
  notice.className = 'auto-play-notice';
  notice.textContent = message;
  countElement.insertAdjacentElement('afterend', notice);
}

function showManualPlayTestModeNotice(enabled) {
  const oldNotice = document.getElementById('manualPlayTestNotice');
  if (oldNotice) oldNotice.remove();

  const notice = document.createElement('div');
  notice.id = 'manualPlayTestNotice';
  notice.className = 'manual-play-test-notice';
  notice.textContent = enabled
    ? '検証モード: YouTube手動再生'
    : '検証モード: YouTube通常再生';
  document.body.appendChild(notice);

  window.setTimeout(() => {
    notice.remove();
  }, 2400);
}

window.showManualPlayTestModeNotice = showManualPlayTestModeNotice;

function applyManualPlayTestModeFromUrl() {
  const manualPlay = new URLSearchParams(location.search).get('manualPlay');
  if (manualPlay !== '1' && manualPlay !== '0') return;

  const enabled = manualPlay === '1';
  setManualPlayTestModeEnabled(enabled);
  showManualPlayTestModeNotice(enabled);
}

applyManualPlayTestModeFromUrl();

function playRandomVideoFromCurrentList() {
  const list = getCurrentPlaybackList();
  if (!list.length) {
    showPlaybackUnavailableNotice('この条件で再生できる動画がありません');
    return;
  }

  const randomVideo = list[Math.floor(Math.random() * list.length)];
  if (!randomVideo) return;

  playbackHistory = [];
  forwardPlaybackHistory = [];
  playedQueueKeys.clear();
  setRandomModeEnabled(true);
  updateRandomModeButton();
  resetRandomPlayQueue();
  loadVideo(randomVideo, null, { newQueueSession: true });
}

// ===== ランダムキュー =====
const RANDOM_QUEUE_LIMIT = 10;
let randomPlayQueue = [];
let hasRandomQueueSession = false;
const playedQueueKeys = new Set();
let endCountdownTimer = null;
let endCountdownVideoKey = null;
let endCountdownState = window.EndCountdownPolicy.createState();
let skipEndAutoAdvanceKey = null;
let isEndAutoAdvancing = false;
let fullVersionPromptTimer = null;
let fullVersionPromptVideoKey = null;
const FULL_VERSION_PROMPT_SECONDS = 10;
const DEFAULT_FULL_VERSION_PROMPT_TEXT = "Full ver. を再生";

function resetRandomPlayQueue() {
  randomPlayQueue = [];
  hasRandomQueueSession = true;
}

function pushPlaybackHistory(video, history = playbackHistory) {
  if (!video) return;

  const videoKey = getVideoKey(video);
  const lastVideo = history[history.length - 1];
  if (lastVideo && getVideoKey(lastVideo) === videoKey) return;

  history.push(video);
  if (history.length > 100) history.shift();
}

function recordPlaybackHistoryForNext(video) {
  if (isRestoringPlaybackHistory || !currentPlayingVideo || !video) return;
  if (getVideoKey(currentPlayingVideo) === getVideoKey(video)) return;

  forwardPlaybackHistory.length = 0;
  pushPlaybackHistory(currentPlayingVideo);
}

function playFromHistory(history, oppositeHistory, loadVideoOptions = {}) {
  while (history.length) {
    const video = history.pop();
    if (!video || getVideoKey(video) === nowPlayingKey) continue;
    pushPlaybackHistory(currentPlayingVideo, oppositeHistory);
    restoreQueueVideo(video, { forward: history === forwardPlaybackHistory, loadVideoOptions });
    return true;
  }

  return false;
}

function restoreQueueVideo(video, { forward = false, loadVideoOptions = {}, focus = false } = {}) {
  isRestoringPlaybackHistory = true;
  try {
    loadVideo(video, null, loadVideoOptions);
  } finally {
    isRestoringPlaybackHistory = false;
  }
  if (forward) {
    removeCurrentFromRandomQueue();
    fillRandomPlayQueue();
  }
  updatePreviousVideoButton();
  renderPlaybackQueue({ showCurrent: focus });
  if (focus) window.FocusUtils.focus(document.getElementById('playbackQueueCurrent'));
  if (!isVideoVisibleInCurrentFilters(video)) requestAnimationFrame(scrollToNowPlayingCard);
}

function isVideoVisibleInCurrentFilters(video) {
  const videoKey = getVideoKey(video);
  return currentFilteredVideos.some(filteredVideo => getVideoKey(filteredVideo) === videoKey);
}

function shuffleVideos(videos) {
  const shuffled = [...videos];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

function fillRandomPlayQueue() {
  if (!hasRandomQueueSession || randomPlayQueue.length >= RANDOM_QUEUE_LIMIT) return;
  const excluded = new Set([nowPlayingKey, ...randomPlayQueue.map(getVideoKey),
    ...forwardPlaybackHistory.map(getVideoKey)]);
  const recentKeys = [...playbackHistory, ...forwardPlaybackHistory.slice().reverse()]
    .slice(-RANDOM_QUEUE_LIMIT).map(getVideoKey);
  const recentOrder = new Map(recentKeys.map((key, index) => [key, index]));
  const candidates = new Map(getCurrentPlaybackList().map(video => [getVideoKey(video), video]));
  const available = [...candidates.values()].filter(video => !excluded.has(getVideoKey(video)));
  const unseen = available.filter(video => !playedQueueKeys.has(getVideoKey(video)));
  const older = available.filter(video => playedQueueKeys.has(getVideoKey(video)) &&
    !recentOrder.has(getVideoKey(video)));
  const recent = available.filter(video => playedQueueKeys.has(getVideoKey(video)) &&
    recentOrder.has(getVideoKey(video)))
    .sort((a, b) => recentOrder.get(getVideoKey(a)) - recentOrder.get(getVideoKey(b)));
  randomPlayQueue.push(...[...shuffleVideos(unseen), ...shuffleVideos(older), ...recent]
    .slice(0, RANDOM_QUEUE_LIMIT - randomPlayQueue.length));
}

function removeCurrentFromRandomQueue() {
  randomPlayQueue = randomPlayQueue.filter(video => getVideoKey(video) !== nowPlayingKey);
}

function playRandomNextVideo(loadVideoOptions = {}) {
  if (playFromHistory(forwardPlaybackHistory, playbackHistory, loadVideoOptions)) return;
  if (!hasRandomQueueSession) {
    if (!getCurrentPlaybackList().length) return;
    resetRandomPlayQueue();
  }
  fillRandomPlayQueue();
  const nextVideo = randomPlayQueue.shift();
  if (nextVideo) loadVideo(nextVideo, null, loadVideoOptions);
}

function updatePlaybackQueueRefreshButton() {
  const button = document.getElementById('playbackQueueRefresh');
  if (button) button.disabled = !hasRandomQueueSession || !getCurrentPlaybackList().length;
}

function getPlaybackQueueUpcoming() {
  const forwardKeys = new Set(forwardPlaybackHistory.map(getVideoKey));
  return [...forwardPlaybackHistory.slice().reverse(),
    ...randomPlayQueue.filter(video => !forwardKeys.has(getVideoKey(video)))]
    .slice(0, RANDOM_QUEUE_LIMIT);
}

function playQueueRow(section, index) {
  if (section === 'history') {
    const [video, ...later] = playbackHistory.splice(index);
    if (!video) return;
    pushPlaybackHistory(currentPlayingVideo, forwardPlaybackHistory);
    later.reverse().forEach(candidate => pushPlaybackHistory(candidate, forwardPlaybackHistory));
    restoreQueueVideo(video, { focus: true });
    return;
  }

  const upcoming = getPlaybackQueueUpcoming().slice(0, index + 1);
  const video = upcoming.pop();
  if (!video) return;
  forwardPlaybackHistory.splice(Math.max(0, forwardPlaybackHistory.length - index - 1));
  pushPlaybackHistory(currentPlayingVideo);
  upcoming.forEach(candidate => {
    pushPlaybackHistory(candidate);
    playedQueueKeys.add(getVideoKey(candidate));
  });
  const traversed = new Set([...upcoming, video].map(getVideoKey));
  randomPlayQueue = randomPlayQueue.filter(candidate => !traversed.has(getVideoKey(candidate)));
  restoreQueueVideo(video, { forward: true, focus: true });
}

function renderPlaybackQueue({ showCurrent = false } = {}) {
  const panel = document.getElementById('playbackQueuePanel');
  if (!panel || panel.hidden) return;
  const scroll = document.getElementById('playbackQueueScroll');
  const current = document.getElementById('playbackQueueCurrent');
  const anchoredAtCurrent = scroll.scrollTop >= current.offsetTop - 4;

  const label = video => [video.title, video.artist].filter(Boolean).join(' / ');
  function setRowText(row, video) {
    const viewport = document.createElement('span');
    viewport.className = 'playback-queue-row-viewport';
    const text = document.createElement('span');
    text.className = 'playback-queue-row-text';
    text.textContent = video ? label(video) : '';
    row.title = text.textContent;
    viewport.append(text);
    row.replaceChildren(viewport);
  }
  function renderRows(id, videos, section) {
    const list = document.getElementById(id);
    list.replaceChildren(...videos.map((video, index) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      setRowText(button, video);
      button.addEventListener('click', () => playQueueRow(section, index));
      row.append(button);
      return row;
    }));
  }
  const upcoming = getPlaybackQueueUpcoming();
  renderRows('playbackQueueHistory', playbackHistory, 'history');
  renderRows('playbackQueueUpcoming', upcoming, 'upcoming');
  setRowText(current, currentPlayingVideo);
  const status = document.getElementById('playbackQueueEmpty');
  status.hidden = upcoming.length > 0;
  status.textContent = '再生予定はありません';
  updatePlaybackQueueRefreshButton();
  updatePlaybackQueueRowOverflow();

  if (showCurrent || anchoredAtCurrent) scroll.scrollTop = current.offsetTop;
}

function updatePlaybackQueueRowOverflow() {
  const panel = document.getElementById('playbackQueuePanel');
  if (!panel || panel.hidden) return;

  // Measure all rows before writing animation state.
  const widths = [...panel.querySelectorAll('.playback-queue-row-viewport')].map(viewport => ({
    viewport,
    overflow: viewport.firstElementChild.scrollWidth - viewport.clientWidth
  }));
  for (const { viewport, overflow } of widths) {
    viewport.classList.toggle('is-overflowing', overflow > 1);
    viewport.style.setProperty('--search-scroll-distance', `${Math.max(overflow, 0)}px`);
    viewport.style.setProperty('--search-scroll-duration', `${Math.min(Math.max(overflow / 24, 3), 9)}s`);
  }
}

function setPlaybackQueueOpen(open, { restoreFocus = true } = {}) {
  const panel = document.getElementById('playbackQueuePanel');
  const toggle = document.getElementById('playbackQueueToggle');
  if (!panel || !toggle || panel.hidden === !open) return;
  panel.hidden = !open;
  document.body.classList.toggle('is-playback-queue-open', open);
  if (!open) document.body.classList.remove('is-playback-queue-overlay');
  toggle.setAttribute('aria-expanded', String(open));
  if (open) {
    renderPlaybackQueue({ showCurrent: true });
    window.FocusUtils.focus(document.getElementById('playbackQueueClose'));
  } else if (restoreFocus) {
    window.FocusUtils.focus(toggle);
  }
  if (open || restoreFocus) adjustFixedPlayerBottom();
  fixedPlayerEl?.dispatchEvent(new Event('playback-queue-visibility-change'));
}

// ===== リピート終了時処理 =====
function playCurrentVideoAgain(options = {}) {
  const currentVideo = getCurrentVideo();
  if (!currentVideo) return;

  loadVideo(currentVideo, null, options.loadVideoOptions || {});
}

function executePlaybackTransition(transition) {
  if (!transition || transition.type === "none") return false;

  const loadVideoOptions = { autoplay: transition.autoplay };

  if (transition.type === "replay") {
    playCurrentVideoAgain({ loadVideoOptions });
    return true;
  }

  if (transition.type === "random") {
    playRandomNextVideo(loadVideoOptions);
    return true;
  }

  if (transition.type === "next") {
    playAdjacentVideo(1, {
      autoPlayableOnly: transition.autoPlayableOnly,
      loadVideoOptions
    });
    return true;
  }

  return false;
}

function handleVideoEnded() {
  const transition = window.PlaybackTransitionPolicy.getVideoEndTransition({
    repeatMode: getRepeatMode(),
    randomEnabled: isRandomModeEnabled()
  });

  stopPlaybackMonitors();
  executePlaybackTransition(transition);
}

// ===== end指定による連続再生カウントダウン =====
function getEndCountdownUi() {
  let wrapper = document.getElementById("endCountdownControls");
  const actions = document.querySelector(".player-window-actions");
  if (wrapper || !actions) return wrapper;

  wrapper = document.createElement("div");
  wrapper.id = "endCountdownControls";
  wrapper.className = "end-countdown-controls hidden";

  const nextButton = document.createElement("button");
  nextButton.id = "endCountdownNextBtn";
  nextButton.type = "button";
  nextButton.className = "end-countdown-next";
  nextButton.addEventListener("click", advanceFromEndCountdown);

  const label = document.createElement("span");
  label.className = "end-countdown-label";
  label.textContent = "次の曲まで";

  const time = document.createElement("span");
  time.id = "endCountdownTime";
  time.className = "end-countdown-time";
  time.textContent = "10秒";

  nextButton.append(label, time);

  const keepButton = document.createElement("button");
  keepButton.id = "endCountdownKeepBtn";
  keepButton.type = "button";
  keepButton.className = "end-countdown-keep";
  keepButton.textContent = "このまま再生";
  keepButton.addEventListener("click", () => {
    if (endCountdownVideoKey) skipEndAutoAdvanceKey = endCountdownVideoKey;
    resetEndOverrunGrace();
    hideEndCountdownUi();
  });

  wrapper.append(nextButton, keepButton);
  actions.insertBefore(wrapper, actions.firstElementChild);

  return wrapper;
}

function formatCountdownTime(seconds) {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  return `${safeSeconds}秒`;
}

function showEndCountdownUi(remainingSeconds) {
  hideFullVersionPromptUi();

  const wrapper = getEndCountdownUi();
  const time = document.getElementById("endCountdownTime");
  const nextButton = document.getElementById("endCountdownNextBtn");
  if (!wrapper || !time || !nextButton) return;

  const label = formatCountdownTime(remainingSeconds);
  time.textContent = label;
  nextButton.title = `次の曲へ進む（${label}）`;
  nextButton.setAttribute("aria-label", `次の曲へ進む（${label}）`);
  wrapper.classList.remove("hidden");
}

function hideEndCountdownUi() {
  document.getElementById("endCountdownControls")?.classList.add("hidden");
}

function stopEndCountdownMonitor(options = {}) {
  const { resetGrace = true } = options;

  if (endCountdownTimer) {
    clearInterval(endCountdownTimer);
    endCountdownTimer = null;
  }
  hideEndCountdownUi();
  endCountdownVideoKey = null;
  endCountdownState = window.EndCountdownPolicy.createState(
    resetGrace ? null : endCountdownState.graceStartedAt
  );
  isEndAutoAdvancing = false;
}

function resetEndCountdownForVideo(video) {
  const nextKey = getVideoKey(video);
  if (nextKey !== nowPlayingKey) skipEndAutoAdvanceKey = null;
  stopEndCountdownMonitor();
  endCountdownVideoKey = nextKey;
}

function shouldUseEndAutoAdvance(video) {
  return Boolean(
    video &&
    getRepeatMode() === REPEAT_MODE_ALL &&
    !isTikTokVideo(video) &&
    video._endSeconds !== null &&
    video._endSeconds !== undefined &&
    skipEndAutoAdvanceKey !== getVideoKey(video)
  );
}

function resetEndOverrunGrace() {
  endCountdownState = { ...endCountdownState, graceStartedAt: null };
}

function advanceFromEndCountdown() {
  if (isEndAutoAdvancing) return;
  isEndAutoAdvancing = true;
  hideEndCountdownUi();
  executePlaybackTransition(window.PlaybackTransitionPolicy.getVideoEndTransition({
    repeatMode: REPEAT_MODE_ALL,
    randomEnabled: isRandomModeEnabled()
  }));
}

function checkEndCountdown(video) {
  if (isEndAutoAdvancing) return;

  const hasShuffleTarget = !isRandomModeEnabled() ||
    forwardPlaybackHistory.some(candidate => getVideoKey(candidate) !== nowPlayingKey) ||
    randomPlayQueue.length > 0 ||
    getCurrentPlaybackList().some(candidate => getVideoKey(candidate) !== getVideoKey(video));
  if (!shouldUseEndAutoAdvance(video) || !hasShuffleTarget) {
    hideEndCountdownUi();
    return;
  }
  if (!ytPlayer || typeof ytPlayer.getCurrentTime !== "function") return;

  let currentTime = 0;
  try {
    currentTime = ytPlayer.getCurrentTime();
  } catch {
    return;
  }

  const update = window.EndCountdownPolicy.evaluate(endCountdownState, {
    currentTime,
    endSeconds: video._endSeconds,
    now: Date.now()
  });
  if (!update) return;

  endCountdownState = update.state;
  if (update.advance) {
    advanceFromEndCountdown();
  } else if (update.remainingSeconds !== null) {
    showEndCountdownUi(update.remainingSeconds);
  } else {
    hideEndCountdownUi();
  }
}

function startEndCountdownMonitor(video) {
  const videoKey = getVideoKey(video);
  const shouldKeepGrace = endCountdownVideoKey === videoKey;

  stopEndCountdownMonitor({ resetGrace: !shouldKeepGrace });
  endCountdownVideoKey = videoKey;

  if (!shouldUseEndAutoAdvance(video)) return;

  checkEndCountdown(video);
  endCountdownTimer = setInterval(() => checkEndCountdown(video), 500);
}

// ===== full_numberからフル版への誘導 =====
function getFullVersionTargetVideo(video) {
  if (!video?._fullNumber) return null;

  return allVideos.find(candidate => candidate._number && candidate._number === video._fullNumber) || null;
}

function getFullVersionPromptText(video) {
  return video?._fullButtonText || DEFAULT_FULL_VERSION_PROMPT_TEXT;
}

function getPlayerWindowActions() {
  let actions = document.querySelector(".player-window-actions");
  if (actions) return actions;

  const actionsHost = playerStageDock || fixedPlayerEl?.firstElementChild;
  if (!actionsHost) return null;

  actions = document.createElement("div");
  actions.className = "player-window-actions";
  actionsHost.prepend(actions);
  return actions;
}

function getFullVersionPromptUi() {
  let wrapper = document.getElementById("fullVersionPromptControls");
  if (wrapper) return wrapper;

  const actions = getPlayerWindowActions();
  if (!actions) return null;

  wrapper = document.createElement("div");
  wrapper.id = "fullVersionPromptControls";
  wrapper.className = "full-version-prompt-controls hidden";

  const button = document.createElement("button");
  button.id = "fullVersionPromptButton";
  button.type = "button";
  button.className = "full-version-prompt-button";
  button.textContent = DEFAULT_FULL_VERSION_PROMPT_TEXT;
  button.addEventListener("click", playFullVersionFromPrompt);

  wrapper.append(button);
  actions.insertBefore(wrapper, actions.firstElementChild);

  return wrapper;
}

function isEndCountdownUiVisible() {
  const wrapper = document.getElementById("endCountdownControls");
  return Boolean(wrapper && !wrapper.classList.contains("hidden"));
}

function showFullVersionPromptUi(video) {
  if (isEndCountdownUiVisible()) {
    hideFullVersionPromptUi();
    return;
  }

  const targetVideo = getFullVersionTargetVideo(video);
  if (!targetVideo) {
    hideFullVersionPromptUi();
    return;
  }

  const wrapper = getFullVersionPromptUi();
  const button = document.getElementById("fullVersionPromptButton");
  if (!wrapper || !button) return;

  const buttonText = getFullVersionPromptText(video);
  const targetLabel = `${targetVideo["title"]} - ${targetVideo["artist"]}`;
  button.textContent = buttonText;
  button.title = `${buttonText}: ${targetLabel}`;
  button.setAttribute("aria-label", `${buttonText}: ${targetLabel}`);
  wrapper.classList.remove("hidden");
}

function hideFullVersionPromptUi() {
  document.getElementById("fullVersionPromptControls")?.classList.add("hidden");
}

function stopFullVersionPromptMonitor() {
  if (fullVersionPromptTimer) {
    clearInterval(fullVersionPromptTimer);
    fullVersionPromptTimer = null;
  }
  hideFullVersionPromptUi();
  fullVersionPromptVideoKey = null;
}

function resetFullVersionPromptForVideo(video) {
  stopFullVersionPromptMonitor();
  fullVersionPromptVideoKey = getVideoKey(video);
}

function getFullVersionPromptRemainingSeconds(video) {
  if (!ytPlayer || typeof ytPlayer.getCurrentTime !== "function") return null;

  let currentTime;
  try {
    currentTime = ytPlayer.getCurrentTime();
  } catch {
    return null;
  }

  if (!Number.isFinite(currentTime)) return null;

  if (video._endSeconds !== null && video._endSeconds !== undefined) {
    return video._endSeconds - currentTime;
  }

  if (typeof ytPlayer.getDuration !== "function") return null;

  let duration;
  try {
    duration = ytPlayer.getDuration();
  } catch {
    return null;
  }

  if (!Number.isFinite(duration) || duration <= 0) return null;
  return duration - currentTime;
}

function checkFullVersionPrompt(video) {
  if (fullVersionPromptVideoKey !== getVideoKey(video)) return;

  if (!getFullVersionTargetVideo(video)) {
    hideFullVersionPromptUi();
    return;
  }

  if (isTikTokVideo(video)) {
    showFullVersionPromptUi(video);
    return;
  }

  const remainingSeconds = getFullVersionPromptRemainingSeconds(video);
  if (remainingSeconds !== null && remainingSeconds <= FULL_VERSION_PROMPT_SECONDS) {
    showFullVersionPromptUi(video);
  } else {
    hideFullVersionPromptUi();
  }
}

function startFullVersionPromptMonitor(video) {
  if (fullVersionPromptTimer) {
    clearInterval(fullVersionPromptTimer);
    fullVersionPromptTimer = null;
  }

  fullVersionPromptVideoKey = getVideoKey(video);

  if (!getFullVersionTargetVideo(video)) {
    hideFullVersionPromptUi();
    return;
  }

  checkFullVersionPrompt(video);
  if (!isTikTokVideo(video)) {
    fullVersionPromptTimer = setInterval(() => checkFullVersionPrompt(video), 500);
  }
}

function refreshFullVersionPromptForCurrentVideo() {
  const currentVideo = getCurrentVideo();
  if (!currentVideo || getVideoKey(currentVideo) !== nowPlayingKey) return;

  startFullVersionPromptMonitor(currentVideo);
}

function playFullVersionFromPrompt() {
  const targetVideo = getFullVersionTargetVideo(currentPlayingVideo);
  if (!targetVideo) {
    hideFullVersionPromptUi();
    showPlaybackUnavailableNotice("フル版が見つかりません");
    return;
  }

  stopFullVersionPromptMonitor();
  loadVideo(targetVideo, null);
  requestAnimationFrame(scrollToNowPlayingCard);
}

// ===== プレイヤーボタンUI =====
const PLAYER_CONTROL_ICONS = Object.freeze({
  play: './assets/icon/icon-play.png?v=2',
  pause: './assets/icon/icon-pause.png?v=2',
  repeat: './assets/icon/icon-repeat.png?v=2',
  repeatOne: './assets/icon/icon-repeat-one.png?v=2',
  shuffle: './assets/icon/icon-shuffle.png?v=2'
});
const TIKTOK_PLAYER_STATES = Object.freeze({
  ended: 0,
  playing: 1,
  paused: 2,
  buffering: 3
});
const TIKTOK_COMMAND_RETRY_DELAYS = Object.freeze([300, 900, 1800]);
let isYouTubePlaybackRequested = false;
let isTikTokPlaybackRequested = false;
let isTikTokPlayerReady = false;
let isTikTokPlayerFrameLoaded = false;
let isTikTokPlaybackControlActivated = false;
let shouldUnmuteTikTokOnFirstPlay = false;
let pendingTikTokPlaybackCommand = null;
let tiktokPlaybackCommandTimers = [];

function setPlayerControlIcon(button, src) {
  const icon = button?.querySelector('.player-control-icon');
  if (!icon) return;

  let img = icon.querySelector('img');
  if (!img) {
    img = document.createElement('img');
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    icon.replaceChildren(img);
  }

  img.src = src;
}

function setPlayerControlLabel(button, label) {
  if (!button) return;

  button.setAttribute('aria-label', label);
  button.title = label;
  const text = button.querySelector('.player-control-label');
  if (text) text.textContent = label;
}

function getCurrentPlaybackPlatform() {
  return String(
    currentPlayingVideo?._platform || currentPlayingVideo?.platform || ''
  ).trim().toLowerCase();
}

function getYouTubePlayerState() {
  if (!ytPlayer || typeof ytPlayer.getPlayerState !== 'function') return null;

  try {
    return ytPlayer.getPlayerState();
  } catch (error) {
    console.warn('YouTube player state could not be read:', error);
    return null;
  }
}

function syncYouTubePlaybackIntentFromState(playerState) {
  const playingState = window.YT?.PlayerState?.PLAYING ?? 1;
  const endedState = window.YT?.PlayerState?.ENDED ?? 0;
  const pausedState = window.YT?.PlayerState?.PAUSED ?? 2;
  const cuedState = window.YT?.PlayerState?.CUED ?? 5;

  if (playerState === playingState) {
    isYouTubePlaybackRequested = true;
  } else if (
    playerState === pausedState ||
    playerState === endedState ||
    playerState === cuedState
  ) {
    isYouTubePlaybackRequested = false;
  }
}

function syncTikTokPlaybackIntentFromState(playerState) {
  if (playerState === TIKTOK_PLAYER_STATES.playing) {
    isTikTokPlaybackRequested = true;
  } else if (
    playerState === TIKTOK_PLAYER_STATES.paused ||
    playerState === TIKTOK_PLAYER_STATES.ended
  ) {
    isTikTokPlaybackRequested = false;
  }
}

function renderPlayPauseButton(button, isPlaybackRequested) {
  const label = isPlaybackRequested ? '一時停止' : '再生';

  button.dataset.state = isPlaybackRequested ? 'playing' : 'paused';
  setPlayerControlIcon(
    button,
    isPlaybackRequested ? PLAYER_CONTROL_ICONS.pause : PLAYER_CONTROL_ICONS.play
  );
  setPlayerControlLabel(button, label);
}

function notifyPlayerMediaStateChange(platform, playerState) {
  document.getElementById('fixedPlayer')?.dispatchEvent(new CustomEvent(
    'player-media-state-change',
    { detail: { platform, playerState } }
  ));
}

function updatePlayPauseButton(playerState = null, sourcePlatform = null) {
  const btn = document.getElementById('playPauseBtn');
  if (!btn) return;

  const platform = getCurrentPlaybackPlatform();
  const isYouTube = platform.includes('youtube');
  const isTikTok = platform === 'tiktok';

  if (
    (sourcePlatform === 'youtube' && !isYouTube) ||
    (sourcePlatform === 'tiktok' && !isTikTok)
  ) {
    return;
  }

  const canControlYouTube = Boolean(
    isYouTube &&
    ytPlayer &&
    typeof ytPlayer.playVideo === 'function' &&
    typeof ytPlayer.pauseVideo === 'function'
  );
  const canUseTikTokButton = Boolean(
    isTikTok &&
    (isTikTokPlayerReady || isTikTokPlayerFrameLoaded) &&
    getTikTokPlayerIframe()?.contentWindow
  );

  if (isTikTok) {
    btn.disabled = !canUseTikTokButton;

    if (!canUseTikTokButton) {
      btn.dataset.state = 'unavailable';
      setPlayerControlIcon(btn, PLAYER_CONTROL_ICONS.play);
      setPlayerControlLabel(btn, 'TikTokプレイヤーを準備しています');
      return;
    }

    if (!isTikTokPlaybackControlActivated) {
      btn.disabled = true;
      btn.dataset.state = 'awaiting-first-play';
      setPlayerControlIcon(btn, PLAYER_CONTROL_ICONS.play);
      setPlayerControlLabel(btn, 'TikTok画面内から最初に再生してください');
      return;
    }

    btn.disabled = false;
    syncTikTokPlaybackIntentFromState(playerState);
    renderPlayPauseButton(btn, isTikTokPlaybackRequested);
    return;
  }

  btn.disabled = !canControlYouTube;

  if (!isYouTube) {
    const label = '再生する動画がありません';

    btn.dataset.state = 'unavailable';
    setPlayerControlIcon(btn, PLAYER_CONTROL_ICONS.play);
    setPlayerControlLabel(btn, label);
    return;
  }

  if (!canControlYouTube) {
    btn.dataset.state = 'unavailable';
    setPlayerControlIcon(btn, PLAYER_CONTROL_ICONS.play);
    setPlayerControlLabel(btn, 'プレイヤーを準備しています');
    return;
  }

  syncYouTubePlaybackIntentFromState(playerState);
  renderPlayPauseButton(btn, isYouTubePlaybackRequested);
}

function toggleYouTubePlayback() {
  const btn = document.getElementById('playPauseBtn');
  if (!btn || btn.disabled || !ytPlayer) return;

  const bufferingState = window.YT?.PlayerState?.BUFFERING ?? 3;
  const pausedState = window.YT?.PlayerState?.PAUSED ?? 2;

  if (isYouTubePlaybackRequested) {
    isYouTubePlaybackRequested = false;
    ytPlayer.pauseVideo();
    updatePlayPauseButton(pausedState);
  } else {
    isYouTubePlaybackRequested = true;
    ytPlayer.playVideo();
    updatePlayPauseButton(bufferingState);
  }
}

function toggleTikTokPlayback() {
  const btn = document.getElementById('playPauseBtn');
  if (
    !btn ||
    btn.disabled ||
    (!isTikTokPlayerReady && !isTikTokPlayerFrameLoaded)
  ) return;

  if (isTikTokPlaybackRequested) {
    sendTikTokPlayerMessage('pause');
  } else {
    sendTikTokPlayerMessage('play');
  }
}

function toggleCurrentPlayback() {
  if (getCurrentPlaybackPlatform() === 'tiktok') {
    toggleTikTokPlayback();
    return;
  }

  toggleYouTubePlayback();
}

function updateRepeatModeButton() {
  const btn = document.getElementById('repeatModeBtn');
  if (!btn) return;

  const mode = getRepeatMode();
  const labels = {
    [REPEAT_MODE_ALL]: '全曲リピート',
    [REPEAT_MODE_ONE]: '1曲リピート',
    [REPEAT_MODE_OFF]: 'リピートOFF'
  };
  const icons = {
    [REPEAT_MODE_ALL]: PLAYER_CONTROL_ICONS.repeat,
    [REPEAT_MODE_ONE]: PLAYER_CONTROL_ICONS.repeatOne,
    [REPEAT_MODE_OFF]: PLAYER_CONTROL_ICONS.repeat
  };
  const label = labels[mode];

  btn.dataset.state = mode;
  setPlayerControlLabel(btn, label);
  setPlayerControlIcon(btn, icons[mode]);
}

function updateRandomModeButton() {
  updatePreviousVideoButton();
  const btn = document.getElementById('randomModeBtn');
  if (!btn) return;

  const on = isRandomModeEnabled();
  const label = on ? 'シャッフルON' : 'シャッフルOFF';

  btn.dataset.state = on ? 'on' : 'off';
  setPlayerControlLabel(btn, label);
  setPlayerControlIcon(btn, PLAYER_CONTROL_ICONS.shuffle);
}

    sortOrder.value = "desc";
document.getElementById('modalSortOrder').value = "desc";
    

// ===== データURL =====
    const sheetJsonUrl = './data/videos.json';
    const metaSheetUrl = './data/meta.json';


// ===== タグ・絞り込み状態の管理 =====
    var allVideos = [];
    var currentFilteredVideos = [];
    var nowPlayingKey = null;
    var currentPlayingVideo = null;
    var playbackHistory = [];
    var forwardPlaybackHistory = [];
    var isRestoringPlaybackHistory = false;
    const COLLAB_MEMBER_COMPACT_THRESHOLD = 5;
    let pendingListTagScrollVideoKey = null;
    let lastVideoListRender = null;
    let nowPlayingFloatingButton = null;
    let nowPlayingFloatingUpdateFrame = null;

function getDateTagLabel(value) {
  return window.DATE_UTILS.getDateTagLabel(value);
}

function getPlatformLabel(value) {
  return window.TAG_CONFIG.getPlatformLabel(value);
}

function sortCollabTagsForDisplay(values) {
  const tags = Array.isArray(values) ? values : [];
  if (window.isCollabTagOrderReady && typeof window.sortCollabTagValues === "function") {
    return window.sortCollabTagValues(tags);
  }
  return [...tags];
}

function clearDateTag(options = {}) {
  const { scrollAfterUpdate = true } = options;
  window.FilterState.setState({ date: "" });

  const modalDateFilter = document.getElementById('modalDateFilter');
  if (modalDateFilter) modalDateFilter.value = "";

  renderDateTags();
  applyFilters({ scrollAfterUpdate });
}

function getSearchInputs() {
  return [
    document.getElementById('searchInput'),
    document.getElementById('mobileSearchInput')
  ].filter(Boolean);
}

function getSearchQuery() {
  return searchInput?.value || "";
}

function syncSearchInputs(value, sourceInput = null) {
  getSearchInputs().forEach(input => {
    if (input !== sourceInput) input.value = value;
  });
}

function updateSearchClearUi() {
  const hasSearch = Boolean(getSearchQuery().trim());
  document.getElementById('clearSearchInput')?.classList.toggle('hidden', !hasSearch);
  document.getElementById('clearMobileSearchInput')?.classList.toggle('hidden', !hasSearch);
}

function clearSearchQuery(options = {}) {
  const { scrollAfterUpdate = true } = options;
  syncSearchInputs("");
  updateSearchClearUi();
  applyFilters({ scrollAfterUpdate });
}

function applySearchQuery(value, options = {}) {
  const { sourceVideoKey = null, scrollAfterUpdate = true } = options;
  syncSearchInputs(String(value || "").trim());
  pendingListTagScrollVideoKey = sourceVideoKey;
  updateSearchClearUi();
  applyFilters({ scrollAfterUpdate });
}

    function updateActiveTagChipsPosition() {
  if (!filterSection || !activeTagChips) return;

  const filterHeight = filterSection.offsetHeight || 0;
  activeTagChips.style.top = `${filterHeight}px`;
}

function clearActiveFilterChip(tagData) {
  if (tagData.state === 'exclude' || tagData.source === 'videoType') {
    window.FilterState.setTagState(tagData.group, tagData.value, 'none');
    applyFilters();
    return;
  }

  if (tagData.source === 'date') {
    clearDateTag();
    return;
  }

  if (tagData.source === 'platform') {
    window.FilterState.setTagState(tagData.group, tagData.value, 'none');
    renderPlatformTags();
    applyFilters();
    return;
  }

  window.FilterState.setTagState(tagData.group, tagData.value, 'none');
  if (tagData.group === 'category') {
    const categories = [...new Set(allVideos
      .map(video => video["カテゴリ"])
      .filter(Boolean))].sort();
    renderCategoryTags(categories);
  }
  applyFilters();
}

function createActiveFilterChip(tagData) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = tagData.state === 'exclude'
    ? 'exclusion-style-chip px-3 py-1 rounded-full text-sm whitespace-nowrap transition'
    : 'tag-button tag-xs tag-active-chip';
  chip.textContent = tagData.state === 'exclude' ? `- ${tagData.label}` : tagData.label;

  chip.setAttribute('aria-label', tagData.state === 'exclude'
    ? `${tagData.label}を除外条件から外す` : `${tagData.label}の絞り込みを解除`);
  chip.dataset.focusKey = JSON.stringify(['chip', tagData.group, tagData.value, tagData.state]);
  chip.dataset.filterChipState = tagData.state;
  if (tagData.source) chip.dataset.activeChipSource = tagData.source;

  chip.addEventListener('click', () => {
    clearActiveFilterChip(tagData);
  });
  return chip;
}

function renderActiveTagChips() {
  if (!activeTagChips || !activeTagChipsInner) return;

  const restoreFocus = window.FocusUtils.capture(activeTagChipsInner,
    () => activeTagChipsInner.querySelector('button') || videoList);
  activeTagChipsInner.innerHTML = '';
  const activeTags = window.FilterState.getActiveChips();
  const shouldShowChips = activeTags.length > 0;

  activeTagChips.classList.toggle('hidden', !shouldShowChips);
  updateActiveTagChipsPosition();
  activeTags.forEach(tagData => {
    activeTagChipsInner.appendChild(createActiveFilterChip(tagData));
  });
  restoreFocus();
}


// ===== 表示用の補助関数 =====
function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, s => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[s]));
}

function getTagButtonClass(kind, isActive = false, options = {}) {
  const classes = ["tag-button", options.size || "tag-xs", kind];

  if (options.valueClass) classes.push(options.valueClass);
  if (isActive) classes.push(`${kind}-active`);

  return classes.join(" ");
}

function getStyleTagValueClass(category) {
  const map = {
    "ソロ": "tag-style-solo",
    "コラボ": "tag-style-collab",
    "あやかき": "tag-style-ayakaki"
  };

  return map[category] || "tag-style-default";
}

function getRoleTagClass(role, isActive = false) {
  const map = {
    VOCAL: "tag-role-vocal",
    DANCE: "tag-role-dance",
    PIANO: "tag-role-piano",
    EUPHONIUM: "tag-role-euphonium",
    MOVIE: "tag-role-movie",
    CHORUS: "tag-role-chorus",
    ILLUSTRATION: "tag-role-illustration",
  };

  return getTagButtonClass("tag-role", isActive, {
    valueClass: map[role] || "tag-role-default"
  });
}

function createListTagElement(label, group, value, onClick) {
  const kindMap = {
    category: "tag-style",
    platform: "tag-platform",
    format: "tag-format",
    role: "tag-role-filter"
  };
  const kind = kindMap[group] || "tag-format";
  const tag = document.createElement('button');
  const presentation = window.FilterTagView.getPresentation(group, value, label);

  tag.type = 'button';
  tag.className = getTagButtonClass(kind);
  window.FilterTagView.applyButton(tag, presentation);
  tag.addEventListener('click', onClick);

  return tag;
}

function handleListTagClick(group, value, options = {}) {
  const { allowExclude = true, beforeApply = null } = options;
  const nextState = window.FilterState.toggleTag(group, value);

  if (!allowExclude && nextState === "exclude") {
    window.FilterState.setTagState(group, value, "none");
  }

  if (typeof beforeApply === "function") beforeApply();
  syncFilterControlsAfterListTagClick();
  applyFilters();
}

function syncFilterControlsAfterListTagClick() {
  if (Array.isArray(allVideos)) {
    renderCategoryTags([...new Set(allVideos.map(video => video["カテゴリ"]).filter(Boolean))].sort());
  }

  renderPlatformTags();
  renderDateTags();
  window.dispatchEvent(new CustomEvent("tagFilterStateChanged"));
}

function captureListTagScrollSource(event) {
  const button = event.target.closest('#videoList button[data-filter-group][data-filter-value]');
  if (!button) return;

  const sourceCard = button.closest('[data-video-key]');
  pendingListTagScrollVideoKey = sourceCard?.dataset.videoKey || null;
}

document.addEventListener('click', captureListTagScrollSource, true);

// ===== YouTubeプレイヤーの準備 =====
    let ytPlayer = null;
let ytApiReady = false;
let ytPlayerReady = false;
let pendingYouTubeVideoLoad = null;

function isYouTubePlayerReady() {
  return ytPlayerReady;
}

window.isYouTubePlayerReady = isYouTubePlayerReady;

function clearPendingYouTubeVideoLoad() {
  pendingYouTubeVideoLoad = null;
}

function executePendingYouTubeVideoLoad() {
  if (!pendingYouTubeVideoLoad || !ytPlayerReady || !ytPlayer) return;

  const pendingLoad = pendingYouTubeVideoLoad;
  let loaded = false;

  if (!pendingLoad.autoplay && typeof ytPlayer.cueVideoById === 'function') {
    ytPlayer.cueVideoById({
      videoId: pendingLoad.videoId,
      startSeconds: pendingLoad.start
    });
    loaded = true;
  } else if (typeof ytPlayer.loadVideoById === 'function') {
    ytPlayer.loadVideoById({
      videoId: pendingLoad.videoId,
      startSeconds: pendingLoad.start
    });
    loaded = true;
  } else if (typeof ytPlayer.cueVideoById === 'function') {
    ytPlayer.cueVideoById({
      videoId: pendingLoad.videoId,
      startSeconds: pendingLoad.start
    });
    loaded = true;
  }

  if (loaded && pendingYouTubeVideoLoad === pendingLoad) {
    pendingYouTubeVideoLoad = null;
  }
}

function syncYouTubeApiReadyFromGlobal() {
  if (!ytApiReady && window.YT && typeof window.YT.Player === 'function') {
    ytApiReady = true;
  }

  if (ytApiReady) tryInitYtPlayer();
}

function requestYouTubeVideoLoad(videoId, start, options = {}) {
  pendingYouTubeVideoLoad = {
    videoId,
    start,
    autoplay: options.autoplay !== false
  };

  syncYouTubeApiReadyFromGlobal();
  executePendingYouTubeVideoLoad();
}

// YouTube IFrame API の準備完了コールバック
window.onYouTubeIframeAPIReady = () => {
  ytApiReady = true;
  tryInitYtPlayer();
};

// 既存の iframe(id="playerIframe") を YT.Player 化
function tryInitYtPlayer() {
  if (!ytApiReady) return;
  if (ytPlayer) return;
  if (!youtubePlayerEl) return;

  ytPlayer = new YT.Player('youtubePlayer', {
    playerVars: {
      playsinline: 1,
      rel: 0,
      modestbranding: 1,
      origin: location.origin
    },
    events: {
      onReady: () => {
        ytPlayerReady = true;
        executePendingYouTubeVideoLoad();
        updatePlayPauseButton(getYouTubePlayerState(), 'youtube');
        requestAnimationFrame(applyStoredPlayerSizePreference);
      },
      onStateChange: (e) => {
        console.log('YouTube state:', e.data, 'repeatMode:', getRepeatMode(), 'randomMode:', isRandomModeEnabled());
        updatePlayPauseButton(e.data, 'youtube');
        notifyPlayerMediaStateChange('youtube', e.data);

        if (e.data === YT.PlayerState.PLAYING) {
          refreshFullVersionPromptForCurrentVideo();
        }

        if (e.data === YT.PlayerState.ENDED) {
          handleVideoEnded();
        }
      }
    }
  });
}

syncYouTubeApiReadyFromGlobal();


// ===== JSONデータ取得 =====
async function fetchJsonArray(url, label) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${label} request failed: HTTP ${response.status}`);
  }

  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new TypeError(`${label} response was not an array`);
  }

  return data;
}

async function loadVideoData() {
  window.LoadingStatus?.showVideoListLoading();

  try {
    const data = await fetchJsonArray(sheetJsonUrl, 'video data');
    if (!data.length) {
      throw new Error('video data was empty');
    }

    const invalidRowIndex = data.findIndex(video => !video || !video.title || !video.videoId);
    if (invalidRowIndex >= 0) {
      throw new Error(`video data row ${invalidRowIndex + 1} was missing required fields`);
    }

    window.LoadingStatus?.showVideoListPreparing(data.length);
    requestAnimationFrame(() => {
      window.LoadingStatus?.showVideoListRendering();
    });

    allVideos = window.VideoNormalizer.normalizeVideos(data);
    renderVideoAnniversaries();
    populateFilters(allVideos);
    initializeFilterControls();
    const invalidSharedUrl = window.FilterShare.restoreInitialState();
    applyFilters({ scrollAfterUpdate: false });
    if (invalidSharedUrl) window.FilterShare.showInvalidUrlNotice();
    requestAnimationFrame(() => {
      adjustFixedPlayerBottom();
      updateActiveTagChipsPosition();
    });
  } catch (error) {
    console.error('video data fetch failed', { url: sheetJsonUrl, error });
    window.LoadingStatus?.showVideoListError();
  }
}

async function loadMetaData() {
  try {
    const data = await fetchJsonArray(metaSheetUrl, 'meta data');
    const lastUpdate = data.find(row => row["項目"] === "最終更新日");
    if (lastUpdate) {
      document.getElementById("lastUpdated").textContent =
        `最終更新日：${lastUpdate["値"]}`;
    }
  } catch (error) {
    console.error('meta data fetch failed', { url: metaSheetUrl, error });
  }
}

loadVideoData();
loadMetaData();

// ===== フィルターUIの操作 =====
    const repeatModeBtn = document.getElementById('repeatModeBtn');
    const randomModeBtn = document.getElementById('randomModeBtn');
    const playPauseBtn = document.getElementById('playPauseBtn');

if (playPauseBtn) {
  updatePlayPauseButton();
  playPauseBtn.addEventListener('click', toggleCurrentPlayback);
}

if (repeatModeBtn) {
  updateRepeatModeButton();

  repeatModeBtn.addEventListener('click', () => {
    const currentIndex = REPEAT_MODE_SEQUENCE.indexOf(getRepeatMode());
    const nextMode = REPEAT_MODE_SEQUENCE[(currentIndex + 1) % REPEAT_MODE_SEQUENCE.length];
    setRepeatMode(nextMode);
    updateRepeatModeButton();
    if (getRepeatMode() === REPEAT_MODE_ALL) {
      const currentVideo = getCurrentVideo();
      if (currentVideo) startEndCountdownMonitor(currentVideo);
    } else {
      stopEndCountdownMonitor();
    }
    refreshFullVersionPromptForCurrentVideo();
    requestNowPlayingFloatingButtonUpdate();
  });
}

if (randomModeBtn) {
  updateRandomModeButton();

  randomModeBtn.addEventListener('click', () => {
    setRandomModeEnabled(!isRandomModeEnabled());
    updateRandomModeButton();
    renderPlaybackQueue();
    requestNowPlayingFloatingButtonUpdate();
  });
}

window.addEventListener('scroll', requestNowPlayingFloatingButtonUpdate, { passive: true });
window.addEventListener('resize', requestNowPlayingFloatingButtonUpdate);
window.visualViewport?.addEventListener('resize', requestNowPlayingFloatingButtonUpdate);

if (window.ResizeObserver) {
  const nowPlayingFloatingResizeObserver = new ResizeObserver(requestNowPlayingFloatingButtonUpdate);
  [fixedPlayerEl, document.getElementById('nowPlayingWrapper'), playerFrameWrapper].forEach(element => {
    if (element) nowPlayingFloatingResizeObserver.observe(element);
  });
}

const nowPlayingFloatingMutationObserver = new MutationObserver(scheduleNowPlayingFloatingButtonSettledUpdate);
[fixedPlayerEl, document.getElementById('nowPlayingWrapper'), playerFrameWrapper].forEach(element => {
  if (element) {
    nowPlayingFloatingMutationObserver.observe(element, {
      attributes: true,
      attributeFilter: ['class', 'style']
    });
  }
});


  const randomPlayButton = document.getElementById('randomPlayButton');
    randomPlayButton.addEventListener('click', () => {
  playRandomVideoFromCurrentList();
});


// ===== 固定プレイヤーの位置・サイズ調整 =====
const PLAYER_HEIGHT_KEY = 'playerHeightPx';
const PLAYER_SIZE_PREFERENCE_KEY = 'playerSizePreference';
const PLAYER_HORIZONTAL_POSITION_KEY = 'playerHorizontalPosition';
const DEFAULT_PLAYER_HORIZONTAL_POSITION = 1;
const COMPACT_PLAYER_ACTIONS_MAX_WIDTH = 300;
const {
  LAYOUT_LANDSCAPE: PLAYER_LAYOUT_LANDSCAPE,
  LAYOUT_TIKTOK: PLAYER_LAYOUT_TIKTOK,
  DEFAULT_SIZE_PREFERENCE: DEFAULT_PLAYER_H
} = window.PlayerSizePolicy;
let activePlayerLayout = PLAYER_LAYOUT_LANDSCAPE;
let playerHorizontalPosition = readStoredPlayerHorizontalPosition();
let playerSizePreference = readStoredPlayerSizePreference();
let isPlayerHandleInteractionActive = false;

function clampPlayerHorizontalPosition(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_PLAYER_HORIZONTAL_POSITION;
  return Math.min(1, Math.max(0, number));
}

function readStoredPlayerHorizontalPosition() {
  const stored = localStorage.getItem(PLAYER_HORIZONTAL_POSITION_KEY);
  if (stored === null || stored.trim() === '') return DEFAULT_PLAYER_HORIZONTAL_POSITION;
  return clampPlayerHorizontalPosition(stored);
}

function clampPlayerSizePreference(value) {
  return window.PlayerSizePolicy.clampSizePreference(value);
}

function readStoredPlayerSizePreference() {
  const storedPreference = localStorage.getItem(PLAYER_SIZE_PREFERENCE_KEY);
  if (storedPreference !== null && storedPreference.trim() !== '') {
    return clampPlayerSizePreference(storedPreference);
  }

  const legacyHeight = localStorage.getItem(PLAYER_HEIGHT_KEY);
  if (legacyHeight !== null && legacyHeight.trim() !== '') {
    return clampPlayerSizePreference(legacyHeight);
  }

  return DEFAULT_PLAYER_H;
}

function persistPlayerSizePreference() {
  localStorage.setItem(
    PLAYER_SIZE_PREFERENCE_KEY,
    playerSizePreference.toFixed(2)
  );
}

function getPlayerLayoutForVideo(video) {
  return window.PlayerSizePolicy.resolveLayout({
    isTikTok: isTikTokVideo(video),
    playerAspect: video?._playerAspect,
    isShorts: video?._isShorts
  });
}

function setPlayerLayoutForVideo(video) {
  activePlayerLayout = getPlayerLayoutForVideo(video);
  playerStage?.setAttribute('data-player-layout', activePlayerLayout);
  playerStageDock?.setAttribute('data-player-layout', activePlayerLayout);
}

function getViewportSize() {
  const viewport = window.visualViewport;
  return {
    width: Math.max(1, Math.floor(viewport?.width || window.innerWidth || document.documentElement.clientWidth)),
    height: Math.max(1, Math.floor(viewport?.height || window.innerHeight || document.documentElement.clientHeight))
  };
}

function getStyleNumber(style, property) {
  const value = Number.parseFloat(style?.[property]);
  return Number.isFinite(value) ? value : 0;
}

function getAvailablePlayerSize() {
  const viewport = getViewportSize();
  const innerStyle = fixedPlayerInner ? getComputedStyle(fixedPlayerInner) : null;
  const horizontalPadding = getStyleNumber(innerStyle, 'paddingLeft') + getStyleNumber(innerStyle, 'paddingRight');
  const verticalPadding = getStyleNumber(innerStyle, 'paddingTop') + getStyleNumber(innerStyle, 'paddingBottom');
  const innerWidth = fixedPlayerInner?.clientWidth || Math.min(viewport.width, 896);
  const dockStyle = playerStageDock ? getComputedStyle(playerStageDock) : null;
  const actionsSpace = getStyleNumber(dockStyle, 'paddingTop') || 40;
  const nowPlayingHeight = document.getElementById('nowPlayingWrapper')?.offsetHeight || 0;
  const viewportSideMargin = Math.min(24, Math.max(0, viewport.width - 1));
  const availableWidth = Math.max(
    1,
    Math.floor(Math.min(viewport.width - viewportSideMargin, innerWidth - horizontalPadding))
  );
  const availableHeight = Math.max(
    1,
    Math.floor(viewport.height - nowPlayingHeight - 8 - verticalPadding - actionsSpace - 12)
  );

  return { width: availableWidth, height: availableHeight };
}

function getPlayerHorizontalOffsetBounds(stageWidth) {
  const viewport = window.visualViewport;
  const viewportWidth = Math.max(
    1,
    viewport?.width || window.innerWidth || document.documentElement.clientWidth
  );
  const viewportLeft = Number.isFinite(viewport?.offsetLeft) ? viewport.offsetLeft : 0;
  const viewportRight = viewportLeft + viewportWidth;
  const dockRect = playerStageDock?.getBoundingClientRect();
  const dockCenter = dockRect
    ? dockRect.left + (dockRect.width / 2)
    : viewportLeft + (viewportWidth / 2);
  const width = Math.max(1, Number(stageWidth) || playerStage?.getBoundingClientRect().width || 1);
  const sideMargin = Math.min(12, Math.max(0, (viewportWidth - width) / 2));
  let min = viewportLeft + sideMargin - (dockCenter - (width / 2));
  let max = viewportRight - sideMargin - (dockCenter + (width / 2));

  if (min > max) {
    const center = (min + max) / 2;
    min = center;
    max = center;
  }

  return { min, max };
}

function applyPlayerHorizontalPosition(options = {}) {
  const { persist = false, stageWidth } = options;
  const bounds = getPlayerHorizontalOffsetBounds(stageWidth);
  const offset = bounds.min + ((bounds.max - bounds.min) * playerHorizontalPosition);
  const offsetPx = `${Math.round(offset)}px`;

  playerStageDock?.style.setProperty('--player-stage-offset-x', offsetPx);

  if (persist) {
    localStorage.setItem(
      PLAYER_HORIZONTAL_POSITION_KEY,
      playerHorizontalPosition.toFixed(4)
    );
  }

  return offset;
}

function setPlayerHorizontalOffset(offset, options = {}) {
  const bounds = getPlayerHorizontalOffsetBounds(options.stageWidth);
  const clampedOffset = Math.min(bounds.max, Math.max(bounds.min, Number(offset) || 0));
  const distance = bounds.max - bounds.min;

  playerHorizontalPosition = distance > 0
    ? clampPlayerHorizontalPosition((clampedOffset - bounds.min) / distance)
    : DEFAULT_PLAYER_HORIZONTAL_POSITION;

  return applyPlayerHorizontalPosition(options);
}

function calculatePlayerSize(preferredSize, layout = activePlayerLayout) {
  return window.PlayerSizePolicy.calculateSize(
    preferredSize,
    layout,
    getAvailablePlayerSize()
  );
}

function getYouTubeIframeElement() {
  return document.querySelector('#youtubePlayer iframe') || document.getElementById('youtubePlayer');
}

function getYouTubePlayerElement() {
  return document.getElementById('youtubePlayer');
}

function applyPlayerDimensions(size, { alignLeft = false } = {}) {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const widthPx = `${width}px`;
  const heightPx = `${height}px`;

  playerStageDock?.style.setProperty('--player-stage-width', widthPx);

  if (playerStage) {
    playerStage.style.width = widthPx;
    playerStage.setAttribute('data-player-layout', activePlayerLayout);
  }

  if (playerFrameWrapper) {
    playerFrameWrapper.style.width = widthPx;
    playerFrameWrapper.style.height = heightPx;
  }

  [getYouTubeIframeElement(), tiktokPlayerEl, playerIframe].forEach(element => {
    if (!element) return;
    element.classList.remove('aspect-video');
    element.style.width = '100%';
    element.style.height = '100%';
  });

  const tiktokIframe = tiktokPlayerEl?.querySelector('iframe');
  if (tiktokIframe) {
    tiktokIframe.style.width = '100%';
    tiktokIframe.style.height = '100%';
  }

  if (alignLeft) {
    const { min } = getPlayerHorizontalOffsetBounds(width);
    playerStageDock?.style.setProperty('--player-stage-offset-x', `${Math.round(min)}px`);
  } else {
    applyPlayerHorizontalPosition({ stageWidth: width });
  }

  if (
    activePlayerLayout !== PLAYER_LAYOUT_TIKTOK &&
    ytPlayer &&
    typeof ytPlayer.setSize === 'function'
  ) {
    try {
      ytPlayer.setSize(width, height);
    } catch (error) {
      console.warn('YouTube player size update failed:', error);
    }
  }
}

function getPlaybackQueueControlsSpace() {
  return document.body.classList.contains('is-playback-queue-overlay')
    ? Number.parseFloat(getComputedStyle(document.body).getPropertyValue('--playback-queue-controls-space')) || 0
    : 0;
}

function updateFixedPlayerOffsets() {
  const nowPlayingWrapperEl = document.getElementById('nowPlayingWrapper');
  if (!fixedPlayerEl || !nowPlayingWrapperEl) return;

  if (getComputedStyle(fixedPlayerEl).display === 'none') {
    document.body.style.paddingBottom = '0px';
    return;
  }

  const nowPlayingHeight = nowPlayingWrapperEl.offsetHeight || 0;
  document.body.style.setProperty('--playback-queue-bottom', `${nowPlayingHeight + 8}px`);
  if (fixedPlayerEl.classList.contains('is-collapsed')) {
    fixedPlayerEl.style.bottom = `${nowPlayingHeight + 8}px`;
    document.body.classList.toggle('is-playback-queue-overlay',
      document.body.classList.contains('is-playback-queue-open') && getViewportSize().width < 640);
    document.body.style.paddingBottom = `${nowPlayingHeight + 12}px`;
    return;
  }

  const controlsSpace = getPlaybackQueueControlsSpace();
  fixedPlayerEl.style.bottom = `${nowPlayingHeight + 8 + controlsSpace}px`;
  const total = (fixedPlayerEl.offsetHeight || 0) + nowPlayingHeight + 12 + controlsSpace;
  document.body.style.paddingBottom = `${total}px`;
}

function setPlayerSizePreference(value, options = {}) {
  const { persist = true } = options;
  playerSizePreference = clampPlayerSizePreference(value);
  const size = calculatePlayerSize(playerSizePreference);
  const panel = document.getElementById('playbackQueuePanel');
  let alongside = null;
  if (panel && !panel.hidden &&
    !fixedPlayerEl.classList.contains('is-collapsed') && !isPlayerHandleInteractionActive) {
    const narrow = getViewportSize().width < 640;
    const panelLeft = panel.getBoundingClientRect().left;
    const stageBounds = getPlayerHorizontalOffsetBounds(size.width);
    const viewportLeft = window.visualViewport?.offsetLeft || 0;
    const stageLeft = viewportLeft + 12 + (stageBounds.max - stageBounds.min) * playerHorizontalPosition;
    const overlaps = panelLeft > 0 && stageLeft + size.width > panelLeft - 12;
    if (!narrow && overlaps) {
      alongside = window.PlayerSizePolicy.fitAlongside(size, Math.floor(panelLeft - viewportLeft - 24));
    }
    document.body.classList.toggle('is-playback-queue-overlay', narrow || (overlaps && !alongside));
  }
  const controlsSpace = getPlaybackQueueControlsSpace();
  let overlaySize = size;
  if (controlsSpace) {
    const available = getAvailablePlayerSize();
    overlaySize = window.PlayerSizePolicy.calculateSize(playerSizePreference, activePlayerLayout, {
      ...available, height: Math.max(1, available.height - controlsSpace)
    });
  }
  applyPlayerDimensions(alongside || overlaySize, { alignLeft: Boolean(alongside) });

  if (persist) {
    persistPlayerSizePreference();
  }

  updateFixedPlayerOffsets();
  return size;
}

function applyStoredPlayerSizePreference() {
  playerSizePreference = readStoredPlayerSizePreference();
  setPlayerSizePreference(playerSizePreference, { persist: false });
}

function syncPlayerDimensionsBeforeVideoLoad() {
  applyStoredPlayerSizePreference();
  requestAnimationFrame(() => {
    applyStoredPlayerSizePreference();
    requestAnimationFrame(applyStoredPlayerSizePreference);
  });
}

function getMaxPlayerHeight() {
  return calculatePlayerSize(Number.MAX_SAFE_INTEGER).height;
}

function adjustFixedPlayerBottom() {
  if (!fixedPlayerEl || getComputedStyle(fixedPlayerEl).display === 'none') {
    updateFixedPlayerOffsets();
    return;
  }

  if (!fixedPlayerEl.classList.contains('is-collapsed')) {
    if (isPlayerHandleInteractionActive) {
      updateFixedPlayerOffsets();
      return;
    }
    applyStoredPlayerSizePreference();
  } else {
    updateFixedPlayerOffsets();
  }
}

function getActivePlayerElement() {
  const ytEl = getYouTubePlayerElement();

  if (ytEl && !ytEl.classList.contains('hidden')) {
    return ytEl;
  }

  if (tiktokPlayerEl && !tiktokPlayerEl.classList.contains('hidden')) {
    return tiktokPlayerEl;
  }

  return playerIframe;
}

function hideYouTubePlayer() {
  const el = getYouTubePlayerElement();
  if (el) el.classList.add('hidden');
}

function showYouTubePlayer() {
  const el = getYouTubePlayerElement();
  if (el) el.classList.remove('hidden');
}

function getTikTokId(videoId) {
  const match = String(videoId).match(/video\/(\d+)/);
  return match ? match[1] : String(videoId).trim();
}

function getTikTokPlayerIframe() {
  return tiktokPlayerEl?.querySelector('.tiktok-player-iframe') || null;
}

function resetTikTokPlaybackControl() {
  tiktokPlaybackCommandTimers.forEach(clearTimeout);
  tiktokPlaybackCommandTimers = [];
  pendingTikTokPlaybackCommand = null;
  isTikTokPlayerReady = false;
  isTikTokPlayerFrameLoaded = false;
  isTikTokPlaybackControlActivated = false;
  shouldUnmuteTikTokOnFirstPlay = false;
  isTikTokPlaybackRequested = false;
}

function postTikTokPlayerMessage(type) {
  const iframe = getTikTokPlayerIframe();
  if (!iframe?.contentWindow) return false;

  iframe.contentWindow.postMessage({
    type,
    'x-tiktok-player': true
  }, '*');
  return true;
}

function clearPendingTikTokPlaybackCommand() {
  tiktokPlaybackCommandTimers.forEach(clearTimeout);
  tiktokPlaybackCommandTimers = [];
  pendingTikTokPlaybackCommand = null;
}

function sendTikTokPlayerMessage(type) {
  if (
    (!isTikTokPlayerReady && !isTikTokPlayerFrameLoaded) ||
    !postTikTokPlayerMessage(type)
  ) {
    return false;
  }

  clearPendingTikTokPlaybackCommand();
  pendingTikTokPlaybackCommand = type;
  tiktokPlaybackCommandTimers = TIKTOK_COMMAND_RETRY_DELAYS.map(delay => (
    setTimeout(() => {
      if (pendingTikTokPlaybackCommand !== type) return;
      postTikTokPlayerMessage(type);
    }, delay)
  ));
  const lastRetryDelay = TIKTOK_COMMAND_RETRY_DELAYS[
    TIKTOK_COMMAND_RETRY_DELAYS.length - 1
  ] || 0;
  tiktokPlaybackCommandTimers.push(setTimeout(() => {
    if (pendingTikTokPlaybackCommand === type) {
      clearPendingTikTokPlaybackCommand();
    }
  }, lastRetryDelay + 250));
  return true;
}

function parseTikTokPlayerMessage(data) {
  if (typeof data !== 'string') return data;

  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function handleTikTokPlayerMessage(event) {
  const iframe = getTikTokPlayerIframe();
  if (!iframe?.contentWindow) return;

  const message = parseTikTokPlayerMessage(event.data);
  if (!message || message['x-tiktok-player'] !== true) return;

  if (message.type === 'onPlayerReady') {
    isTikTokPlayerReady = true;
    updatePlayPauseButton(null, 'tiktok');
    if (pendingTikTokPlaybackCommand) {
      postTikTokPlayerMessage(pendingTikTokPlaybackCommand);
    }
    return;
  }

  if (message.type === 'onStateChange') {
    isTikTokPlayerReady = true;
    const playerState = Number(message.value);
    if (playerState === TIKTOK_PLAYER_STATES.playing && shouldUnmuteTikTokOnFirstPlay) {
      shouldUnmuteTikTokOnFirstPlay = false;
      postTikTokPlayerMessage('unMute');
    }
    const isStartingPlayback = (
      playerState === TIKTOK_PLAYER_STATES.playing ||
      playerState === TIKTOK_PLAYER_STATES.buffering
    );

    if (isStartingPlayback && !isTikTokPlaybackControlActivated) {
      isTikTokPlaybackControlActivated = true;
      isTikTokPlaybackRequested = true;
    }

    const commandWasAccepted = (
      pendingTikTokPlaybackCommand === 'play' && (
        playerState === TIKTOK_PLAYER_STATES.playing ||
        playerState === TIKTOK_PLAYER_STATES.buffering
      )
    ) || (
      pendingTikTokPlaybackCommand === 'pause' &&
      playerState === TIKTOK_PLAYER_STATES.paused
    );

    if (commandWasAccepted) clearPendingTikTokPlaybackCommand();
    updatePlayPauseButton(playerState, 'tiktok');
    notifyPlayerMediaStateChange('tiktok', playerState);
    if (playerState === TIKTOK_PLAYER_STATES.ended && isTikTokPlaybackControlActivated) {
      handleVideoEnded();
    }
  }
}

function loadTikTokEmbed(tiktokId, autoplay) {
  if (!tiktokPlayerEl || !tiktokId) return;

  resetTikTokPlaybackControl();
  shouldUnmuteTikTokOnFirstPlay = autoplay;

  const iframe = document.createElement('iframe');
  iframe.className = 'tiktok-player-iframe';
  iframe.src = `https://www.tiktok.com/player/v1/${encodeURIComponent(tiktokId)}?controls=1&autoplay=${autoplay ? 1 : 0}`;
  iframe.title = 'TikTok動画プレイヤー';
  iframe.loading = 'eager';
  iframe.allow = 'autoplay; encrypted-media; fullscreen';
  iframe.setAttribute('allowfullscreen', '');
  iframe.addEventListener('load', () => {
    if (iframe !== getTikTokPlayerIframe()) return;
    isTikTokPlayerFrameLoaded = true;
    updatePlayPauseButton(null, 'tiktok');
  }, { once: true });
  tiktokPlayerEl.replaceChildren(iframe);
}

window.addEventListener('message', handleTikTokPlayerMessage);

window.addEventListener('resize', () => {
  requestAnimationFrame(adjustFixedPlayerBottom);
  requestAnimationFrame(updateActiveTagChipsPosition);
  requestAnimationFrame(updatePlaybackQueueRowOverflow);
});

window.addEventListener('orientationchange', () => {
  setTimeout(adjustFixedPlayerBottom, 50);
  setTimeout(updateActiveTagChipsPosition, 50);
});

window.visualViewport?.addEventListener('resize', adjustFixedPlayerBottom);
window.visualViewport?.addEventListener('resize', updateActiveTagChipsPosition);

(function observePlayerWindowActionsLayout() {
  const actions = document.querySelector('.player-window-actions');
  if (!actions || !playerStageDock) return;

  let updateFrame = null;
  let lastActionsSpace = null;

  const updateLayout = () => {
    updateFrame = null;
    const width = actions.getBoundingClientRect().width;
    actions.classList.toggle('is-compact-layout', width <= COMPACT_PLAYER_ACTIONS_MAX_WIDTH);

    const actionsHeight = Math.ceil(actions.getBoundingClientRect().height);
    const actionsSpace = Math.max(40, actionsHeight + 12);
    if (actionsSpace === lastActionsSpace) return;

    lastActionsSpace = actionsSpace;
    playerStageDock.style.setProperty('--player-window-actions-space', `${actionsSpace}px`);
    requestAnimationFrame(adjustFixedPlayerBottom);
  };

  const scheduleUpdate = () => {
    if (updateFrame !== null) cancelAnimationFrame(updateFrame);
    updateFrame = requestAnimationFrame(updateLayout);
  };

  if (window.ResizeObserver) {
    new ResizeObserver(scheduleUpdate).observe(actions);
  }

  window.addEventListener('resize', scheduleUpdate);
  window.visualViewport?.addEventListener('resize', scheduleUpdate);
  scheduleUpdate();
})();

(function enablePlayerResize() {
  if (!resizeHandle) return;

  const MOUSE_AXIS_ACTIVATION_THRESHOLD = 7;
  const TOUCH_AXIS_ACTIVATION_THRESHOLD = 8;
  const KEYBOARD_MOVE_STEP = 24;
  const KEYBOARD_RESIZE_STEP = 20;
  let dragging = false;
  let horizontalDragActive = false;
  let verticalDragActive = false;
  let axisActivationThreshold = MOUSE_AXIS_ACTIVATION_THRESHOLD;
  let startX = 0;
  let startY = 0;
  let horizontalAnchorX = 0;
  let horizontalAnchorOffset = 0;
  let verticalAnchorY = 0;
  let verticalAnchorPreference = 0;
  let latestDragPoint = null;
  let dragUpdateFrame = null;
  let pointerDisabledElement = null;
  let previousPointerEvents = '';
  let prevUserSelect = '';
  let prevCursor = '';
  let prevOverflow = '';
  const preventScroll = (event) => event.preventDefault();

  const lockScroll = () => {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('touchmove', preventScroll, { passive: false });
  };

  const disableIframePointer = () => {
    const active = getActivePlayerElement();
    if (!active) return;

    pointerDisabledElement = active;
    previousPointerEvents = active.style.pointerEvents;
    active.style.pointerEvents = 'none';
  };

  const enableIframePointer = () => {
    if (!pointerDisabledElement) return;

    pointerDisabledElement.style.pointerEvents = previousPointerEvents;
    pointerDisabledElement = null;
    previousPointerEvents = '';
  };

  const unlockScroll = () => {
    document.body.style.overflow = prevOverflow;
    document.removeEventListener('touchmove', preventScroll, { passive: false });
  };

  const updateDragAxisPresentation = () => {
    const dragAxis = horizontalDragActive && verticalDragActive
      ? 'both'
      : horizontalDragActive
        ? 'horizontal'
        : verticalDragActive
          ? 'vertical'
          : '';

    if (dragAxis) {
      resizeHandle.dataset.dragAxis = dragAxis;
    } else {
      resizeHandle.removeAttribute('data-drag-axis');
    }

    document.body.style.cursor = dragAxis === 'horizontal'
      ? 'ew-resize'
      : dragAxis === 'vertical'
        ? 'ns-resize'
        : dragAxis === 'both'
          ? 'move'
          : 'grabbing';
  };

  const start = (x, y, threshold = MOUSE_AXIS_ACTIVATION_THRESHOLD) => {
    dragging = true;
    isPlayerHandleInteractionActive = true;
    horizontalDragActive = false;
    verticalDragActive = false;
    axisActivationThreshold = threshold;
    startX = x;
    startY = y;
    verticalAnchorPreference = playerSizePreference;
    latestDragPoint = null;
    if (dragUpdateFrame !== null) {
      cancelAnimationFrame(dragUpdateFrame);
      dragUpdateFrame = null;
    }
    prevUserSelect = document.body.style.userSelect;
    prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';
    resizeHandle.classList.add('is-dragging');
    resizeHandle.removeAttribute('data-drag-axis');
    disableIframePointer();
    lockScroll();
    fixedPlayerEl?.dispatchEvent(new CustomEvent('player-handle-interaction-start'));
  };

  const applyMove = (x, y) => {
    if (!dragging) return;
    const dx = x - startX;
    const dy = y - startY;

    const wasHorizontalDragActive = horizontalDragActive;
    const wasVerticalDragActive = verticalDragActive;

    if (!horizontalDragActive && Math.abs(dx) >= axisActivationThreshold) {
      horizontalDragActive = true;
      horizontalAnchorX = startX + (Math.sign(dx) * axisActivationThreshold);
      horizontalAnchorOffset = applyPlayerHorizontalPosition();
    }
    if (!verticalDragActive && Math.abs(dy) >= axisActivationThreshold) {
      verticalDragActive = true;
      verticalAnchorY = startY + (Math.sign(dy) * axisActivationThreshold);
      verticalAnchorPreference = playerSizePreference;
    }

    if (!horizontalDragActive && !verticalDragActive) return;

    if (
      wasHorizontalDragActive !== horizontalDragActive ||
      wasVerticalDragActive !== verticalDragActive
    ) {
      updateDragAxisPresentation();
    }

    const size = verticalDragActive
      ? setPlayerSizePreference(
        verticalAnchorPreference - (y - verticalAnchorY),
        { persist: false }
      )
      : null;

    if (horizontalDragActive) {
      setPlayerHorizontalOffset(horizontalAnchorOffset + (x - horizontalAnchorX), {
        stageWidth: size?.width
      });
    }
  };

  const flushPendingMove = () => {
    if (dragUpdateFrame !== null) {
      cancelAnimationFrame(dragUpdateFrame);
      dragUpdateFrame = null;
    }

    const point = latestDragPoint;
    latestDragPoint = null;
    if (point) applyMove(point.x, point.y);
  };

  const scheduleMove = (x, y) => {
    if (!dragging) return;
    latestDragPoint = { x, y };
    if (dragUpdateFrame !== null) return;

    dragUpdateFrame = requestAnimationFrame(() => {
      dragUpdateFrame = null;
      const point = latestDragPoint;
      latestDragPoint = null;
      if (point) applyMove(point.x, point.y);
    });
  };

  const end = () => {
    if (!dragging) return;
    flushPendingMove();
    if (horizontalDragActive) {
      applyPlayerHorizontalPosition({ persist: true });
    }
    if (verticalDragActive) {
      persistPlayerSizePreference();
    }
    dragging = false;
    isPlayerHandleInteractionActive = false;
    horizontalDragActive = false;
    verticalDragActive = false;
    document.body.style.userSelect = prevUserSelect;
    document.body.style.cursor = prevCursor;
    resizeHandle.classList.remove('is-dragging');
    resizeHandle.removeAttribute('data-drag-axis');
    enableIframePointer();
    unlockScroll();
    fixedPlayerEl?.dispatchEvent(new CustomEvent('player-handle-interaction-end'));
    if (!document.getElementById('playbackQueuePanel')?.hidden) adjustFixedPlayerBottom();
  };

  window.addEventListener('blur', end);
  document.addEventListener('mouseleave', end);
  document.addEventListener('mouseup', end);
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) end();
  });

  resizeHandle.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    start(event.clientX, event.clientY);
  });

  window.addEventListener('mousemove', (event) => scheduleMove(event.clientX, event.clientY));
  window.addEventListener('mouseup', end);

  resizeHandle.addEventListener('touchstart', (event) => {
    event.preventDefault();
    event.stopPropagation();
    start(
      event.touches[0].clientX,
      event.touches[0].clientY,
      TOUCH_AXIS_ACTIVATION_THRESHOLD
    );
  }, { passive: false });

  window.addEventListener('touchmove', (event) => {
    if (!dragging || !event.touches[0]) return;
    event.preventDefault();
    scheduleMove(event.touches[0].clientX, event.touches[0].clientY);
  }, { passive: false });

  window.addEventListener('touchend', end);
  window.addEventListener('touchcancel', end);

  resizeHandle.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const currentOffset = applyPlayerHorizontalPosition();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      setPlayerHorizontalOffset(currentOffset + (KEYBOARD_MOVE_STEP * direction), { persist: true });
      return;
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const direction = event.key === 'ArrowUp' ? 1 : -1;
      setPlayerSizePreference(
        playerSizePreference + (KEYBOARD_RESIZE_STEP * direction)
      );
    }
  });
})();


// ===== 絞り込み項目の作成 =====
let filterControlsInitialized = false;
let lastAppliedSearchQuery = null;

function collectFilterOptions(videos) {
  const { roleOrder } = window.TAG_CONFIG;
  const values = {
    category: new Set(),
    date: new Set(),
    type: new Set(),
    role: new Set()
  };

  videos.forEach(video => {
    values.category.add(video["カテゴリ"]);
    video._types.forEach(type => values.type.add(type));
    video._roles.forEach(role => values.role.add(role));

    const rawDate = video["公開月"];
    if (typeof rawDate === "string" && /^\d{4}[-\/]\d{2}/.test(rawDate)) {
      values.date.add(rawDate.slice(0, 7).replace('-', '/'));
    }
  });

  return {
    categories: [...values.category].sort(),
    dates: [...values.date].sort(),
    types: [...values.type].sort(),
    roles: [...values.role].sort((a, b) => roleOrder.indexOf(a) - roleOrder.indexOf(b))
  };
}

function replaceFilterSelectOptions(select, values) {
  if (!select) return;

  const selectedValue = select.value;
  select.querySelectorAll('option[data-generated-filter-option]').forEach(option => {
    option.remove();
  });

  values.forEach(value => {
    if (!value) return;

    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    option.dataset.generatedFilterOption = "true";
    select.appendChild(option);
  });

  if (values.includes(selectedValue)) select.value = selectedValue;
}

function populateFilters(videos) {
  const options = collectFilterOptions(videos);

  renderPlatformTags();
  renderCategoryTags(options.categories);
  renderDateTags();

  replaceFilterSelectOptions(document.getElementById('modalCategoryFilter'), options.categories);
  replaceFilterSelectOptions(document.getElementById('modalDateFilter'), options.dates);
  replaceFilterSelectOptions(document.getElementById('modalTypeFilter'), options.types);
  replaceFilterSelectOptions(document.getElementById('modalRoleFilter'), options.roles);
}

function resetModalFilterInputs() {
  const defaultValues = {
    modalCategoryFilter: "",
    modalDateFilter: "",
    modalTypeFilter: "",
    modalRoleFilter: "",
    mobileSearchInput: "",
    modalSortOrder: "desc"
  };

  Object.entries(defaultValues).forEach(([id, value]) => {
    const control = document.getElementById(id);
    if (control) control.value = value;
  });
}

function resetAllFilters() {
  window.FilterState.resetState();
  renderCategoryTags([...new Set(allVideos.map(video => video["カテゴリ"]).filter(Boolean))].sort());
  renderDateTags();
  renderPlatformTags();
  resetModalFilterInputs();
  applyFilters();
  window.dispatchEvent(new CustomEvent("tagFilterStateChanged"));
}

function initializeFilterControls() {
  if (filterControlsInitialized) return;
  filterControlsInitialized = true;

  document.getElementById('mobileRandomPlayButton')?.addEventListener('click', () => {
    playRandomVideoFromCurrentList();
  });

  getSearchInputs().forEach(input => {
    const handleSearchChange = event => {
      const sourceInput = event.currentTarget;
      syncSearchInputs(sourceInput.value, sourceInput);
      if (sourceInput.value === lastAppliedSearchQuery) return;
      applyFilters();
    };
    input.addEventListener('change', handleSearchChange);
    input.addEventListener('input', handleSearchChange);
  });

  sortOrder?.addEventListener('change', applyFilters);
  sortOrder?.addEventListener('input', applyFilters);

  document.getElementById('clearSearchInput')?.addEventListener('click', () => {
    clearSearchQuery();
    searchInput?.focus();
  });

  document.getElementById('clearMobileSearchInput')?.addEventListener('click', () => {
    clearSearchQuery();
    document.getElementById('mobileSearchInput')?.focus();
  });

  resetButton?.addEventListener('click', resetAllFilters);
}

// ===== タグボタンの描画 =====
function isDesktopFilterContainer(container) {
  return container?.id?.startsWith("desktop");
}

function isMobileFilterContainer(container) {
  return container?.id?.startsWith("modal");
}

function getFilterTagContainers(containerIds) {
  return containerIds
    .map(id => document.getElementById(id))
    .filter(Boolean);
}

function applyFilterTagButtonClick(container, group, value, options = {}) {
  const { isActive = false, renderUpdatedTags } = options;
  const isDesktop = isDesktopFilterContainer(container);
  const isMobile = isMobileFilterContainer(container);

  if (!isDesktop && !isMobile) {
    window.FilterState.setTagState(group, value, isActive ? "none" : "include");
    if (typeof renderUpdatedTags === "function") renderUpdatedTags();
    applyFilters();
    return;
  }

  window.FilterState.toggleTag(group, value);
  if (typeof renderUpdatedTags === "function") renderUpdatedTags();
  applyFilters({ scrollAfterUpdate: false });

  const eventOptions = isMobile
    ? { detail: { source: "mobile-filter-modal" } }
    : undefined;
  window.dispatchEvent(new CustomEvent("tagFilterStateChanged", eventOptions));
}

function renderFilterTagButtons(options) {
  const {
    containerIds,
    items,
    group,
    tagKind,
    renderUpdatedTags,
    beforeClick
  } = options;

  getFilterTagContainers(containerIds).forEach(container => {
    const restoreFocus = window.FocusUtils.capture(container);
    container.innerHTML = '';

    items.forEach(item => {
      const button = document.createElement('button');
      const presentation = window.FilterTagView.getPresentation(
        group,
        item.value,
        item.label
      );

      button.className = getTagButtonClass(tagKind, false, { size: "tag-sm" });
      window.FilterTagView.applyButton(button, presentation);
      button.onclick = () => {
        if (typeof beforeClick === "function") beforeClick();
        applyFilterTagButtonClick(container, group, item.value, {
          isActive: presentation.state === "include",
          renderUpdatedTags
        });
      };

      container.appendChild(button);
    });
    restoreFocus();
  });
}

function renderPlatformTags() {
  renderFilterTagButtons({
    containerIds: ['modalPlatformTags', 'desktopPlatformTags'],
    items: window.TAG_CONFIG.platformValues.map(value => ({
      value,
      label: getPlatformLabel(value)
    })),
    group: 'platform',
    tagKind: 'tag-platform',
    renderUpdatedTags: renderPlatformTags
  });
}

function renderCategoryTags(categories = []) {
  renderFilterTagButtons({
    containerIds: ['modalCategoryTags', 'desktopCategoryTags'],
    items: categories.map(value => ({ value, label: value })),
    group: 'category',
    tagKind: 'tag-style',
    renderUpdatedTags: () => renderCategoryTags(categories),
    beforeClick: () => {
        const modalCategoryFilter = document.getElementById('modalCategoryFilter');
        if (modalCategoryFilter) modalCategoryFilter.value = "";
    }
  });
}

function renderDateTags() {
  renderFilterTagButtons({
    containerIds: ['modalDateTags', 'desktopDateTags'],
    items: [
      { label: "最近", value: "recent" },
      { label: "1年以内", value: "year" },
      { label: "1年以上前", value: "old" }
    ],
    group: 'date',
    tagKind: 'tag-time',
    renderUpdatedTags: renderDateTags,
    beforeClick: () => {
        const modalDate = document.getElementById('modalDateFilter');
        if (modalDate) modalDate.value = "";
    }
  });
}


// ===== 検索・絞り込み処理 =====
function findVideoListItemByKey(videoKey) {
  if (!videoKey) return null;

  return [...videoList.querySelectorAll('[data-video-key]')]
    .find(item => item.dataset.videoKey === videoKey) || null;
}

function getFilterScrollTarget(sourceVideoKey) {
  if (sourceVideoKey) {
    return {
      element: findVideoListItemByKey(sourceVideoKey),
      fallbackToListTop: true
    };
  }

  const playingElement = getNowPlayingCardElement();
  if (playingElement) return { element: playingElement, isPlayingCard: true };

  const filteredOutNotice = document.getElementById('nowPlayingFilteredOutNotice');
  if (filteredOutNotice) return { element: filteredOutNotice };

  return { fallbackToListTop: true };
}

function scrollToSettledFilterTarget(options = {}) {
  const { sourceVideoKey = null, behavior = "smooth" } = options;
  const target = getFilterScrollTarget(sourceVideoKey);

  if (target.element) {
    const scrollTargetIntoView = target.isPlayingCard
      ? window.ScrollUtils.scrollPlayingCardIntoComfortView
      : window.ScrollUtils.scrollElementIntoComfortView;
    scrollTargetIntoView(target.element, { behavior });
    scheduleNowPlayingFloatingButtonSettledUpdate();
    return;
  }

  window.ScrollUtils.scrollToResultCountOrListTop({ behavior });
  scheduleNowPlayingFloatingButtonSettledUpdate();
}

function requestSettledFilterScroll(options = {}) {
  const { sourceVideoKey = null, behavior = "smooth" } = options;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      scrollToSettledFilterTarget({ sourceVideoKey, behavior });
    });
  });
}

window.requestSettledFilterScroll = requestSettledFilterScroll;

      function applyFilters(options = {}) {
        const { scrollAfterUpdate = true } = options;
        const listTagScrollVideoKey = pendingListTagScrollVideoKey;
        pendingListTagScrollVideoKey = null;
        const searchQuery = searchInput.value;
        const parsedSearchQuery = window.SearchUtils.parseSearchQuery(searchQuery);
        updateSearchClearUi();
        const filterState = window.FilterState.getState();
        const filtered = window.VideoQuery.filterAndSortVideos(allVideos, {
          filterState,
          parsedSearchQuery,
          now: new Date(),
          order: sortOrder.value || "desc"
        });
        const visibleVideos = getVisibleFilteredVideos(filtered);

        currentFilteredVideos = visibleVideos;
        updateVideoAnniversaryTargets(visibleVideos, searchQuery);
        updatePlaybackQueueRefreshButton();
        renderVideoList(visibleVideos, { reuseUnchanged: true });
        renderActiveTagChips();
        updateActiveTagChipsPosition();
        updateNowPlayingFilteredOutNotice();
        requestNowPlayingFloatingButtonUpdate();
        if (scrollAfterUpdate) {
          requestSettledFilterScroll({ sourceVideoKey: listTagScrollVideoKey });
        }
        lastAppliedSearchQuery = searchQuery;
      }


// ===== 動画一覧の描画 =====
const videoAnniversaryYears = new Map();
const visibleVideoAnniversaryTargets = new Map();
const anniversaryPlaybackDialog = document.getElementById('anniversaryPlaybackDialog');
let videoAnniversaryEntries = [];
let pendingAnniversaryPlayback = null;

function getVideoAnniversaryDate() {
  const previewHost = 'shigarikosong-github-io.pages.dev';
  const { hostname, search } = window.location;
  if (hostname === previewHost || hostname.endsWith(`.${previewHost}`)) {
    const date = new URLSearchParams(search).get('anniversaryDate');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const previewDate = new Date(`${date}T00:00:00Z`);
      if (Number.isFinite(previewDate.getTime()) && previewDate.toISOString().startsWith(date)) return previewDate;
    }
  }
  return new Date(Date.now());
}

function renderVideoAnniversaries() {
  const section = document.getElementById('videoAnniversaries');
  videoAnniversaryEntries = window.VideoAnniversaries.collect(allVideos, getVideoAnniversaryDate());
  const groups = new Map();
  section.replaceChildren();

  for (const entry of videoAnniversaryEntries) {
    const { years } = entry;
    if (!groups.has(years)) groups.set(years, []);
    groups.get(years).push(entry);
  }

  for (const [years, posts] of groups) {
    const group = document.createElement('section');
    group.className = 'video-anniversary-group';
    const heading = document.createElement('h2');
    heading.id = `video-anniversary-${years}`;
    heading.textContent = `公開から${years}年！`;
    group.setAttribute('aria-labelledby', heading.id);
    const list = document.createElement('ul');
    list.className = 'video-anniversary-grid';
    for (const entry of posts) {
      const item = document.createElement('li');
      item.appendChild(createVideoAnniversaryButton(entry));
      list.appendChild(item);
    }
    group.append(heading, list);
    section.appendChild(group);
  }
}

function updateVideoAnniversaryTargets(visibleVideos, searchQuery) {
  videoAnniversaryYears.clear();
  visibleVideoAnniversaryTargets.clear();
  document.getElementById('videoAnniversaries').hidden = !videoAnniversaryEntries.length || Boolean(searchQuery.trim());
  if (!videoAnniversaryEntries.length) return;

  const visible = new Set(visibleVideos);
  for (const entry of videoAnniversaryEntries) {
    const video = entry.isSongStream ? entry.videos.find(candidate => visible.has(candidate))
      : (visible.has(entry.video) ? entry.video : null);
    if (!video) continue;
    visibleVideoAnniversaryTargets.set(entry, video);
    videoAnniversaryYears.set(getVideoKey(video), entry.years);
  }
}

function playVisibleAnniversaryVideo(video) {
  const card = findVideoListItemByKey(getVideoKey(video));
  if (!card) return;
  loadVideo(video, card);
  window.FocusUtils.focus(card.querySelector('.video-card-play-button'));
}

function closeAnniversaryPlaybackDialog(confirm = false) {
  if (!pendingAnniversaryPlayback) return;
  const { entry, opener } = pendingAnniversaryPlayback;
  pendingAnniversaryPlayback = null;
  if (anniversaryPlaybackDialog.open) anniversaryPlaybackDialog.close();
  if (!confirm) {
    window.FocusUtils.focus(opener);
    return;
  }

  const visibleVideo = visibleVideoAnniversaryTargets.get(entry);
  if (visibleVideo) {
    playVisibleAnniversaryVideo(visibleVideo);
    return;
  }
  window.FilterState.resetState({ resetSearch: false, resetSort: false });
  syncFilterControlsAfterListTagClick();
  applyFilters({ scrollAfterUpdate: false });
  playVisibleAnniversaryVideo(visibleVideoAnniversaryTargets.get(entry) || entry.video);
}

document.getElementById('confirmAnniversaryPlayback').addEventListener('click', () => closeAnniversaryPlaybackDialog(true));
document.getElementById('cancelAnniversaryPlayback').addEventListener('click', () => closeAnniversaryPlaybackDialog());
anniversaryPlaybackDialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeAnniversaryPlaybackDialog();
});
anniversaryPlaybackDialog.addEventListener('close', () => {
  if (!anniversaryPlaybackDialog.open) closeAnniversaryPlaybackDialog();
});
anniversaryPlaybackDialog.addEventListener('keydown', event => window.FocusUtils.containTab(event, anniversaryPlaybackDialog));

function createVideoAnniversaryButton(entry) {
  const { video, id, isSongStream } = entry;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'video-anniversary-button';
  const title = (isSongStream && String(video.waku_name || '').trim()) || video.title;
  const artist = isSongStream ? '' : video.artist;
  button.setAttribute('aria-label', `${[title, artist].filter(Boolean).join(' / ')}を再生`);
  const thumbnail = document.createElement('span');
  thumbnail.className = 'video-anniversary-thumbnail';
  const placeholder = document.createElement('span');
  placeholder.className = 'video-anniversary-placeholder';
  placeholder.setAttribute('aria-hidden', 'true');
  placeholder.textContent = window.TAG_CONFIG.getPlatformLabel(video._platform);
  thumbnail.appendChild(placeholder);
  if (video._platform === 'youtube' && /^[\w-]{11}$/.test(id)) {
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    thumbnail.appendChild(image);
  }
  const name = document.createElement('span');
  name.className = 'video-anniversary-name';
  name.textContent = title;
  const label = document.createElement('span');
  label.appendChild(name);
  if (artist) {
    const subtitle = document.createElement('span');
    subtitle.className = 'video-anniversary-artist';
    subtitle.textContent = artist;
    label.appendChild(subtitle);
  }
  button.append(thumbnail, label);
  button.addEventListener('click', () => {
    const visibleVideo = visibleVideoAnniversaryTargets.get(entry);
    if (visibleVideo) {
      playVisibleAnniversaryVideo(visibleVideo);
    } else if (!anniversaryPlaybackDialog.open) {
      pendingAnniversaryPlayback = { entry, opener: button };
      anniversaryPlaybackDialog.showModal();
      window.FocusUtils.focus(document.getElementById('cancelAnniversaryPlayback'));
    }
  });
  return button;
}

function updateResultCounts(totalCount, visibleCount) {
  ['mobile', 'desktop', 'modal'].forEach(prefix => {
    const total = document.getElementById(`${prefix}ResultTotal`);
    const result = document.getElementById(`${prefix}ResultVisible`);
    if (total) total.textContent = String(totalCount);
    if (result) result.textContent = String(visibleCount);
  });
  window.FilterShare.updateControls();
}

function createCollabListTag(value, kind) {
  const tag = document.createElement('button');
  const presentation = window.FilterTagView.getPresentation('collab', value, value);
  tag.type = 'button';
  tag.className = getTagButtonClass(
    kind === 'liver' ? 'tag-collab-liver' : 'tag-collab-unit'
  );
  window.FilterTagView.applyButton(tag, presentation);
  tag.addEventListener('click', () => {
    handleListTagClick('collab', value);
  });
  return tag;
}

function createCollabMemberToggle(memberRow, memberCount) {
  const toggleButton = document.createElement('button');
  toggleButton.type = 'button';
  toggleButton.dataset.focusKey = 'collab-toggle';
  toggleButton.className = 'collab-member-toggle px-2.5 py-1 rounded-full text-xs';
  toggleButton.setAttribute('aria-controls', memberRow.id);

  const setMemberRowVisibility = show => {
    memberRow.classList.toggle('hidden', !show);
    toggleButton.textContent = show ? '-' : `+${memberCount}`;
    toggleButton.setAttribute('aria-expanded', String(show));

    const actionLabel = show
      ? 'コラボメンバーを隠す'
      : `${memberCount}人のコラボメンバーを表示`;
    toggleButton.setAttribute('aria-label', actionLabel);
    toggleButton.title = actionLabel;
  };

  const shouldShowMembers = [...memberRow.children]
    .some(button => button.classList.contains('tag-collab-liver-active'));
  setMemberRowVisibility(shouldShowMembers);
  toggleButton.addEventListener('click', () => {
    setMemberRowVisibility(memberRow.classList.contains('hidden'));
    // The next filter update must restore the normal member disclosure state.
    lastVideoListRender = null;
  });

  return toggleButton;
}

function createCollabTagRow(video, cardIndex) {
  const collabLivers = sortCollabTagsForDisplay(video._collabLivers);
  const collabUnits = sortCollabTagsForDisplay(video._collabUnits);
  if (!collabLivers.length && !collabUnits.length) return null;

  const tagRow = document.createElement('div');
  tagRow.className = 'video-card-tag-row video-card-collab-row flex flex-wrap gap-1.5';

  const memberTags = collabLivers.map(name => {
    const tag = createCollabListTag(name, 'liver');
    tag.dataset.collabMember = name;
    return tag;
  });
  const unitTags = collabUnits.map(unit => createCollabListTag(unit, 'unit'));
  const shouldCompactMembers = collabLivers.length > 0 && (
    collabUnits.length > 0 ||
    collabLivers.length >= COLLAB_MEMBER_COMPACT_THRESHOLD
  );

  if (!shouldCompactMembers) {
    memberTags.forEach(tag => tagRow.appendChild(tag));
    unitTags.forEach(tag => tagRow.appendChild(tag));
    return tagRow;
  }

  unitTags.forEach(tag => tagRow.appendChild(tag));

  const memberRow = document.createElement('div');
  memberRow.id = `collab-members-${cardIndex}`;
  memberRow.className = 'collab-member-row basis-full flex flex-wrap gap-1.5';
  memberTags.forEach(tag => memberRow.appendChild(tag));

  tagRow.appendChild(createCollabMemberToggle(memberRow, collabLivers.length));
  tagRow.appendChild(memberRow);
  return tagRow;
}

function createVideoCardPlayButton(video, item) {
  const playButton = document.createElement('button');
  playButton.type = 'button';
  playButton.dataset.focusKey = 'play';
  playButton.className = 'video-card-play-button';
  playButton.setAttribute('aria-label', `${video["title"] || "この動画"}を再生`);
  playButton.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 5.5v13l10-6.5-10-6.5z"></path>
    </svg>
  `;
  playButton.addEventListener('click', () => {
    loadVideo(video, item);
  });
  return playButton;
}

function createVideoSearchAction(kind, value, sourceVideoKey) {
  const isTitle = kind === 'title';
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.focusKey = `search:${kind}`;
  button.className = `${isTitle ? 'video-title' : 'video-artist'} video-search-action`;
  button.title = value || '';
  button.setAttribute(
    'aria-label',
    `${isTitle ? '曲名' : 'アーティスト'}「${value}」で検索`
  );

  const text = document.createElement('span');
  text.className = 'video-search-action-text';
  text.textContent = value;
  button.appendChild(text);
  button.addEventListener('click', () => {
    applySearchQuery(value, { sourceVideoKey });
  });
  return button;
}

function createVideoCardTopRow(video, sourceVideoKey) {
  const topRow = document.createElement('div');
  topRow.className = 'video-item-row';
  topRow.appendChild(createVideoSearchAction('title', video["title"], sourceVideoKey));

  if (video["artist"]) {
    const slash = document.createElement('span');
    slash.className = 'video-title-separator';
    slash.textContent = ' / ';
    topRow.appendChild(slash);
    topRow.appendChild(createVideoSearchAction('artist', video["artist"], sourceVideoKey));
  }

  return topRow;
}

let numberInspectionEnabled = false;
let numberInspectionToastTimer = null;
let numberCopyRequest = 0;

function clearNumberInspectionToast() {
  clearTimeout(numberInspectionToastTimer);
  const toast = document.getElementById('numberInspectionToast');
  toast.hidden = true;
  toast.textContent = '';
}

function showNumberInspectionToast(message) {
  clearNumberInspectionToast();
  const toast = document.getElementById('numberInspectionToast');
  toast.hidden = false;
  toast.textContent = message;
  numberInspectionToastTimer = setTimeout(clearNumberInspectionToast, 3500);
}

async function copyVideoNumber(number, valueElement, button) {
  const request = ++numberCopyRequest;
  let copied = false;
  try {
    await navigator.clipboard.writeText(number);
    copied = true;
  } catch {
    // Clipboard permission can be denied; keep the exact ID available for manual copying.
  }
  if (request !== numberCopyRequest || !numberInspectionEnabled || !button.isConnected ||
      document.querySelector('dialog[open]')) return;

  if (!copied) {
    const range = document.createRange();
    range.selectNodeContents(valueElement);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  showNumberInspectionToast(copied
    ? `番号 ${number} をコピーしました`
    : 'コピーできませんでした。番号を手動でコピーしてください。');
}

function updateVideoCardNumberControl(metaRow, number) {
  const existing = metaRow.querySelector('.video-number-control');
  const shouldShowNumber = numberInspectionEnabled && Boolean(number);
  metaRow.classList.toggle('has-video-number', shouldShowNumber);
  if (!shouldShowNumber) {
    existing?.remove();
    return;
  }
  if (existing) return;

  const control = document.createElement('span');
  control.className = 'video-number-control';
  const label = document.createElement('span');
  label.className = 'video-number-label';
  label.appendChild(document.createTextNode('No.'));
  const value = document.createElement('span');
  value.className = 'video-number-value';
  value.textContent = number;
  label.appendChild(value);

  const copyButton = document.createElement('button');
  copyButton.type = 'button';
  copyButton.className = 'video-number-copy';
  copyButton.dataset.focusKey = 'copy-number';
  copyButton.title = `番号 ${number} をコピー`;
  copyButton.setAttribute('aria-label', copyButton.title);
  const icon = document.createElement('img');
  icon.src = './assets/icon/copy.svg';
  icon.alt = '';
  icon.setAttribute('aria-hidden', 'true');
  copyButton.appendChild(icon);
  copyButton.addEventListener('click', event => {
    event.stopPropagation();
    copyVideoNumber(number, value, copyButton);
  });
  control.append(label, copyButton);
  metaRow.insertBefore(control, metaRow.querySelector('.video-meta-waku'));
}

function setNumberInspectionEnabled(enabled) {
  const next = Boolean(enabled);
  if (next === numberInspectionEnabled) return;
  const cards = [...videoList.querySelectorAll('[data-video-key]')];
  const topOffset = window.ScrollUtils.getStickyTopOffset();
  const anchor = cards.find(card => {
    const rect = card.getBoundingClientRect();
    return rect.bottom > topOffset && rect.top < window.innerHeight;
  });
  const anchorTop = anchor?.getBoundingClientRect().top;
  const restoreFocus = window.FocusUtils.capture(videoList, videoList);
  numberInspectionEnabled = next;
  numberCopyRequest++;
  clearNumberInspectionToast();
  cards.forEach(card => {
    updateVideoCardNumberControl(card.querySelector('.video-meta'), card.dataset.videoNumber);
  });
  restoreFocus();
  // Keep the same on-screen card in place when metadata rows gain or lose height.
  if (anchor) window.ScrollUtils.scrollElementIntoComfortView(anchor, { behavior: 'auto', topOffset: anchorTop });
  requestNowPlayingFloatingButtonUpdate();
  window.dispatchEvent(new CustomEvent('numberInspectionModeChange'));
}

window.NumberInspection = Object.freeze({
  isEnabled: () => numberInspectionEnabled,
  setEnabled: setNumberInspectionEnabled
});

function createVideoCardMetaRow(video) {
  const metaRow = document.createElement('div');
  metaRow.className = 'video-meta';

  [video["公開月"]].filter(Boolean).forEach(text => {
    const span = document.createElement('span');
    span.textContent = text;
    metaRow.appendChild(span);
  });

  const years = videoAnniversaryYears.get(getVideoKey(video));
  if (years) {
    const badge = document.createElement('span');
    badge.className = 'video-anniversary-badge';
    badge.textContent = `${years}周年`;
    metaRow.appendChild(badge);
  }

  const wakuName = String(video["waku_name"] || '').trim();
  if (wakuName) {
    const wakuSpan = document.createElement('span');
    wakuSpan.className = 'video-meta-waku';
    wakuSpan.textContent = wakuName;
    metaRow.appendChild(wakuSpan);
  }

  if (numberInspectionEnabled) updateVideoCardNumberControl(metaRow, video._number);
  return metaRow;
}

function createVideoCardFilterTag(label, group, value, options) {
  return createListTagElement(label, group, value, () => {
    handleListTagClick(group, value, options);
  });
}

function createVideoCardPrimaryTagRow(video) {
  const roles = video._roles;
  const typeTags = video._types;
  const category = video["カテゴリ"];
  const normalizedPlatform = video._platform;

  if (!(
    category ||
    normalizedPlatform ||
    roles.length ||
    typeTags.length ||
    video._is3D ||
    video._isShorts
  )) {
    return null;
  }

  const tagRow = document.createElement('div');
  tagRow.className = 'video-card-tag-row flex flex-wrap gap-1.5';

  roles.forEach(role => {
    tagRow.appendChild(createVideoCardFilterTag(role, 'role', role, {
      beforeApply: () => {
        const modalRoleFilter = document.getElementById('modalRoleFilter');
        if (modalRoleFilter) modalRoleFilter.value = '';
      }
    }));
  });

  if (category) {
    tagRow.appendChild(createVideoCardFilterTag(category, 'category', category, {
      beforeApply: () => {
        const modalCategoryFilter = document.getElementById('modalCategoryFilter');
        if (modalCategoryFilter) modalCategoryFilter.value = '';
      }
    }));
  }

  if (normalizedPlatform) {
    tagRow.appendChild(createVideoCardFilterTag(
      getPlatformLabel(normalizedPlatform),
      'platform',
      normalizedPlatform
    ));
  }

  typeTags.forEach(type => {
    tagRow.appendChild(createVideoCardFilterTag(type, 'format', type));
  });

  if (video._is3D) {
    tagRow.appendChild(createVideoCardFilterTag('3D', 'format', '3D'));
  }

  if (video._isShorts) {
    tagRow.appendChild(createVideoCardFilterTag('Shorts', 'format', 'Shorts'));
  }

  return tagRow;
}

function createVideoCard(video, cardIndex) {
  const item = document.createElement('div');
  item.className = 'video-card p-3 mb-3 bg-blue-100 rounded-lg shadow-md border-2 border-gray-300';

  const key = getVideoKey(video);
  item.dataset.videoKey = key;
  item.dataset.videoNumber = video._number;
  item.dataset.focusScope = key;
  if (key === nowPlayingKey) item.classList.add('playing');

  const content = document.createElement('div');
  content.className = 'video-card-content';
  content.appendChild(createVideoCardTopRow(video, key));
  content.appendChild(createVideoCardMetaRow(video));

  item.appendChild(createVideoCardPlayButton(video, item));
  item.appendChild(content);

  const primaryTagRow = createVideoCardPrimaryTagRow(video);
  if (primaryTagRow) item.appendChild(primaryTagRow);

  const collabTagRow = createCollabTagRow(video, cardIndex);
  if (collabTagRow) item.appendChild(collabTagRow);

  return item;
}

function renderVideoList(videos, { reuseUnchanged = false } = {}) {
  const { include, exclude } = window.FilterState.getState();
  const tagStateSignature = JSON.stringify([include, exclude]);
  // Normalized rows are replaced on data reload; matching keys alone can miss new metadata.
  const canReuseCards = reuseUnchanged && lastVideoListRender &&
    lastVideoListRender.tagStateSignature === tagStateSignature &&
    lastVideoListRender.videos.length === videos.length &&
    videoList.childElementCount === videos.length &&
    videos.every((video, index) => video === lastVideoListRender.videos[index]);
  let restoreFocus = null;
  updateResultCounts(allVideos.length, videos.length);
  document.getElementById('autoPlayNotice')?.remove();

  if (!canReuseCards) {
    restoreFocus = window.FocusUtils.capture(videoList, videoList);
    videoList.innerHTML = '';
    const videoListFragment = document.createDocumentFragment();
    videos.forEach((video, cardIndex) => {
      videoListFragment.appendChild(createVideoCard(video, cardIndex));
    });

    videoList.appendChild(videoListFragment);
    updateVideoSearchActionOverflow();
    lastVideoListRender = { videos: [...videos], tagStateSignature };
  }
  window.dispatchEvent(new CustomEvent("videoListRendered"));
  restoreFocus?.();
}

function updateVideoSearchActionOverflow() {
  updateVideoTitleArtistWidths();

  const actionEntries = [...videoList.querySelectorAll('.video-search-action')]
    .map(button => ({
      button,
      text: button.querySelector('.video-search-action-text')
    }))
    .filter(entry => entry.text);

  actionEntries.forEach(({ button }) => {
    button.classList.remove('is-overflowing');
    button.style.removeProperty('--search-scroll-distance');
    button.style.removeProperty('--search-scroll-duration');
  });

  const overflowMeasurements = actionEntries.map(({ button, text }) => {
    const overflow = text.scrollWidth - button.clientWidth;
    if (overflow <= 1) return null;

    return {
      button,
      distance: overflow + 12,
      duration: Math.min(Math.max((overflow + 12) / 24, 2.8), 8)
    };
  }).filter(Boolean);

  overflowMeasurements.forEach(({ button, distance, duration }) => {
    button.classList.add('is-overflowing');
    button.style.setProperty('--search-scroll-distance', `${distance}px`);
    button.style.setProperty('--search-scroll-duration', `${duration}s`);
  });
}

function updateVideoTitleArtistWidths() {
  const widthBuffer = 8;
  const rowEntries = [...videoList.querySelectorAll('.video-item-row')]
    .map(row => {
      const title = row.querySelector('.video-title');
      if (!title) return null;

      const artist = row.querySelector('.video-artist');
      return {
        row,
        title,
        artist,
        titleText: title.querySelector('.video-search-action-text'),
        artistText: artist?.querySelector('.video-search-action-text'),
        separator: row.querySelector('.video-title-separator')
      };
    })
    .filter(Boolean);

  rowEntries.forEach(({ title, artist }) => {
    [title, artist].filter(Boolean).forEach(element => {
      element.style.removeProperty('flex');
      element.style.removeProperty('width');
    });
  });

  const widthMeasurements = rowEntries.map(entry => {
    const { row, title, artist, titleText, artistText, separator } = entry;
    if (!artist || !titleText || !artistText) return null;

    const rowStyle = window.getComputedStyle(row);
    const gap = parseFloat(rowStyle.columnGap || rowStyle.gap) || 0;
    const reservedWidth = (separator?.offsetWidth || 0) + (gap * 2);
    const availableWidth = Math.max(row.clientWidth - reservedWidth, 0);
    const titleWidth = titleText.scrollWidth + widthBuffer;
    const artistWidth = artistText.scrollWidth + widthBuffer;

    if (titleWidth + artistWidth <= availableWidth) {
      return {
        title,
        artist,
        titleFlex: `0 0 ${titleWidth}px`,
        artistFlex: `0 0 ${artistWidth}px`
      };
    }

    const minTitleWidth = Math.min(titleWidth, Math.max(availableWidth * 0.35, 72));
    const minArtistWidth = Math.min(artistWidth, Math.max(availableWidth * 0.28, 72));

    if (titleWidth <= availableWidth - minArtistWidth) {
      return {
        title,
        artist,
        titleFlex: `0 0 ${titleWidth}px`,
        artistFlex: `0 1 ${Math.max(availableWidth - titleWidth, minArtistWidth)}px`
      };
    }

    if (artistWidth <= availableWidth - minTitleWidth) {
      return {
        title,
        artist,
        titleFlex: `0 1 ${Math.max(availableWidth - artistWidth, minTitleWidth)}px`,
        artistFlex: `0 0 ${artistWidth}px`
      };
    }

    return {
      title,
      artist,
      titleFlex: `0 1 ${Math.max(availableWidth * 0.6, minTitleWidth)}px`,
      artistFlex: `0 1 ${Math.max(availableWidth * 0.4, minArtistWidth)}px`
    };
  }).filter(Boolean);

  widthMeasurements.forEach(({ title, artist, titleFlex, artistFlex }) => {
    title.style.flex = titleFlex;
    artist.style.flex = artistFlex;
  });
}

let videoSearchActionOverflowResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(videoSearchActionOverflowResizeTimer);
  videoSearchActionOverflowResizeTimer = setTimeout(updateVideoSearchActionOverflow, 200);
});

window.addEventListener("collabTagOrderReady", () => {
  if (!Array.isArray(currentFilteredVideos) || !currentFilteredVideos.length) return;
  renderVideoList(currentFilteredVideos);
  updateNowPlayingFilteredOutNotice();
  requestNowPlayingFloatingButtonUpdate();
});

function getNowPlayingCardElement() {
  if (!nowPlayingKey) return null;
  return [...videoList.querySelectorAll('[data-video-key]')]
    .find(item => item.dataset.videoKey === nowPlayingKey) || null;
}

function isNowPlayingCardVisible() {
  const card = getNowPlayingCardElement();
  return window.ScrollUtils.isElementComfortablyVisible(card);
}

function getNowPlayingFloatingButton() {
  if (nowPlayingFloatingButton) return nowPlayingFloatingButton;

  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'nowPlayingFloatingButton';
  button.className = 'back-to-top-button now-playing-floating-button';
  button.textContent = '♪';
  button.setAttribute('aria-label', '再生中のカードへ移動');
  button.title = '再生中へ';
  button.addEventListener('click', scrollToNowPlayingCard);
  document.body.appendChild(button);

  nowPlayingFloatingButton = button;
  return button;
}

function syncNowPlayingFloatingButtonOffset(button, shouldShow) {
  const playerOffset = window.ScrollUtils.getPlayerBottomOffset();
  const isPlayerVisible = playerOffset > 0;
  const backToTopButton = document.getElementById('backToTopButton');

  button.style.setProperty('--back-to-top-player-offset', `${playerOffset}px`);
  button.classList.toggle('is-player-visible', isPlayerVisible);

  if (backToTopButton) {
    backToTopButton.style.setProperty('--back-to-top-player-offset', `${playerOffset}px`);
    backToTopButton.classList.toggle('has-now-playing-companion', shouldShow);
    backToTopButton.dispatchEvent(new Event('now-playing-companion-change'));
  }
}

function updateNowPlayingFloatingButton() {
  const button = getNowPlayingFloatingButton();
  const shouldShow = Boolean(nowPlayingKey) && !isNowPlayingCardVisible();

  button.classList.toggle('is-visible', shouldShow);
  syncNowPlayingFloatingButtonOffset(button, shouldShow);
}

function scheduleNowPlayingFloatingButtonSettledUpdate() {
  requestNowPlayingFloatingButtonUpdate();
  window.setTimeout(requestNowPlayingFloatingButtonUpdate, 300);
  window.setTimeout(requestNowPlayingFloatingButtonUpdate, 700);
}

function requestNowPlayingFloatingButtonUpdate() {
  if (nowPlayingFloatingUpdateFrame !== null) return;

  nowPlayingFloatingUpdateFrame = requestAnimationFrame(() => {
    nowPlayingFloatingUpdateFrame = null;
    updateNowPlayingFloatingButton();
  });
}

function scrollToNowPlayingCard() {
  if (!nowPlayingKey) return;

  const playingElement = getNowPlayingCardElement();
  if (playingElement) {
    window.ScrollUtils.scrollPlayingCardIntoComfortView(playingElement);
    scheduleNowPlayingFloatingButtonSettledUpdate();
    return;
  }

  const notice = document.getElementById('nowPlayingFilteredOutNotice');
  const countElement = document.getElementById('songCount');
  window.ScrollUtils.scrollElementIntoComfortView(notice || countElement || videoList);
  scheduleNowPlayingFloatingButtonSettledUpdate();
}

function updateNowPlayingFilteredOutNotice(options = {}) {
  const { scroll = false } = options;
  const oldNotice = document.getElementById('nowPlayingFilteredOutNotice');
  if (oldNotice) oldNotice.remove();

  if (!nowPlayingKey || !currentFilteredVideos.length) return;

  const isVisible = currentFilteredVideos.some(video => getVideoKey(video) === nowPlayingKey);
  if (isVisible) return;

  const countElement = document.getElementById('songCount');
  if (!countElement) return;

  const notice = document.createElement('div');
  notice.id = 'nowPlayingFilteredOutNotice';
  notice.className = 'auto-play-notice';
  notice.textContent = '再生中の曲は今の絞り込み条件では表示されていません';
  countElement.insertAdjacentElement('afterend', notice);

  if (scroll) {
    window.ScrollUtils.scrollElementIntoComfortView(notice);
  }
}

function updateNowPlayingHighlight() {
  videoList.querySelectorAll('.playing').forEach(item => {
    item.classList.remove('playing');
  });

  if (!nowPlayingKey) return;

  const playingElement = [...videoList.querySelectorAll('[data-video-key]')]
    .find(item => item.dataset.videoKey === nowPlayingKey);
  if (playingElement) {
    playingElement.classList.add('playing');
    window.ScrollUtils.scrollPlayingCardIntoComfortView(playingElement);
  }
}

function clearNowPlayingState() {
  nowPlayingKey = null;
  currentPlayingVideo = null;
  playbackHistory = [];
  forwardPlaybackHistory = [];
  hasRandomQueueSession = false;
  randomPlayQueue = [];
  playedQueueKeys.clear();
  setPlaybackQueueOpen(false, { restoreFocus: false });
  updatePreviousVideoButton();
  isYouTubePlaybackRequested = false;
  resetTikTokPlaybackControl();
  updatePlayPauseButton();
  updateNowPlayingHighlight();
  updateNowPlayingFilteredOutNotice();
  requestNowPlayingFloatingButtonUpdate();
}

function stopPlaybackMonitors() {
  stopEndCountdownMonitor();
  stopFullVersionPromptMonitor();
}

function resetPlaybackMonitorsForVideo(video) {
  resetEndCountdownForVideo(video);
  resetFullVersionPromptForVideo(video);
}

function startPlaybackMonitors(video, options = {}) {
  if (options.monitorEndCountdown) {
    startEndCountdownMonitor(video);
  } else {
    stopEndCountdownMonitor();
  }
  startFullVersionPromptMonitor(video);
}

function hideLegacyPlayerIframe() {
  if (!playerIframe) return;

  playerIframe.classList.add('hidden');
  playerIframe.src = '';
}

function hideTikTokPlayer() {
  if (!tiktokPlayerEl) return;

  tiktokPlayerEl.classList.add('hidden');
  tiktokPlayerEl.replaceChildren();
}

function prepareTikTokPlayer() {
  if (!tiktokPlayerEl) return;

  tiktokPlayerEl.classList.remove('hidden');
  tiktokPlayerEl.replaceChildren();
}

function showFixedPlayer() {
  fixedPlayerEl.style.display = 'block';
  syncPlayerDimensionsBeforeVideoLoad();
}

function normalizeYouTubeVideoId(value) {
  const videoId = String(value);
  const match = videoId.match(/(?:v=|\/|youtu\.be\/)?([0-9A-Za-z_-]{11})/);
  return match ? match[1] : videoId;
}

function loadYouTubeVideo(video, videoId, start, options = {}) {
  const cueYouTubeVideo = window.PlaybackPolicy.shouldCueYouTubeVideo({
    autoplay: options.autoplay,
    manualPlayEnabled: isManualPlayTestModeEnabled()
  });

  isYouTubePlaybackRequested = !cueYouTubeVideo;
  resetTikTokPlaybackControl();
  hideLegacyPlayerIframe();
  showYouTubePlayer();
  hideTikTokPlayer();
  showFixedPlayer();
  requestYouTubeVideoLoad(normalizeYouTubeVideoId(videoId), start, {
    autoplay: !cueYouTubeVideo
  });
  startPlaybackMonitors(video, { monitorEndCountdown: true });
}

function stopYouTubePlayback() {
  if (ytPlayer && typeof ytPlayer.stopVideo === 'function') {
    ytPlayer.stopVideo();
    return;
  }

  if (playerIframe?.src.includes('youtube.com')) {
    playerIframe.contentWindow?.postMessage(JSON.stringify({
      event: 'command',
      func: 'pauseVideo',
      args: []
    }), '*');
    return;
  }

  if (playerIframe) playerIframe.src = '';
}

function loadTikTokVideo(video, videoId, options = {}) {
  clearPendingYouTubeVideoLoad();
  isYouTubePlaybackRequested = false;
  stopYouTubePlayback();
  hideYouTubePlayer();
  hideLegacyPlayerIframe();
  prepareTikTokPlayer();
  showFixedPlayer();
  loadTikTokEmbed(getTikTokId(videoId), options.autoplay !== false && !isManualPlayTestModeEnabled());
  startPlaybackMonitors(video);
}

function updateNowPlaying(video) {
  const nowPlayingTitle = document.getElementById('nowPlayingTitle');
  const label = `${video["title"]} - ${video["artist"]}`;
  nowPlayingTitle.textContent = label;
  nowPlayingTitle.title = label;
  window.NowPlayingMarquee?.refresh(label);
  nowPlayingKey = getVideoKey(video);
  currentPlayingVideo = video;
  updatePlayPauseButton();
  updateNowPlayingHighlight();
  updateNowPlayingFilteredOutNotice();
  requestNowPlayingFloatingButtonUpdate();
}

// ===== 動画の再生処理 =====
function loadVideo(video, item, options = {}) {
  resetPlaybackMonitorsForVideo(video);
  const start = video._startSeconds ?? parseTimeToSeconds(video["start"], 0);
  const videoId = video["videoId"];
  const platform = video._platform || (video["platform"] || "").toLowerCase();

  if (!videoId) {
    clearPendingYouTubeVideoLoad();
    alert("videoId が指定されていません");
    return;
  }
  if (!platform) {
    clearPendingYouTubeVideoLoad();
    alert("platform が未指定のため再生できません");
    return;
  }

  setPlayerLayoutForVideo(video);

  if (platform.includes("youtube")) {
    loadYouTubeVideo(video, videoId, start, options);
  } else if (platform === "tiktok") {
    loadTikTokVideo(video, videoId, options);
  } else {
    clearPendingYouTubeVideoLoad();
    alert(`未対応の platform: ${platform}`);
    return;
  }

  if (!options.newQueueSession) recordPlaybackHistoryForNext(video);
  updateNowPlaying(video);
  playedQueueKeys.add(nowPlayingKey);
  if (!isRestoringPlaybackHistory) {
    removeCurrentFromRandomQueue();
    fillRandomPlayQueue();
    renderPlaybackQueue();
  }
  updatePreviousVideoButton();
}

function closeFixedPlayer() {
  clearPendingYouTubeVideoLoad();
  stopPlaybackMonitors();
  document.body.style.paddingBottom =
    `${(document.getElementById('nowPlayingWrapper')?.offsetHeight || 0) + 12}px`;

  stopYouTubePlayback();
  hideTikTokPlayer();
  clearNowPlayingState();
  fixedPlayerEl.style.display = 'none';
}

// ===== プレイヤーを閉じる =====
if (closeBtn) {
  closeBtn.addEventListener('click', closeFixedPlayer);
}




  // 古い埋め込みプレイヤーを削除（固定プレイヤーを使うので他のプレイヤーは削除）
  document.querySelectorAll('.video-player-container').forEach(el => el.remove());

// ===== 前へ/次へ =====
const prevVideoBtn = document.getElementById('prevVideoBtn');
const nextVideoBtn = document.getElementById('nextVideoBtn');

function playAdjacentVideo(direction, options = {}) {
  const list = getAdjacentPlaybackList(options);
  if (!list.length) return;

  const currentIndex = list.findIndex(v => getVideoKey(v) === nowPlayingKey);
  const safeCurrentIndex = currentIndex >= 0 ? currentIndex : 0;
  const newIndex = (safeCurrentIndex + direction + list.length) % list.length;
  loadVideo(list[newIndex], null, options.loadVideoOptions || {});
}

function playNextVideo() {
  if (usesQueueForManualNavigation()) {
    playRandomNextVideo();
  } else {
    playAdjacentVideo(1);
  }
}

function playPreviousVideo() {
  if (usesQueueForManualNavigation()) {
    playFromHistory(playbackHistory, forwardPlaybackHistory);
    return;
  }

  playAdjacentVideo(-1);
}

function usesQueueForManualNavigation() {
  return hasRandomQueueSession || isRandomModeEnabled();
}

function updatePreviousVideoButton() {
  const button = document.getElementById('prevVideoBtn');
  if (!button) return;

  button.disabled = usesQueueForManualNavigation() &&
    !playbackHistory.some(video => getVideoKey(video) !== nowPlayingKey);
}

if (prevVideoBtn) {
  prevVideoBtn.setAttribute('aria-label', '前の曲（Shift + A）');
  prevVideoBtn.title = '前の曲（Shift + A）';

  prevVideoBtn.addEventListener('click', () => {
    playPreviousVideo();
  });
}

if (nextVideoBtn) {
  nextVideoBtn.setAttribute('aria-label', '次の曲（Shift + D）');
  nextVideoBtn.title = '次の曲（Shift + D）';

  nextVideoBtn.addEventListener('click', () => {
    playNextVideo();
  });
}

document.getElementById('playbackQueueToggle')?.addEventListener('click', () => {
  setPlaybackQueueOpen(document.getElementById('playbackQueuePanel').hidden);
});
document.getElementById('playbackQueueClose')?.addEventListener('click', () => setPlaybackQueueOpen(false));
if (window.ResizeObserver) {
  const scroll = document.getElementById('playbackQueueScroll');
  if (scroll) new ResizeObserver(updatePlaybackQueueRowOverflow).observe(scroll);
}
document.fonts?.ready.then(updatePlaybackQueueRowOverflow);
document.getElementById('playbackQueueRefresh')?.addEventListener('click', () => {
  if (!hasRandomQueueSession || !getCurrentPlaybackList().length) return;
  forwardPlaybackHistory.length = 0;
  resetRandomPlayQueue();
  fillRandomPlayQueue();
  renderPlaybackQueue({ showCurrent: true });
});

// ===== キーボードショートカット =====
function isTypingTarget(target) {
  if (!(target instanceof Element)) return false;

  const tagName = target.tagName.toLowerCase();
  return tagName === 'input' ||
    tagName === 'textarea' ||
    tagName === 'select' ||
    target.isContentEditable ||
    Boolean(target.closest('[contenteditable="true"]'));
}

function isPlayerVisible() {
  return Boolean(
    fixedPlayerEl &&
    getComputedStyle(fixedPlayerEl).display !== 'none'
  );
}

document.addEventListener('keydown', event => {
  if (isTypingTarget(event.target)) return;

  const key = event.key.toLowerCase();
  const code = event.code;

  if (
    event.ctrlKey &&
    event.altKey &&
    event.shiftKey &&
    !event.metaKey &&
    (key === 'm' || code === 'KeyM')
  ) {
    event.preventDefault();
    const enabled = !isManualPlayTestModeEnabled();
    setManualPlayTestModeEnabled(enabled);
    showManualPlayTestModeNotice(enabled);
    return;
  }

  if (document.querySelector('dialog[open]')) return;
  if (key === 'escape' && document.getElementById('playbackQueuePanel')?.hidden === false) {
    event.preventDefault();
    setPlaybackQueueOpen(false);
    return;
  }
  if (!isPlayerVisible()) return;
  if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;

  if ((key === 'a' || code === 'KeyA') && prevVideoBtn && !prevVideoBtn.disabled) {
    event.preventDefault();
    prevVideoBtn.click();
  } else if ((key === 'd' || code === 'KeyD') && nextVideoBtn) {
    event.preventDefault();
    nextVideoBtn.click();
  }
});

(function () {
  const fixedPlayer = document.getElementById("fixedPlayer");
  const fixedPlayerInner = fixedPlayer?.firstElementChild;
  const playerStageDock = document.getElementById("playerStageDock");
  const playerStage = document.getElementById("playerStage");
  const playerFrameWrapper = document.getElementById("playerFrameWrapper");
  const nowPlayingWrapper = document.getElementById("nowPlayingWrapper");
  const nowPlayingTitle = document.getElementById("nowPlayingTitle");
  const playerControls = document.getElementById("playerControls");
  const closeButton = document.getElementById("closePlayerBtn");

  if (!fixedPlayer || !fixedPlayerInner || !playerStageDock || !playerStage || !nowPlayingWrapper || !playerControls || !closeButton) return;

  const style = document.createElement("style");
  style.textContent = `
    #fixedPlayer {
      background: transparent !important;
      border-top: 0 !important;
      box-shadow: none !important;
      pointer-events: none;
    }

    #fixedPlayerInner {
      padding: 8px 12px 10px !important;
      pointer-events: none;
      transition: padding 0.22s ease;
    }

    #playerStage {
      pointer-events: auto;
    }

    #fixedPlayer.is-collapsed {
      pointer-events: none;
    }

    #fixedPlayer.is-collapsed #fixedPlayerInner {
      padding: 0 12px !important;
      pointer-events: none;
    }

    #fixedPlayer.is-collapsed #playerStageDock {
      height: 0 !important;
      padding-top: 0 !important;
    }

    #fixedPlayer.is-collapsed #playerStage,
    #fixedPlayer.is-collapsed #playerFrameWrapper {
      height: 0 !important;
      min-height: 0 !important;
      opacity: 0;
      visibility: hidden;
      overflow: hidden;
      pointer-events: none;
      box-shadow: none;
    }

    #fixedPlayer.is-collapsed .player-window-actions {
      top: auto;
      bottom: 4px;
      right: 0;
      left: auto;
      width: max-content;
      max-width: calc(100vw - 24px);
      transform: none;
      pointer-events: auto;
    }

    #playerFrameWrapper {
      border-radius: 10px;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.24);
      transition: opacity 0.18s ease, box-shadow 0.18s ease;
    }

    .player-window-actions {
      position: absolute;
      top: 0;
      right: auto;
      left: 50%;
      width: var(--player-stage-width, 100%);
      transform: translateX(calc(-50% + var(--player-stage-offset-x, 0px)));
      z-index: 8;
      display: flex;
      justify-content: flex-end;
      gap: 6px;
      align-items: center;
      min-width: 0;
      max-width: calc(100vw - 24px);
      pointer-events: none;
    }

    .player-window-actions > *,
    .player-window-button,
    .player-window-icon-button {
      pointer-events: auto;
    }

    .player-window-chrome {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      gap: 6px;
      opacity: 1;
      pointer-events: auto;
      transition: opacity 0.18s ease;
    }

    .player-window-chrome.is-fading {
      opacity: 0;
      pointer-events: none;
    }

    .player-window-chrome[hidden] {
      display: none;
    }

    .player-window-button,
    .player-window-icon-button {
      display: grid;
      flex: 0 0 28px;
      place-items: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 1px solid rgba(148, 163, 184, 0.45);
      border-radius: 9999px;
      background: rgba(255, 255, 255, 0.82);
      color: #374151;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
      font-size: 14px;
      font-weight: 700;
      line-height: 1;
      opacity: 0.72;
      transition: background 0.2s ease, color 0.2s ease, opacity 0.2s ease, transform 0.1s ease;
    }

    .player-window-button:hover,
    .player-window-icon-button:hover {
      background: #ffffff;
      color: #2563eb;
      opacity: 1;
    }

    .player-window-button:active,
    .player-window-icon-button:active {
      transform: scale(0.96);
    }

    #nowPlayingWrapper {
      padding: 3px 12px;
      box-shadow: 0 -1px 4px rgba(0, 0, 0, 0.08);
    }

    #nowPlayingWrapper.hidden {
      display: none;
    }

    #nowPlaying {
      box-sizing: border-box;
      overflow: hidden;
      padding: 3px 12px !important;
      border-radius: 999px;
      background: rgba(31, 63, 122, 0.92);
      color: #ffffff;
      font-size: 13px;
      line-height: 1.25;
    }

    #nowPlayingTitle {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    #nowPlayingTitle.now-playing-marquee {
      text-overflow: clip;
    }

    .now-playing-marquee-track {
      display: inline-flex;
      max-width: none;
      white-space: nowrap;
      will-change: transform;
    }

    .now-playing-marquee-text {
      flex: 0 0 auto;
    }

    #playerControls {
      flex-wrap: nowrap;
      padding: 3px 10px !important;
    }

    @media (min-width: 769px) {
      #nowPlayingWrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
      }

      #nowPlaying {
        flex: 0 1 min(56vw, 680px);
        width: min(56vw, 680px);
        min-width: 0;
        max-width: min(56vw, 680px);
        font-weight: 700;
        text-align: center;
      }

      #playerControls {
        flex: 0 0 auto;
        flex-wrap: nowrap;
        padding: 0 !important;
      }
    }

    @media (max-width: 768px) {
      #nowPlayingWrapper {
        display: block;
        padding-top: 3px;
        padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px));
      }

      #nowPlaying {
        width: 100%;
        max-width: 100%;
        margin: 0 auto;
        font-weight: 700;
        text-align: center;
      }
    }
  `;
  document.head.appendChild(style);

  const MARQUEE_IDLE_MS = 8000;
  const MARQUEE_SPEED_PX_PER_SECOND = 24;
  const MARQUEE_MIN_SCROLL_MS = 10000;
  const MARQUEE_RESIZE_SETTLE_MS = 1000;
  const DESKTOP_NOW_PLAYING_QUERY = "(min-width: 769px)";
  let marqueeAnimation = null;
  let marqueeTimer = null;
  let marqueeRefreshFrame = null;
  let marqueeResizeTimer = null;
  let lastMeasuredTitleWidth = 0;

  function cancelNowPlayingMarquee() {
    if (marqueeResizeTimer !== null) {
      clearTimeout(marqueeResizeTimer);
      marqueeResizeTimer = null;
    }

    if (marqueeTimer !== null) {
      clearTimeout(marqueeTimer);
      marqueeTimer = null;
    }

    if (marqueeAnimation) {
      marqueeAnimation.cancel();
      marqueeAnimation = null;
    }
  }

  function getNowPlayingLabel(fallbackLabel) {
    return String(
      fallbackLabel ??
      nowPlayingTitle.dataset.nowPlayingMarqueeLabel ??
      nowPlayingTitle.title ??
      nowPlayingTitle.textContent ??
      ""
    );
  }

  function renderPlainNowPlayingLabel(label) {
    cancelNowPlayingMarquee();
    nowPlayingTitle.classList.remove("now-playing-marquee");
    nowPlayingTitle.textContent = label;
  }

  function startNowPlayingMarquee(track, distance) {
    const scrollDuration = Math.max(
      MARQUEE_MIN_SCROLL_MS,
      Math.round((distance / MARQUEE_SPEED_PX_PER_SECOND) * 1000)
    );

    const runCycle = () => {
      marqueeTimer = window.setTimeout(() => {
        marqueeTimer = null;
        track.style.transform = "translateX(0px)";
        marqueeAnimation = track.animate(
          [
            { transform: "translateX(0px)" },
            { transform: `translateX(-${distance}px)` }
          ],
          {
            duration: scrollDuration,
            easing: "linear",
            fill: "forwards"
          }
        );
        marqueeAnimation.onfinish = () => {
          marqueeAnimation = null;
          track.style.transform = "translateX(0px)";
          runCycle();
        };
      }, MARQUEE_IDLE_MS);
    };

    runCycle();
  }

  function isDesktopNowPlayingLayout() {
    return window.matchMedia?.(DESKTOP_NOW_PLAYING_QUERY).matches ?? window.innerWidth >= 769;
  }

  function scheduleNowPlayingMarqueeRefreshAfterResize() {
    if (marqueeResizeTimer !== null) clearTimeout(marqueeResizeTimer);

    marqueeResizeTimer = window.setTimeout(() => {
      marqueeResizeTimer = null;
      refreshNowPlayingMarquee();
    }, MARQUEE_RESIZE_SETTLE_MS);
  }

  function refreshNowPlayingMarquee(fallbackLabel) {
    if (marqueeRefreshFrame !== null) {
      cancelAnimationFrame(marqueeRefreshFrame);
      marqueeRefreshFrame = null;
    }

    const label = getNowPlayingLabel(fallbackLabel);
    nowPlayingTitle.dataset.nowPlayingMarqueeLabel = label;
    renderPlainNowPlayingLabel(label);

    marqueeRefreshFrame = requestAnimationFrame(() => {
      marqueeRefreshFrame = null;

      const availableWidth = nowPlayingTitle.clientWidth;
      const textWidth = nowPlayingTitle.scrollWidth;
      lastMeasuredTitleWidth = availableWidth;

      if (!availableWidth || textWidth <= availableWidth + 1) return;
      if (typeof nowPlayingTitle.animate !== "function") return;

      const gap = Math.max(48, Math.round(availableWidth * 0.18));
      const track = document.createElement("span");
      const firstText = document.createElement("span");
      const secondText = document.createElement("span");

      firstText.className = "now-playing-marquee-text";
      secondText.className = "now-playing-marquee-text";
      firstText.textContent = label;
      secondText.textContent = label;
      secondText.setAttribute("aria-hidden", "true");

      track.className = "now-playing-marquee-track";
      track.style.columnGap = `${gap}px`;
      track.append(firstText, secondText);

      nowPlayingTitle.textContent = "";
      nowPlayingTitle.classList.add("now-playing-marquee");
      nowPlayingTitle.appendChild(track);

      requestAnimationFrame(() => {
        const distance = Math.ceil(firstText.getBoundingClientRect().width + gap);
        if (distance > 0) startNowPlayingMarquee(track, distance);
      });
    });
  }

  window.NowPlayingMarquee = Object.freeze({
    refresh: refreshNowPlayingMarquee
  });

  const actions = document.querySelector(".player-window-actions") || document.createElement("div");
  actions.className = "player-window-actions";
  if (!actions.isConnected) playerStageDock.prepend(actions);

  const collapseButton = document.createElement("button");
  collapseButton.id = "collapsePlayerBtn";
  collapseButton.type = "button";
  collapseButton.className = "player-window-button";

  closeButton.className = "player-window-icon-button";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "プレイヤーを閉じる");

  const windowChrome = document.createElement("div");
  windowChrome.className = "player-window-chrome";
  windowChrome.append(collapseButton, closeButton);
  actions.prepend(windowChrome);

  if (playerFrameWrapper) {
    playerFrameWrapper.classList.remove("shadow-lg");
  }

  function isPlayerVisible() {
    return getComputedStyle(fixedPlayer).display !== "none";
  }

  function isCollapsed() {
    return fixedPlayer.classList.contains("is-collapsed");
  }

  const WINDOW_CHROME_HIDE_DELAY_MS = 2600;
  const WINDOW_CHROME_FADE_MS = 180;
  let windowChromeHideTimer = null;
  let windowChromeFadeTimer = null;
  let isHandleInteractionActive = false;
  let isPlayerSurfaceHovered = false;

  function clearWindowChromeTimers() {
    if (windowChromeHideTimer !== null) {
      clearTimeout(windowChromeHideTimer);
      windowChromeHideTimer = null;
    }
    if (windowChromeFadeTimer !== null) {
      clearTimeout(windowChromeFadeTimer);
      windowChromeFadeTimer = null;
    }
  }

  function shouldKeepWindowChromeVisible() {
    const activeElement = document.activeElement;
    const hasKeyboardFocus = Boolean(
      activeElement &&
      (actions.contains(activeElement) || activeElement === document.getElementById("playerResizeHandle")) &&
      activeElement.matches(":focus-visible")
    );

    return isCollapsed() ||
      document.body.classList.contains("is-playback-queue-open") ||
      isHandleInteractionActive ||
      isPlayerSurfaceHovered ||
      hasKeyboardFocus;
  }

  function hideWindowChrome(options = {}) {
    const { immediate = false, force = false } = options;
    clearWindowChromeTimers();

    if (!force && shouldKeepWindowChromeVisible()) return;

    if (immediate) {
      windowChrome.classList.add("is-fading");
      windowChrome.hidden = true;
      return;
    }

    windowChrome.classList.add("is-fading");
    windowChromeFadeTimer = window.setTimeout(() => {
      windowChromeFadeTimer = null;
      if (!shouldKeepWindowChromeVisible()) {
        windowChrome.hidden = true;
      } else {
        windowChrome.classList.remove("is-fading");
      }
    }, WINDOW_CHROME_FADE_MS);
  }

  function scheduleWindowChromeHide() {
    if (!isPlayerVisible() || shouldKeepWindowChromeVisible()) return;
    if (windowChromeHideTimer !== null) clearTimeout(windowChromeHideTimer);

    windowChromeHideTimer = window.setTimeout(() => {
      windowChromeHideTimer = null;
      hideWindowChrome();
    }, WINDOW_CHROME_HIDE_DELAY_MS);
  }

  function showWindowChrome(options = {}) {
    const { autoHide = true } = options;
    clearWindowChromeTimers();
    windowChrome.hidden = false;
    requestAnimationFrame(() => {
      windowChrome.classList.remove("is-fading");
    });

    if (autoHide && !shouldKeepWindowChromeVisible()) {
      scheduleWindowChromeHide();
    }
  }

  function syncButtons() {
    const collapsed = isCollapsed();
    collapseButton.textContent = collapsed ? "▲" : "▼";
    collapseButton.title = collapsed ? "開く" : "小さくする";
    collapseButton.setAttribute(
      "aria-label",
      collapsed ? "プレイヤーを開く" : "プレイヤーを小さくする"
    );
  }

  function setMiniBarPadding() {
    const h = nowPlayingWrapper.offsetHeight || 0;
    document.body.style.paddingBottom = `${h + 12}px`;
  }

  function readjustExpandedPlayer() {
    if (typeof window.adjustFixedPlayerBottom === "function") {
      window.adjustFixedPlayerBottom();
    } else {
      window.dispatchEvent(new Event("resize"));
    }
  }

  function showMiniBarIfPlaying() {
    if (!isPlayerVisible()) return;

    nowPlayingWrapper.classList.remove("hidden");
    refreshNowPlayingMarquee();

    if (isCollapsed()) {
      setMiniBarPadding();
    } else {
      readjustExpandedPlayer();
    }

    syncButtons();
    showWindowChrome({ autoHide: !isCollapsed() });
  }

  function collapsePlayer() {
    if (!isPlayerVisible()) return;

    isPlayerSurfaceHovered = false;
    nowPlayingWrapper.classList.remove("hidden");
    fixedPlayer.classList.add("is-collapsed");
    refreshNowPlayingMarquee();
    syncButtons();
    setMiniBarPadding();
    if (document.body.classList.contains("is-playback-queue-open")) readjustExpandedPlayer();
    showWindowChrome({ autoHide: false });
  }

  function restorePlayer() {
    fixedPlayer.classList.remove("is-collapsed");
    refreshNowPlayingMarquee();
    syncButtons();
    readjustExpandedPlayer();
    showWindowChrome();
  }

  function togglePlayerSize() {
    if (isCollapsed()) {
      restorePlayer();
    } else {
      collapsePlayer();
    }
  }

  function hideMiniBar() {
    isPlayerSurfaceHovered = false;
    cancelNowPlayingMarquee();
    fixedPlayer.classList.remove("is-collapsed");
    nowPlayingWrapper.classList.add("hidden");
    document.body.style.paddingBottom = "0px";
    syncButtons();
    hideWindowChrome({ immediate: true, force: true });
  }

  collapseButton.addEventListener("click", togglePlayerSize);
  closeButton.addEventListener("click", hideMiniBar);
  fixedPlayer.addEventListener("playback-queue-visibility-change", () => {
    if (!isPlayerVisible()) return;
    if (document.body.classList.contains("is-playback-queue-open")) {
      showWindowChrome({ autoHide: false });
    } else {
      scheduleWindowChromeHide();
    }
  });

  const resizeHandle = document.getElementById("playerResizeHandle");
  const revealWindowChrome = () => showWindowChrome({ autoHide: false });
  const releaseWindowChrome = () => scheduleWindowChromeHide();
  const revealFromPlayerSurface = event => {
    if (event.pointerType && event.pointerType !== "mouse") return;
    isPlayerSurfaceHovered = true;
    revealWindowChrome();
  };
  const releaseFromPlayerSurface = event => {
    if (event.pointerType && event.pointerType !== "mouse") return;
    isPlayerSurfaceHovered = false;
    releaseWindowChrome();
  };

  playerFrameWrapper?.addEventListener("pointerenter", revealFromPlayerSurface);
  playerFrameWrapper?.addEventListener("pointerleave", releaseFromPlayerSurface);

  resizeHandle?.addEventListener("pointerenter", revealWindowChrome);
  resizeHandle?.addEventListener("pointerleave", releaseWindowChrome);
  windowChrome.addEventListener("pointerenter", revealWindowChrome);
  windowChrome.addEventListener("pointerleave", releaseWindowChrome);

  [resizeHandle, windowChrome].filter(Boolean).forEach(element => {
    element.addEventListener("focusin", revealWindowChrome);
    element.addEventListener("focusout", () => {
      window.setTimeout(releaseWindowChrome, 0);
    });
  });

  [fixedPlayer, nowPlayingWrapper].forEach(element => {
    element.addEventListener("focusout", () => {
      window.setTimeout(() => {
        const activeElement = document.activeElement;
        if (
          !fixedPlayer.contains(activeElement) &&
          !nowPlayingWrapper.contains(activeElement)
        ) {
          scheduleWindowChromeHide();
        }
      }, 0);
    });
  });

  document.addEventListener("keydown", event => {
    const activeElement = document.activeElement;
    const isPlayerKeyboardContext = Boolean(
      activeElement &&
      (nowPlayingWrapper.contains(activeElement) || fixedPlayer.contains(activeElement))
    );

    if (event.key === "Tab" && isPlayerVisible() && isPlayerKeyboardContext) {
      showWindowChrome({ autoHide: false });
    }
  });

  fixedPlayer.addEventListener("player-handle-interaction-start", () => {
    isHandleInteractionActive = true;
    showWindowChrome({ autoHide: false });
  });

  fixedPlayer.addEventListener("player-handle-interaction-end", () => {
    isHandleInteractionActive = false;
    scheduleWindowChromeHide();
  });

  nowPlayingWrapper.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse") return;
    showWindowChrome();
  });

  fixedPlayer.addEventListener("player-media-state-change", () => {
    const isTouchLikeEnvironment = window.matchMedia?.(
      "(hover: none), (pointer: coarse)"
    )?.matches;
    if (!isPlayerVisible() || !isTouchLikeEnvironment) return;
    showWindowChrome();
  });

  let observedPlayerVisible = isPlayerVisible();
  let observedCollapsed = isCollapsed();
  const observer = new MutationObserver(() => {
    const playerVisible = isPlayerVisible();
    const collapsed = isCollapsed();
    const visibilityChanged = playerVisible !== observedPlayerVisible;
    const collapsedChanged = collapsed !== observedCollapsed;

    observedPlayerVisible = playerVisible;
    observedCollapsed = collapsed;

    if (!playerVisible || collapsed) isPlayerSurfaceHovered = false;

    if (visibilityChanged || collapsedChanged) {
      showMiniBarIfPlaying();
    }
  });
  observer.observe(fixedPlayer, {
    attributes: true,
    attributeFilter: ["class", "style"]
  });

  window.addEventListener("resize", () => {
    if (isCollapsed()) setMiniBarPadding();
    if (isDesktopNowPlayingLayout()) {
      scheduleNowPlayingMarqueeRefreshAfterResize();
    } else {
      refreshNowPlayingMarquee();
    }
  });

  if ("ResizeObserver" in window) {
    const titleResizeObserver = new ResizeObserver(() => {
      const currentWidth = nowPlayingTitle.clientWidth;
      if (Math.abs(currentWidth - lastMeasuredTitleWidth) < 1) return;
      if (isDesktopNowPlayingLayout()) {
        scheduleNowPlayingMarqueeRefreshAfterResize();
      } else {
        refreshNowPlayingMarquee();
      }
    });
    titleResizeObserver.observe(nowPlayingTitle);
  }

  syncButtons();
  refreshNowPlayingMarquee();
})();

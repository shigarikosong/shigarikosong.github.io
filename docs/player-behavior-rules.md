# Player Behavior Rules

## 1. Purpose

This document summarizes the state management rules for player behavior.

When changing player, random playback, repeat, previous/next, keyboard shortcut, or automatic continuous playback behavior, follow the direction in this document first. This is a developer note for maintainers and Codex, not a user-facing help page.

## 2. Main Target Features

This document covers:

- Fixed player
- YouTube player
- TikTok embed
- Now playing display
- Play / pause control
- Previous / next
- `Shift + A` / `Shift + D` keyboard shortcuts
- Random playback
- Random queue
- Repeat
- Automatic continuous playback
- Player size adjustment
- Closing and restoring the player

## 3. Main State

### `allVideos`

All loaded video data.

### `currentFilteredVideos`

The current video list after search, tag filtering, and exclusion filtering.

### `nowPlayingKey`

The key identifying the currently playing video entry.

### `randomPlayQueue`

The shuffled queue used for random playback.

### `hasRandomQueueSession`

Whether a shuffle queue session has started, even if it has no remaining tracks.

### `REPEAT_MODE_KEY`

The localStorage key for the repeat mode.

### `RANDOM_MODE_KEY`

The localStorage key for random mode.

### `LEGACY_RANDOM_AUTO_PLAY_KEY`

Compatibility key for the old random auto-play setting.

## 4. Playback Target List Rules

Normal playback should use `currentFilteredVideos` when available, and fall back to `allVideos` when needed.

The visible list after search, tag filtering, and exclusion filtering is the basis for previous/next and random playback.

External-only music entries stay in the visible list but are excluded from previous/next, auto-advance, shuffle, and queue candidates. An optional music link on an embedded video does not change its playback eligibility. Full-version prompts only lead to entries playable by the embedded player.

Sequential automatic advance excludes TikTok; shuffle includes TikTok.

Manual random playback should follow the current behavior and target the currently visible list.

When the random playback target list is empty, random playback should not start and should not call playback with an undefined video.

## 5. `getVideoKey()` / `nowPlayingKey` Rules

Video entries are identified by combining `videoId` and the start seconds.

Entries with the same `videoId` but different `start` values are treated as separate entries.

The currently playing state is determined by comparing:

```js
nowPlayingKey === getVideoKey(video)
```

If this key format changes, check the impact on:

- Now playing display
- Previous/next movement
- Random queue
- Scroll and highlight behavior

## 5.1 Play / Pause Control Rules

The fixed player play / pause button controls YouTube through the YouTube IFrame Player API and TikTok through the official Embed Player messaging API.

- Keep a separate playback-intent flag for whether YouTube playback has been requested.
- `PLAYING` sets the playback intent and shows the pause icon and label.
- `PAUSED`, `ENDED`, and `CUED` clear the playback intent and show the play icon and label.
- `BUFFERING` and `UNSTARTED` preserve the current playback intent and do not change the icon by themselves.
- YouTube `onStateChange` is the source of truth, including changes made inside the embedded YouTube player.
- The control remains available while the player window is collapsed.
- Closing the player resets the control to its unavailable play state.
- TikTok keeps its own playback-intent flag. `onPlayerReady` confirms full readiness, while `onStateChange` keeps the icon synchronized with operations performed inside the embedded player.
- TikTok requests autoplay when manual play mode is off. If playback does not start, use the embedded play button. Manual play mode disables autoplay for TikTok as well.
- Before the first real TikTok playback state is observed, keep the fixed-player play button disabled and translucent without showing an additional notice.
- After TikTok reports `BUFFERING` or `PLAYING`, enable normal play / pause control from the fixed player. Keep it available for subsequent pauses, resumes, and playback completion.
- Recognize TikTok player events by the official `x-tiktok-player` message marker. Internal player frames may relay events without using the outer iframe window as `event.source`.
- TikTok `PLAYING` shows pause, `PAUSED` / `ENDED` show play, and `BUFFERING` / `INIT` preserve the current playback intent.
- Do not optimistically change the TikTok icon after posting a command. Only a real `onStateChange` updates the control.
- TikTok's end event uses the existing Repeat / Random transition policy. Failed autoplay is not skipped automatically.
- Manual play test mode still cues the selected YouTube video. The fixed player control may start it, while the native YouTube play button remains available for the intended manual-play check.

## 6. Previous / Next Rules

Previous / next should move through the current visible list.

- Random OFF next without a session queue: move to the next video in the visible list.
- Random ON manual next: retrace playback history after going back, then use the random queue once forward history is exhausted.
- Random OFF previous without a session queue: move to the previous video in the visible list.
- Random ON previous: return to the previously played video from playback history. Disable the button at the beginning of history without falling back to the visible list; forward history remains available.
- If random history leads to a video outside the current visible list, keep playback and scroll to the filtered-out notice.
- In shuffle mode, automatic advance retraces forward history just like manual Next. Selecting a different video directly starts a new path while preserving the remaining queue; closing the player clears the session.
- At the list edge, keep the current looping behavior.

Button handling and keyboard shortcut handling should not diverge. Keyboard shortcuts should call the same button behavior or shared functions.

## 7. Keyboard Shortcut Rules

Current shortcuts:

- `Shift + A`: previous song
- `Shift + D`: next song

Shortcut handling should use the existing previous/next button behavior or the same shared functions.

Do not create separate shortcut-only playback logic.

Shortcuts are disabled when focus is inside:

- `input`
- `textarea`
- `select`
- `contenteditable`

Shortcuts are also disabled when other modifier keys are pressed:

- Ctrl
- Alt
- Meta

Previous/next shortcuts are also disabled while a modal dialog is open; keyboard interaction inside a dialog must not operate the background player. Existing playback may continue.

Do not try to force support for cases the browser cannot reliably expose, such as focus inside the YouTube iframe.

## 8. Random Playback Rules

- The list-level Random button starts a new shuffle session from the current filtered list. It resets history and picks a current video plus up to ten distinct upcoming videos. A first manual card selection does not create a queue; shuffle advance can initialize one on demand.
- Planned tracks keep their order across filter changes. Newly added tracks come only from the current filtered list, even when recycling previously played tracks. A filter change alone does not refill the queue. Refresh replaces everything after the current video from the current nonempty filtered list, including the forward history after rewinding. The current video and the history before it stay in place.
- Refill at the tail, preferring unplayed videos, then videos outside the most recent ten history entries, then older entries among those ten. Do not include the current video or repeat a video to fill slots. If no other eligible video exists, shuffle does not advance.
- A directly selected queued video is removed from upcoming and the slot is refilled at the tail. Other scheduled videos retain their order.
- The panel shows up to 100 past entries, the current video, and up to ten upcoming entries, including forward history first. Manual Previous / Next follow the session queue even with shuffle OFF. With shuffle OFF, automatic advance still follows the visible list. One-track repeat does not consume the queue.
- The panel height is based on 11 rows and capped by the viewport. Track count does not resize the panel; additional rows scroll inside it.
- Queue rows can be selected directly. Jumping ahead moves earlier entries into the dimmed history without playing them; the remaining order is unchanged. Selecting a history row rewinds the queue and preserves the forward path.
- While the queue is open, hide the page-top and now-playing jump buttons, countdown controls, and Full ver. prompt without changing their state or timers. Keep collapse/restore and close available. Collapsed controls dock to the left; overlay layouts reserve a separate strip above the playback bar for the controls.
- The queue stays open across resize. When the expanded video would overlap it on a wide screen, temporarily align the video left and scale it down only if it can retain its ratio and minimum embed size. Otherwise show the queue in front. Closing the queue restores the preferred size and position without altering storage or the collapsed state.

## 9. Repeat Rules

Repeat has three modes:

- `all`: all repeat
- `one`: one repeat
- `off`: repeat off

Display labels:

- `all`: `全曲リピート`
- `one`: `1曲リピート`
- `off`: `リピートOFF`

On video end:

- `off`: do nothing
- `one`: play the same video again
- `all` + random OFF: move to the next video
- `all` + random ON: move through forward history and the fixed shuffle queue

`PlaybackTransitionPolicy.getVideoEndTransition()` owns this decision. Both the native YouTube `ENDED` event and the end-time countdown should execute the resulting transition through the same path.

Sequential Repeat ALL transitions skip TikTok. Shuffle Repeat ALL, manual previous / next, and manual random playback can select TikTok from the visible list.

YouTube should autoplay for normal list title selection, previous / next, and manual random playback regardless of repeat mode.

For embed behavior testing, `manualPlayTestMode` can be enabled through `?manualPlay=1`, the info modal toggle, or the hidden `Ctrl + Alt/Option + Shift + M` shortcut. In that mode, every YouTube transition should cue the selected video without starting playback automatically, including Repeat ONE, Repeat ALL, random continuous playback, and end-based transitions. The selected repeat and random modes remain active, but the user must start each cued video with the native YouTube player button. Manual play mode takes priority over an explicit `autoplay: true` request.

YouTube API readiness is owned by `script.js`. If a video is selected before `YT.Player` is ready, retain only the latest pending `{ videoId, start, autoplay }` request and execute it once from the player `onReady` callback. Selecting TikTok, selecting invalid data, or closing the player must clear the pending YouTube request. Do not wrap `loadVideo()` or `onYouTubeIframeAPIReady` from a helper script.

`loadVideo()` is the single playback entry point. Keep validation and platform dispatch there, while YouTube loading, TikTok loading, monitor startup, and fixed-player teardown stay in their named lifecycle functions. Do not duplicate those platform-switch and cleanup steps at new call sites.

## 9.1 `start` / `end` Time Rules

`start` and `end` values in the JSON can use either plain seconds or timestamp text:

- `2894`
- `"2894"`
- `"48:14"`
- `"0:48:14"`
- `"00:48:14"`

These should all be treated as seconds when playback starts or when end-based continuous playback is checked.

`start` defaults to `0` when it is empty or invalid.

`end` is ignored when it is empty, invalid, or less than or equal to `start`.

`end` is used only when repeat mode is `all` and the current video is YouTube. During normal playback, reaching `end` should advance immediately using the same continuous playback direction as video end handling.

When a YouTube video has a valid `end`, repeat mode is `all`, and less than 10 seconds remain, the fixed player can show a countdown near the player window controls. Clicking the countdown advances immediately. Clicking `このまま再生` disables only that video's end-based auto-advance; repeat mode itself remains unchanged, and normal video-end handling still applies.

Pause and buffering freeze both the normal countdown and the overrun grace without hiding the displayed value. Resume from the same point when playback resumes, excluding the frozen time from grace. A seek made while paused is evaluated on resume.

If playback jumps past `end`, such as by a manual seek, do not advance immediately. Show a 10-second grace countdown, then advance when that countdown reaches `0秒`.

If the first time sample for a newly loaded row is already past `end`, also use the grace countdown. The YouTube API can briefly expose the previous video's time during a load transition, so an unconfirmed first sample must never skip the new row immediately.

If playback moves back before `end` during the grace countdown, the grace state should reset and return to the normal pre-end countdown rules:

- More than 10 seconds before `end`: hide the countdown.
- Within 10 seconds before `end`: show the normal pre-end countdown.

Changing repeat mode away from `all`, closing the player, or switching videos should reset the grace countdown state.

TikTok is not controlled by `end` and should not show the countdown UI.

`end-countdown-policy.js` owns the time-sample decision: normal countdown, seek/first-sample grace, seeking back, and whether to advance. `EndCountdownPolicy.evaluate()` takes the previous sample state, current playback seconds, end seconds, and current clock time, and returns the next state and display/advance decision without changing its input or accessing the DOM, timers, or player API.

`script.js` owns monitor timers, current-video identity, eligibility, the keep-playing choice, UI updates, and executing the shared playback transition. It resets sample state on video switch, close, or leaving Repeat ALL. Restarting monitoring for the same video may preserve an existing grace start time while clearing the previous playback sample.

`scripts/end-countdown-policy.test.mjs` covers the time boundaries. `scripts/app-integration.test.mjs` runs the actual playback entry and controls with a simulated YouTube API to cover readiness cancellation, filter/history transitions, automatic platform skipping, and countdown cleanup.

## 10. Full-Version Prompt

Any row can link to an existing full-version row through `full_number`.

Treat `full_number` as the explicit flag for showing the prompt. Only put `full_number` on rows where the full-version prompt should be available.

Normalize spreadsheet / JSON `number` and `full_number` as trimmed strings, exposed internally as `_number` and `_fullNumber`.

`full_button_text` can override the prompt button label on the source row. Normalize it as trimmed text and expose it internally as `_fullButtonText`. If it is empty, use `Full ver. を再生`.

A video is eligible only when:

- `_fullNumber` is not empty.
- `allVideos` contains a row whose `_number` matches `_fullNumber`.

When the prompt is clicked, play the matched existing row with `loadVideo(targetVideo, null)`. Use that row's own `videoId`, `start`, `end`, title, artist, and platform data. Do not add the full-version row to the visible list or clear filters automatically.

For YouTube, show the prompt when 10 seconds remain. Prefer the current video's `_endSeconds` when it exists; otherwise use the YouTube duration when available. If duration cannot be read, do not show the prompt.

For TikTok, show the prompt immediately for eligible videos because reliable current-time / duration monitoring is not available.

The full-version prompt and end-countdown controls may be visible together. Neither suppresses the other. Selecting the full version uses the normal video switch and clears the previous video's countdown.

After playing the full version, reuse the existing now-playing scroll behavior: scroll to the playing card when it is visible in the filtered list, otherwise scroll to the filtered-out notice / result area.

## 11. YouTube / TikTok Rules

YouTube uses the YouTube iframe API or YouTube embed.

Treat the YouTube player's `onReady` event, not merely creation of the `YT.Player` object, as the point when playback commands are safe. If a user selects a YouTube video before `onReady`, keep only the latest request and execute it once after readiness. Cancel that pending request when another platform is selected or the fixed player is closed.

YouTube can be used for automatic continuous playback.

TikTok uses the official Embed Player iframe at `https://www.tiktok.com/player/v1/{POST_ID}`.

TikTok can still be selected and played manually.

When adding another platform, explicitly decide whether it can be used for automatic continuous playback.

## 12. Player Stage And Size Rules

`playerStageDock` owns the current horizontal placement. `playerStage` owns the actual player width, while `playerFrameWrapper` owns the matching video height. Keep sizing separate from placement so position changes do not need to rewrite aspect-ratio logic.

When no horizontal position has been saved, place the player at the rightmost allowed position. Continue to prefer the normalized position stored in `playerHorizontalPosition` for returning users, and do not overwrite it merely because the default changes.

When switching between landscape and vertical videos, apply the new stage dimensions before loading the next embed, then reapply them after layout settles. This prevents the previous video's aspect ratio from remaining visible during the transition.

The preferred player size is stored in localStorage as `playerSizePreference`. Treat the old `playerHeightPx` value as a migration source when the new key is absent. The preference normally behaves like a requested height, but values below the 200px landscape height boundary represent the compact-width range. Switching media layout or clamping to the current viewport must not overwrite the preference.

Regular YouTube videos use 16:9. YouTube Shorts and TikTok use 9:16 when the viewport can accommodate it. A YouTube row may explicitly override the automatic Shorts-based choice with `player_aspect` set to `9:16`, `16:9`, or `1:1`; blank and unsupported values fall back to the automatic rule. TikTok remains vertical. A square frame keeps equal width and height, with a 200px minimum when space permits, and does not crop padding inside the YouTube embed.

Regular 16:9 YouTube players keep their ratio down to about 356 x 200 pixels. Below that point, keep the iframe height at 200px while reducing its width to a 200 x 200 minimum. Internal YouTube letterboxing is acceptable in this deliberate compact range. Preserve the compact width after reload and media-layout changes.

On both desktop and mobile, a vertical player may be reduced below the 200px-wide 9:16 minimum down to a 200 x 200 compact fallback. Keep the width at 200px while the height moves between 356px and 200px, accepting internal player whitespace at this deliberately compact size. Preserve that compact size when the viewport changes between narrow and wide layouts.

YouTube viewports should remain at least 200 x 200 pixels when space permits. For 9:16 media this normally means a minimum rendered height of about 356 pixels. When the available viewport cannot satisfy both the ratio and minimum size, keep the player on screen and allow only the necessary ratio fallback.

Calculate the final width and height from both the available viewport height and the fixed-player content width. Recalculate on window resize, `orientationchange`, and `visualViewport` resize without changing playback state.

Keep the layout choice and final size calculation in `player-size-policy.js`. DOM measurement, localStorage persistence, stage positioning, iframe sizing, and drag interaction remain in `script.js`.

Keep YouTube, TikTok, iframe, frame wrapper, and stage dimensions aligned. When the YouTube IFrame API is ready, keep `ytPlayer.setSize(width, height)` synchronized with the wrapper.

The shared player handle activates horizontal and vertical movement independently after a small per-axis threshold. Vertical dragging changes the saved size preference; horizontal dragging changes its horizontal position. When both axes exceed their thresholds during the same gesture, resize and horizontal movement together without requiring the user to release the handle. Show the horizontal arrows only while the handle is active. Save horizontal placement as a normalized left-to-right value and clamp it after media-size, viewport, or orientation changes. Place the visible grip toward the left side of the player. On fine-pointer devices, let the full player top edge start the same drag operation without stretching the visible grip itself.

On touch devices, keep the interactive handle area wider than the visible grip but short of a full-width transparent strip. Use an activation threshold of about 8px, compared with the 7px mouse threshold, to favor responsive movement while still ignoring small finger jitter. A brief touch must preserve the current size preference. Batch mouse and touch coordinates through `requestAnimationFrame`, render at most once per frame, and persist size and position only when the interaction ends. Restore iframe pointer events and page scrolling on every end, cancel, blur, and visibility-change path.

The handle and expanded `.player-window-actions` follow the rendered player width and horizontal offset. Actions occupy a separate row above the frame and must not cover the embedded player. Long countdown and Full ver. controls remain usable within the moved player width and must not leave the viewport.

In expanded mode, group collapse / close as transient window chrome. Show it when the player opens, while a mouse pointer is over the video surface, upper handle, or visible window chrome, during handle interaction, and for keyboard navigation. On touch-oriented devices, also show it when the Now Playing area is touched or an actual YouTube / TikTok playback state change is reported. Do not place a transparent interception layer over either iframe. Fade the chrome after about 2.6 seconds of inactivity, then remove the group from layout and pointer interaction. Countdown and Full ver. controls are notifications and must not trigger or follow this auto-hide state. Interacting with a notification must not insert the transient chrome and move the notification before its click completes.

Right-align the full-version prompt before the countdown pair. Put both groups on one row when they fit the actual player width; otherwise wrap the countdown pair together below the full-version action. Keep collapse / close on a separate row above notifications, so revealing them does not move the notification row relative to the video. Measure the actual visible action height and reserve matching space above the frame so hidden controls never leave an empty row. Keep the minimum space required by the resize handle even when no action UI is visible. In collapsed mode, the actions grow upward from the playback bar. Raise the floating page-top / now-playing button stack only if its normal position would overlap notification buttons.

Transparent space around a narrow player must not intercept list interactions. Only the rendered stage and visible window-action controls should receive pointer input.

Collapsed mode hides the frame and resize handle while keeping restore and close actions visibly available at all times.

While resizing, temporarily disable iframe `pointer-events`.

During touch interaction, prevent accidental page scrolling where needed.

When changing player height behavior, also check fixed-player bottom offsets and scroll-position adjustments.

## 13. Now Playing Display Rules

`nowPlayingWrapper` / `nowPlayingTitle` display the current song label.

The same label should also be set on the `title` attribute.

The Now Playing row should stay one line and keep the fixed player height stable. If the label overflows, it may scroll horizontally after an idle delay; labels that fit should remain static with the usual ellipsis behavior.

The Now Playing text area may have its own dark-blue rounded background, but the fixed player background and control layout should remain unchanged. Keep the background on the outer text area so only the text moves during marquee scrolling.

The Now Playing text area should keep a stable outer width so previous/next/repeat/random controls do not shift when the label changes. Short labels should be centered inside that stable area; long labels should use ellipsis or marquee for overflow.

On desktop, browser resizing should not re-check the Now Playing overflow state every frame. Wait until resizing settles, then re-check after about 1000ms and restart the scroll from the beginning only if the label still overflows.

If there is a notice for the case where the currently playing video is no longer in the visible list, do not break that behavior.

The currently playing card should receive the `playing` class.

Closing the player should clear the current playing state and remove list highlights.

After clicking a tag inside a video-list card, scrolling should prefer the tapped source card after the list rerenders. If that card is no longer visible, scroll back near the result count or list top instead of jumping to the now playing card.

When there is a now playing state, a `♪` floating button can appear only while the now playing card is outside the viewport or filtered out. It should scroll back to the now playing card, or to the filtered-out notice/result count when the card is not in the visible list.

Now playing behavior can interact with scroll-position adjustment logic, so check those scripts when changing it.

## 14. Relationship With Exclusion Tag Rendering

`script.js` applies exclusion conditions before rendering the list and updating `currentFilteredVideos`.

PC, mobile, and video-card tag owners render include and exclusion styles explicitly through `FilterTagView`. Tag presentation should not be restored as a post-render button scan or by wrapping `renderVideoList()`.

When changing player behavior, keep `currentFilteredVideos` aligned with the actual visible list.

Sequential navigation and new shuffle selections use the visible list after exclusions. Tracks already planned for shuffle stay in place.

Also see [Filter Tag Rules](filter-tag-rules.md).

## 15. Checklist For Player Changes

Before merging player-related behavior changes, check:

- Normal click playback works.
- YouTube can play.
- TikTok can render.
- Previous / next move through the visible list.
- `Shift + A` / `Shift + D` behave the same as previous/next.
- Shortcuts do not fire while typing in `input`, `textarea`, `select`, or `contenteditable`.
- Random OFF next is sequential when no session queue exists.
- Random ON next follows the random queue.
- The random queue makes immediate repeats unlikely.
- `randomPlayQueue` resets after filter changes.
- Repeat OFF stops after video end.
- One repeat plays the same video again.
- All repeat moves to the next video.
- All repeat + random ON uses random automatic playback.
- Sequential automatic advance skips TikTok; shuffle can play it and continue after it ends.
- Closing/restoring the player still works.
- Player height adjustment still works on desktop and mobile.
- Now playing display and the `playing` class stay in sync.
- Behavior does not contradict [Filter Tag Rules](filter-tag-rules.md).

## 16. Out Of Scope For This Document Branch

This documentation branch should not change:

- Implementation behavior
- UI behavior
- Player behavior
- Keyboard shortcuts
- Random playback behavior
- Repeat behavior
- Tag behavior
- User-facing help pages

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadBrowserScript, toPlain } from './browser-script-test-utils.mjs';

const context = loadBrowserScript('player-size-policy.js');
const policy = context.PlayerSizePolicy;

test('キュー横では必要なときだけ比率を保って縮め、最低サイズで収まらなければ重ねる', () => {
  assert.deepEqual(toPlain(policy.fitAlongside({ width: 280, height: 200 }, 400)), {
    width: 280, height: 200
  });
  assert.deepEqual(toPlain(policy.fitAlongside({ width: 640, height: 360 }, 400)), {
    width: 400, height: 225
  });
  assert.equal(policy.fitAlongside({ width: 640, height: 360 }, 300), null);
  assert.equal(policy.fitAlongside({ width: 280, height: 500 }, 199), null);
});

test('動画属性から通常・Shorts・TikTokのレイアウトを選ぶ', () => {
  assert.equal(policy.resolveLayout({}), policy.LAYOUT_LANDSCAPE);
  assert.equal(policy.resolveLayout({ isShorts: true }), policy.LAYOUT_SHORTS);
  assert.equal(
    policy.resolveLayout({ isShorts: true, playerAspect: '16:9' }),
    policy.LAYOUT_LANDSCAPE
  );
  assert.equal(
    policy.resolveLayout({ playerAspect: '9:16' }),
    policy.LAYOUT_SHORTS
  );
  assert.equal(
    policy.resolveLayout({ isTikTok: true, playerAspect: '16:9' }),
    policy.LAYOUT_TIKTOK
  );
});

test('1:1指定は優先され、画面サイズによらず正方形を保つ', () => {
  const layout = policy.resolveLayout({ isShorts: true, playerAspect: '1:1' });
  assert.equal(layout, policy.LAYOUT_SQUARE);
  assert.equal(policy.resolveLayout({ isTikTok: true, playerAspect: '1:1' }), policy.LAYOUT_TIKTOK);
  for (const [preference, width, height, edge] of [
    [360, 1000, 800, 360], [360, 270, 800, 270], [360, 1000, 240, 240],
    [150, 1000, 800, 200], [360, 1000, 170, 170], [360, 170, 800, 170]
  ]) {
    assert.deepEqual(toPlain(policy.calculateSize(preference, layout, { width, height })),
      { width: edge, height: edge });
  }
});

test('通常動画は16:9を維持し、利用可能幅でクランプする', () => {
  assert.deepEqual(
    toPlain(policy.calculateSize(360, policy.LAYOUT_LANDSCAPE, {
      width: 1000,
      height: 800
    })),
    { width: 640, height: 360 }
  );

  assert.deepEqual(
    toPlain(policy.calculateSize(360, policy.LAYOUT_LANDSCAPE, {
      width: 500,
      height: 800
    })),
    { width: 500, height: 281 }
  );
});

test('通常動画は高さ200pxより下の希望値をcompact幅として扱う', () => {
  assert.deepEqual(
    toPlain(policy.calculateSize(150, policy.LAYOUT_LANDSCAPE, {
      width: 1000,
      height: 800
    })),
    { width: 267, height: 200 }
  );

  assert.deepEqual(
    toPlain(policy.calculateSize(0, policy.LAYOUT_LANDSCAPE, {
      width: 1000,
      height: 800
    })),
    { width: 200, height: 200 }
  );
});

test('縦動画は9:16と200px幅のcompact表示を使い分ける', () => {
  assert.deepEqual(
    toPlain(policy.calculateSize(400, policy.LAYOUT_SHORTS, {
      width: 1000,
      height: 800
    })),
    { width: 225, height: 400 }
  );

  assert.deepEqual(
    toPlain(policy.calculateSize(300, policy.LAYOUT_TIKTOK, {
      width: 1000,
      height: 800
    })),
    { width: 200, height: 300 }
  );

  assert.deepEqual(
    toPlain(policy.calculateSize(0, policy.LAYOUT_SHORTS, {
      width: 1000,
      height: 800
    })),
    { width: 200, height: 200 }
  );
});

test('200pxを確保できない画面では表示領域内へ収める', () => {
  assert.deepEqual(
    toPlain(policy.calculateSize(360, policy.LAYOUT_LANDSCAPE, {
      width: 180,
      height: 500
    })),
    { width: 180, height: 200 }
  );

  assert.deepEqual(
    toPlain(policy.calculateSize(360, policy.LAYOUT_LANDSCAPE, {
      width: 500,
      height: 160
    })),
    { width: 284, height: 160 }
  );
});

test('不正な希望サイズは既定値へ戻し、最小希望値を下回らない', () => {
  assert.equal(policy.clampSizePreference('invalid'), policy.DEFAULT_SIZE_PREFERENCE);
  assert.equal(policy.clampSizePreference(0), policy.MIN_SIZE_PREFERENCE);
});

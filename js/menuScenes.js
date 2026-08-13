// Title screen and arcade initials-entry scene. Browser-only glue (draws,
// and listens for pointer/keyboard) — same shape as scenes.js/bossScene.js:
// createXScene(game) -> { enter, update, render }.
//
// Flow seams, wired in main.js exactly like onLevelEnd/onBossContained:
//   title start     -> game.onTitleStart(game)     -> fresh run, level 1
//   initials submit  -> game.onInitialsSubmit(game) -> back to (updated) title
//
// No `window`/`document`/`fetch` at *import* time — the pointer/keyboard
// listeners are only attached once a scene's enter() actually runs in a
// browser, same discipline as input.js/audio.js.

import { LEVELS } from './levels.js';
import { drawSprite } from './sprites.js';
import { drawSky, outlinedText, drawMuteIcon, MUTE_HIT_BOX } from './render.js';
import {
  getLocalScores,
  saveLocalScore,
  getLastInitials,
  saveLastInitials,
  fetchTop10,
  submitScore,
  hasConfig,
} from './leaderboard.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { rankTitle } from './scoring.js';
import { ANIM_FRAME_TIME, dropActionInputs } from './sceneShared.js';

/** Maps config.js's flat consts to the `{url, key}` shape leaderboard.js expects. */
function sharedLeaderboardConfig() {
  return { url: SUPABASE_URL, key: SUPABASE_ANON_KEY };
}

const SCREEN_W = 320;
const SCREEN_H = 180;

/** Dusk sky for the menu screens — distinct from any level's daytime sky. */
const MENU_SKY = ['#1c2333', '#324066', '#4a5f8a'];

/** Deterministic-looking twinkle positions for the title's decorative shimmer. */
const SHIMMER_SEEDS = Array.from({ length: 10 }, (_, i) => i);

/** Top y of the scores panel/header — shared by drawBoard() and the retry tap target. */
const BOARD_TOP = 92;

/** Tap target for "retry the shared fetch", drawn right-aligned on the header row. */
const RETRY_HIT_BOX = { x: SCREEN_W - 96, y: BOARD_TOP - 2, w: 88, h: 10 };

/**
 * Maps a pointer event to internal 320x180 canvas coordinates. Identical math
 * to main.js's mute hit-test: getBoundingClientRect + scale into the fixed
 * internal resolution the canvas is drawn at (then stretched via CSS).
 */
function toCanvasCoords(e, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * SCREEN_W,
    y: ((e.clientY - rect.top) / rect.height) * SCREEN_H,
  };
}

function inBox(x, y, box) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

// ---------------------------------------------------------------------------
// Title
// ---------------------------------------------------------------------------

export function createTitleScene(game) {
  let worldTime = 0;
  let catAnimTime = 0;
  let board = [];
  // 'local' covers both "haven't tried the shared fetch yet" and "fetch is
  // still pending" — in both cases we show the local board. 'shared' = fetch
  // succeeded, board holds the shared top-10. 'offline' = fetch failed/timed
  // out, board still holds the local top-10.
  let boardState = 'local';
  let started = false;
  let onPointerDown = null;
  // Whether a shared-leaderboard config is present at all. When it isn't,
  // there's no shared fetch to attempt or retry — the board is permanently
  // local, and no retry control can ever succeed, so it's never shown.
  let configured = false;
  // Bumped on every fetch kickoff (enter + each retry tap) so a slow/late
  // response from a superseded attempt can't clobber a newer one's result.
  let fetchSeq = 0;

  function refreshSharedBoard() {
    const seq = ++fetchSeq;
    fetchTop10(window.fetch.bind(window), sharedLeaderboardConfig()).then((result) => {
      if (started || seq !== fetchSeq) return; // scene left, or superseded by a newer retry
      if (result) {
        board = result;
        boardState = 'shared';
      } else {
        boardState = 'offline'; // board still holds the local list fetched on enter()
      }
    });
  }

  function attachListeners() {
    if (onPointerDown || !game.canvas) return;
    onPointerDown = (e) => {
      const { x, y } = toCanvasCoords(e, game.canvas);
      if (inBox(x, y, MUTE_HIT_BOX)) return; // main.js's own listener owns this tap
      if (configured && boardState === 'offline' && inBox(x, y, RETRY_HIT_BOX)) {
        boardState = 'local'; // back to "pending" while the retry is in flight
        refreshSharedBoard();
        return;
      }
      triggerStart();
    };
    game.canvas.addEventListener('pointerdown', onPointerDown);
  }

  function removeListeners() {
    if (onPointerDown && game.canvas) {
      game.canvas.removeEventListener('pointerdown', onPointerDown);
    }
    onPointerDown = null;
  }

  function triggerStart() {
    if (started) return; // mash-guard: only the first trigger fires
    started = true;
    removeListeners();
    game.onTitleStart?.(game);
  }

  function enter() {
    // Never inherit a press latched during whatever scene led here (initials,
    // or a fresh page load with nothing latched at all).
    dropActionInputs(game.input);
    if (game.input) game.input.consume('pause');
    worldTime = 0;
    catAnimTime = 0;
    started = false;
    board = getLocalScores(window.localStorage);
    boardState = 'local';
    configured = hasConfig(sharedLeaderboardConfig());
    // No config means no shared leaderboard exists to fetch or retry — stay
    // on the local board permanently rather than kick off a call that
    // fetchTop10 would just resolve to null anyway.
    if (configured) refreshSharedBoard();
    game.audio?.play('title');
    attachListeners();
  }

  function update(dt, input) {
    worldTime += dt;
    catAnimTime += dt;
    if (!started && (input.justPressed('jump') || input.justPressed('pounce'))) {
      triggerStart();
    }
    // Title never reads movement/pause; drop anything latched this frame so
    // it can't replay once the level scene mounts (mash-test hygiene).
    dropActionInputs(input);
    input.consume('pause');
  }

  function drawLogo(ctx) {
    ctx.save();
    ctx.translate(SCREEN_W / 2, 20);
    ctx.scale(1.7, 1.5);
    outlinedText(ctx, 'TALISKER', 0, 0, '#fdf6ec', 'center');
    ctx.restore();
    outlinedText(ctx, 'CEILING MARSHALL', SCREEN_W / 2, 34, '#e8c04a', 'center');
  }

  function drawShimmer(ctx) {
    const frame = Math.floor(worldTime / 0.2);
    for (const seed of SHIMMER_SEEDS) {
      // Render-only randomness: pure decoration, never read back for logic.
      const x = Math.round(((seed * 53 + frame * 7) % (SCREEN_W - 20)) + 10);
      const y = 44 + Math.round(((seed * 31 + frame * 3) % 30));
      drawSprite(ctx, 'reflection', frame + seed, x, y);
    }
  }

  function drawCat(ctx) {
    const frameTime = ANIM_FRAME_TIME.cat_idle;
    drawSprite(ctx, 'cat_idle', Math.floor(catAnimTime / frameTime), SCREEN_W / 2 - 12, 46);
  }

  function drawPrompt(ctx) {
    if (Math.floor(worldTime * 2) % 2 === 0) {
      outlinedText(ctx, 'TAP TO START', SCREEN_W / 2, 78, '#fdf6ec', 'center');
    }
  }

  function drawBoard(ctx) {
    const top = BOARD_TOP;
    ctx.save();
    ctx.fillStyle = 'rgba(20,22,30,0.55)';
    ctx.fillRect(8, top - 4, SCREEN_W - 16, SCREEN_H - top - 4);
    ctx.restore();

    // No config -> permanently local, labeled so it never implies a retry
    // could ever succeed. Configured-but-failed -> "offline" with a retry.
    // Configured-and-succeeded -> "shared", spelled out as text rather than
    // a glyph (see the retry note below on why: same tofu-font risk).
    const header = !configured
      ? 'LOCAL SCORES'
      : boardState === 'offline'
        ? 'OFFLINE SCORES'
        : boardState === 'shared'
          ? 'TOP SCORES SHARED'
          : 'TOP SCORES';
    outlinedText(ctx, header, SCREEN_W / 2, top, '#e8c04a', 'center');
    if (configured && boardState === 'offline') {
      // Plain text, no glyph: the canvas monospace font in some browsers
      // doesn't carry U+21BB (↻) and falls back to an unrelated-looking tofu
      // glyph, unlike the ▲▼◄► already used elsewhere on these screens.
      outlinedText(ctx, 'TAP TO RETRY', SCREEN_W - 8, top, '#b9b9c3', 'right');
    }

    if (board.length === 0) {
      outlinedText(ctx, 'NO SCORES YET', SCREEN_W / 2, top + 16, '#fdf6ec', 'center');
      outlinedText(ctx, 'BE THE FIRST, TALISKER BELIEVES IN YOU', SCREEN_W / 2, top + 28, '#fdf6ec', 'center');
      return;
    }

    board.forEach((entry, i) => {
      const y = top + 12 + i * 8;
      const rank = String(i + 1).padStart(2, ' ');
      const score = String(Math.floor(entry.score)).padStart(6, '0');
      let line = `${rank}. ${entry.name}  ${score}`;
      const title = rankTitle(i);
      if (title) line += `  ${title}`;
      outlinedText(ctx, line, 16, y, i === 0 ? '#e8c04a' : '#fdf6ec', 'left');
    });
  }

  function render(ctx) {
    drawSky(ctx, MENU_SKY);
    drawShimmer(ctx);
    drawLogo(ctx);
    drawCat(ctx);
    drawPrompt(ctx);
    drawBoard(ctx);
    drawMuteIcon(ctx, Boolean(game.audio?.muted));
  }

  return { enter, update, render };
}

// ---------------------------------------------------------------------------
// Initials entry
// ---------------------------------------------------------------------------

const LETTER_W = 24;
const LETTER_GAP = 16;
const LETTER_Y = 84;
const ARROW_H = 12;

function slotRects() {
  const totalW = 3 * LETTER_W + 2 * LETTER_GAP;
  const startX = (SCREEN_W - totalW) / 2;
  const rects = [];
  for (let i = 0; i < 3; i++) {
    const x = startX + i * (LETTER_W + LETTER_GAP);
    rects.push({
      slot: i,
      x,
      up: { x, y: LETTER_Y - ARROW_H - 2, w: LETTER_W, h: ARROW_H },
      down: { x, y: LETTER_Y + 16 + 2, w: LETTER_W, h: ARROW_H },
    });
  }
  return rects;
}

function cycleChar(ch, dir) {
  const code = ch.charCodeAt(0) - 65;
  return String.fromCharCode(((code + dir + 26) % 26) + 65);
}

/** Mirrors leaderboard.js's own top-10 cap (not exported there). */
const LOCAL_TOP10_SIZE = 10;

/**
 * Whether `score` would actually land in the local top-10 if saved right
 * now — i.e. whether "NEW HIGH SCORE!" is a true claim. A zero score never
 * qualifies (a run that banked nothing isn't a high score), and ties don't
 * bump an existing entry off a full board, matching saveLocalScore's own
 * stable-sort/slice behavior.
 */
function wouldEnterLocalTop10(storage, score) {
  if (!(score > 0)) return false;
  const existing = getLocalScores(storage);
  if (existing.length < LOCAL_TOP10_SIZE) return true;
  const lowest = existing[existing.length - 1].score;
  return score > lowest;
}

export function createInitialsScene(game) {
  let letters = ['A', 'A', 'A'];
  let slotIndex = 0;
  let worldTime = 0;
  let submitted = false;
  let onPointerDown = null;
  let onKeyDown = null;
  let isNewHighScore = false;

  function cycleLetter(slot, dir) {
    letters[slot] = cycleChar(letters[slot], dir);
    game.audio?.play('string');
  }

  function attachListeners() {
    if (!onPointerDown && game.canvas) {
      onPointerDown = (e) => {
        const { x, y } = toCanvasCoords(e, game.canvas);
        for (const r of slotRects()) {
          if (inBox(x, y, r.up)) {
            slotIndex = r.slot;
            cycleLetter(r.slot, 1);
            return;
          }
          if (inBox(x, y, r.down)) {
            slotIndex = r.slot;
            cycleLetter(r.slot, -1);
            return;
          }
        }
      };
      game.canvas.addEventListener('pointerdown', onPointerDown);
    }

    if (!onKeyDown) {
      // input.js has no up/down/enter actions (ArrowUp aliases to the
      // gameplay "jump" action, and ArrowDown/Enter aren't mapped at all), so
      // the picker owns these three keys directly rather than going through
      // game.input. ArrowUp still also latches input.js's "jump" (its own
      // window keydown listener runs first, since it was registered at
      // module load, before this one) — we immediately consume that phantom
      // latch here so ArrowUp only ever cycles the letter, never also
      // double-fires the jump-button confirm on the very same press.
      onKeyDown = (e) => {
        if (e.code === 'ArrowUp') {
          e.preventDefault();
          cycleLetter(slotIndex, 1);
          game.input?.consume('jump');
        } else if (e.code === 'ArrowDown') {
          e.preventDefault();
          cycleLetter(slotIndex, -1);
        } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          submit();
        }
      };
      window.addEventListener('keydown', onKeyDown);
    }
  }

  /** Torn down the moment we leave (submit) — never left dangling on `window`. */
  function removeListeners() {
    if (onPointerDown && game.canvas) game.canvas.removeEventListener('pointerdown', onPointerDown);
    onPointerDown = null;
    if (onKeyDown) window.removeEventListener('keydown', onKeyDown);
    onKeyDown = null;
  }

  function submit() {
    if (submitted) return; // mash-guard: Enter/jump mashed at once only fires once
    submitted = true;
    removeListeners();

    const name = letters.join('');
    saveLastInitials(window.localStorage, name);
    // A zero-point run has nothing worth remembering — don't let it occupy a
    // local top-10 slot (or displace a real score once the board fills up).
    if (game.score.points > 0) {
      saveLocalScore(window.localStorage, { name, score: game.score.points });
    }
    // Fire-and-forget: posts the same entry to the shared Supabase
    // leaderboard, independent of the local save above (and its score>0
    // guard) — submitScore resolves false (never throws/rejects) on any
    // failure (empty config, network, timeout), so there's nothing to await
    // or catch here, and the title screen's own fetch will show the new
    // score if this lands.
    submitScore(window.fetch.bind(window), sharedLeaderboardConfig(), { name, score: game.score.points });
    game.audio?.play('fanfare');
    game.onInitialsSubmit?.(game);
  }

  function enter() {
    dropActionInputs(game.input);
    // dropActionInputs only drops jump/pounce. This scene is the first to
    // ever read left/right justPressed (every gameplay scene only reads
    // their held state), so a left/right press latched during ordinary
    // platforming — released well before the run ended — would otherwise
    // survive untouched and fire as a phantom slot-shift on this scene's
    // very first frame. Drop it explicitly.
    if (game.input) {
      game.input.consume('left');
      game.input.consume('right');
      game.input.consume('pause');
    }
    letters = getLastInitials(window.localStorage).split('');
    slotIndex = 0;
    worldTime = 0;
    submitted = false;
    // Computed once against the board as it stands before this run's score
    // is saved, so the heading never claims a "high score" the board itself
    // won't actually reflect.
    isNewHighScore = wouldEnterLocalTop10(window.localStorage, game.score.points);
    attachListeners();
  }

  function update(dt, input) {
    worldTime += dt;
    if (submitted) return; // scene is about to be swapped out by main.js

    if (input.justPressed('left')) {
      input.consume('left');
      slotIndex = (slotIndex + 2) % 3;
    }
    if (input.justPressed('right')) {
      input.consume('right');
      slotIndex = (slotIndex + 1) % 3;
    }
    if (input.justPressed('jump')) {
      input.consume('jump');
      submit();
    }
    // Nothing else here reads movement/pounce/pause; drop it so it can't
    // replay once the title scene mounts.
    dropActionInputs(input);
    input.consume('pause');
  }

  function render(ctx) {
    drawSky(ctx, MENU_SKY);
    outlinedText(ctx, isNewHighScore ? 'NEW HIGH SCORE!' : 'RUN COMPLETE', SCREEN_W / 2, 20, '#e8c04a', 'center');
    outlinedText(ctx, String(Math.floor(game.score.points)).padStart(6, '0'), SCREEN_W / 2, 32, '#fdf6ec', 'center');
    outlinedText(ctx, 'ENTER YOUR INITIALS', SCREEN_W / 2, 58, '#fdf6ec', 'center');

    const blink = Math.floor(worldTime * 3) % 2 === 0;
    for (const r of slotRects()) {
      const active = r.slot === slotIndex;
      if (active) {
        outlinedText(ctx, '▲', r.x + LETTER_W / 2, r.up.y, '#e8c04a', 'center');
        outlinedText(ctx, '▼', r.x + LETTER_W / 2, r.down.y, '#e8c04a', 'center');
      }
      const color = active && !blink ? '#20242e' : active ? '#e8c04a' : '#fdf6ec';
      ctx.save();
      ctx.translate(r.x + LETTER_W / 2, LETTER_Y);
      ctx.scale(1.6, 1.6);
      outlinedText(ctx, letters[r.slot], 0, 0, color, 'center');
      ctx.restore();
      if (active) {
        ctx.fillStyle = '#e8c04a';
        ctx.fillRect(r.x + 2, LETTER_Y + 14, LETTER_W - 4, 1);
      }
    }

    outlinedText(ctx, '◄ ► SELECT', SCREEN_W / 2, 140, '#b9b9c3', 'center');
    outlinedText(ctx, '▲ ▼ CHANGE LETTER', SCREEN_W / 2, 150, '#b9b9c3', 'center');
    outlinedText(ctx, 'ENTER / JUMP TO CONFIRM', SCREEN_W / 2, 160, '#b9b9c3', 'center');

    drawMuteIcon(ctx, Boolean(game.audio?.muted));
  }

  return { enter, update, render };
}

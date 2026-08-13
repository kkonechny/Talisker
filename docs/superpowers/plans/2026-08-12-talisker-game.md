# Talisker: Ceiling Marshall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a phone-first 16-bit side-scrolling platformer starring Talisker the flame point Siamese cat, with 3 Vancouver levels, 3 containable light-reflection bosses, and a shared Supabase leaderboard, hosted on GitHub Pages.

**Architecture:** Hand-rolled HTML5 canvas game, no frameworks and no build step. ES modules loaded directly by the browser; pure-logic modules (physics, scoring, string meter, leaderboard client, level data) are import-safe in Node so they get real unit tests via `node --test`. Rendering/audio/input modules are browser-only and verified through in-browser playtesting.

**Tech Stack:** Vanilla JS (ES modules), Canvas 2D, WebAudio, `node:test` (Node ≥18) for unit tests, Supabase REST (free tier) for scores, GitHub Pages for hosting.

## Global Constraints

- No frameworks, no bundler, no build step: `index.html` + `js/*.js` ES modules only.
- Fixed internal resolution **320×180**, scaled to fit the screen with `image-rendering: pixelated`; letterboxed; landscape prompt on portrait phones.
- Touch controls are primary (left/right pads bottom-left, jump + pounce buttons bottom-right); keyboard fully supported (Arrows/WASD, Space=jump, Shift or X=pounce).
- Boss intro banner text is exactly: `No one freak out...` (verbatim, with ellipsis).
- Game title: **Talisker: Ceiling Marshall**.
- Leaderboard rank titles: #1 `Ceiling Marshall`, #2 `Deputy of Reflections`, #3 `Sparkle Cadet` (ranks 4-10 have no title).
- No harsh game over: empty string meter → flop → respawn at last checkpoint, −250 points (score floors at 0).
- Game must remain fully playable with no network; leaderboard falls back to localStorage scores.
- Pure-logic modules must not reference `window`, `document`, or `fetch` at import time (Node-testable; `fetch` is injected).
- Commit after every task (at minimum).

## File Structure

```
index.html            — canvas, viewport meta, touch UI overlay, module bootstrap
css/style.css         — fullscreen canvas scaling, pixelated rendering, touch buttons
js/config.js          — SUPABASE_URL / SUPABASE_ANON_KEY constants (empty strings until Task 10)
js/engine.js          — fixed-timestep loop, scene switching       (browser-only)
js/input.js           — keyboard + touch input → unified state     (browser-only)
js/sprites.js         — palette, pixel-art data, drawSprite        (browser-only draw, data pure)
js/audio.js           — WebAudio chiptune sfx, mute                (browser-only)
js/physics.js         — AABB body step, collision vs solids        (pure)
js/scoring.js         — points, combos, $50 double-window, ranks   (pure)
js/stringMeter.js     — nourishment meter drain/refill/flop        (pure)
js/entities.js        — reflections (flee AI), string, bills, hazards (pure update logic)
js/levels.js          — 3 level definitions: solids, spawns, checkpoints, parallax specs (pure data)
js/boss.js            — boss state machine: shrink-on-pounce, beams, containment (pure update logic)
js/leaderboard.js     — Supabase REST client (fetch injected), localStorage fallback (pure)
js/scenes.js          — title / level / boss / initials / gameover scenes (browser-only, glue)
js/main.js            — bootstrap: engine + input + scenes         (browser-only)
tests/physics.test.mjs
tests/scoring.test.mjs
tests/stringMeter.test.mjs
tests/entities.test.mjs
tests/levels.test.mjs
tests/boss.test.mjs
tests/leaderboard.test.mjs
```

---

### Task 1: Scaffold, engine loop, input

**Files:**
- Create: `index.html`, `css/style.css`, `js/config.js`, `js/engine.js`, `js/input.js`, `js/main.js`

**Interfaces:**
- Produces: `createEngine(canvas, input)` → `{ setScene(scene), start() }`; a scene is `{ enter?(), update(dt, input), render(ctx) }`, `dt` fixed at 1/60; the engine passes its `input` to every `scene.update`.
- Produces: `createInput(canvas)` → `{ state: {left,right,jump,pounce,pause}, justPressed(name), consume(name) }`. Keyboard: ArrowLeft/A=left, ArrowRight/D=right, Space/ArrowUp/W=jump, Shift/X=pounce, P/Escape=pause. Touch: four DOM buttons (`#btn-left`, `#btn-right`, `#btn-jump`, `#btn-pounce`) using pointer events (multi-touch safe: track active pointer ids per button).
- Produces: canvas is 320×180; CSS scales it to `min(100vw/320, 100vh/180)` integer-ish scale, centered on black; `image-rendering: pixelated`.

- [ ] **Step 1: Write `index.html`** — viewport meta (`width=device-width, initial-scale=1, user-scalable=no`), `<canvas id="game" width="320" height="180">`, touch button divs inside `#touch-ui`, `<div id="rotate-hint">Rotate your phone 📱↻</div>`, `<script type="module" src="js/main.js">`.
- [ ] **Step 2: Write `css/style.css`** — flex-center black body; canvas scaled via `transform: scale(var(--s))` set by JS resize handler; touch buttons ~64px circles, `opacity:.35`, bottom corners, `touch-action: none` on body; `#rotate-hint` shown only via `@media (orientation: portrait)` on coarse-pointer devices.
- [ ] **Step 3: Write `js/engine.js`** — `requestAnimationFrame` loop with accumulator; fixed `STEP = 1/60`; cap accumulated time at 0.25s; call `scene.update(STEP, input)` per step then `scene.render(ctx)` once per frame; `setScene` calls `scene.enter?.()`. Pause loop updates (not renders) when `document.hidden`.
- [ ] **Step 4: Write `js/input.js`** per the interface above.
- [ ] **Step 5: Write placeholder `js/main.js`** — boots engine with a test scene: gray sky fill, a moving square driven by input, FPS counter. Write `js/config.js` exporting `SUPABASE_URL = ''`, `SUPABASE_ANON_KEY = ''`.
- [ ] **Step 6: Verify in browser** — serve repo root (`python3 -m http.server 8080`), open `http://localhost:8080`: square moves with keyboard AND with touch buttons in a mobile-emulated viewport; canvas scales cleanly at desktop and 375×667 sizes.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: scaffold, fixed-timestep engine, unified input"`

### Task 2: Physics (pure) — TDD

**Files:**
- Create: `js/physics.js`, `tests/physics.test.mjs`

**Interfaces:**
- Produces constants: `GRAVITY = 900`, `MOVE_SPEED = 110`, `JUMP_VY = -320`, `POUNCE_VX = 220`, `POUNCE_VY = -140`, `MAX_FALL = 380`.
- Produces: `stepBody(body, dt, solids)` — `body = {x,y,w,h,vx,vy,onGround}`, `solids = [{x,y,w,h}]`. Applies gravity (clamped to MAX_FALL), integrates X then Y with axis-separated AABB resolution, sets `onGround` when landing, zeroes the blocked axis velocity. Mutates and returns `body`.
- Produces: `aabbOverlap(a, b)` → boolean.

- [ ] **Step 1: Write failing tests** in `tests/physics.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepBody, aabbOverlap, GRAVITY, MAX_FALL } from '../js/physics.js';

const ground = { x: 0, y: 100, w: 320, h: 16 };

test('gravity accelerates a falling body, clamped to MAX_FALL', () => {
  const b = { x: 10, y: 10, w: 8, h: 8, vx: 0, vy: 0, onGround: false };
  stepBody(b, 1 / 60, []);
  assert.ok(b.vy > 0 && b.vy <= GRAVITY / 60 + 1e-9);
  for (let i = 0; i < 600; i++) stepBody(b, 1 / 60, []);
  assert.equal(b.vy, MAX_FALL);
});

test('body lands on a solid: onGround true, vy zeroed, rests on top', () => {
  const b = { x: 10, y: 80, w: 8, h: 8, vx: 0, vy: 0, onGround: false };
  for (let i = 0; i < 120; i++) stepBody(b, 1 / 60, [ground]);
  assert.equal(b.onGround, true);
  assert.equal(b.vy, 0);
  assert.equal(b.y, ground.y - b.h);
});

test('horizontal motion is blocked by a wall', () => {
  const wall = { x: 40, y: 0, w: 16, h: 200 };
  const b = { x: 10, y: 92 - 8, w: 8, h: 8, vx: 200, vy: 0, onGround: true };
  for (let i = 0; i < 60; i++) stepBody(b, 1 / 60, [ground, wall]);
  assert.equal(b.x, wall.x - b.w);
  assert.equal(b.vx, 0);
});

test('aabbOverlap detects overlap and non-overlap', () => {
  assert.ok(aabbOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }));
  assert.ok(!aabbOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 5, h: 5 }));
});
```

- [ ] **Step 2: Run to verify failure** — `node --test tests/physics.test.mjs` → FAIL (module not found).
- [ ] **Step 3: Implement `js/physics.js`** minimal axis-separated AABB stepper satisfying the tests (integrate x, resolve against each overlapping solid by pushing to the nearer edge and zeroing vx; then same for y, setting `onGround = vy > 0` on downward resolution).
- [ ] **Step 4: Run tests** — `node --test tests/physics.test.mjs` → all PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: pure AABB physics with tests"`

### Task 3: Scoring, string meter (pure) — TDD

**Files:**
- Create: `js/scoring.js`, `tests/scoring.test.mjs`, `js/stringMeter.js`, `tests/stringMeter.test.mjs`

**Interfaces:**
- Produces `createScore()` → `{ points, combo, addCatch(), addBill(), addFlop(), addBossBonus(levelIndex), addTimeBonus(secondsRemaining), tick(dt), doubleActive() }`.
  - Catch: base 100 × combo multiplier (combo = consecutive catches within 4s of each other; multiplier = min(1 + 0.5×(combo−1), 4)); doubled while `doubleActive()`.
  - Bill: +500 (never doubled), starts a 10s double-score window.
  - Flop: −250, floor at 0, resets combo.
  - Boss bonus: 1000 × (levelIndex+1). Time bonus: 10 × secondsRemaining (level par time counts down; floor 0).
  - `tick(dt)` ages the combo window and double window.
- Produces `rankTitle(rankIndex)` → `'Ceiling Marshall' | 'Deputy of Reflections' | 'Sparkle Cadet' | ''` for 0,1,2,3+.
- Produces `createMeter()` → `{ value (0..100, starts 100), tick(dt) (drains 1.5/s), damage(n), refill(n), isEmpty() }` — clamped both ends.

- [ ] **Step 1: Write failing tests** in the two test files covering: single catch = 100; three rapid catches = 100+150+200; combo expires after >4s `tick`; bill = 500 and next catch doubled (e.g., 200 for combo-1 catch); flop floors at 0 and resets combo; `rankTitle` exact strings; meter drains at 1.5/s, clamps at 0 and 100, `isEmpty` flips.

```js
// tests/scoring.test.mjs (excerpt — write all listed cases)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScore, rankTitle } from '../js/scoring.js';

test('combo multiplies consecutive catches', () => {
  const s = createScore();
  s.addCatch(); s.addCatch(); s.addCatch();
  assert.equal(s.points, 100 + 150 + 200);
});

test('bill grants 500 and opens 10s double window', () => {
  const s = createScore();
  s.addBill();
  assert.equal(s.points, 500);
  assert.ok(s.doubleActive());
  s.addCatch();
  assert.equal(s.points, 700);
  for (let i = 0; i < 11 * 60; i++) s.tick(1 / 60);
  assert.ok(!s.doubleActive());
});

test('rank titles are exact', () => {
  assert.equal(rankTitle(0), 'Ceiling Marshall');
  assert.equal(rankTitle(1), 'Deputy of Reflections');
  assert.equal(rankTitle(2), 'Sparkle Cadet');
  assert.equal(rankTitle(5), '');
});
```

- [ ] **Step 2: Run to verify failure** — `node --test tests/scoring.test.mjs tests/stringMeter.test.mjs` → FAIL.
- [ ] **Step 3: Implement `js/scoring.js` and `js/stringMeter.js`** to spec above.
- [ ] **Step 4: Run tests** — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: scoring/combo/ranks and string meter with tests"`

### Task 4: Entities (pure logic) — TDD

**Files:**
- Create: `js/entities.js`, `tests/entities.test.mjs`

**Interfaces:**
- Consumes: `aabbOverlap` from `js/physics.js`.
- Produces factories, all returning objects with `{x,y,w,h,type,alive,update(dt, ctx)}` where `ctx = { player: {x,y,w,h}, rng: () => number }` (rng injected for testability):
  - `createReflection(x, y, homeR = 40)` — `type:'reflection'`, 6×6. Idle: drifts in a small circle around home point. When player within 48px: flees directly away at 90px/s but stays within `homeR` of home (so it's catchable by cornering). Catchable only while player is pouncing (scene handles that).
  - `createString(x, y)` — `type:'string'`, 10×6 pickup, static, refills 25.
  - `createBill(x, y)` — `type:'bill'`, 12×7, gentle sine bob (amplitude 3px, period 2s).
  - `createHazard(kind, x, y, patrolMin, patrolMax)` — kinds `'gull'|'raccoon'|'crow'|'cart'`; patrols horizontally between bounds at 40px/s (gull/crow bob ±6px sine); touching player costs 20 string (scene applies damage + 1s invulnerability).
- Produces: `HAZARD_DAMAGE = 20`, `STRING_REFILL = 25`.

- [ ] **Step 1: Write failing tests**: reflection stays put-ish when player far (moves < 2px net over 1s); flees away from a near player (distance to player increases over 0.5s); never exceeds `homeR` from home (simulate 10s with player parked nearby); hazard patrol reverses at bounds; bill bobs but `x` never changes.
- [ ] **Step 2: Run to verify failure** — `node --test tests/entities.test.mjs` → FAIL.
- [ ] **Step 3: Implement `js/entities.js`.**
- [ ] **Step 4: Run tests** — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: reflections/string/bills/hazards with tests"`

### Task 5: Sprites & palette

**Files:**
- Create: `js/sprites.js`

**Interfaces:**
- Produces: `PALETTE` — 16-color array (index 0 transparent): cream `#f6ead8`, warm white `#fdf6ec`, orange point `#d99a5b`, dark orange `#b5713a`, pink (nose/ears) `#f0a8a0`, blue (eyes) `#7ec8e3`, dark outline `#3a2f2a`, plus level accent colors (sky, sea, sunset, gray, green, gold, red, black, mid-gray).
- Produces: `SPRITES` — pixel data as arrays of strings, one char per pixel (hex digit = palette index, `.` = transparent). Talisker frames are **24×16** (chubby, wide): `cat_idle` (2 frames, tail flick), `cat_run` (4 frames), `cat_jump` (1), `cat_pounce` (1, stretched), `cat_flop` (1, on back), `cat_wiggle` (2, butt-wiggle), `cat_victory` (1, paw down). Items: `reflection` (2 frames, 6×6 sparkle), `string` (10×6), `bill` (12×7 pink-red bill with tiny portrait dot), `gull`/`crow` (2 frames, 12×10), `raccoon` (2 frames, 16×10), `cart` (16×12). Boss sprites are drawn procedurally in Task 7 (they scale).
- Produces: `drawSprite(ctx, name, frame, x, y, flip = false)` — renders at integer coords, caches each frame to an offscreen canvas on first use.

- [ ] **Step 1: Implement `drawSprite` + cache + `PALETTE`.**
- [ ] **Step 2: Author Talisker's frames** — chubby silhouette: round body 2/3 of width, small head with big triangular ears (pink inner), orange mask around eyes/nose per reference photo, blue 2px eyes, orange-ringed tail. Verify against the reference: cream body, orange points on ears/mask/tail, blue eyes, pink nose.
- [ ] **Step 3: Author item/hazard frames.**
- [ ] **Step 4: Verify in browser** — temporary sprite-sheet test scene in `main.js` rendering every frame at 3× scale; eyeball fidelity (chubby! sweet!), then remove test scene.
- [ ] **Step 5: Commit** — `git commit -am "feat: 16-bit pixel art for Talisker, items, hazards"`

### Task 6: Levels (pure data) + level scene (browser)

**Files:**
- Create: `js/levels.js`, `tests/levels.test.mjs`, `js/scenes.js` (level scene portion), rewrite `js/main.js`

**Interfaces:**
- Produces `LEVELS` — array of 3 objects `{ name, subtitle, widthPx, parTime, skyColors, parallax: [{color, amplitude, speed, kind}], solids: [{x,y,w,h}], platforms, spawns: {reflections: [[x,y]], strings: [[x,y]], bills: [[x,y]], hazards: [[kind,x,y,min,max]]}, checkpoints: [x], bossType }`.
  - L1 `Stanley Park Seawall` — widthPx 2400, parTime 120, ~20 reflections, 8 strings, 1 bill, gulls+puddle hazards, gentle gaps. `bossType:'prism'`.
  - L2 `Granville Island Market` — widthPx 2800, parTime 130, ~24 reflections, 7 strings, 1 bill, raccoons+carts, more verticality. `bossType:'disco'`.
  - L3 `English Bay Sunset` — widthPx 3200, parTime 140, ~28 reflections, 6 strings, 2 bills, crows+beams, tightest jumps. `bossType:'glare'`.
  - Parallax kinds: `'mountains'|'skyline'|'sea'|'trees'|'stalls'` rendered procedurally (layered sine silhouettes / rectangles), 3 layers per level at 0.2/0.5/0.8 scroll factors.
- Produces level scene in `js/scenes.js`: `createLevelScene(game, levelIndex)` — owns player body + state machine (idle/run/jump/pounce/flop/invuln), camera (player at 40% screen x, clamped), entity updates, pickups (string refill, bill), pounce-catch detection (player overlaps reflection while pouncing), hazard damage, checkpoint respawn on flop, HUD (score, string meter bar, level name), transitions to boss scene at level end (x > widthPx − 200).
- `game` shared object: `{ score, meter, levelIndex, audio, input }`.

- [ ] **Step 1: Write failing data-validation tests** in `tests/levels.test.mjs`: 3 levels; every spawn/checkpoint within `[0, widthPx]`; every level has ≥6 strings, ≥1 bill, ≥20 reflections − 2×levelIndex... (use the exact counts above); every level has a ground solid spanning start; `bossType` ∈ {prism, disco, glare}; par times exact; a reachability smoke check: consecutive solid top edges never require a jump higher than 64px or a gap wider than 96px along the main path (sort solids by x, compare neighbors).
- [ ] **Step 2: Run to verify failure**, then author `js/levels.js` until tests pass. `node --test tests/levels.test.mjs` → PASS.
- [ ] **Step 3: Build the level scene + camera + HUD in `js/scenes.js`; wire `main.js`** to boot into L1 with the real sprite animations (run cycle, jump, pounce arc, butt-wiggle when stationary near a reflection, flop on empty meter).
- [ ] **Step 4: Playtest L1 in browser** — keyboard and emulated touch: catch reflections (combo HUD pops), collect string/bill, take gull damage, deliberately starve to verify flop→checkpoint−250, reach level end.
- [ ] **Step 5: Commit** — `git commit -am "feat: 3 Vancouver levels (data+tests), level scene, camera, HUD"`

### Task 7: Boss framework + all 3 bosses — TDD (logic) + browser (feel)

**Files:**
- Create: `js/boss.js`, `tests/boss.test.mjs`; extend `js/scenes.js` with boss scene

**Interfaces:**
- Produces `createBoss(type, rng)` — `type ∈ 'prism'|'disco'|'glare'`; returns `{ type, x, y, size (starts 64, min 12), phase, beams: [{x,y,w,h,ttl}], vulnerable, contained, update(dt, playerBox), onPounce() }`.
  - Shared rules: `onPounce()` only counts when `vulnerable`; shrinks `size` by 12; below 16 → `contained = true`. Boss teleports/darts after each hit, `vulnerable` false during its attack phase.
  - `prism` (L1): slow horizontal drift, drops 1 vertical beam every 3s (telegraphed 0.8s), vulnerable 2s between attacks.
  - `disco` (L2): circles, sprays 4 radial beams every 2.5s, telegraph 0.6s, vulnerable 1.5s, spawns 2 fleeing minion sparkles per cycle (bonus catches).
  - `glare` (L3): sweeps a rotating beam every 2s, telegraph 0.5s, vulnerable 1.2s, darts twice as fast.
- Boss scene: arena (single screen, no scroll), boss intro sequence — screen dims, Talisker's eyes lock on, banner `No one freak out...` for 2s with jingle — then fight; beams damage string meter (20); pouncing a vulnerable boss triggers hit flash + shrink; on `contained`, victory animation (paw-trap + clink), boss bonus, next level or initials scene after L3.

- [ ] **Step 1: Write failing logic tests**: boss starts size 64, not contained; `onPounce()` while vulnerable shrinks by 12; while not vulnerable does nothing; 5 vulnerable pounces (64→4 → floor 12 rule: contained at <16) → `contained === true`; prism emits a beam within 3.2s of sim; beams expire (ttl); each type's cycle times match spec (simulate and assert timing windows).
- [ ] **Step 2: Run to verify failure**, implement `js/boss.js`, run — PASS: `node --test tests/boss.test.mjs`.
- [ ] **Step 3: Build boss scene** in `js/scenes.js` (procedural boss rendering: jagged light-blob polygon, type-tinted — prism=white/blue, disco=rainbow flicker, glare=orange/red; banner text exact).
- [ ] **Step 4: Playtest all 3 fights in browser** (add `?level=N&boss=1` URL param for direct testing); confirm banner text, patterns, containment victory, damage.
- [ ] **Step 5: Commit** — `git commit -am "feat: three containable reflection bosses with tests"`

### Task 8: Audio

**Files:**
- Create: `js/audio.js`; wire calls in `js/scenes.js`

**Interfaces:**
- Produces `createAudio()` → `{ play(name), toggleMute(), muted, unlock() }`. Names: `jump, pounce, catch, string, bill, hurt, flop, banner, hit, contain, fanfare, title`. All sounds synthesized (square/triangle oscillators + noise buffer for percussion, short envelopes; `contain` = descending arpeggio + "clink"; `fanfare` = 4-note major arpeggio). `unlock()` resumes the AudioContext — call on first pointer/key event (mobile autoplay policy).
- Mute button: top-right HUD tap target + `M` key, persisted in `localStorage['talisker_muted']`.

- [ ] **Step 1: Implement `js/audio.js`** (each sfx a small function scheduling oscillator envelopes).
- [ ] **Step 2: Wire into scenes** — every event above plays its sfx; mute toggle works and persists.
- [ ] **Step 3: Verify in browser** — sounds fire on mobile emulation after first touch; mute persists across reload.
- [ ] **Step 4: Commit** — `git commit -am "feat: WebAudio chiptune sfx with mute"`

### Task 9: Title, initials entry, local scores

**Files:**
- Extend: `js/scenes.js`; create local-score helpers inside `js/leaderboard.js` (pure part), `tests/leaderboard.test.mjs` (local part)

**Interfaces:**
- Produces in `js/leaderboard.js`: `getLocalScores(storage)` / `saveLocalScore(storage, {name, score})` — keeps top 10 sorted desc in `storage['talisker_scores']` (JSON). `storage` injected (localStorage in browser, plain object in tests).
- Title scene: logo text `TALISKER`, subtitle `CEILING MARSHALL`, idle Talisker animation, `TAP TO START`, leaderboard top-10 panel (rank title beside top 3), mute button.
- Initials scene (after L3 boss or on quit): arcade 3-letter picker — touch: per-letter up/down arrows; keyboard: arrows + Enter. Submits to leaderboard (Task 10) and local store, then shows final board with the player's row highlighted.

- [ ] **Step 1: Write failing tests** for local score helpers (insert sorts desc, truncates to 10, handles empty/corrupt JSON by resetting). Run → FAIL. `node --test tests/leaderboard.test.mjs`.
- [ ] **Step 2: Implement local-score helpers** → tests PASS.
- [ ] **Step 3: Build title + initials scenes**, wire full game flow: title → L1 → boss1 → L2 → boss2 → L3 → boss3 → initials → title (with updated board).
- [ ] **Step 4: Playtest the full loop in browser** (use a dev `?score=` shortcut to jump to initials with a fake score; remove after test).
- [ ] **Step 5: Commit** — `git commit -am "feat: title screen, arcade initials entry, local top-10"`

### Task 10: Shared leaderboard (Supabase) — TDD

**Files:**
- Extend: `js/leaderboard.js`, `tests/leaderboard.test.mjs`; modify `js/config.js`

**Interfaces:**
- Produces: `fetchTop10(fetchFn, cfg)` → `Promise<[{name, score}]>` — GET `${cfg.url}/rest/v1/scores?select=name,score&order=score.desc&limit=10` with `apikey`/`Authorization` headers; 3s timeout via `AbortController`; on any failure returns `null` (caller falls back to local).
- Produces: `submitScore(fetchFn, cfg, {name, score})` → `Promise<boolean>` — POST `${cfg.url}/rest/v1/scores`, body `{name, score}`; name coerced to `[A-Z]{3}`, score to integer 0..1_000_000; returns false on failure (caller saves locally either way).
- Scene behavior: title screen shows shared board when `fetchTop10` succeeds (with `☁` marker), local board otherwise (`offline scores` label + tap-to-retry).

- [ ] **Step 1: Write failing tests** with a mock `fetchFn` asserting: exact URL/headers/method/body; timeout abort produces `null`/`false`; non-2xx produces `null`/`false`; name sanitization (`'ab!'` → rejected/uppercased to valid or false — spec: uppercase, strip non-letters, must be exactly 3 after cleaning else reject); score clamping. Run → FAIL.
- [ ] **Step 2: Implement**, run `node --test tests/leaderboard.test.mjs` → PASS. Also run full suite: `node --test tests/*.test.mjs` → all PASS.
- [ ] **Step 3: Wire scenes** to use shared board with local fallback.
- [ ] **Step 4: Supabase setup (with the user)** — guide creating the free project; SQL to run in their dashboard (documented in README): create `scores` table (`name char(3) not null check (name ~ '^[A-Z]{3}$')`, `score int not null check (score between 0 and 1000000)`, `created_at timestamptz default now()`), enable RLS, policies: anon `insert` and `select` only. Put URL + anon key into `js/config.js`. (Anon key in client is standard Supabase practice; RLS prevents update/delete.)
- [ ] **Step 5: End-to-end test** — submit a real score from the browser, see it on the title board from a second browser profile.
- [ ] **Step 6: Commit** — `git commit -am "feat: shared Supabase leaderboard with offline fallback"`

### Task 11: Polish, README, deploy to GitHub Pages

**Files:**
- Create: `README.md`; touch-ups across files

**Interfaces:** none new.

- [ ] **Step 1: Polish pass** — landscape hint verified on portrait; pause button/visibility pause; favicon (pixel Talisker head as inline data-URI); page `<title>Talisker: Ceiling Marshall</title>`; disable double-tap zoom; test at iPhone SE (667×375) and desktop sizes.
- [ ] **Step 2: Full test suite + full playthrough** — `node --test tests/*.test.mjs` all PASS; complete 3-level run on emulated phone; verify offline mode (DevTools offline → game plays, local board shows).
- [ ] **Step 3: Write `README.md`** — what the game is (with the Ceiling Marshall lore), controls, local dev (`python3 -m http.server`), test command, Supabase setup SQL, deploy notes.
- [ ] **Step 4: Deploy (with the user)** — create GitHub repo `Talisker` under their account, push `main`, enable GitHub Pages (Deploy from branch, `main`, `/`), verify the public URL on a real phone if possible.
- [ ] **Step 5: Commit & tag** — `git commit -am "docs: README + polish" && git tag v1.0.0 && git push --tags`

---

## Self-Review Notes

- **Spec coverage:** hero/animations (T5), core loop incl. fleeing reflections/combos/string/bills/hazards (T3, T4, T6), no-harsh-game-over flop rule (T3, T6), bosses + exact banner + containment (T7), 3 Vancouver levels + parallax (T6), touch-primary + keyboard controls (T1), scoring + rank titles (T3), shared leaderboard + offline fallback (T9, T10), audio + mute + mobile unlock (T8), fixed 320×180 pixelated scaling + landscape prompt (T1, T11), GitHub Pages hosting (T11), Supabase RLS constraints (T10). Out-of-scope items from spec remain out.
- **Type consistency:** `createScore/createMeter/stepBody/aabbOverlap/createBoss/fetchTop10/submitScore` signatures are used consistently across tasks; `game` shared object defined once (T6) and reused (T7–T10).

# Talisker: Ceiling Marshall — Game Design Spec

**Date:** 2026-08-12
**Status:** Approved by KTK

## Overview

A 16-bit-style side-scrolling platformer starring Talisker, a chubby flame point
Siamese cat from Vancouver who is obsessed with catching light reflections. Built
as a single self-contained HTML5 canvas game (no frameworks, no build step),
hosted on GitHub Pages, with a shared online leaderboard backed by Supabase's
free tier. Playable primarily on phones (touch controls), fully playable on
keyboard too.

**Working title:** *Talisker: Ceiling Marshall*
**Boss-intro catchphrase (family bit, required):** "No one freak out..."

## Audience & Difficulty

Mixed ages (kids through adults). Level 1 is forgiving; difficulty ramps each
level. No harsh game-over: running out of string makes Talisker flop and respawn
at the last checkpoint with a score penalty. Skilled players chase combos and
speed bonuses for leaderboard depth.

## Hero

Pixel-art Talisker, faithful to the reference photo: cream/white body, orange
tabby point markings on ears, mask, and tail, big blue eyes, pink nose, pleasantly
chubby. Animations: idle (tail flick), run, jump, pounce, flop (hungry), victory
paw-trap, butt-wiggle before pounce.

## Core Loop

- **Move & explore:** side-scrolling levels with platforms, gentle verticality,
  parallax Vancouver backdrops.
- **Chase reflections:** darting light sparkles that flee when Talisker gets
  close. Pouncing on one catches it (+points). Consecutive catches without
  taking damage or touching the ground too long build a combo multiplier.
- **String = nourishment:** a string meter drains slowly over time; hazard hits
  drain it faster. Collect lengths of string to refill. Empty meter → Talisker
  flops, respawns at last checkpoint, loses points.
- **$50 bills:** rare pickups worth big points plus a short double-score window.
- **Hazards:** level-themed (seagulls, puddles, raccoons, boss light beams).
  Hazards damage the string meter; they never kill outright.

## Bosses ("containment")

Each level ends with a giant evil light reflection. Intro banner: Talisker locks
eyes with it and "No one freak out..." flashes on screen. Fight: pounce the boss
repeatedly to shrink it while dodging its light-beam attacks and summoned minion
sparkles. When small enough, Talisker traps it under his paw (victory animation +
containment jingle). Patterns get faster and more complex each level.

## Levels (Vancouver tour)

1. **Stanley Park Seawall** — morning light through trees, sparkles off the
   water; hazards: seagulls, puddles. Boss: **The Puddle Prism**.
2. **Granville Island Market** — shiny fish stalls, hanging bulbs; hazards:
   dropped fish, market carts, raccoons. Boss: **The Disco Ball**.
3. **English Bay at Sunset** — glass towers bouncing sunset beams, mountains in
   parallax; hazards: window-washer platforms, crows, beam reflections. Boss:
   **The Skyline Glare** (final, biggest).

## Controls

- **Touch (primary):** left/right pads bottom-left; jump and pounce buttons
  bottom-right; thumb-sized, semi-transparent.
- **Keyboard:** arrows/WASD to move, Space to jump, Shift (or X) to pounce.
- Pause on tab/visibility change; explicit pause button.

## Scoring & Leaderboard

- Points: reflection catches (combo-multiplied), $50 bills (+500 and 2x window),
  level-completion time bonus, boss containment bonus; flops subtract points.
- End of run: arcade-style 3-letter initials entry; score posts to a shared
  global top-10 shown on the title screen.
- Leaderboard titles riff on the family bit: #1 is **Ceiling Marshall**; lower
  ranks get titles like Deputy of Reflections, Sparkle Cadet.
- **Offline resilience:** if Supabase is unreachable, gameplay is unaffected;
  local top scores are stored in localStorage and shown instead, with a retry.

## Technical Design

- **Client:** one small hand-rolled HTML5 canvas game: `index.html` +
  `js/` modules (engine loop, input, physics, entities, levels, bosses, audio,
  leaderboard). No frameworks, no build step. Pixel art authored as embedded
  spritesheets / programmatic drawing; `image-rendering: pixelated`; fixed
  internal resolution (e.g., 320×180) scaled to fit any screen, landscape
  orientation prompt on phones.
- **Audio:** WebAudio chiptune-style effects and short loops generated in code;
  mute button; audio unlocked on first user gesture (mobile requirement).
- **Backend:** Supabase free tier. Table `scores(id, name text(3), score int,
  created_at)`. Anonymous key in client (standard for Supabase), inserts
  validated by DB constraints (name length, score cap) and RLS policies
  (insert + select only, no update/delete). Client fetches top 10.
- **Hosting:** GitHub Pages from this repo (`ktk` account). Game reachable at a
  plain URL, shareable by text message.
- **Testing:** playtested in-browser at phone viewport; physics, boss patterns,
  touch controls, score submission, and offline fallback all verified before
  sharing.

## Out of Scope (v1)

- Accounts/logins, anti-cheat beyond basic validation, more than 3 levels,
  endless mode, save-game progression, portrait-orientation layout.

# BACKFIRE

Every bullet you fire comes back at you, forever.

**Play: https://wajahatahmed82.github.io/backfire/**

A one-thumb portrait arcade shooter for iPhone. Every shot is recorded; every
6 seconds every shot you have ever fired replays from where you fired it, and
those replays kill you. They also kill enemies, which is what makes the
mechanic a game rather than a punishment.

## Run it

    python -m http.server 5178
    # open http://localhost:5178

ES modules need a server; opening index.html over file:// will not work.

Desktop testing: WASD/arrows to move, space to fire.

## Build and deploy

    npx esbuild src/main.js --bundle --format=iife --minify --outfile=dist/bundle.js
    node tools/build.js
    git add -A && git commit -m "..." && git push

`tools/build.js` inlines the CSS and the bundle into one file and writes it to
`dist/` and to `docs/`. GitHub Pages serves `docs/` and redeploys on push.

## Layout

    index.html          shell
    css/style.css       menus and overlays (DOM); the game itself is canvas
    src/config.js       all tuning constants and the palette
    src/main.js         boot, resize, safe areas, frame loop
    src/input.js        drag-to-move / tap-to-fire, with a tap threshold
    src/game.js         state machine, echo loop, enemies, collisions
    src/render.js       neon canvas renderer
    src/ui.js           menu, ships, daily missions, death screen
    src/meta.js         ships, coins, seeded daily missions, streak
    src/audio.js        procedural WebAudio; no audio files
    src/fx.js           particles, rings, shake, floating text
    src/save.js         localStorage with corrupt-file recovery
    art/                original SVG icon and logo
    tools/bot.js        headless balance bot used for tuning
    tools/shotsrv.js    dev-only screenshot capture endpoint

## Tuning

Everything lives in `src/config.js`. The two numbers that matter most:

- `loopPeriod` (6.0s) — how often your past comes back. Lower is frantic.
- `player.fireCd` (0.16s) — how fast you can go into debt.

## Balance baseline

Measured over 30 headless bot runs after the last tuning pass:

    median run    52.9s      p25 41s / p75 77s / p90 86s
    kills/shot    1.06       above 1 means echoes are net-positive
    update cost   0.011ms    average, over 42k frames

Re-measure after any change to fire rate, loop period or spawn pacing.

## iOS

`package.json` and `capacitor.config.json` are configured, but building for
iOS requires Xcode and therefore macOS. See the production bible for the
submission steps and the guideline 4.2 risk assessment.

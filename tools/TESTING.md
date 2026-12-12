# Quick test routine – run after every change to the tool

Takes about 2 minutes. Run it before every commit and again on the live site after every push.

## 0. Stamp a new version

```
python tools/bump_version.py
```

Adds `?v=<build>` to every file `index.html` loads and writes the same stamp to `<meta name="build">`.
Without it, browsers and the GitHub Pages cache (about 10 minutes) keep serving the old files after a push,
and a test of the live site would test the old version.

## 1. Static check (no browser)

```
python tools/check_static.py
```

Also fails if a file is not stamped with the current build.

Checks that every file `index.html` loads exists, that `docs/data/research.js` parses and holds every
dataset the chapters read, that no NaN / Infinity got into the numbers, that brackets balance in each
JS file, and that no `debugger` was left behind. Must print `STATIC CHECK: PASS`.

## 2. Browser smoke test (local)

Start the local server (`.claude/launch.json`, name `lab`, port 8766) and open:

```
http://localhost:8766/?selftest
```

The page then visits every chapter by itself, presses every button, moves every slider to both ends
and the middle, tries every option of every list, and checks:

- no JavaScript, worker or promise errors, and no `console.error`
- every chapter renders a heading
- the live simulation advances (the Monte Carlo time grows) and ψ is a number
- canvases (graphs, lattice images) are not blank
- the page never shows `undefined`, `NaN` or `[object Object]` to the reader
- every research dataset is present
- **click sequences** (the "sequence steps" count in the summary): about 75 actions in fixed and random
  orders, such as freeze then slow heat, cool to the bottom then cool again, pause and play during a ramp,
  moving the slider, a new start, a size or lattice change and a scan during a ramp. After each action it
  checks that the slow heat / cool buttons look pressed exactly when the temperature really rises or falls,
  that T stays put when no ramp is pressed, that freeze sets 0.4·Tc, and that a slow ramp at the end of
  the scale shows a note instead of doing nothing silently.
  When a control is added or changed, add it to the action list in `docs/js/selftest.js`.

After about 3.5 minutes a bar appears at the bottom: green `PASS` or red `FAIL` with the first error.
The full result is in `window.__selftest` in the browser console.

Normal visitors never run this: it loads only when the address has `?selftest`.

Run it in both looks: `?selftest&skin=forge` (the forge world, the default) and `?selftest&skin=classic`.
The `skin=` in the address does not change the visitor's saved choice.

## 3. After pushing to GitHub Pages

Wait for the Pages build (about a minute), then repeat step 2 on the live site. Put the build stamp in the
address too, so the page itself is not served from the cache:

```
https://netanel1707-yemen.github.io/alloy-ordering-lab/?selftest&b=<build>
```

The result bar shows `build <stamp>`: it must match the stamp from step 0. If it shows an older stamp,
the live site is still serving the cached version – wait and reload.

## 4. By eye (only for the chapters that changed)

Look at the changed chapter in light and dark theme and on a narrow window. Check that the text
explaining a graph matches what the graph shows.

## 5. The three ways to use the tool (when the opening page, header or lecture mode changed)

The selftest skips the "how to use" chooser, because it switches skin or lecture mode. Check it by hand:

- Open `?skin=forge&mode=lecture`: big type, station bar at the bottom, no master's letter or achievement pop-ups.
  "הבאה" / left arrow walks the stations (each shows a question for the class); Esc or "יציאה" leaves.
- On the opening page, the three chooser buttons switch to forge, classic and lecture mode, and the active one is marked.
- Phone width (375 px): no chapter is wider than the screen in either skin.

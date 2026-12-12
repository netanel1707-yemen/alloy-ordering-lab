# Quick test routine – run after every change to the tool

Takes about 2 minutes. Run it before every commit and again on the live site after every push.

## 1. Static check (no browser)

```
python tools/check_static.py
```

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

After about 1.5 minutes a bar appears at the bottom: green `PASS` or red `FAIL` with the first error.
The full result is in `window.__selftest` in the browser console.

Normal visitors never run this: it loads only when the address has `?selftest`.

## 3. After pushing to GitHub Pages

Wait for the Pages build (about a minute), then repeat step 2 on the live site:

```
https://netanel1707-yemen.github.io/alloy-ordering-lab/?selftest
```

## 4. By eye (only for the chapters that changed)

Look at the changed chapter in light and dark theme and on a narrow window. Check that the text
explaining a graph matches what the graph shows.

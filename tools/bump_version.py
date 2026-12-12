"""Stamp a new version on every local file that index.html loads (?v=...), so browsers and the
GitHub Pages cache fetch the new files right after a push. Run before every commit that changes docs/.

    python tools/bump_version.py

The same stamp goes into <meta name="build">, and the ?selftest result reports it, so the test on
the live site can confirm it is testing the new version and not a cached old one.
"""
import os, re, time

p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "index.html")
v = time.strftime("%Y%m%d%H%M")
s = open(p, encoding="utf-8").read()
s = re.sub(r'((?:src|href)="(?:js|css|data)/[^"?]+)(?:\?v=[^"]*)?"', rf'\1?v={v}"', s)
s = re.sub(r's\.src = "js/selftest\.js(?:\?v=[^"]*)?"', f's.src = "js/selftest.js?v={v}"', s)
if '<meta name="build"' in s:
    s = re.sub(r'<meta name="build" content="[^"]*">', f'<meta name="build" content="{v}">', s)
else:
    s = s.replace("<meta charset", f'<meta name="build" content="{v}">\n<meta charset', 1)
open(p, "w", encoding="utf-8").write(s)
print("build", v)

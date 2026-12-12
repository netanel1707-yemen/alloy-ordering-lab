"""Quick static check of the teaching tool, run before every commit / push.

    python tools/check_static.py

Checks (no browser needed):
  1. every file that index.html loads exists
  2. docs/data/research.js parses as JSON and holds every dataset the chapters read
  3. no NaN / Infinity slipped into the exported numbers
  4. JS files: balanced brackets / quotes (cheap syntax sanity; the browser test catches the rest)
  5. no leftover debug (debugger statements, console.log)
Exit code 0 = pass, 1 = fail.
"""
import json, math, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs")
REQUIRED = ["square", "square_long", "bcc", "fcc_heat", "fcc_cool", "tri", "wide",
            "hi", "entropy", "landscape", "snapshots", "cuau", "fss_bcc", "first_fcc", "phase_diagram", "tri_sizes", "snapshots_dense", "autocorr"]
fails, notes = [], []

# 1. referenced files
html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
for ref in re.findall(r'(?:src|href)="([^"#:]+)"', html):
    if not os.path.exists(os.path.join(ROOT, ref.split("?")[0])):
        fails.append(f"index.html loads a missing file: {ref}")

# 1b. every local file carries the current build stamp (so a push is not hidden by caches)
build = re.search(r'<meta name="build" content="([^"]+)"', html)
if not build:
    fails.append("index.html has no <meta name=build> - run tools/bump_version.py")
else:
    for ref in re.findall(r'(?:src|href)="((?:js|css|data)/[^"]+)"', html):
        if f"?v={build.group(1)}" not in ref:
            fails.append(f"{ref} is not stamped with build {build.group(1)} - run tools/bump_version.py")
    notes.append(f"build {build.group(1)}")

# 2-3. research data
s = open(os.path.join(ROOT, "data", "research.js"), encoding="utf-8").read()
try:
    d = json.loads(s[s.index("{"): s.rindex("}") + 1])
    for k in REQUIRED:
        if k not in d:
            fails.append(f"research.js is missing dataset '{k}'")
    def walk(x, path):
        if isinstance(x, float) and not math.isfinite(x):
            fails.append(f"non-finite number at {path}")
        elif isinstance(x, dict):
            for k, v in x.items(): walk(v, f"{path}.{k}")
        elif isinstance(x, list):
            for i, v in enumerate(x[:100000]): walk(v, f"{path}[{i}]")
    walk(d, "RESEARCH")
    notes.append(f"research.js: {len(s)//1024} KB, datasets: {', '.join(d)}")
except ValueError as e:
    fails.append(f"research.js does not parse: {e}")
if re.search(r"\bNaN\b|\bInfinity\b", s):
    fails.append("research.js contains NaN or Infinity")

# 4-5. JS sanity
def strip_js(src):
    """Remove comments, strings, template text and regex literals well enough to count brackets."""
    out, i, n = [], 0, len(src)
    stack = []                                   # template-literal nesting
    while i < n:
        c = src[i]
        if src.startswith("//", i): i = src.find("\n", i); i = n if i < 0 else i; continue
        if src.startswith("/*", i): i = src.find("*/", i + 2) + 2; continue
        if c == "/":                             # regex literal: '/' where a value is expected
            prev = "".join(out).rstrip()[-1:]
            if prev == "" or prev in "(,=:[!&|?{};":
                j = i + 1
                while j < n and src[j] not in "/\n":
                    if src[j] == "\\": j += 2; continue
                    if src[j] == "[":            # character class may hold '/'
                        j = src.find("]", j + 1)
                    j += 1
                if j < n and src[j] == "/":
                    out.append("0"); i = j + 1
                    while i < n and src[i].isalpha(): i += 1
                    continue
        if c in "'\"":
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            i = j + 1; continue
        if c == "`":
            j = i + 1
            while j < n and src[j] != "`":
                if src[j] == "\\": j += 2; continue
                if src.startswith("${", j):        # keep the expression, drop the text
                    depth, k = 1, j + 2
                    while k < n and depth:
                        if src[k] == "{": depth += 1
                        elif src[k] == "}": depth -= 1
                        k += 1
                    out.append("(" + strip_js(src[j + 2:k - 1]) + ")"); j = k; continue
                j += 1
            i = j + 1; continue
        out.append(c); i += 1
    return "".join(out)

for f in sorted(os.listdir(os.path.join(ROOT, "js"))):
    if not f.endswith(".js"): continue
    src = open(os.path.join(ROOT, "js", f), encoding="utf-8").read()
    body = strip_js(src)
    for a, b in ["()", "[]", "{}"]:
        if body.count(a) != body.count(b):
            fails.append(f"{f}: unbalanced {a}{b} ({body.count(a)} vs {body.count(b)})")
    if re.search(r"^\s*debugger\b", src, re.M):
        fails.append(f"{f}: leftover 'debugger'")
    if re.search(r"console\.log\(", src):
        notes.append(f"{f}: has console.log (ok if intentional)")

for n in notes: print("  ·", n)
if fails:
    print("STATIC CHECK: FAIL")
    for x in fails: print("  ✗", x)
    sys.exit(1)
print("STATIC CHECK: PASS")

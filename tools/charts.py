"""Turns each song's chart PDF (its "pdf" in outline.json) into page images in charts/ of the private off-book-data
repo, so the app can show the chart the words came from. Run from off-book-data:
    python3 ../off-book/tools/charts.py outline.json
Pages are named <song>-<page>-<hash>.png, so a changed chart gets new names and phones fetch it fresh. Old pages for a
song are deleted. Writes the page list into the song's "chart" in outline.json (build.py copies it into songs.json)."""
import hashlib, json, os, subprocess, sys, glob, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
BIN = os.path.join(HERE, '.bin', 'render-pages')
if not os.path.exists(BIN) or os.path.getmtime(BIN) < os.path.getmtime(os.path.join(HERE, 'render-pages.swift')):
    os.makedirs(os.path.dirname(BIN), exist_ok=True)
    subprocess.run(['swiftc', '-O', '-o', BIN, os.path.join(HERE, 'render-pages.swift')], check=True)

path = sys.argv[1]
outline = json.load(open(path))
os.makedirs('charts', exist_ok=True)
# songs in outline.json, plus one file per song from its "include" (specs/*.json); each is written back where it came from
specs = [(spec, None) for spec in outline['songs']]
for pat in outline.get('include', []):
    for f in sorted(glob.glob(pat)):
        specs.append((json.load(open(f)), f))
for spec, src in specs:
    pdf = spec.get('pdf')
    if not pdf or spec.get('skip'):
        continue
    pdf = os.path.expanduser(pdf)
    sha = hashlib.sha1(open(pdf, 'rb').read()).hexdigest()[:12]
    old = spec.get('chart') or {}
    if old.get('src') == sha and all(os.path.exists(p) for p in old.get('pages', [])):
        continue   # chart unchanged since last time
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([BIN, pdf, os.path.join(tmp, 'p')], check=True, capture_output=True)
        pages = sorted(glob.glob(os.path.join(tmp, 'p-*.png')), key=lambda p: int(p.rsplit('-', 1)[1][:-4]))
        names = []
        for n, p in enumerate(pages, 1):
            data = open(p, 'rb').read()
            name = f"charts/{spec['id']}-{n}-{hashlib.sha1(data).hexdigest()[:8]}.png"
            if not os.path.exists(name):
                open(name, 'wb').write(data)
            names.append(name)
    for old_page in glob.glob(f"charts/{spec['id']}-*.png"):
        if old_page not in names:
            os.remove(old_page)
    spec['chart'] = {'pages': names, 'file': os.path.basename(pdf), 'src': sha}
    if src:
        json.dump(spec, open(src, 'w'), indent=1, ensure_ascii=False)
    print(spec['id'], len(names), 'pages')
json.dump(outline, open(path, 'w'), indent=1, ensure_ascii=False)
open(path, 'a').write('\n')

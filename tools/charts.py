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
for spec in outline['songs']:
    pdf = spec.get('pdf')
    if not pdf:
        continue
    pdf = os.path.expanduser(pdf)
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
    for old in glob.glob(f"charts/{spec['id']}-*.png"):
        if old not in names:
            os.remove(old)
    spec['chart'] = {'pages': names, 'file': os.path.basename(pdf)}
    print(spec['id'], len(names), 'pages')
json.dump(outline, open(path, 'w'), indent=1, ensure_ascii=False)

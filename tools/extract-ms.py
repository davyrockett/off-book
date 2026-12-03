"""Reads a MuseScore lead sheet PDF (like the Elder Care charts): chord symbols, and the lyric rows under each staff
(row 1 = first verse, row 2 = the verse stacked under it for a repeat). Writes the syllables in order, each with the
chord(s) that land on it, its system and row, and whether a drawn hyphen joins it to the next syllable.
Usage: python3 extract-ms.py <chart.pdf> <out.json>   (prints a numbered review to stdout)

How MuseScore PDFs are drawn: every syllable (and every chord symbol) is its own text item whose letters share one `cm`
origin, so letters are grouped by that origin. Hyphens are short horizontal strokes, not text."""
import sys, json, re, pypdf

CHORD = re.compile(r'^[A-G](#|b|♯|♭)?(m|min|maj|Maj|M|dim|aug|sus|add|°|ø|\+)?[0-9]*(sus[0-9]*|add[0-9]*|maj[0-9]*|b[0-9]+|#[0-9]+)*(/[A-G](#|b|♯|♭)?)?$')


def page_items(page):
    groups, strokes = {}, []
    def v(text, cm, tm, fd, fs):
        if not text.strip() or not fd:
            return
        font = str(fd.get('/BaseFont', '')).split('+')[-1]
        if 'Leland' in font or 'Bravura' in font:
            return
        x = cm[0] * tm[4] + cm[4]
        y = cm[3] * tm[5] + cm[5]
        size = round(abs(fs * tm[0]), 1)
        key = (round(cm[4], 2), round(cm[5], 2), font, size)
        groups.setdefault(key, []).append((x, y, text))
    page.extract_text(visitor_text=v)
    # short horizontal strokes = lyric hyphens
    data = page.get_contents().get_data().decode('latin1')
    for m in re.finditer(r'([-\d.]+)\s+0\s+0\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+cm\s+([-\d.]+)\s+0\s+m\s+([-\d.]+)\s+0\s+l\s+S', data):
        sx, sy, ox, oy, a, b = map(float, m.groups())
        x1, x2 = ox + sx * a, ox + sx * b
        if 0 < x2 - x1 < 6:
            strokes.append((x1, x2, oy))
    items = []
    for (ox, oy, font, size), chars in groups.items():
        chars.sort()
        items.append({'t': ''.join(c[2] for c in chars), 'x': chars[0][0], 'x2': chars[-1][0] + 4, 'y': chars[0][1], 'font': font, 'size': size})
    return items, strokes


def rows_of(items, tol=2.5):
    rows = []
    for it in sorted(items, key=lambda i: -i['y']):
        if rows and abs(rows[-1][0]['y'] - it['y']) < tol:
            rows[-1].append(it)
        else:
            rows.append([it])
    return [sorted(r, key=lambda i: i['x']) for r in rows]


def extract(path):
    r = pypdf.PdfReader(path)
    sylls, systems = [], 0
    for pn, page in enumerate(r.pages):
        items, strokes = page_items(page)
        # the lyric/chord size is the most common size among the roman font
        sizes = {}
        for it in items:
            if 'Italic' not in it['font'] and 'Bold' not in it['font']:
                sizes[it['size']] = sizes.get(it['size'], 0) + len(it['t'])
        body = max(sizes, key=sizes.get)
        # older MuseScore files set chord names a little bigger than the words
        csz = {}
        for it in items:
            if CHORD.match(it['t']) and 'Italic' not in it['font'] and 'Bold' not in it['font']:
                csz[it['size']] = csz.get(it['size'], 0) + 1
        keep = {body} | ({max(csz, key=csz.get)} if csz else set())
        rows = rows_of([i for i in items if i['size'] in keep and 'Italic' not in i['font'] and 'Bold' not in i['font']], max(2.5, body * 0.08))
        chords, row_n = None, 0
        for row in rows:
            texts = [i['t'] for i in row]
            if all(CHORD.match(t) for t in texts):
                systems += 1
                chords, row_n = row, 0
                continue
            if chords is None:
                continue   # title / composer lines before the first system
            row_n += 1
            # hyphens typed as text ("trou - ble", "Im-") instead of drawn
            joined = []
            for it in row:
                if it['t'].strip() in ('-', '–'):
                    if joined: joined[-1]['hyt'] = True
                    continue
                if it['t'].endswith('-') and len(it['t']) > 1:
                    it = dict(it, t=it['t'][:-1], hyt=True)
                joined.append(it)
            row = joined
            for k, it in enumerate(row):
                t = re.sub(r'^\d\.\s*', '', it['t'])
                nxt = row[k + 1] if k + 1 < len(row) else None
                hy = bool(it.get('hyt')) or bool(nxt) and any(it['x'] < (s[0] + s[1]) / 2 < nxt['x'] and abs(s[2] - it['y']) < 6 for s in strokes)
                sylls.append({'t': t, 'x': round(it['x'], 1), 'mid': (it['x'] + it['x2']) / 2, 'sys': systems, 'row': row_n, 'page': pn + 1, 'hy': hy, 'chords': []})
            # chords land on the row-1 and row-2 syllable nearest the note they sit over
            for c in chords:
                for rn in (1, 2):
                    cand = [s for s in sylls if s['sys'] == systems and s['row'] == rn]
                    if rn != row_n or not cand:
                        continue
                    row1 = [s for s in sylls if s['sys'] == systems and s['row'] == 1]
                    if rn == 2 and row1 and cand[0]['x'] - row1[0]['x'] > 30 and c['x'] < cand[0]['x'] - 8:
                        continue   # row 2 starts partway through the system: earlier chords are row 1's
                    note = c['x'] + 3
                    after = [s for s in cand if s['mid'] >= note - 6]
                    before = [s for s in cand if s['mid'] < note - 6]
                    if not after and not before:
                        continue
                    s = min(after, key=lambda s: abs(s['mid'] - note)) if after else None
                    held = s is None or s['mid'] - note > 14
                    if held and before:
                        # nothing starts on this chord: it lands on a note tied over from the syllable before
                        # (an anticipation, like "heart" or "pain"), so it goes to whichever is nearer
                        b = max(before, key=lambda s: s['mid'])
                        if s is None or note - b['mid'] < s['mid'] - note:
                            s = b
                    s['chords'].append({'c': c['t'], 'held': held})
    for s in sylls:
        s.pop('mid', None)
    return sylls


if __name__ == '__main__':
    sylls = extract(sys.argv[1])
    json.dump(sylls, open(sys.argv[2], 'w'), indent=0, ensure_ascii=False)
    cur = None
    for row in (1, 2):
        print(f'== row {row}')
        line = []
        for n, s in enumerate(sylls):
            if s['row'] != row:
                continue
            if s['sys'] != cur:
                if line: print('  ', ' '.join(line))
                line, cur = [f"[sys {s['sys']}]"], s['sys']
            ch = ''.join(f"<{c['c']}{'~' if c['held'] else ''}>" for c in s['chords'])
            line.append(f"{n}:{ch}{s['t']}{'-' if s['hy'] else ''}")
        print('  ', ' '.join(line)); line, cur = [], None

"""Reads a chords-over-words song sheet PDF (most of the Elder Care charts): rows of chord names sitting over the lyric
row below them. Writes the song as blocks (verses / choruses, split at blank space or a heading like "Chorus:"), each
line with its chords placed on the word under them.
Usage: python3 extract-sheet.py <chart.pdf> <out.json> [--ocr]      (prints a numbered review to stdout)

Where the words come from:
- Text PDFs (printed from the iPad, so each row is one string padded with spaces): the x of every letter is worked out
  from the font's own letter widths, so a chord lands over the right word.
- Scanned PDFs (no text): tools/.bin/read-words (Apple's text recognition, built from tools/read-words.swift).
"""
import sys, json, re, os, subprocess, unicodedata, pypdf

CHORD = re.compile(r'^\(?[A-G](#|b|♯|♭)?(m|min|maj|Maj|M|dim|aug|sus|add|°|ø|\+|-)?[0-9]*(sus[0-9]*|add[0-9]*|maj[0-9]*|b[0-9]+|#[0-9]+|\+[0-9]*)*(/[A-G](#|b|♯|♭)?)?\)?[*]?$')
JUNK = re.compile(r'^(\*+|\||/|\(|\)|-+|x\d|\d+x|N\.?C\.?|\.\.\.?|%|→|:|\d)$', re.I)
HEAD = re.compile(r'^\[?\(?(v\d+|c\d+|ch\d*|pc\d*|b\d+|intro|verse|chorus|refrain|bridge|pre-?chorus|outro|ending|tag|solo|instrumental|interlude|coda|break|hook|middle|turnaround|repeat|end)\b[^a-z]*', re.I)


LOWER = re.compile(r'^\(?([a-g](#|b)?(m|dim|maj|aug|sus)?[0-9]*(b[0-9]+)?(?<=[a-g#b0-9mjgs])|[A-G]B)\)?$')   # "am", "f#m": lower-case minor chords on some sheets


def ocr_fix(t):
    return re.sub(r'(?<=[A-G#bm])Z$', '7', t)   # text recognition reads a 7 after a chord as Z ("CZ", "EmZ")


def chord_name(t):
    t = ocr_fix(t.strip(',;'))
    if LOWER.match(t):
        if re.match(r'^\(?[A-G]B\)?$', t):   # "EB" = E flat
            t = t[:-1] + 'b'
        t = t.replace(t.lstrip('(')[0], t.lstrip('(')[0].upper(), 1)
    return t.strip('()*')


def is_chordlike(t):
    t = ocr_fix(t.strip(',;'))
    return bool(CHORD.match(t)) or bool(LOWER.match(t))


def is_chord(t):
    return is_chordlike(t) or bool(JUNK.match(t.strip(',;'))) or bool(re.match(r'^[xX]\d+$', t))


def text_words(path):
    r = pypdf.PdfReader(path)
    pages = []
    for pn, page in enumerate(r.pages):
        h = float(page.mediabox.height)
        words = []

        def v(text, cm, tm, fd, fs):
            if not text.strip() or not fd:
                return
            x0 = tm[4] * cm[0] + tm[5] * cm[2] + cm[4]
            y0 = tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
            size = abs(fs * tm[0] * cm[0]) or abs(fs * tm[3] * cm[3])
            widths, first = fd.get('/Widths'), int(fd.get('/FirstChar', 0) or 0)
            widths = [float(w) for w in widths.get_object()] if widths else None
            font = str(fd.get('/BaseFont', '')).split('+')[-1]
            x, cur, cx = x0, '', None
            for ch in text.replace('\n', ' ').replace('\r', ' '):
                w = 500.0
                if widths:
                    try:
                        code = ch.encode('mac_roman')[0]
                    except Exception:
                        code = ord(ch) if ord(ch) < 256 else -1
                    if 0 <= code - first < len(widths) and widths[code - first]:
                        w = widths[code - first]
                adv = w / 1000 * size
                if ch == ' ':
                    if cur:
                        words.append({'t': cur, 'x': cx, 'x2': x, 'y': h - y0, 'size': round(size, 1), 'font': font})
                    cur = ''
                else:
                    if not cur:
                        cx = x
                    cur += ch
                x += adv
            if cur:
                words.append({'t': cur, 'x': cx, 'x2': x, 'y': h - y0, 'size': round(size, 1), 'font': font})
        page.extract_text(visitor_text=v)
        pages.append({'n': pn + 1, 'h': h, 'words': words})
    return pages


def ocr_words(path):
    exe = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.bin', 'read-words')
    out = subprocess.run([exe, path, '--ocr'], capture_output=True, check=True).stdout
    pages = []
    for p in json.loads(out):
        ws = [{'t': w['t'], 'x': w['x'], 'x2': w['x2'], 'y': w['y2'] - 0.2 * (w['y2'] - w['y']),
               'size': round(w['y2'] - w['y'], 1), 'font': 'ocr'} for w in p['words']]
        pages.append({'n': p['n'], 'h': p['h'], 'words': ws})
    return pages


def rows_of(words, tol):
    rows = []
    for w in sorted(words, key=lambda w: w['y']):
        if rows and abs(rows[-1]['y'] - w['y']) < tol:
            rows[-1]['w'].append(w)
        else:
            rows.append({'y': w['y'], 'w': [w]})
    for r in rows:
        r['w'].sort(key=lambda w: w['x'])
        r['junk'] = bool(re.match(r'^(Page \d|https?:|\*{5})', ' '.join(w['t'] for w in r['w'])))
        r['size'] = max(w['size'] for w in r['w'])
    return rows


def place(chords, lyric):
    """chord -> index of the lyric word it sits over"""
    out = []
    ws = lyric
    for c in chords:
        cx = c['x'] + 1.5
        i = 0
        for k, w in enumerate(ws):
            if w['x'] - 1.5 <= cx:
                i = k
        # past the end of a word and nearer the next one: it belongs to the next
        if i + 1 < len(ws) and cx > ws[i]['x2'] + 2 and ws[i + 1]['x'] - cx < cx - ws[i]['x2']:
            i += 1
        out.append({'i': i, 'c': chord_name(c['t'])})
    return out


def extract(path, force_ocr=False):
    pages = None if force_ocr else text_words(path)
    ocr = force_ocr or sum(len(p['words']) for p in pages) < 30
    if ocr:
        pages = ocr_words(path)
    rows = []
    for p in pages:
        sizes = sorted(w['size'] for w in p['words'])
        p['words'] = [w for w in p['words'] if w['t'].strip()]
        tol = (sizes[len(sizes) // 2] if sizes else 12) * (0.45 if not ocr else 0.5)
        for r in rows_of(p['words'], tol):
            r['page'] = p['n']
            if not r['junk']:   # page numbers, links
                rows.append(r)
    # typical line pitch, to tell a blank line (new block) from the next row
    gaps = sorted(b['y'] - a['y'] for a, b in zip(rows, rows[1:]) if a['page'] == b['page'] and b['y'] > a['y'])
    pitch = gaps[len(gaps) // 3] if gaps else 14
    blocks, cur, pend, title = [], None, None, []
    prev = None
    seen_chords = False
    for r in rows:
        # a chord list off to the right of the words ("D, G, D, G, A" beside the verse) belongs to the block, not the line
        side = []
        for k in range(1, len(r['w'])):
            if r['w'][k]['x'] - r['w'][k - 1]['x2'] > 40 and all(is_chord(w['t']) for w in r['w'][k:]) and not all(is_chord(w['t']) for w in r['w'][:k]):
                side = [chord_name(w['t']) for w in r['w'][k:] if is_chordlike(w['t'])]
                r['w'] = r['w'][:k]
                break
        texts = [w['t'] for w in r['w']]
        kind = 'chords' if all(is_chord(t) for t in texts) and any(is_chordlike(t) for t in texts) else 'words'
        listed = kind == 'chords' and sum(t.endswith(',') for t in texts) >= 2   # "G, am, bm": a progression, not over words
        head = None
        if kind == 'words' and HEAD.match(' '.join(texts)):
            m = HEAD.match(' '.join(texts))
            rest = ' '.join(texts)[m.end():].strip()
            rest_ws = [w for w in r['w'] if w['x'] >= r['w'][0]['x']][len(m.group(0).split()):]
            if not rest or all(is_chord(w['t']) for w in rest_ws):
                head = m.group(0).strip(' :[]()-')
                kind = 'head'
                r['w'] = rest_ws
        gap = (r['y'] - prev['y']) if prev and prev['page'] == r['page'] else pitch * 3
        newblock = gap > pitch * 1.55 or (prev and prev['page'] != r['page'] and False)
        if not seen_chords and kind == 'words' and not side and not (newblock and title):
            title.append(' '.join(texts))
            prev = r
            continue
        if not seen_chords and len(title) > 3 and kind == 'words':
            # no chords up top and a long first paragraph: it was the first verse, not a title
            blocks.append({'head': '', 'lines': [{'t': t, 'ch': []} for t in title], 'instr': [], 'page': r['page']})
            title = []
        seen_chords = True
        bare_head = cur is not None and cur['head'] and not cur['lines'] and not cur['instr'] and kind != 'head'
        if (newblock and not bare_head) or kind == 'head' or cur is None:
            if cur and (cur['lines'] or cur['instr'] or cur['head']):
                blocks.append(cur)
            cur = {'head': head or '', 'lines': [], 'instr': [], 'page': r['page']}
            if pend:
                pend = None
        if side and cur is not None:
            cur['instr'].append(side)
        if kind == 'head':
            if r['w'] and any(is_chordlike(w['t']) for w in r['w']):
                cur['instr'].append([chord_name(w['t']) for w in r['w'] if is_chordlike(w['t'])])
            prev = r
            continue
        if kind == 'chords':
            if pend is not None:   # two chord rows in a row: the first was instrumental
                cur['instr'].append([chord_name(w['t']) for w in pend['w'] if is_chordlike(w['t'])])
            r['listed'] = listed
            pend = r
        else:
            ch = []
            if pend is not None and r['y'] - pend['y'] < pitch * 1.6 and not pend.get('listed'):
                ch = place([w for w in pend['w'] if is_chordlike(w['t'])], r['w'])
            elif pend is not None:
                cur['instr'].append([chord_name(w['t']) for w in pend['w'] if is_chordlike(w['t'])])
            pend = None
            t = ' '.join(w['t'] for w in r['w'])
            for lig in 'ﬁﬂﬀﬃﬄ':   # ligatures come out as "ﬁ elds"
                if lig + ' ' in t:
                    k = t.split().index(next(x for x in t.split() if x.endswith(lig)))
                    ch = [dict(c, i=c['i'] - (1 if c['i'] > k else 0)) for c in ch]
                    t = t.replace(lig + ' ', lig, 1)
            cur['lines'].append({'t': unicodedata.normalize('NFKC', t), 'ch': ch})
        prev = r
    if pend is not None and cur is not None:
        cur['instr'].append([chord_name(w['t']) for w in pend['w'] if is_chordlike(w['t'])])
    if cur and (cur['lines'] or cur['instr']):
        blocks.append(cur)
    return {'ocr': ocr, 'title': title, 'blocks': blocks}


def review(d):
    print('OCR' if d['ocr'] else 'text', '| title:', ' / '.join(d['title'])[:120])
    for b, blk in enumerate(d['blocks']):
        print(f"[{b}] {blk['head'] or '-'}" + (f"   instr: {' | '.join(' '.join(x) for x in blk['instr'])}" if blk['instr'] else ''))
        for n, l in enumerate(blk['lines']):
            ws = l['t'].split()
            marks = {}
            for c in l['ch']:
                marks.setdefault(c['i'], []).append(c['c'])
            print(f"   {n:2} " + ' '.join((''.join(f'<{c}>' for c in marks.get(i, [])) + w) for i, w in enumerate(ws)))


if __name__ == '__main__':
    d = extract(sys.argv[1], '--ocr' in sys.argv)
    json.dump(d, open(sys.argv[2], 'w'), indent=0, ensure_ascii=False)
    review(d)

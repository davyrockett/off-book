"""Reads the sung melody (top lyric line), its chords and the typed extra verses out of a score PDF.
Usage: python3 extract.py <score.pdf> <out.json>   (prints a numbered review to stdout)"""
import sys, json, re, pypdf

LYR = '/TimesNewRomanPSMT'
CHORD_FONT = '/OpusChordsStd'


def items_of(path):
    r = pypdf.PdfReader(path)
    out = []
    for pi, p in enumerate(r.pages):
        def v(t, cm, tm, fd, fs, pi=pi):
            if t.strip():
                x = tm[4]*cm[0] + tm[5]*cm[2] + cm[4]; y = tm[4]*cm[1] + tm[5]*cm[3] + cm[5]
                out.append({'p': pi, 'y': y, 'x': x, 'f': str(fd.get('/BaseFont')) if fd else '', 's': round(fs*tm[0]), 't': t})
        p.extract_text(visitor_text=v)
    return out


def chord_name(t):
    t = t.replace('©', '#').replace('‹', 'm').replace('¨', 'b').replace('“', 'sus').replace('(', '').replace(')', '')
    return t.strip()


def main(path, outp, text_from=None):
    its = items_of(path)
    # where the typed verses begin: (page, y) — everything on that page below y, and later pages, is typed text
    tp, ty = text_from if text_from else (999, 0)

    def is_text_region(i):
        return i['p'] > tp or (i['p'] == tp and i['y'] < ty)

    events = []
    pages = sorted({i['p'] for i in its})
    for p in pages:
        pit = [i for i in its if i['p'] == p and not is_text_region(i)]
        nums = sorted([i['y'] for i in pit if i['f'].endswith('ItalicMT') and i['s'] == 71 and i['x'] < 70 and i['t'].strip().isdigit()], reverse=True)
        tops = [900] + nums  # system tops (first system on a page has no number above it on page 1)
        bounds = []
        for k, top in enumerate(tops):
            bot = tops[k+1] if k+1 < len(tops) else -1
            bounds.append((top, bot))
        for si, (top, bot) in enumerate(bounds):
            inside = [i for i in pit if bot < i['y'] <= top]
            lyr = [i for i in inside if i['f'] == LYR and i['s'] == 74]
            if lyr:
                ytop = max(i['y'] for i in lyr)
                row = sorted([i for i in lyr if abs(i['y'] - ytop) < 3], key=lambda i: i['x'])
            else:
                row = []
            ch = sorted([i for i in inside if i['f'] == CHORD_FONT], key=lambda i: i['x'])
            # merge chord pieces that sit right next to each other
            merged = []
            for c in ch:
                if merged and c['x'] - merged[-1]['x2'] < 4 and abs(c['y'] - merged[-1]['y']) < 8:
                    merged[-1]['t'] += c['t']; merged[-1]['x2'] = c['x'] + 6 * len(c['t'])
                else:
                    merged.append({'x': c['x'], 'x2': c['x'] + 6 * len(c['t']), 'y': c['y'], 't': c['t']})
            ev = [{'k': 'l', 'x': i['x'], 't': i['t'].strip()} for i in row] + [{'k': 'c', 'x': c['x'] - 3, 't': chord_name(c['t'])} for c in merged]
            ev.sort(key=lambda e: ((e['x'] - 2) if e['k'] == 'c' else (e['x'] + 1.9 * len(e['t'])), 0 if e['k'] == 'c' else 1))
            events += ev

    # syllables -> words, chords attached to the word they start on (or instrumental)
    words = []   # {'w': text, 'chords': [...], 'pre': [instrumental chords before this word]}
    pending = []
    join = False
    for e in events:
        if e['k'] == 'c':
            pending.append(e['t']); continue
        t = e['t']
        if t == '-':
            join = True; continue
        if join and words:
            words[-1]['w'] += t
            words[-1]['chords'] += pending
        else:
            words.append({'w': t, 'chords': pending[-1:], 'pre': pending[:-1]})
        pending = []
        join = t.endswith('-')
        if join:
            words[-1]['w'] = words[-1]['w'][:-1]
    tail = pending
    for w in words:
        w['w'] = re.sub(r'(\w)-(\w)', r'\1\2', w['w'])

    # typed verses
    typed = []
    if text_from:
        tx = [i for i in its if is_text_region(i) and i['f'].startswith('/TimesNewRoman') and i['s'] in (74,)]
        cols = {}
        for i in tx:
            col = 0 if i['x'] < 300 else 1
            cols.setdefault((i['p'], col), []).append(i)
        for key in sorted(cols):
            rows = sorted(cols[key], key=lambda i: -i['y'])
            # glue items on the same line
            lines = []
            for i in rows:
                if lines and abs(lines[-1]['y'] - i['y']) < 3:
                    lines[-1]['t'] += i['t']
                else:
                    lines.append({'y': i['y'], 't': i['t'], 'style': 'b' if 'Bold' in i['f'] else ('i' if 'Italic' in i['f'] else 'r')})
            prev = None
            for ln in lines:
                gap = (prev['y'] - ln['y']) if prev else 0
                typed.append({'t': ln['t'].strip(), 'style': ln['style'], 'gap': round(gap)})
                prev = ln

    json.dump({'words': words, 'tail': tail, 'typed': typed}, open(outp, 'w'), indent=0)
    # review
    line = []
    for n, w in enumerate(words):
        ch = (('{' + ' '.join(w['pre']) + '}') if w.get('pre') else '') + (('[' + ' '.join(w['chords']) + ']') if w['chords'] else '')
        line.append(f"{n}:{ch}{w['w']}")
    print(' '.join(line))
    print('TAIL', tail)
    for n, t in enumerate(typed):
        print(f"T{n} {t['style']} gap{t['gap']}: {t['t']}")


if __name__ == '__main__':
    tf = None
    if len(sys.argv) > 4:
        tf = (int(sys.argv[3]), float(sys.argv[4]))
    main(sys.argv[1], sys.argv[2], tf)

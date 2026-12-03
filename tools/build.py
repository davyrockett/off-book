"""Builds Off Book's songs.json from the extractor output (jml.json etc.) plus a per-song outline.
The words themselves always come from the score PDFs; this file only says where sections start,
plus the story-map picture and key words for each section."""
import json, re, sys

STARTERS = set('And When She She\'s We Just But So For With My From Oh Then Well As On Now You They He No Could Long Keep Where Why Don\'t I\'m Cos \'cos'.split())
FIX = [('I O U\'s', 'I.O.U\'s'), ('I O U.', 'I.O.U.'), ('I O U ', 'I.O.U. '), ('coll ect', 'collect'), ('sus pect', 'suspect'),
       ('noone', 'no-one'), ('Shee ', 'She '), ('“', ''), ('”', ''), ('’', "'"), ('‘', "'")]


def fix(s):
    for a, b in FIX:
        s = s.replace(a, b)
    return s


def norm(w):
    return fix(w).strip()


def to_lines(words, breaks=()):
    """words: [{'w','chords','pre'}] -> lines [{'t', 'ch': [{'i','c'}]}]"""
    lines, cur = [], []
    for n, w in enumerate(words):
        t = norm(w['w'])
        if not t:
            continue
        if cur:
            prev = cur[-1]['t']
            cap = t[:1].isupper()
            if n in breaks or cap and (prev[-1:] in '.,!?;' and t != 'I.O.U.' or t.strip("'") in STARTERS or t in STARTERS):
                lines.append(cur); cur = []
        cur.append({'t': t, 'chords': w.get('chords', []), 'pre': w.get('pre', [])})
    if cur:
        lines.append(cur)
    # a one-word line (like "Suzy.") joins the line before it
    out = []
    for ln in lines:
        if out and len(ln) == 1 and ln[0]['t'][-1:] in '.?!,':
            out[-1] += ln
        else:
            out.append(ln)
    res = []
    for ln in out:
        ch = []
        for i, w in enumerate(ln):
            for c in w['chords']:
                if not ch or ch[-1]['c'] != c:
                    ch.append({'i': i, 'c': c})
        res.append({'t': fix(' '.join(w['t'] for w in ln)), 'ch': ch})
    return res


def progression(words):
    seq = []
    for w in words:
        for c in w.get('pre', []):
            seq.append({'c': c, 'cue': ''})
        for c in w.get('chords', []):
            seq.append({'c': c, 'cue': norm(w['w']).strip('.,!?;')})
    out = []
    for s in seq:
        if not out or out[-1]['c'] != s['c']:
            out.append(s)
    return out


def dedupe(chords):
    out = []
    for c in chords:
        if not out or out[-1] != c:
            out.append(c)
    return [{'c': c, 'cue': ''} for c in out]


def typed_blocks(typed):
    blocks, cur = [], None
    for t in typed:
        heading = t['style'] == 'b' or (t['style'] == 'i' and re.search(r'solo|break', t['t'], re.I))
        if heading or cur is None or t['gap'] > 25:
            cur = {'head': t['t'] if heading else '', 'lines': []}
            blocks.append(cur)
            if heading:
                continue
        cur['lines'].append({'t': fix(t['t']), 'others': t['style'] == 'i'})
    return blocks


def add_story(sec, s, title):
    """per-line pictures (`pics`, one per line, others' lines included) and the section's `story`"""
    pics = s.get('pics', [])
    for ln, pic in zip(sec['lines'], pics):
        if pic:
            ln['pic'] = pic
    if pics and len(pics) != len(sec['lines']):
        print(f"  !! {title} {s['label']}: {len(sec['lines'])} lines but {len(pics)} pictures")
    if s.get('story'):
        sec['story'] = s['story']
    if not sec.get('pic') and pics:
        sec['pic'] = pics[0]


def build(spec, data):
    words = data['words']
    secs = []
    starts = [s['from'] for s in spec['sung']] + [len(words)]
    if spec.get('intro'):
        secs.append({'label': 'Intro', 'kind': 'intro', 'note': spec['intro'],
                     'chords': dedupe(words[0].get('pre', []) or spec.get('introChords', [])), 'lines': []})
        words[0]['pre'] = []
    by_label = {}
    for k, s in enumerate(spec['sung']):
        ws = words[starts[k]:starts[k + 1]]
        if s.get('kind') == 'interlude':
            continue
        # instrumental bars at the start of a later section are their own interlude
        pre = ws[0].get('pre', []) if ws else []
        if pre and k > 0 and len(pre) < 2 and secs:
            secs[-1]['chords'] = dedupe([c['c'] for c in secs[-1]['chords']] + pre) if not any(c['cue'] for c in secs[-1]['chords']) else secs[-1]['chords'] + ([{'c': pre[0], 'cue': ''}] if secs[-1]['chords'][-1]['c'] != pre[0] else [])
            ws[0] = dict(ws[0], pre=[])
        elif pre and k > 0:
            secs.append({'label': 'Interlude', 'kind': 'solo', 'note': s.get('preNote', 'band'), 'chords': dedupe(pre), 'lines': []})
            ws[0] = dict(ws[0], pre=[])
        sec = {'label': s['label'], 'kind': s['kind'], 'pic': s.get('pic', ''), 'keys': s.get('keys', ''),
               'lines': to_lines(ws, {b - starts[k] for b in s.get('breaks', [])}), 'chords': progression(ws)}
        if s.get('note'):
            sec['note'] = s['note']
        add_story(sec, s, spec['title'])
        secs.append(sec)
        by_label[s['label']] = sec
    if spec.get('typed'):
        blocks = typed_blocks(data['typed'])
        if len(blocks) != len(spec['typed']):
            sys.exit(f"{spec['title']}: {len(blocks)} typed blocks, outline has {len(spec['typed'])}: " + ' | '.join((b['head'] or b['lines'][0]['t'])[:25] for b in blocks))
        for b, s in zip(blocks, spec['typed']):
            src = by_label.get(s.get('chordsFrom', ''))
            sec = {'label': s['label'], 'kind': s['kind'], 'pic': s.get('pic', ''), 'keys': s.get('keys', ''),
                   'lines': [], 'chords': [dict(c) for c in src['chords']] if src else []}
            if s.get('note'):
                sec['note'] = s['note']
            sung = [l for l in b['lines'] if not l['others']]
            src_lines = src['lines'] if src else []
            if src and len(src_lines) != len(sung):
                for c in sec['chords']:
                    c['cue'] = ''
            j = 0
            for l in b['lines']:
                line = {'t': l['t']}
                if l['others']:
                    line['others'] = True
                elif src and len(src_lines) == len(sung):
                    line['ch'] = [dict(c, i=min(c['i'], len(l['t'].split()) - 1)) for c in src_lines[j]['ch']]
                    j += 1
                sec['lines'].append(line)
            if src and len(src_lines) == len(sung):
                # chord cues: the word each chord lands on in this verse
                cues = []
                for ln in sec['lines']:
                    if ln.get('others'):
                        continue
                    w = ln['t'].split()
                    for c in ln.get('ch', []):
                        cues.append({'c': c['c'], 'cue': w[c['i']].strip('.,!?;-') if c['i'] < len(w) else ''})
                out = []
                for c in cues:
                    if not out or out[-1]['c'] != c['c']:
                        out.append(c)
                # same chords as the source verse: keep its exact list, with this verse's words as cues
                if [c['c'] for c in out] == [c['c'] for c in src['chords'] if c['cue']]:
                    k = 0
                    for c in sec['chords']:
                        if c['cue']:
                            c['cue'] = out[k]['cue']; k += 1
                else:
                    for c in sec['chords']:
                        c['cue'] = ''
            add_story(sec, s, spec['title'])
            secs.append(sec)
    if spec.get('outro'):
        secs.append({'label': 'Ending', 'kind': 'outro', 'note': spec['outro'], 'chords': dedupe(data.get('tail', [])), 'lines': []})
    for n, s in enumerate(secs):
        s['id'] = re.sub(r'[^a-z0-9]+', '-', s['label'].lower()).strip('-') + '-' + str(n)
        if not s['lines']:
            s.pop('lines')
    return {'id': spec['id'], 'title': spec['title'], 'num': spec['num'], 'role': spec['role'], 'key': spec['key'],
            'tempo': spec['tempo'], 'sections': secs}


# ---------- lead sheets (MuseScore charts, read by extract-ms.py) ----------
WORDS = set(w.strip().lower() for w in open('/usr/share/dict/words')) if __import__('os').path.exists('/usr/share/dict/words') else set()
NOCAP = {'Jude', 'I', "I'm", "I'll", "I've", "I'd"}


def bare(t):
    return re.sub(r"[^A-Za-z]", '', t).lower()


COMMON = set("""a an and the to of in on at by for with from up out off as is it its be am are was were been do did does
not no so or but if then than that this these those there here when where who what why how all any some one two my your
his her our their me you he she we they him us them i i'm let get go got come came make made take took give gave see saw
know knew feel felt say said said tell told love need want will would can could should just now well oh hey yeah baby
day night time way world heart song sad bad good new old more most still back down over into upon only even ever
every never always away again""".split())
COMPOUND = {'someone', 'anyone', 'everyone', 'into', 'upon', 'without', 'anytime', 'sometime', 'sometimes', 'something',
            'somewhere', 'nothing', 'everything', 'yourself', 'myself', 'maybe', 'today', 'tonight', 'tomorrow', 'cannot', 'forever'}


def joins(word, b, nxt):
    """Should syllable b join the word built so far? (only asked when the chart drew no hyphen)"""
    if not re.fullmatch(r"[A-Za-z]+", word) or not re.fullmatch(r"[a-z]+[,.!?;]*", b['t']):
        return False   # punctuation ends a word; a capital starts a new one; apostrophes stay put
    x, y = word.lower(), bare(b['t'])
    if x in ('da', 'na', 'la') or y in ('da', 'na', 'la'):
        return False
    if x + y in COMPOUND:
        return True
    if b['hy']:
        return False   # b starts its own hyphenated word
    if nxt and not b['t'][-1:] in ',.!?;' and re.fullmatch(r"[a-z]+[,.!?;]*", nxt['t']):
        fwd = y + bare(nxt['t'])
        if fwd in WORDS and y not in COMMON and not (x + y in WORDS and fwd not in WORDS):
            return False   # b belongs with the syllable after it (a | lit-tle, by | mak-ing)
    w = x + y
    if x in COMMON and y in COMMON:
        return False
    return w in WORDS or w.rstrip('s') in WORDS or (w.endswith('ing') and w[:-3] + 'e' in WORDS)


def build_ms(spec, sylls):
    for n, sy in enumerate(sylls):
        sy['n'] = n
    for e in spec.get('chordEdits', []):
        ch = sylls[e['at']]['chords']
        if 'moveTo' in e:
            ch[:] = [c for c in ch if c['c'] != e['c']]
            sylls[e['moveTo']]['chords'].append({'c': e['c'], 'held': False})
        elif e.get('replace'):
            for c in ch:
                if c['c'] == e['replace']:
                    c['c'] = e['c']
        else:
            ch.append({'c': e['c'], 'held': False})
    fixes = spec.get('fix', {})
    secs = []
    for s in spec['sections']:
        toks = []
        for row, a, b in s['take']:
            toks += [sy for sy in sylls[a:b + 1] if not row or sy['row'] == row]
        # syllables -> words
        words = []
        for k, sy in enumerate(toks):
            prev = toks[k - 1] if k else None
            nxt = toks[k + 1] if k + 1 < len(toks) else None
            if words and (prev['hy'] or prev['n'] in spec.get('join', [])
                          or (prev['n'] not in spec.get('nojoin', []) and joins(words[-1]['t'], sy, nxt))):
                words[-1]['t'] += sy['t']
                words[-1]['syl'].append(sy)
            else:
                words.append({'t': sy['t'], 'syl': [sy], 'n': sy['n']})
        for w in words:
            w['t'] = fixes.get(w['t'], w['t'])
        # words -> lines
        lines, cur = [], []
        brk, nobrk = set(s.get('breaks', [])), set(s.get('nobreak', []))
        for w in words:
            cap = w['t'][:1].isupper() and w['t'].strip(',.!?') not in NOCAP
            if cur and (w['n'] in brk or (cap and w['n'] not in nobrk)):
                lines.append(cur); cur = []
            cur.append(w)
        if cur:
            lines.append(cur)
        out_lines, prog, last = [], [], None
        pics = s.get('pics', [])
        for li, ln in enumerate(lines):
            ch = []
            for i, w in enumerate(ln):
                for sy in w['syl']:
                    for c in sy['chords']:
                        if c['c'] != last:
                            ch.append({'i': i, 'c': c['c']})
                            prog.append({'c': c['c'], 'cue': w['t'].strip(',.!?;')})
                            last = c['c']
            line = {'t': ' '.join(w['t'] for w in ln), 'ch': ch}
            if li < len(pics) and pics[li]:
                line['pic'] = pics[li]
            out_lines.append(line)
        if len(pics) and len(pics) != len(out_lines):
            print(f"  !! {s['label']}: {len(out_lines)} lines but {len(pics)} pictures")
        sec = {'label': s['label'], 'kind': s['kind'], 'pic': s.get('pic') or (pics[0] if pics else ''), 'keys': s.get('keys', ''),
               'lines': out_lines, 'chords': prog}
        for k in ('note', 'story'):
            if s.get(k):
                sec[k] = s[k]
        secs.append(sec)
    for n, s in enumerate(secs):
        s['id'] = re.sub(r'[^a-z0-9]+', '-', s['label'].lower()).strip('-') + '-' + str(n)
    song = {k: spec[k] for k in ('id', 'title', 'num', 'role', 'key', 'tempo') if k in spec}
    for k in ('set', 'artist', 'listen', 'chart'):
        if spec.get(k):
            song[k] = spec[k]
    song['sections'] = secs
    return song


OUTLINE = json.load(open(sys.argv[1]))
songs = []
for spec in OUTLINE['songs']:
    data = json.load(open(spec['data']))
    song = build_ms(spec, data) if spec.get('format') == 'musescore' else build(spec, data)
    for k in ('set', 'artist', 'listen', 'chart'):
        if spec.get(k):
            song[k] = spec[k]
    songs.append(song)
out = {'show': OUTLINE['show'], 'songs': songs}
if OUTLINE.get('sets'):
    out['sets'] = OUTLINE['sets']
json.dump(out, open(sys.argv[2], 'w'), indent=1, ensure_ascii=False)
for s in songs:
    print('==', s.get('num', ''), s['title'])
    for sec in s['sections']:
        ls = sec.get('lines', [])
        print('  ', sec['label'], sec['kind'], f"{len(ls)} lines", ' '.join(c['c'] for c in sec['chords']))
        if s.get('format') or sec.get('story') or any(l.get('pic') for l in ls):
            for l in ls:
                print('       ', l.get('pic', '  '), l['t'], '|', ' '.join(f"{c['c']}@{(l['t'].split() + ['(end)'] * 9)[c['i']]}" for c in l.get('ch', [])))

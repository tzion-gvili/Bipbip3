# Builds bank.js (questions + answers + explanations) and images.js (pictures) from the PDFs in c:\dev\docs\BIPBIP.
# Run:  python build_bank.py
import base64, io, json, os, re, sys, tempfile
from collections import Counter

import fitz  # PyMuPDF

sys.stdout.reconfigure(encoding='utf-8')

SRC = r'c:\dev\docs\BIPBIP'
BANK_PDF = os.path.join(SRC, '02_theory_question_bank_he_2024.pdf')
BANK_TXT = os.path.join(SRC, 'text', '02_theory_question_bank_he_2024.txt')
BOOK_TXT = os.path.join(SRC, 'text', '01_chinuch_taavorti_khoveret_2020.txt')
OLD_TXT = os.path.join(SRC, 'text', '03_theory_question_bank_he_2020.txt')
HERE = os.path.dirname(os.path.abspath(__file__))
# the app folder stays flat (easy upload to GitHub): pictures go into images.js,
# the loose .jpg copies and the --export files live in the temp folder
WORK = os.path.join(tempfile.gettempdir(), 'bipbip3_build')
IMG_DIR = os.path.join(WORK, 'img')

LETTERS = 'אבגד'
HEB = '\u05d0-\u05ea'
NIQQUD = re.compile('[\u0591-\u05c7]')
SIGNS = 23  # chapter number used for "תמרורים נוספים שכדאי להכיר"


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


# ---------- Text repair ----------
def build_vocab():
    words = Counter()
    for p in (BANK_TXT, BOOK_TXT, OLD_TXT):
        for w in re.findall(f'[{HEB}\u0591-\u05c7]+', read(p)):
            w = NIQQUD.sub('', w)
            if len(w) > 1:
                words[w] += 1
    return words


VOCAB = None


def join_split_letters(s):
    """'תק ף' -> 'תקף', 'ע ברו' -> 'עברו' using words seen elsewhere in the material."""
    toks = s.split(' ')
    changed = True
    while changed:
        changed = False
        for i, t in enumerate(toks):
            bare = NIQQUD.sub('', t)
            if not re.fullmatch(f'[{HEB}]', bare):
                continue
            if i + 1 < len(toks) and toks[i + 1].startswith('.'):
                continue  # option letter "א."
            left = toks[i - 1] if i > 0 else ''
            right = toks[i + 1] if i + 1 < len(toks) else ''
            cand = []
            if left and re.search(f'[{HEB}]$', NIQQUD.sub('', left)):
                cand.append((VOCAB[NIQQUD.sub('', left + t)], 'L'))
            if right and re.match(f'^[{HEB}]', NIQQUD.sub('', right)):
                cand.append((VOCAB[NIQQUD.sub('', t + right)], 'R'))
            cand = [c for c in cand if c[0] > 0]
            if not cand:
                continue
            side = max(cand)[1]
            if side == 'L':
                toks[i - 1] = left + t
                del toks[i]
            else:
                toks[i + 1] = t + right
                del toks[i]
            changed = True
            break
    return ' '.join(toks)


def clean(s):
    s = s.replace('|', ' ').replace('---', ' ')
    s = re.sub(r'#+', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'(?:(?<=\s)|^)\.(\d+)(?=\s|$)', r'\1.', s)  # 'לנתיב .4' -> 'לנתיב 4.'
    s = re.sub(r'\)([^()]{1,120})\(', r' (\1) ', s)  # ')הפער(' -> '(הפער)'
    s = re.sub(r'([\u05d0-\u05ea\u0591-\u05c7])\s*\)([^()]{1,80})\)', r'\1 (\2)', s)  # 'סרק)ניוטרל, N)' -> 'סרק (ניוטרל, N)'
    s = re.sub(r'([\u0591-\u05c7]) (?=[\u05d0-\u05ea])', r'\1', s)  # 'הסָ פק' -> 'הסָפק'
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'\(\s+', '(', s)
    s = re.sub(r'\s+([.,:;?!)])', r'\1', s)
    s = re.sub(r'\(\s+', '(', s)
    s = join_split_letters(s)
    return s.strip()


def strip_page_noise(s):
    # stray page numbers / sign labels like "318" or "725פ" that the extractor put inside a question
    return re.sub(r'(?<!תמרור)(?:(?<=\s)|^)\d{3}פ?(?=\s|$)', ' ', s)


def strip_option_noise(s):
    # a page number glued after the end of an answer: '... בזהירות. 318'
    return re.sub(r'(?<=[.?!])\s+\d{3}פ?\s*$', '', s)


# ---------- Questions from the clean text ----------
def rtl_tables(s):
    """The extractor wrote RTL table rows left-to-right: '| לנתיב .4 | א. מנתיב 2 |'. Flip the cells."""
    out = []
    for line in s.split('\n'):
        if line.lstrip().startswith('|'):
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            if all(re.fullmatch(r'-*', c) for c in cells):
                continue
            line = ' '.join(c for c in reversed(cells) if c)
        out.append(line)
    return '\n'.join(out)



def split_options(body):
    """body = question text + 'א. ... ב. ... ג. ... ד. ...'. Returns (q, [4 options]) or None."""
    pos = []
    start = 0
    rx = {L: re.compile(rf'(?:(?<=\s)|^){L}\.\s*') for L in LETTERS}
    after_stop = lambda m: m.start() == 0 or re.search(r'[.?!:;")]\s*$', body[:m.start()])
    for li, L in enumerate(LETTERS):
        cands = list(rx[L].finditer(body, start))
        if not cands and L == 'ד':
            cands = list(re.compile(r'(?<=\s)ד\s+(?=\S)').finditer(body, start))
        if not cands:
            return None
        m = cands[0]
        if li + 1 < 4:
            nxt = rx[LETTERS[li + 1]].search(body, m.end())
            # 'ב. רחוב ב ורחוב ג. ג. רחוב א' - the real marker comes right after a full stop
            for c in cands[1:]:
                if nxt and c.start() < nxt.start() and not after_stop(m) and after_stop(c):
                    m = c
                    break
        pos.append(m)
        start = m.end()
    q = body[:pos[0].start()]
    opts = []
    for k, m in enumerate(pos):
        end = pos[k + 1].start() if k + 1 < 4 else len(body)
        opts.append(body[m.end():end])
    return q, opts


def parse_text():
    txt = read(BANK_TXT)
    # chapter headings
    heads = []
    for m in re.finditer(r"^#+\s*נושא מס'\s*:?\s*(\d{1,2})\s+([^\n]+)", txt, re.M):
        heads.append((int(m.group(1)), m.group(2).strip(), m.end()))
    signs_at = txt.index('#### תמרורים נוספים שכדאי להכיר')
    names = {n: re.sub(r'[#\s]+$', '', name).strip() for n, name, _ in heads}
    names[SIGNS] = 'תמרורים שכדאי להכיר'
    bounds = [(n, at) for n, _, at in heads] + [(SIGNS, signs_at)]
    out, problems = [], []
    for ci, (n, at) in enumerate(bounds):
        end = bounds[ci + 1][1] if ci + 1 < len(bounds) else len(txt)
        sect = rtl_tables(txt[at:end])
        km = re.search(r'נושא\s*(?:מס\')?\s*:\s*\d+\s*מחוון|תמרורים שכדאי להכיר: מחוון', sect)
        if km:
            sect = sect[:km.start()]
        marks = []
        k, pos, miss = 1, 0, 0
        while miss < 3:
            if n == SIGNS:
                rx = re.compile(rf'(?:(?<=\s)|^)(?:\.{k}|{k}\.)(?=\s|[{HEB}])')
            else:
                rx = re.compile(rf'(?:(?<=[\s#.])|^){n}\.{k}(?=\s|[{HEB}])')
            m = rx.search(sect, pos)
            if not m and n == SIGNS:
                # printed out of order (e.g. 85 before 84)
                taken = {s for _, s, _ in marks}
                m = next((x for x in rx.finditer(sect) if x.start() not in taken), None)
            if m:
                marks.append((k, m.start(), m.end()))
                pos = max(pos, m.end())
                miss = 0
            else:
                miss += 1
            k += 1
        marks.sort(key=lambda x: x[1])
        for j, (k, s, e) in enumerate(marks):
            body = sect[e:marks[j + 1][1] if j + 1 < len(marks) else len(sect)]
            body = body.replace('|', ' ').replace('---', ' ')
            body = re.sub(r'#+', ' ', body)
            body = re.sub(r'\s+', ' ', body).strip()
            sp = split_options(body)
            qid = f'{n}.{k}'
            if not sp:
                problems.append((qid, body[:160]))
                continue
            q, opts = sp
            opts = [clean(strip_option_noise(o)) for o in opts]
            # sign-number options can pick up stray sign labels from the picture: "218 408"
            if all(re.fullmatch(r'\d{3}( \d{3})*', o) for o in opts):
                opts = [o[:3] for o in opts]
            out.append({'id': qid, 'ch': n, 'k': k, 'q': clean(strip_page_noise(q)), 'o': opts})
    return out, names, problems


# ---------- Answer keys from the PDF (letter sits left of its number on the same row) ----------
def parse_keys(doc):
    pages = [i for i, p in enumerate(doc) if i > 5 and 'מחוון' in p.get_text('text') and 'תשובות' in p.get_text('text')]
    keys = {}
    for ci, pno in enumerate(pages):
        ch = ci + 1 if ci < 22 else SIGNS
        ws = sorted(doc[pno].get_text('words'), key=lambda w: (round(w[1]), w[0]))
        merged = []
        for w in ws:  # '22' sometimes comes out as two touching '2' words
            p = merged[-1] if merged else None
            if p and re.fullmatch(r'\d+', p[4]) and re.fullmatch(r'\d+', w[4]) and abs(p[1] - w[1]) < 1 and 0 <= w[0] - p[2] < 1.5:
                merged[-1] = (p[0], p[1], w[2], w[3], p[4] + w[4])
            else:
                merged.append(tuple(w[:5]))
        ws = merged
        nums = [w for w in ws if re.fullmatch(r'\d{1,3}', w[4]) and w[1] < 640]
        lets = [w for w in ws if w[4] in LETTERS]
        used = set()
        res = {}
        for nw in nums:
            best, bd = None, 1e9
            for li, lw in enumerate(lets):
                if li in used:
                    continue
                dx = nw[0] - lw[2]
                dy = abs((nw[1] + nw[3]) / 2 - (lw[1] + lw[3]) / 2)
                if 0 < dx < 75 and dy < 9 and dx + dy * 3 < bd:
                    best, bd = li, dx + dy * 3
            if best is not None:
                used.add(best)
                res[int(nw[4])] = LETTERS.index(lets[best][4])
                lets[best] = (*lets[best][:5], int(nw[4]))
        # a row whose number did not come out as text: take the number between its neighbours
        paired = [l for l in lets if len(l) > 5]
        for li, lw in enumerate(lets):
            if li in used:
                continue
            col = [l for l in paired if abs(l[0] - lw[0]) < 10]
            above = max((l for l in col if l[1] < lw[1]), key=lambda l: l[1], default=None)
            below = min((l for l in col if l[1] > lw[1]), key=lambda l: l[1], default=None)
            if above and below and below[5] - above[5] == 2 and above[5] + 1 not in res:
                res[above[5] + 1] = LETTERS.index(lw[4])
        keys[ch] = res
    return keys, pages


# ---------- Pictures: images between a question and the next one ----------
NEEDS_PIC = re.compile(r'תצלום|באיור|שבאיור|התמרור הזה|התמרור שלפניכם|התמרורים האלה|בתמונה|שבתמונה|המוצג|הזה:')


# ---------- Videos (chapter 12) ----------
VIDEO_RX = re.compile(r'\\?(https?://(?:www\.)?(?:youtube\.com/watch\?v=|youtu\.be/)([\w-]{11})\S*)')
VIDEO_INTRO = re.compile(r'צפו בסרטון שלפניכם וענו על השאלה שאחריו\.\s*שימו לב: תוכלו לצפות בסרטון יותר מפעם אחת\.\s*')


def pull_videos(qs):
    import urllib.request
    alive = {}
    for q in qs:
        m = VIDEO_RX.search(q['q'])
        if not m:
            continue
        vid = VIDEO_TYPOS.get(m.group(2), m.group(2))
        q['q'] = VIDEO_INTRO.sub('', VIDEO_RX.sub('', q['q'])).strip()
        q['v'] = vid
        if vid not in alive:
            url = f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v={vid}'
            try:
                with urllib.request.urlopen(url, timeout=15) as r:
                    alive[vid] = r.status == 200
            except Exception:
                alive[vid] = False
        if not alive[vid]:
            q['vdead'] = 1
    return alive


# Words the PDF split in a way the vocabulary could not repair
FIXES = {'ע ברו': 'עברו', 'פ נו': 'פנו', 'הס נוּור': 'הסנוור', 'הס נוור': 'הסנוור', 'שה ספ ק': 'שהספק',
         'הא י־ב י־א ס (ABS)': 'ה־ABS', 'שמ כַל': 'שמְכַל'}
# 12.17 prints 'Ujk'; 12.19 shows the same clip as 'UJk', which is the one online
VIDEO_TYPOS = {'pBPGEPc7Ujk': 'pBPGEPc7UJk'}


def apply_fixes(s):
    for a, b in FIXES.items():
        s = s.replace(a, b)
    return s
def locate(doc, qs, key_pages):
    """(page, y) of every question number in the PDF, in order."""
    first_signs_page = key_pages[21] + 1
    where = {}
    cur = (0, 0)
    for q in qs:
        found = None
        if q['ch'] != SIGNS:
            for pno in range(cur[0], first_signs_page):
                for w in doc[pno].get_text('words'):
                    t = w[4].lstrip('.')
                    if w[0] > 330 and re.match(rf'{re.escape(q["id"])}(?!\d)', t) and (pno, w[1]) > cur:
                        if not found or (pno, w[1]) < found:
                            found = (pno, w[1])
                if found:
                    break
        else:
            for pno in range(max(cur[0], first_signs_page), len(doc)):
                for b in doc[pno].get_text('blocks'):
                    c = re.sub(r'\s', '', b[4])
                    m = re.match(r'^(\d{1,2})[?:]?\.(?!\d)|^\.(\d{1,2})(?!\d)', c)
                    if b[2] > 440 and m and int(m.group(1) or m.group(2)) == q['k']:
                        found = (pno, b[1])
                        break
                if found:
                    break
        if found:
            where[q['id']] = found
            if q['ch'] != SIGNS or found > cur:
                cur = found
    return where


def crop_images(doc, qs, where):
    os.makedirs(IMG_DIR, exist_ok=True)
    for f in os.listdir(IMG_DIR):
        os.remove(os.path.join(IMG_DIR, f))
    order = sorted((v, k) for k, v in where.items())
    by_page = {}
    for (pno, y), qid in order:
        by_page.setdefault(pno, []).append((y, qid))
    qmap = {q['id']: q for q in qs}
    owner = {}  # image -> question
    for pno, items in by_page.items():
        page = doc[pno]
        wants = any(NEEDS_PIC.search(qmap[qid]['q']) for _, qid in items)
        boxes = [(fitz.Rect(i['bbox']), 'img') for i in page.get_image_info()]
        if wants:  # some signs are vector drawings or built from small tiles
            boxes += [(fitz.Rect(d['rect']), 'draw') for d in page.get_drawings()]
        for r, kind in boxes:
            small = r.width < 25 or r.height < 25
            if kind == 'draw' and (r.width < 12 or r.height < 12 or r.width > 420):
                continue
            cy = (r.y0 + r.y1) / 2
            mine = [qid for y, qid in items if y - 10 <= cy]
            if (small or kind == 'draw') and not (mine and NEEDS_PIC.search(qmap[mine[-1]]['q'])):
                continue
            qid = mine[-1] if mine else None
            if qid is None:
                prev = [o for o in order if o[0][0] < pno]
                if not prev:
                    continue
                qid = prev[-1][1]
                if where[qid][0] != pno - 1:
                    continue
            owner.setdefault(qid, []).append((pno, r))
    made = 0
    for qid, rects in owner.items():
        q = qmap[qid]
        pno = max(set(p for p, _ in rects), key=[p for p, _ in rects].count)
        rects = [r for p, r in rects if p == pno]
        u = fitz.Rect(rects[0])
        for r in rects[1:]:
            u |= r
        pad = (8, 4, 8, 16) if q['ch'] == SIGNS else (3, 3, 3, 3)
        u = fitz.Rect(u.x0 - pad[0], u.y0 - pad[1], u.x1 + pad[2], u.y1 + pad[3]) & doc[pno].rect
        zoom = min(2.4, 760 / max(u.width, 1))
        pix = doc[pno].get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=u, alpha=False)
        name = f'q{qid.replace(".", "_")}.jpg'
        pix.save(os.path.join(IMG_DIR, name), jpg_quality=80)
        q['img'] = os.path.join(IMG_DIR, name)
        made += 1
    return made


# ---------- Explanations are written per question into explain/<group>.json ----------
EXPORT_GROUPS = {'g1': [1, 2, 3, 4, 5, 6], 'g2': [7, 8, 9], 'g3': [10, 11, 12, 13], 'g4': [14, 15],
                 'g5': [16, 17, 18], 'g6': [19, 20, 21, 22], 'g7': [SIGNS]}

if __name__ == '__main__':
    VOCAB = build_vocab()
    doc = fitz.open(BANK_PDF)
    qs, names, problems = parse_text()
    keys, key_pages = parse_keys(doc)
    print('chapters:', len(names), 'questions parsed:', len(qs), 'problems:', len(problems))
    for n in sorted(names):
        got = [q for q in qs if q['ch'] == n]
        print(f'  {n:2} {names[n][:40]:40} parsed={len(got):3} keys={len(keys.get(n, {})):3} max_k={max([q["k"] for q in got] or [0])}')
    for p in problems:
        print('PROBLEM', p)
    for q in qs:
        q['a'] = keys[q['ch']][q['k']]
        q['q'] = apply_fixes(q['q'])
        q['o'] = [apply_fixes(o) for o in q['o']]
    alive = pull_videos(qs)
    print('videos:', len(alive), 'online:', sum(alive.values()), 'offline:', [v for v, ok in alive.items() if not ok])
    if '--singles' in sys.argv:
        for q in qs:
            for s in [q['q']] + q['o']:
                for m in re.finditer(rf'(?:^|\s)([{HEB}][\u0591-\u05c7]*)(?=\s|$)', s):
                    ctx = s[max(0, m.start() - 15):m.end() + 15]
                    if not re.search(r'רחוב|נתיב|מכונית|רכב|כביש|צומת|אות', ctx):
                        print('SINGLE', q['id'], repr(ctx))
    where = locate(doc, qs, key_pages)
    print('located in PDF:', len(where), 'of', len(qs))
    print('  not located:', [q['id'] for q in qs if q['id'] not in where])
    made = crop_images(doc, qs, where)
    print('pictures:', made)
    if '--export' in sys.argv:
        exp_in = os.path.join(WORK, 'explain_in')
        os.makedirs(exp_in, exist_ok=True)
        for g, chs in EXPORT_GROUPS.items():
            items = [{'id': q['id'], 'chapter': names[q['ch']], 'q': q['q'],
                      'options': {LETTERS[i]: o for i, o in enumerate(q['o'])},
                      'correct': LETTERS[q['a']],
                      **({'picture': q['img']} if 'img' in q else {}),
                      **({'video': 'https://www.youtube.com/watch?v=' + q['v']} if 'v' in q else {})}
                     for q in qs if q['ch'] in chs]
            with open(os.path.join(exp_in, f'{g}.json'), 'w', encoding='utf-8') as f:
                json.dump(items, f, ensure_ascii=False, indent=1)
            print('exported', g, len(items), '->', exp_in)
    # explanations written per question (explain_<group>.json: {"id": "text"})
    written = {}
    for fn in sorted(os.listdir(HERE)):
        if re.fullmatch(r'explain_g\d+\.json', fn):
            written.update({k: v for k, v in json.load(open(os.path.join(HERE, fn), encoding='utf-8')).items()
                            if not k.startswith('_')})
    images = {}
    for q in qs:
        if 'img' in q:
            with open(q['img'], 'rb') as f:
                images[q['id']] = 'data:image/jpeg;base64,' + base64.b64encode(f.read()).decode()
            q['img'] = 1
    for q in qs:
        if written.get(q['id']):
            q['e'] = written[q['id']].strip()
    print('explanations:', sum(1 for q in qs if 'e' in q), 'of', len(qs),
          ' missing:', [q['id'] for q in qs if 'e' not in q][:30])
    bank = {
        'chapters': [{'n': n, 'name': names[n]} for n in sorted(names)],
        'qs': [{k: q[k] for k in ('id', 'ch', 'q', 'o', 'a', 'img', 'v', 'vdead', 'e') if k in q} for q in qs],
    }
    with open(os.path.join(HERE, 'bank.js'), 'w', encoding='utf-8') as f:
        f.write('// Generated by build_bank.py from c:\\dev\\docs\\BIPBIP - do not edit by hand.\n')
        f.write('const BANK = ' + json.dumps(bank, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('bank.js written:', os.path.getsize(os.path.join(HERE, 'bank.js')), 'bytes')
    with open(os.path.join(HERE, 'images.js'), 'w', encoding='utf-8') as f:
        f.write('// Generated by build_bank.py - the question pictures as data URLs, by question id.\n')
        f.write('const IMAGES = ' + json.dumps(images, separators=(',', ':')) + ';\n')
    print('images.js written:', len(images), 'pictures,', os.path.getsize(os.path.join(HERE, 'images.js')), 'bytes')
    if '--sample' in sys.argv:
        import random
        random.seed(int(sys.argv[-1]))
        for q in random.sample([q for q in qs if q['ch'] != SIGNS], 14):
            a = keys[q['ch']][q['k']]
            print(f"\n[{q['id']}] {q['q']}\n   ✔ {LETTERS[a]}. {q['o'][a]}\n   other: " + ' | '.join(o for i, o in enumerate(q['o']) if i != a))
    for n in sorted(names):
        have = {q['k'] for q in qs if q['ch'] == n}
        miss = [k for k in keys.get(n, {}) if k not in have]
        extra = [k for k in have if k not in keys.get(n, {})]
        if miss or extra:
            print(f'  ch{n}: missing text for {miss}  missing key for {extra}')

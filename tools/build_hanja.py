"""Builds data/hanja.json (recommended hanja) and data/hanja-all.json (every legal name hanja, for 돌림자 and surnames).

usage: python3 tools/build_hanja.py <data-gov.csv> <Unihan folder> <avoided characters file>

- data-gov.csv: the Supreme Court's name hanja list, as collected by rutopio/Korean-Name-Hanja-Charset (MIT)
- Unihan: https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip (radical and residual strokes)
- avoided characters: a plain text file with every 불용한자 to leave out. The site combines four published lists.
"""
import csv, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
gov, unihan, avoid_file = sys.argv[1], Path(sys.argv[2]), sys.argv[3]

# Strokes of the 214 Kangxi radicals in their full form. 원획법 counts 氵 as 水 (4), 艹 as 艸 (6), and so on.
STROKES = {}
for n, last in enumerate([6, 29, 60, 94, 117, 146, 166, 175, 186, 194, 200, 204, 208, 210, 211, 213, 214], 1):
    for r in range(max(STROKES, default=0) + 1, last + 1):
        STROKES[r] = n

# 자원오행 by radical, after the table published by Prof. 김만태 (namestory.dsso.kr, 이름의 음양오행 구성 원리).
ELEMENTS = {
    '목': [75, 140, 115, 100, 145, 118, 119, 120, 148, 109, 174, 181, 182, 186, 50, 202, 40, 169, 5, 10, 37, 59, 64, 168],
    '화': [61, 86, 72, 113, 147, 155, 187, 189, 196, 183, 172, 144, 60, 159, 73],
    '토': [32, 49, 46, 93, 116, 102, 123, 161, 212, 201, 138, 27, 53, 38, 9, 162, 166, 163, 170, 19, 70],
    '금': [167, 18, 62, 96, 112, 154, 106, 149, 160, 164, 12, 111, 177, 188, 107, 20, 21, 69, 110, 117],
    '수': [85, 30, 39, 74, 95, 143, 195, 184, 203, 84, 101, 104, 130, 173, 29, 150, 36],
}
BY_RADICAL = {r: e for e, rs in ELEMENTS.items() for r in rs}
# Characters the same table places by meaning, which win over the radical.
BY_MEANING = {c: e for e, cs in {
    '목': '朴李東林柳華茂秀補産箕範綠眞建長守元', '화': '怡恩惠煥爀照晳顥明普智昌昶駿翊鳳儁載',
    '토': '奎在均基崇崔美男良娟娘隱郞郁牟進道正', '금': '鉉鍾判創劉珏珉璨玩碩現賢貞皓謙新兌尙',
    '수': '渙浩海沈泳法喆哲呂吉國善宣益鮮餘甫點'}.items() for c in cs}
# Radicals that other published tables place differently (俊 is 토 in this table and 화 at sajuforum.com), and single
# characters with the same problem. They still work as a 돌림자, but their element is marked '?' and never counted.
DISPUTED = {9, 113, 181}
DISPUTED_CHARS = set('度庠序廈兼典受友充彩彰宣影')
# Number characters count as their value.
NUMBERS = dict(zip('一二三四五六七八九十', range(1, 11)))
# Unihan's count is one off here. The Kangxi dictionary gives 成 seven strokes, 淵 twelve and 肅 thirteen.
FIXED = {'成': 7, '盛': 12, '誠': 14, '城': 10, '繡': 19, '晸': 13, '奫': 15}

rs, total = {}, {}
for name in ('Unihan_IRGSources.txt', 'Unihan_RadicalStrokeCounts.txt'):
    for line in open(unihan / name, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) != 3:
            continue
        c = chr(int(p[0][2:], 16))
        if p[1] == 'kRSUnicode':
            rs[c] = [(int(re.match(r'\d+', v)[0]), int(v.split('.')[1])) for v in p[2].split()]
        elif p[1] == 'kTotalStrokes':
            total[c] = int(p[2].split()[0])

def strokes(c):
    r, rest = rs[c][0]
    return NUMBERS.get(c) or FIXED.get(c) or STROKES[r] + rest

def element(c):
    if c in DISPUTED_CHARS or rs[c][0][0] in DISPUTED:
        return None
    return BY_MEANING.get(c) or BY_RADICAL.get(rs[c][0][0])

def norm(c):  # compatibility ideographs (樂 as 낙/락/악) share one meaning and one shape
    import unicodedata
    return unicodedata.normalize('NFKC', c)

legal = {}
for row in csv.DictReader(open(gov, encoding='utf-8')):
    c = norm(row['hanja'])
    for s in re.findall('[가-힣]', row['hangul']) if c in rs else []:  # a few rows list two sounds
        legal.setdefault(s, [])
        if c not in legal[s]:
            legal[s].append(c)

# A name hanja read with ㄴ or ㄹ first may also be written the way it sounds, ㅇ or ㄴ (rule of the court's list).
def initial_law(s):
    k = ord(s) - 0xAC00
    lead, rest, vowel = k // 588, k % 588, (k % 588) // 28
    y = vowel in (2, 3, 6, 7, 12, 17, 20)
    out = []
    if lead == 5:
        out.append(chr(0xAC00 + (11 if y else 2) * 588 + rest))
    if lead == 2 and y:
        out.append(chr(0xAC00 + 11 * 588 + rest))
    return out
sounds = {}
for s, cs in legal.items():
    for t in [s] + initial_law(s):
        sounds.setdefault(t, [])
        sounds[t] += [c for c in cs if c not in sounds[t]]

avoid = set(Path(avoid_file).read_text(encoding='utf-8'))
picks, dropped = {}, {'불용': [], '인명용 아님': [], '오행 불명': []}
for line in open(ROOT / 'tools/hanja_picks.txt', encoding='utf-8'):
    if line.startswith('#') or not line.strip():
        continue
    s, *items = line.split()
    plain = 0
    for it in items:
        if it == '~':
            plain = 1
            continue
        c, mean = it[0], it[1:]
        why = '불용' if c in avoid else '인명용 아님' if c not in sounds.get(s, []) else '오행 불명' if not element(c) else None
        if why:
            dropped[why].append(s + c)
        else:
            picks.setdefault(s, []).append([c, mean, strokes(c), element(c)] + [1] * plain)

every = {}
for s, cs in sorted(sounds.items()):
    every[s] = ''.join(f"{c}{strokes(c)}{element(c) or '?'}{'x' if c in avoid else ''}" for c in cs)
out = ROOT / 'data'
surnames = {}
for word in ' '.join(l for l in open(ROOT / 'tools/surnames.txt', encoding='utf-8') if not l.startswith('#')).split():
    ko, chars = re.match('([가-힣]+)(.+)', word).groups()
    each = [chars] if len(ko) > 1 else chars  # 남궁 has one spelling of two characters
    surnames[ko] = [[w, sum(strokes(c) for c in w)] for w in each]
pool = {line.split()[0]: line.split()[1:] for line in open(ROOT / 'tools/pool.txt', encoding='utf-8')}
missing = sorted({c for names in pool.values() for n in names for c in n if c not in picks})
pool = {k: [n for n in dict.fromkeys(names) if not set(n) & set(missing)] for k, names in pool.items()}
json.dump({'picks': picks, 'surnames': surnames, 'pool': pool}, open(out / 'hanja.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(every, open(out / 'hanja-all.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('추천', len(picks), '소리', sum(map(len, picks.values())), '자 / 전체', len(every), '소리', len({c for cs in legal.values() for c in cs}), '자')
print('이름 후보', {k: len(v) for k, v in pool.items()}, '한자가 없어 빠진 소리', ''.join(missing))
for k, v in dropped.items():
    print(k, len(v), ' '.join(v))
for c in {x[0] for v in picks.values() for x in v}:  # a full radical never has fewer strokes than the written form
    if strokes(c) < total[c]:
        print('획수 확인', c, strokes(c), total[c])

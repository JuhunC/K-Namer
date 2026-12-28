"""Collect each year's least used names into data/rare.json.

The court publishes only the top 20, so the long tail comes from NameChart (https://www.namechart.kr,
robots.txt allows crawling), which aggregates the same court registrations.

FLOOR is deliberate: names given to fewer than five babies in a year can point to one real child,
so they are never collected. "Least used" therefore means exactly FLOOR babies in that year.
"""
import json, re, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

FLOOR = 5
OUT = Path(__file__).resolve().parent.parent / "data" / "rare.json"
ROW = re.compile(r"(?:^| )\d[\d,]* (?:(?:[\d,]+|신규) )?([가-힣]+) ([\d,]+)(?= )")


def page(year, gender, n):
    url = f"https://www.namechart.kr/chart/{year}?gender={gender}&page={n}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (name statistics build script)"})
    html = urllib.request.urlopen(req, timeout=25).read().decode()
    time.sleep(0.25)
    text = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", html, flags=re.S)
    text = re.sub(r"\s+", " ", text)
    return [(n, int(c.replace(",", ""))) for n, c in ROW.findall(text[text.rfind("이름 출생아 수") + 8:])]


def collect(gender):
    out, n, asked = {}, 13, 0
    for year in range(2025, 2007, -1):
        seen, got = {}, lambda k: seen[k] if k in seen else seen.setdefault(k, page(year, gender, k))
        # walk to the first page that contains FLOOR, then read on until the counts drop below it
        while got(n)[0][1] <= FLOOR and n > 1:
            n -= 1
        while got(n)[-1][1] > FLOOR:
            n += 1
        names, k = [], n
        while True:
            names += [name for name, c in got(k) if c == FLOOR]
            if got(k)[-1][1] < FLOOR:
                break
            k += 1
        out[year], asked = sorted(set(names)), asked + len(seen)
    return out, asked


if __name__ == "__main__":
    with ThreadPoolExecutor(2) as pool:
        (f, a), (m, b) = pool.map(collect, "fm")
    data = {"floor": FLOOR, "F": f, "M": m}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print("requests", a + b, "bytes", OUT.stat().st_size)
    for g, d in (("F", f), ("M", m)):
        print(g, {y: len(v) for y, v in sorted(d.items())})
    print("sample", f[2025][:12], m[2025][:12])

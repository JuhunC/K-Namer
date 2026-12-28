"""Collect each year's least used names into data/rare.json.

The court publishes only the top 20, so the long tail comes from NameChart (https://www.namechart.kr,
robots.txt allows crawling), which aggregates the same court registrations.

FLOOR is deliberate: names given to fewer than five babies in a year can point to one real child,
so they are never collected. A year's list is the names that exactly FLOOR babies got that year.

One quiet year does not make a name rare: 정은 had five babies in 2025 but 2,459 since 2008. So a name
is kept only if its total since 2008 is at most CAP, and each list runs from the smallest total up.
"""
import json, re, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

FLOOR = 5
CAP = 100
OUT = Path(__file__).resolve().parent.parent / "data" / "rare.json"
ROW = re.compile(r"(?:^| )\d[\d,]* (?:(?:[\d,]+|신규) )?([가-힣]+) ([\d,]+)(?= )")


def page(chart, gender, n):
    """One page of a ranking. chart is a year, or "all" for the total since 2008."""
    url = f"https://www.namechart.kr/chart/{chart}?gender={gender}&page={n}"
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


def totals(gender):
    out, n = {}, 1
    while True:
        rows = page("all", gender, n)
        out.update((name, c) for name, c in rows if c >= FLOOR)
        if not rows or rows[-1][1] < FLOOR:
            return out
        n += 1


def combine(years, total):
    """{year: [[name, total since 2008], ...]}, rarest first."""
    out = {}
    for y, names in years.items():
        for n in names:
            assert total[n] >= FLOOR, (y, n)
        out[y] = sorted(([n, total[n]] for n in names if total[n] <= CAP), key=lambda e: (e[1], e[0]))
        assert len(out[y]) >= 16, (y, len(out[y]))  # a tournament needs sixteen names
    return out


def write(f, m):
    OUT.write_text(json.dumps({"floor": FLOOR, "cap": CAP, "F": f, "M": m}, ensure_ascii=False, separators=(",", ":")))
    print("bytes", OUT.stat().st_size)
    for g, d in (("F", f), ("M", m)):
        print(g, {y: len(v) for y, v in sorted(d.items())})
        print("  2025 rarest", d[max(d)][:10])


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        years, total = [pool.submit(collect, g) for g in "fm"], [pool.submit(totals, g) for g in "fm"]
        write(*(combine(y.result()[0], t.result()) for y, t in zip(years, total)))

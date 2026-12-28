"""Rebuild data/names.json and data/map.json from downloaded source files.

    python3 tools/build_data.py <name-ranking.json> <skorea-provinces-2018-topo-simple.json>

Sources
  names: https://seq.kr/data/name-ranking.json, a mirror of the Supreme Court of Korea's
         "상위 출생신고 이름 현황" (https://stfamily.scourt.go.kr, registration-date basis, provisional).
  map:   https://github.com/southkorea/southkorea-maps (Statistics Korea / KOSTAT 2018, free to share or remix).

The mirror lacks Seoul for 2021-2022. Those two lists were read from the court's own query page
on 2026-12-28 and are filled in below. The script fails if the numbers stop adding up.
"""
import json, math, sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data"

SEOUL_2021_2022 = {
    "M": "이준972 이안879 서준774 지호711 하준705 도윤703 시우680 은우607 태오571 선우570 수호542 주원515 유준505 예준484 이든471 준우454 우진439 우주421 윤우421 로운404",
    "F": "이서816 서아738 지아683 지안678 유나658 하윤632 지우554 서윤551 아린549 시아530 리아525 아윤509 수아485 지유475 하린446 서연413 하은413 예나404 태리376 서하369",
}


# National top ten for earlier birth years, announced by the Supreme Court on 25 January 2009 for every tenth year
# from 1948. Ranks only: no counts, no provinces. Read from https://www.fnnews.com/news/200901231312518490 and checked
# against the Yonhap report of the same release, https://www.khan.co.kr/article/20090125090008A (first four places).
ERAS = {
    "1988": {"M": "지훈 성민 현우 정훈 동현 준영 민수 준호 상현 진우", "F": "지혜 지은 수진 혜진 은지 지영 아름 지현 지연 보람"},
    "1998": {"M": "동현 지훈 성민 현우 준호 민석 민수 준혁 준영 승현", "F": "유진 민지 수빈 지원 지현 지은 현지 은지 예진 예지"},
}


def eras():
    out = {y: {g: text.split() for g, text in by.items()} for y, by in ERAS.items()}
    assert all(len(set(top)) == 10 for by in out.values() for top in by.values())
    return out


def names(src):
    d = json.loads(Path(src).read_text())
    for g, text in SEOUL_2021_2022.items():
        top = [[t.rstrip("0123456789"), int("".join(c for c in t if c.isdigit()))] for t in text.split()]
        assert len(top) == 20
        d["sido"][g]["2021-2022"].setdefault("서울", top)
    checked = 0
    for g in "MF":
        for win, by_region in d["sido"][g].items():
            assert set(by_region) == set(d["regions"]), (g, win)
            a, b = win.split("-")
            na, nb = dict(d["nat"][g][a]["top"]), dict(d["nat"][g][b]["top"])
            for n in na.keys() & nb.keys():
                if all(n in dict(t) for t in by_region.values()):
                    total, parts = na[n] + nb[n], sum(dict(t)[n] for t in by_region.values())
                    # Region codes changed inside two windows, so a few filings fall outside the lists:
                    # Gangwon (June 2023) and Jeonbuk (January 2024), then the merged 전남광주 (July 2026).
                    slack = {"2023-2024": 0.01, "2025-2026": 0.03}.get(win, 0)
                    ok = 0 <= total - parts <= total * slack
                    assert ok, (g, win, n, total, parts)
                    checked += 1
    print("regional sums checked against national totals:", checked)
    out = {
        "updated": d["updated"], "partialYear": d["partialYear"], "years": d["years"], "regions": d["regions"],
        "windows": sorted(d["sido"]["M"]), "nat": d["nat"], "sido": d["sido"], "eras": eras(),
    }
    (OUT / "names.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))


SHORT = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주",
         "대전광역시": "대전", "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원도": "강원",
         "충청북도": "충북", "충청남도": "충남", "전라북도": "전북", "전라남도": "전남", "경상북도": "경북",
         "경상남도": "경남", "제주특별자치도": "제주"}
LON0, LAT0, KM = 127.7, 35.9, 25.0  # map centre; kilometres per scene unit


def project(p):
    return ((p[0] - LON0) * 111.32 * math.cos(math.radians(LAT0)) / KM, (p[1] - LAT0) * 110.95 / KM)


def simplify(pts, tol):
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    L = math.hypot(bx - ax, by - ay)
    best, at = 0, 0
    for i, (x, y) in enumerate(pts[1:-1], 1):
        dist = abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L if L else math.hypot(x - ax, y - ay)
        if dist > best:
            best, at = dist, i
    if best <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[: at + 1], tol)[:-1] + simplify(pts[at:], tol)


def area(r):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 2


def korea(src):
    sys.setrecursionlimit(20000)
    t = json.loads(Path(src).read_text())
    (sx, sy), (tx, ty) = t["transform"]["scale"], t["transform"]["translate"]
    raw = []
    for arc in t["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            pts.append(project((x * sx + tx, y * sy + ty)))
        raw.append(pts)
    # Arcs are shared between neighbours, so simplifying them keeps borders watertight.
    arcs = [simplify(p, 0.028) if area(p) > 0.004 or p[0] != p[-1] else p for p in raw]

    def ring(ids):
        out = []
        for i in ids:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            out += a[:-1]
        return out

    regions = {}
    obj = next(iter(t["objects"].values()))
    for geo in obj["geometries"]:
        name = SHORT[geo["properties"]["name"]]
        polys = geo["arcs"] if geo["type"] == "MultiPolygon" else [geo["arcs"]]
        rings = []
        for poly in polys:
            r = ring(poly[0])
            far_east = r[0][0] > 10  # Ulleungdo and Dokdo stay whatever their size
            if len(r) >= 3 and (area(r) > 0.012 or far_east):
                holes = [h for h in map(ring, poly[1:]) if len(h) >= 3 and area(h) > 0.012]
                rings.append([[[round(x, 3), round(y, 3)] for x, y in q] for q in [r, *holes]])
        rings.sort(key=lambda p: -area(p[0]))
        regions[name] = rings
        print(name, len(rings), sum(len(p[0]) for p in rings), [round(v, 2) for v in rings[-1][0][0]])
    (OUT / "map.json").write_text(json.dumps(regions, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    names(sys.argv[1])
    korea(sys.argv[2])

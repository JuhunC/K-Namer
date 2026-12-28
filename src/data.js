// Name statistics: lookups over data/names.json. Counts are birth registrations, top 20 only.
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const code = ch => ch.charCodeAt(0) - 0xac00;

export const isName = s => /^[가-힣]{1,5}$/.test(s);
export const initials = s => [...s].map(c => (code(c) >= 0 && code(c) < 11172 ? CHO[Math.floor(code(c) / 588)] : c)).join('');
export const hasFinal = s => code(s.at(-1)) % 28 > 0;
export const calling = s => s + (hasFinal(s) ? '아' : '야');
export const josa = (s, withFinal, without) => s + (hasFinal(s) ? withFinal : without);
export const num = n => n.toLocaleString('ko-KR');
export const GENDER = { F: '여아', M: '남아' };

export async function loadStats(url, rareUrl) {
  const [d, tail] = await Promise.all([url, rareUrl].map(u => fetch(u).then(r => r.json())));
  const rankIn = (list, name) => {
    const hit = list?.find(([n]) => n === name);
    if (!hit) return null;
    return { rank: hit[1] == null ? list.indexOf(hit) + 1 : 1 + list.filter(([, c]) => c > hit[1]).length, count: hit[1] };
  };
  const windowOf = y => d.windows.find(w => w.split('-').includes(String(y))) || null;
  // 1988 and 1998 come from a separate court release: a national top ten in order, without counts (null).
  const eraYears = Object.keys(d.eras).map(Number);
  const isEra = y => eraYears.includes(y);
  const stops = [...eraYears, ...d.years];
  const eraTop = Object.fromEntries(eraYears.map(y => [y, { F: d.eras[y].F.map(n => [n, null]), M: d.eras[y].M.map(n => [n, null]) }]));
  const national = (g, y) => eraTop[y]?.[g] ?? d.nat[g][y].top;
  const regional = (g, w, r) => d.sido[g][w][r];
  const regionRank = (name, g, w, r) => (w ? rankIn(regional(g, w, r), name) : null);
  const years = (name, g) => stops.map(y => ({ y, hit: rankIn(national(g, y), name) }));

  // The name that sets a region apart: its best-ranked name outside the national top 20 of both years,
  // or, when there is none, the one that climbs furthest above its national rank.
  function special(g, w, r) {
    const [a, b] = w.split('-').map(y => national(g, y));
    const natRank = n => Math.min(rankIn(a, n)?.rank ?? 99, rankIn(b, n)?.rank ?? 99);
    const list = regional(g, w, r).map(([name]) => ({ name, ...regionRank(name, g, w, r), nat: natRank(name) }));
    return list.find(e => e.nat === 99) || list.sort((p, q) => q.nat - q.rank - (p.nat - p.rank))[0];
  }

  const all = { F: new Map(), M: new Map() };
  for (const g of 'FM') {
    const add = (list, k) => list.forEach(([n, c]) => all[g].set(n, (all[g].get(n) || 0) + c * k));
    d.years.forEach(y => add(national(g, y), 1));
    d.windows.forEach(w => d.regions.forEach(r => add(regional(g, w, r), 0.001)));
    eraYears.forEach(y => add(eraTop[y][g].map(([n], i) => [n, 10 - i]), 0.001));
  }
  const listed = (name, g) => all[g].has(name);
  const byWeight = g => [...all[g]].sort((p, q) => q[1] - p[1]).map(([n]) => n);

  // Least used names. Each year lists names that exactly tail.floor babies got, with their total since 2008 (at most tail.cap),
  // rarest first. The current year is still being counted, so it borrows the last full one.
  const rareYear = y => Math.min(y, d.partialYear - 1);
  const rare = (g, y) => tail[g][rareYear(y)];
  const totals = { F: new Map(), M: new Map() };
  for (const g of 'FM') Object.values(tail[g]).flat().sort((p, q) => p[1] - q[1]).forEach(([n, c]) => totals[g].set(n, c));
  const rareTotal = (name, g) => totals[g].get(name) ?? null;
  const rareYears = (name, g) => Object.keys(tail[g]).filter(y => tail[g][y].some(([n]) => n === name)).map(Number);

  function search(q, g, rareFirst = false) {
    if (!q) return [];
    const onlyCho = [...q].every(c => CHO.includes(c));
    const few = [...totals[g].keys()], pool = rareFirst ? [...few, ...byWeight(g)] : [...byWeight(g), ...few];
    const hit = onlyCho ? pool.filter(n => initials(n).startsWith(q)) : pool.filter(n => n.startsWith(q));
    const loose = onlyCho ? [] : pool.filter(n => !n.startsWith(q) && n.includes(q));
    return [...hit, ...loose].slice(0, 8);
  }
  const similar = (name, g) => {
    const pool = byWeight(g).filter(n => n !== name);
    const same = pool.filter(n => n.at(-1) === name.at(-1) || n[0] === name[0]);
    return [...pool.filter(n => initials(n) === initials(name)), ...same].filter((n, i, a) => a.indexOf(n) === i).slice(0, 5);
  };
  const allText = [...new Set([...all.F.keys(), ...all.M.keys()].join(''))].join('');
  return { ...d, eraYears, isEra, stops, windowOf, national, regional, regionRank, years, special, listed, search, similar, allText, rankIn, rare, rareYear, rareYears, rareTotal, floor: tail.floor, cap: tail.cap };
}

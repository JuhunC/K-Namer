// The four pillars (사주) and the element a name should bring (용신). No DOM here, so it can be tested on its own.
import { calculateSaju, lunarToSolar, solarToLunar, getGapja } from 'manseryeok';

export const STEMS = '甲乙丙丁戊己庚辛壬癸', BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const STEM_KO = '갑을병정무기경신임계', BRANCH_KO = '자축인묘진사오미신유술해';
export const ELEMENTS = ['목', '화', '토', '금', '수']; // each feeds the next (상생) and restrains the one after that (상극)
export const HANJA = { 목: '木', 화: '火', 토: '土', 금: '金', 수: '水' };
const step = (e, n) => ELEMENTS[(ELEMENTS.indexOf(e) + n + 5) % 5];
export const feeds = e => step(e, 1), fedBy = e => step(e, -1), restrains = e => step(e, 2), restrainedBy = e => step(e, -2);
/** 생 (either feeds the other), 비 (same), 극 (either restrains the other) */
export const relation = (a, b) => (a === b ? '비' : feeds(a) === b || feeds(b) === a ? '생' : '극');

const stemElement = i => ELEMENTS[Math.floor(i / 2)];
const branchElement = i => '수토목목토화화토금금토수'[i];
// 월률분야: how many of a branch's thirty days belong to each hidden stem.
const HIDDEN = {
  子: '壬10癸20', 丑: '癸9辛3己18', 寅: '戊7丙7甲16', 卯: '甲10乙20', 辰: '乙9癸3戊18', 巳: '戊7庚7丙16',
  午: '丙10己9丁11', 未: '丁9乙3己18', 申: '戊7壬7庚16', 酉: '庚10辛20', 戌: '辛9丁3戊18', 亥: '戊7甲7壬16',
};
const hidden = b => [...HIDDEN[b].matchAll(/(.)(\d+)/g)].map(m => [stemElement(STEMS.indexOf(m[1])), m[2] / 30]);

const pillar = (stem, branch) => ({
  stem: STEMS[stem], branch: BRANCHES[branch], ko: STEM_KO[stem] + BRANCH_KO[branch],
  stemElement: stemElement(stem), branchElement: branchElement(branch),
});
const fromHanja = h => pillar(STEMS.indexOf(h[0]), BRANCHES.indexOf(h[1]));
const shift = ({ year, month, day }, n) => {
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};

/** Solar date for the form's date. Throws a RangeError with a Korean message when the date does not exist. */
export function toSolar({ year, month, day, lunar, leap }) {
  if (!lunar) {
    const d = shift({ year, month, day }, 0);
    if (d.month !== month || d.day !== day) throw new RangeError(`양력 ${year}년 ${month}월에는 ${day}일이 없습니다.`);
    return d;
  }
  let solar;
  try { solar = lunarToSolar(year, month, day, !!leap).solar; } catch { solar = null; }
  const back = solar && solarToLunar(solar.year, solar.month, solar.day).lunar;
  if (!back || back.month !== month || back.day !== day || !!back.isLeapMonth !== !!leap) {
    throw new RangeError(`음력 ${year}년에는 ${leap ? '윤' : ''}${month}월 ${day}일이 없습니다.`);
  }
  return { year: solar.year, month: solar.month, day: solar.day };
}

/**
 * birth: { year, month, day, lunar, leap, hour, minute, longitude, useSun, lateZi }
 * hour is null when unknown. useSun reads the clock by the sun at the birthplace. lateZi keeps 23:00–24:00 in the same day (야자시).
 * The library supplies lunar dates, solar terms and Korea's old clock changes. The day and hour pillars are worked out here,
 * because a birth just before midnight needs one consistent rule for both.
 */
export function fourPillars(birth) {
  const solar = toSolar(birth), known = birth.hour != null, notes = [];
  const args = [solar.year, solar.month, solar.day];
  const r = known
    ? calculateSaju(...args, birth.hour, birth.minute, { clock: 'korea-legal', longitude: birth.longitude })
    : calculateSaju(...args);
  const year = fromHanja(r.yearPillarHanja), month = fromHanja(r.monthPillarHanja);
  const dayPillar = d => fromHanja(getGapja(d.year, d.month, d.day).dayPillarHanja);
  let date = solar, hour = null, sun = null;
  if (known) {
    const clock = birth.hour * 60 + birth.minute;
    let t = clock;
    if (birth.useSun && r.correctedTime) {
      t = r.correctedTime.hour * 60 + r.correctedTime.minute;
      const turn = t - clock > 720 ? -1 : t - clock < -720 ? 1 : 0; // the correction crossed midnight
      if (turn) date = shift(date, turn);
      sun = { hour: Math.floor(t / 60), minute: t % 60, turn };
    }
    const late = t >= 23 * 60;
    const next = shift(date, 1);
    const root = STEMS.indexOf(dayPillar(late ? next : date).stem); // 자시 always takes its stem from the day it opens
    if (late && !birth.lateZi) date = next;
    const branch = Math.floor(((t + 60) % 1440) / 120);
    hour = pillar((root * 2 + branch) % 10, branch); // 오자시두법
    if (r.nearBoundary) notes.push('절기가 바뀌는 순간과 1분 안쪽이라 월주가 달라질 수 있습니다.');
    if (r.clockNotice) notes.push('이때 우리나라 시계는 지금과 달랐습니다(서머타임이나 옛 표준시). 그 차이를 반영했습니다.');
  } else if (r.sajuBoundary) {
    const { term, at, yearChanges } = r.sajuBoundary;
    notes.push(`이날 ${at.hour}시 ${at.minute}분에 ${term.name} 절기가 들어 ${yearChanges ? '연주와 월주가' : '월주가'} 바뀝니다. 태어난 시각을 넣어야 정확합니다.`);
  }
  const l = solarToLunar(...args).lunar;
  return { year, month, day: dayPillar(date), hour, solar, lunar: { year: l.year, month: l.month, day: l.day, leap: !!l.isLeapMonth }, sun, notes };
}

/** Share of each element in percent. The month branch weighs three, the day and hour branches one and a half, the rest one.
 *  The day stem is the child, so it is left out. */
export function balance(p) {
  const share = Object.fromEntries(ELEMENTS.map(e => [e, 0]));
  for (const [x, weight] of [[p.year, 1], [p.month, 3], [p.day, 1.5], [p.hour, 1.5]]) {
    if (!x) continue;
    if (x !== p.day) share[x.stemElement] += 1;
    for (const [e, part] of hidden(x.branch)) share[e] += weight * part;
  }
  const total = ELEMENTS.reduce((n, e) => n + share[e], 0);
  for (const e of ELEMENTS) share[e] = (share[e] / total) * 100;
  return share;
}

/** 용신: the season comes first when it is extreme (조후), otherwise the strength of the day stem decides (억부). */
export function usefulElement(p) {
  const share = balance(p), me = p.day.stemElement;
  const role = { 비겁: me, 인성: fedBy(me), 식상: feeds(me), 재성: restrains(me), 관성: restrainedBy(me) };
  const of = k => share[role[k]], help = of('비겁') + of('인성'), strong = help >= 50;
  const season = '亥子丑'.includes(p.month.branch) ? '겨울' : '巳午未'.includes(p.month.branch) ? '여름' : null;
  const climate = season === '겨울' ? '화' : season === '여름' ? '수' : null;
  let use, aid, why, rule;
  if (climate && share[climate] < 10) {
    rule = '조후';
    [use, aid] = [climate, fedBy(climate)];
    why = `${season}에 태어났는데 ${climate === '화' ? '덥혀 줄 화(火)' : '식혀 줄 수(水)'} 기운이 ${Math.round(share[climate])}%뿐이라, 온도를 맞추는 일을 먼저 봅니다.`;
  } else {
    rule = '억부';
    let k;
    if (strong) k = of('인성') > of('비겁') ? ['재성', '식상'] : of('관성') > 0 ? ['관성', '재성'] : ['식상', '재성'];
    else k = of('재성') > Math.max(of('식상'), of('관성')) ? ['비겁', '인성'] : ['인성', '비겁'];
    [use, aid] = k.map(x => role[x]);
    const day = `${p.day.stem}(${HANJA[me]}) 일간`;
    why = strong
      ? `${day}을 돕는 기운이 ${Math.round(help)}%로 강한 편(신강)이라, 넘치는 힘을 ${{ 재성: '쓸 곳을 주는', 관성: '다스리는', 식상: '풀어내는' }[k[0]]} 기운을 찾습니다.`
      : `${day}을 돕는 기운이 ${Math.round(help)}%로 약한 편(신약)이라, 힘을 보태는 기운을 찾습니다.`;
  }
  return { share, me, help, strong, season, use, aid, avoid: restrainedBy(use), rule, why };
}

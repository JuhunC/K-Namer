// Finds names that pass all three checks (용신오행, 81수리, 발음오행) and judges a name someone already has. No DOM here.
import { relation, feeds, restrainedBy } from './saju.js';

// Numbers that two published 81수리 tables both call good (irum.com and a 작명요결 copy). Any other number fails.
export const GOOD = new Set([1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 38, 39, 41, 45, 47, 48, 52, 57, 58, 61, 63, 65, 67, 68, 73, 75, 81]);
export const FRAMES = [['원격', '초년'], ['형격', '청년'], ['이격', '중년'], ['정격', '말년과 전체']];

const LEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', TAIL = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const parts = s => { const k = s.charCodeAt(0) - 0xac00; return [LEAD[Math.floor(k / 588)], TAIL[k % 28]]; };
/** Element of a consonant. 'common' is what most naming offices use; 'haerye' follows the 훈민정음 해례본, which swaps ㅇㅎ and ㅁㅂㅍ. */
export function soundElement(c, school = 'common') {
  if ('ㄱㄲㅋㄳㄺ'.includes(c)) return '목';
  if ('ㄴㄷㄸㄹㅌㄵㄶㄼㄽㄾㅀ'.includes(c)) return '화';
  if ('ㅅㅆㅈㅉㅊ'.includes(c)) return '금';
  return 'ㅇㅎ'.includes(c) === (school === 'common') ? '토' : '수';
}

/** How the name sounds from the surname on: the last consonant of one syllable meets the first of the next.
 *  Only the surname's last syllable counts, since nobody can change what happens inside 황보 or 제갈. */
export function sound(family, name, school) {
  const p = [...family.at(-1) + name].map(parts);
  const joins = p.slice(1).map(([lead], i) => {
    const from = p[i][1] || p[i][0];
    const a = soundElement(from, school), b = soundElement(lead, school);
    return { from, to: lead, a, b, how: relation(a, b) };
  });
  const leads = p.map(x => soundElement(x[0], school));
  return { joins, leads, ok: joins.every(j => j.how !== '극'), leadsOk: leads.slice(1).every((e, i) => relation(leads[i], e) !== '극') };
}

/** 원형이정. A one-letter name leaves its missing half out, so 이격 is the surname alone and is not judged. */
export function frames(surname, a, b = 0) {
  const n = [a + b, surname + a, surname + b, surname + a + b].map(x => (x > 81 ? x - 80 : x));
  return { n, ok: n.every((x, i) => GOOD.has(x) || (!b && i === 2)) };
}

/** One spelling against the two checks that hanja decide. opt: { strokes, use }.
 *  element is 'ok', 'bad', or 'open' when sources disagree about a letter. A 돌림자 is given, so it is never held against the name. */
export function judge(opt, letters) {
  const free = letters.filter(x => !x.fixed), f = frames(opt.strokes, letters[0].strokes, letters[1]?.strokes);
  const element = free.some(x => x.element === restrainedBy(opt.use)) ? 'bad' : free.some(x => !x.element) ? 'open' : letters.some(x => x.element === opt.use) ? 'ok' : 'bad';
  return { element, frames: f.n, numbers: f.ok };
}
/** How well the letters serve the chart. A lower order means a more familiar letter. */
const worth = (opt, letters) => {
  const gain = letters.reduce((n, { element: e }) => n + (e === opt.use ? 10 : e === opt.aid ? 7 : e === feeds(opt.use) ? 1 : 3), 0) / letters.length;
  return gain * 2 - letters.reduce((n, x) => n + x.order, 0) * 0.7;
};
/** Hanja for a name someone already has in mind: spellings that pass both checks, or the nearest misses when none does.
 *  lists holds the letters to try for each syllable. */
export function spellName(opt, lists) {
  const all = [];
  for (const a of lists[0]) for (const b of lists[1] ?? [null]) {
    if (b && a.hanja === b.hanja) continue;
    const letters = b ? [a, b] : [a], j = judge(opt, letters);
    all.push({ letters, hits: (j.element === 'ok') + j.numbers, score: worth(opt, letters) });
  }
  const most = all.reduce((n, x) => Math.max(n, x.hits), 0);
  return { spell: all.filter(x => x.hits === most).sort((x, y) => y.score - x.score).slice(0, 12), pass: most === 2 };
}

// Everyday words and slips of the tongue that a syllable pair can spell by accident.
const WORDS = new Set(('지지 나나 아나 소주 소지 유산 유지 유서 유기 유언 유해 우유 우기 주지 주사 주인 주소 주유 주기 주리 수리 수소 수주 수해 시인 시소 시해 시비 시기 시도 이자 이상 이기 이해 이유 이주 이사 이익 이의 ' +
  '가지 가해 가주 가서 가정 가수 가사 가명 가상 다리 다수 도리 도주 도산 도지 도서 도수 도시 도청 미수 미인 미지 미정 보지 보수 보기 보석 보상 보안 자지 자주 재수 재해 재주 재상 재기 재미 재선 정지 정리 정신 정상 정서 정수 정도 정자 정기 정의 정화 ' +
  '조리 조수 조기 조지 조사 조화 성기 성인 성교 성희 성병 성서 진리 진지 진상 진수 진도 채소 채무 태수 태아 태도 하지 하수 하인 하리 하도 해수 해리 해지 해서 해안 해상 해주 해소 해명 해도 호수 호소 호주 호기 화기 화수 화재 화상 환호 환희 환수 효도 효수 효용 ' +
  '연기 연인 연소 연하 연도 연상 연애 영상 영수 영원 영하 영재 예수 예리 예언 예상 예정 예의 오지 오리 오해 온수 온기 온도 완수 완주 우수 우아 우의 우정 운수 운영 운하 원수 원리 원인 원주 원하 유리 유치 유의 유도 유혜 윤리 의사 의지 의자 의리 의도 의정 이리 ' +
  '인상 인기 인주 인도 인정 인지 인해 인수 일기 일지 일주 일정 일도 일수 전기 전주 전시 전수 전선 전지 전원 제주 제수 제시 제도 제정 제조 종기 종이 종지 주의 주도 주정 준수 준하 지구 지도 지리 지상 지시 지하 지주 지정 지지 지기 지세 지경 창호 창조 창의 창수 철수 철도 철지 청소 청하 청주 청아 청도 한기 한도 한지 한정 한수 혜하 ' +
  '강도 강제 강조 강수 강서 강세 강의 강화 건조 건수 경기 경도 경시 경주 경제 경호 경의 경지 경수 규제 규정 규율 균도 근시 근수 기도 기미 기지 기수 기원 기상 기일 기도 기온 노래 노화 노선 단지 단수 단도 단서 단기 단주 단정 담수 담도 무리 무시 무지 무기 무도 무정 무제 무효 무선 무성 무사 민도 민의 병세 상도 상소 상자 상처 상하 상세 상수 상의 상제 상주 상태 상호 서리 서기 서시 서지 서재 서도 ' +
  '석유 선도 선수 선제 선호 설사 설치 성도 성립 성명 성수 성우 성의 성장 성지 세균 세기 세대 세상 세수 세제 소리 소수 소시 소화 소서 솔선 송지 수도 수시 수지 수의 수제 수정 시아 시세 시소 시수 신도 신지 신기 신세 아기 아시 아주 아지 안도 안주 안서 양도 양지 양주 양수 양호 언도 언제 여기 여유 여지 열도 열기 열정 열의').split(' '));
// Keep natural names that happen to be on the list above.
for (const n of ['수지', '유리', '이수', '인하', '준수', '우주', '시아', '은하', '연하', '환희', '연수', '지상', '성우', '이재', '수정', '우정', '유지', '영재', '영수', '영원', '경호', '경수', '인수', '기원', '선호', '상호', '지하']) WORDS.delete(n);
const SLIPS = ['김치', '주길', '주기', '고자', '고기', '고지', '변태', '변소', '변기', '변수', '방구', '방해', '방귀', '임신', '임시', '강도', '강제', '노예', '노인', '노제', '도지', '도주', '마지', '문제', '반지', '배신', '배수', '설사', '소주', '소지', '양아', '오해', '원수', '원시', '전세', '전기', '전화', '전시', '조기', '조지', '지진', '지지', '차도', '차주', '하수', '한기', '현기', '유해', '유산', '유서', '사기', '사고', '사지', '구기', '구제', '공해', '공주', '공기', '금지', '기지', '성기', '성희롱', '석유', '백수', '백치', '안주', '신기루', '서기', '우유', '인상', '인도', '국수', '피주', '황사', '천재지', '정지', '제사'];
const slips = (family, given) => SLIPS.some(w => (family + given).startsWith(w)) || family === given[0] || family === given;

/**
 * opt: { family, strokes, use, aid, gender, count, school, fixed: { syllable, at, hanja, strokes, element } | null, skip: [syllables] }
 * strokes is the 원획 of the whole surname. pool is { F, M, F1, M1 }, picks is { syllable: [[漢, 훈, strokes, element], …] }.
 * flow(name) says from 0 to 1 how close a name is to what parents pick these days.
 * Returns names, best first. Each carries every hanja spelling that passes.
 */
export function suggest(opt, pool, picks, flow = () => 0) {
  const { fixed } = opt;
  const base = opt.count === 1 ? pool[opt.gender + '1'] : pool[opt.gender];
  const natural = new Set(base), names = new Set(base);
  if (opt.count === 2) {
    const heads = [...new Set(base.map(n => n[0]))], ends = [...new Set(base.map(n => n[1]))];
    // Fresh pairs only join in when a 돌림자 rules out most ready-made names.
    if (fixed) for (const x of fixed.at ? heads : ends) names.add(fixed.at ? x + fixed.syllable : fixed.syllable + x);
  }
  const letters = (syllable, i) => (fixed && fixed.at === i ? [[fixed.hanja, fixed.mean ?? '', fixed.strokes, fixed.element]] : picks[syllable] ?? [])
    .map((h, order) => ({ hanja: h[0], mean: h[1], strokes: h[2], element: h[3], order: order + (h[4] ? 11 : 0), fixed: !!(fixed && fixed.at === i) }));
  const out = [];
  for (const name of names) {
    if (fixed && name[fixed.at] !== fixed.syllable) continue;
    if (opt.skip.some(c => name.includes(c)) || slips(opt.family, name)) continue;
    if (!natural.has(name) && (WORDS.has(name) || name[0] === name[1])) continue;
    const s = sound(opt.family, name, opt.school);
    if (!s.ok) continue;
    const spell = [];
    const firsts = letters(name[0], 0), seconds = name[1] ? letters(name[1], 1) : [null];
    for (const a of firsts) for (const b of seconds) {
      if (b && a.hanja === b.hanja) continue;
      const both = b ? [a, b] : [a], j = judge(opt, both);
      if (j.element === 'ok' && j.numbers) spell.push({ letters: both, score: worth(opt, both) });
    }
    if (!spell.length) continue;
    spell.sort((x, y) => y.score - x.score);
    const joined = s.joins.reduce((n, j) => n + (j.how === '생' ? 3 : 1.5), 0) / s.joins.length;
    const score = spell[0].score + joined * 2 + (s.leadsOk ? 3 : 0) + flow(name) * 7 + (natural.has(name) ? 4 : 0);
    out.push({ name, sound: s, spell: spell.slice(0, 12), score, fresh: !natural.has(name) });
  }
  out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ko'));
  // Spread the first syllables out, so the first screen is not twelve names starting with 서.
  const queue = [...out], mixed = [];
  while (queue.length) {
    const recent = mixed.slice(-5).map(x => x.name[0]);
    const i = queue.slice(0, 24).findIndex(x => (fixed && fixed.at === 0) || !recent.includes(x.name[0]));
    mixed.push(queue.splice(Math.max(0, i), 1)[0]);
  }
  return mixed;
}

// The 사주 작명 page: form → eight characters → 용신 → names → one name in detail.
import { loadStats, calling, josa, num } from './data.js';
import { unlock, clack, pluck, callName } from './sound.js';
import { $, el, store, savedGender, kept, keepText, toggleKept, setupShell } from './shell.js';
import { fourPillars, usefulElement, toSolar, fedBy, restrainedBy, HANJA, ELEMENTS } from './saju.js';
import { suggest, spellName, judge, sound, FRAMES, GOOD } from './naming.js';

const marked = (tag, element, props, ...kids) => { const e = el(tag, props, ...kids); e.dataset.e = element ?? '?'; return e; };
const version = new URL(import.meta.url).search;
const load = f => fetch(`data/${f}${version}`).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const SYLLABLES = /^[가-힣]{1,2}$/;

// Longitude of each place's main city. Abroad there is no Korean clock to correct, so the time is used as written.
const PLACES = [['서울', 126.98], ['부산', 129.08], ['대구', 128.6], ['인천', 126.71], ['광주', 126.85], ['대전', 127.38], ['울산', 129.31], ['세종', 127.29], ['경기', 127.03], ['강원 영서 (춘천·원주)', 127.8], ['강원 영동 (강릉·속초)', 128.8], ['충북', 127.49], ['충남', 126.9], ['전북', 127.1], ['전남', 126.7], ['경북', 128.7], ['경남', 128.5], ['제주', 126.53], ['해외', null]];

const s = { gender: savedGender(), calendar: 'solar', count: '2', fixedAt: '', zi: 'next', sun: 'sun', school: 'common', family: null, fixed: null };
let data, stats, every = null, chart = null, list = [], shown = 0, open = null;
const ready = Promise.all([load('hanja.json'), loadStats('data/names.json' + version, 'data/rare.json' + version)]).then(([d, st]) => { data = d; stats = st; });
const allHanja = () => (every ??= load('hanja-all.json').catch(e => { every = null; throw e; }));
// "漢13수x": character, strokes, element, x when it is a 불용한자
const spellings = async syllable => [...((await allHanja())[syllable] ?? '').matchAll(/(\D)(\d+)([목화토금수?])(x?)/gu)].map(m => ({ hanja: m[1], strokes: +m[2], element: m[3] === '?' ? null : m[3], avoid: !!m[4] }));

/* ---------- form ---------- */
$('place').append(...PLACES.map(([name, lon], i) => el('option', { value: i, textContent: name })));
const paints = {};
for (const id of ['gender', 'calendar', 'count', 'fixedAt', 'zi', 'sun', 'school']) {
  const paint = paints[id] = () => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === s[id]); };
  $(id).addEventListener('click', e => { const v = e.target.dataset.v; if (v === undefined) return; s[id] = v; paint(); changed(id); });
  paint();
}
function changed(id) {
  if (id === 'gender') { document.body.classList.toggle('boy', s.gender === 'M'); store.set('gender', s.gender); }
  if (id === 'count') { $('fixedField').hidden = s.count === '1'; }
  if (id === 'fixedAt') { $('fixedPick').hidden = !s.fixedAt; say('fixedMsg'); if (s.fixedAt) $('fixed').focus(); }
}
const say = (id, text = '', bad = false) => { $(id).textContent = text; $(id).classList.toggle('bad', bad); };

function chips(box, options, chosen, pick, label) {
  box.replaceChildren(...options.map(o => {
    const b = el('button', { type: 'button', onclick: () => { pick(o); for (const x of box.children) x.setAttribute('aria-pressed', x === b); } }, o.hanja, label ? el('small', { textContent: label(o) }) : null);
    b.setAttribute('aria-pressed', o === chosen);
    return b;
  }));
}
// `was` is the hanja chosen before, when the form is filled in again.
async function familyChanged(was) {
  const v = $('family').value.trim();
  s.family = null;
  $('familyHanja').replaceChildren();
  if (!SYLLABLES.test(v)) return say('familyMsg');
  await ready;
  let options = (data.surnames[v] ?? []).map(([hanja, strokes]) => ({ hanja, strokes }));
  if (!options.length && v.length === 1) options = (await spellings(v)).slice(0, 24);
  if ($('family').value.trim() !== v) return;
  if (!options.length) return say('familyMsg', `${v}씨의 한자를 찾지 못했습니다. 성을 다시 확인해 주세요.`, true);
  const first = options.find(o => o.hanja === was) ?? options[0];
  s.family = { ko: v, ...first };
  chips($('familyHanja'), options, first, o => { s.family = { ko: v, ...o }; });
  say('familyMsg', options.length > 1 ? '우리 집 한자를 골라 주세요. 획수가 달라집니다.' : '');
}
$('family').addEventListener('input', () => familyChanged());

async function fixedChanged(was) {
  const v = $('fixed').value.trim();
  s.fixed = null;
  $('fixedHanja').replaceChildren();
  if (!/^[가-힣]$/.test(v)) return say('fixedMsg');
  await ready;
  const options = await spellings(v);
  if ($('fixed').value.trim() !== v) return;
  if (!options.length) return say('fixedMsg', `‘${v}’로 읽는 인명용 한자가 없습니다.`, true);
  const known = new Map((data.picks[v] ?? []).map(h => [h[0], h[1]]));
  options.sort((a, b) => known.has(b.hanja) - known.has(a.hanja)); // familiar letters first
  const pick = o => {
    s.fixed = { syllable: v, mean: known.get(o.hanja), ...o };
    say('fixedMsg', o.avoid ? `${o.hanja}${josa(v, '은', '는').slice(1)} 불용한자로 보는 자료가 있습니다. 돌림자라서 그대로 쓰되 결과에 적어 둡니다.` : '');
  };
  const before = options.find(o => o.hanja === was) ?? null;
  chips($('fixedHanja'), options, before, pick);
  if (before) pick(before); else say('fixedMsg', '돌림자 한자를 골라 주세요.');
}
$('fixed').addEventListener('input', () => fixedChanged().catch(() => say('fixedMsg', '한자 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', true)));
$('noTime').onchange = e => { $('time').disabled = e.target.checked; say('timeMsg', e.target.checked ? '시주를 뺀 여섯 글자로 봅니다. 용신이 달라질 수 있습니다.' : ''); };

function readForm() {
  const wrong = (id, box, text) => { say(box, text, true); const fold = $(id).closest('details'); if (fold) fold.open = true; $(id).focus(); return null; };
  for (const m of ['familyMsg', 'dateMsg', 'timeMsg']) if ($(m).classList.contains('bad')) say(m);
  if (!s.family) return wrong('family', 'familyMsg', '성을 한글로 적어 주세요.');
  const [y, m, d] = ['y', 'm', 'd'].map(id => +$(id).value.trim());
  if (!(y >= 1900 && y <= 2049)) return wrong('y', 'dateMsg', '연도는 1900년부터 2049년까지 네 자리로 적어 주세요.');
  if (!(m >= 1 && m <= 12)) return wrong('m', 'dateMsg', '월은 1부터 12까지 적어 주세요.');
  if (!(d >= 1 && d <= 31)) return wrong('d', 'dateMsg', '일을 확인해 주세요.');
  const date = { year: y, month: m, day: d, lunar: s.calendar !== 'solar', leap: s.calendar === 'leap' };
  try { toSolar(date); } catch (e) { return wrong('d', 'dateMsg', e.message); }
  const time = $('noTime').checked ? null : $('time').value;
  if (time === '') return wrong('time', 'timeMsg', '태어난 시각을 넣거나 ‘모릅니다’를 눌러 주세요.');
  if (s.count === '2' && s.fixedAt && !s.fixed) return wrong('fixed', 'fixedMsg', '돌림자와 한자를 고르거나 ‘없음’을 눌러 주세요.');
  const [name, longitude] = PLACES[$('place').value], [hour, minute] = time ? time.split(':').map(Number) : [null, 0];
  return { ...date, hour, minute, place: name, longitude: longitude ?? 135, useSun: s.sun === 'sun' && longitude != null, abroad: longitude == null, lateZi: s.zi === 'same' };
}

$('birth').onsubmit = e => { e.preventDefault(); unlock(); run(); };
$('toCheck').onclick = () => { unlock(); run(false, true); };
const glide = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
/** quiet: the same answer is being put back after a trip to the map, so nothing moves or makes a sound. toCheck: go to 이름 풀이. */
async function run(quiet = false, toCheck = false) {
  const button = $('birth').querySelector('.main');
  button.disabled = true;
  try {
    await ready;
    const birth = readForm();
    if (!birth) return;
    const p = fourPillars(birth);
    if (birth.abroad && birth.hour != null) p.notes.push('해외 출생은 그곳 시각을 그대로 썼습니다. 절기가 바뀌는 날이면 월주가 다를 수 있습니다.');
    const u = usefulElement(p);
    chart = {
      birth, p, u, use: u.use, aid: u.aid, family: s.family, gender: s.gender, count: +s.count, school: s.school,
      fixed: s.count === '2' && s.fixedAt ? { ...s.fixed, at: +s.fixedAt } : null,
      skip: [...$('skip').value].filter(c => /[가-힣]/.test(c)),
    };
    store.set('surname', s.family.ko); // the map uses the same surname
    showChart(quiet);
    findNames();
    showCheck();
    $('empty').hidden = true;
    $('result').hidden = false;
    if (quiet) return;
    if (toCheck) { $('given').focus({ preventScroll: true }); return $('check').scrollIntoView({ behavior: glide() }); }
    $('chartTitle').focus({ preventScroll: true });
    if (innerWidth <= 900) $('result').scrollIntoView({ behavior: glide() });
    else scrollTo({ top: 0 });
  } catch (err) {
    console.error(err);
    say('dateMsg', '계산에 필요한 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.', true);
  } finally { button.disabled = false; }
}
$('edit').onclick = () => { $('birth').scrollIntoView({ behavior: glide() }); $('y').focus({ preventScroll: true }); };

/* ---------- the form survives a trip to another tab, and goes when the window closes ---------- */
const TEXT = ['family', 'y', 'm', 'd', 'time', 'fixed', 'skip', 'given'], CHOICE = ['gender', 'calendar', 'count', 'fixedAt', 'zi', 'sun', 'school'], MEMO = 'knamer:birth';
let forget = false;
addEventListener('pagehide', () => {
  try {
    if (forget || !['y', 'm', 'd'].some(id => $(id).value)) return sessionStorage.removeItem(MEMO);
    sessionStorage.setItem(MEMO, JSON.stringify({
      text: TEXT.map(id => $(id).value), choice: CHOICE.map(id => s[id]), place: $('place').value, noTime: $('noTime').checked,
      family: s.family?.hanja, fixed: s.fixed?.hanja, use: chart?.use, shown, y: scrollY,
    }));
  } catch { /* private mode */ }
});
async function restore() {
  let memo = null;
  try { memo = JSON.parse(sessionStorage.getItem(MEMO)); } catch { /* private mode */ }
  if (!memo) { $('family').value = store.get('surname', ''); return $('family').value ? familyChanged() : null; }
  TEXT.forEach((id, i) => { $(id).value = memo.text[i] ?? ''; });
  CHOICE.forEach((id, i) => { if (id !== 'gender') { s[id] = memo.choice[i]; paints[id](); } });
  $('place').value = memo.place;
  $('noTime').checked = $('time').disabled = memo.noTime;
  $('fixedField').hidden = s.count === '1';
  $('fixedPick').hidden = !s.fixedAt;
  $('wish').open = s.count === '1' || !!s.fixedAt || !!$('skip').value;
  await Promise.all([familyChanged(memo.family), s.fixedAt ? fixedChanged(memo.fixed) : null]);
  if (!memo.use) return;
  await run(true);
  if (!chart) return;
  if (memo.use !== chart.use) setUse(memo.use);
  while (shown < memo.shown && shown < list.length) more();
  scrollTo({ top: memo.y, behavior: 'instant' });
}
$('forget').onclick = () => { forget = true; store.set('surname', ''); location.reload(); };

/* ---------- the eight characters ---------- */
const two = n => String(n).padStart(2, '0');
function showChart(quiet) {
  const { p, birth, family } = chart, day = d => `${d.year}년 ${d.month}월 ${d.day}일`;
  $('chartTitle').textContent = `${family.ko}씨 ${chart.gender === 'F' ? '여자' : '남자'} 아이의 사주`;
  let when = `양력 ${day(p.solar)}, 음력 ${p.lunar.year}년 ${p.lunar.leap ? '윤' : ''}${p.lunar.month}월 ${p.lunar.day}일`;
  if (birth.hour != null) when += ` ${two(birth.hour)}:${two(birth.minute)}`;
  if (p.sun) when += ` (${birth.place.split(' (')[0]}의 해로는 ${p.sun.turn < 0 ? '전날 ' : p.sun.turn > 0 ? '다음 날 ' : ''}${two(p.sun.hour)}:${two(p.sun.minute)})`;
  $('chartDate').textContent = when;
  // Read right to left, as a 사주 is written: year on the right, hour on the left.
  const columns = [['시주', p.hour], ['일주', p.day], ['월주', p.month], ['연주', p.year]];
  $('pillars').replaceChildren(...columns.map(([title, x], c) => {
    if (!x) return el('figure', {}, el('div', { className: 'block none', textContent: '시각 모름' }), el('div', { className: 'block none', textContent: '시각 모름' }), el('figcaption', {}, el('b', { textContent: title })));
    const block = (ch, e, row) => { const b = marked('div', e, { className: (quiet ? 'block' : 'block drop') + (title === '일주' && !row ? ' me' : ''), textContent: ch }); b.style.setProperty('--i', (3 - c) * 2 + row); return b; };
    return el('figure', {}, block(x.stem, x.stemElement, 0), block(x.branch, x.branchElement, 1), el('figcaption', {}, el('b', { textContent: `${title} ${x.ko}` }), `${x.stemElement} · ${x.branchElement}`));
  }));
  if (!quiet && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (let i = 0; i < (p.hour ? 8 : 6); i++) setTimeout(() => clack(0.35), 250 + i * 85);
  $('notes').replaceChildren(...p.notes.map(n => el('li', { textContent: n })));
}

function setUse(e) { chart.use = e; chart.aid = e === chart.u.use ? chart.u.aid : fedBy(e); findNames(); }
function showUse() {
  const { u, use, aid } = chart, own = use !== u.use;
  $('useTitle').textContent = `용신은 ${use}(${HANJA[use]}), 희신은 ${aid}(${HANJA[aid]})`;
  $('useWhy').textContent = own ? `직접 고른 용신입니다. 계산으로는 ${u.use}(${HANJA[u.use]})였습니다.` : u.why;
  const top = Math.max(...Object.values(u.share));
  $('elements').replaceChildren(...ELEMENTS.map(e => {
    const bar = el('i');
    bar.style.height = (u.share[e] / top) * 58 + 'px';
    const tag = e === use ? el('em', { textContent: '용신' }) : e === aid ? el('em', { className: 'aid', textContent: '희신' }) : null;
    const b = marked('button', e, { type: 'button', onclick: () => { unlock(); clack(); setUse(e); } }, bar, tag, el('b', { textContent: HANJA[e] }), el('span', { textContent: `${e} ${Math.round(u.share[e])}%` }));
    b.setAttribute('aria-pressed', e === use);
    return b;
  }));
  $('useHint').textContent = own ? '계산한 용신으로 돌아가려면 그 기운을 다시 누르세요.' : '다른 곳에서 받은 용신이 있으면 그 기운을 눌러 바꾸세요. 이름도 함께 바뀝니다.';
}

/* ---------- names ---------- */
// How close a name is to today's taste: how often its syllables, in their places, appear in the court's lists since 2019.
const RECENT = 2019, taste = {};
function flow(g) {
  if (taste[g]) return taste[g];
  const at = [{}, {}], whole = new Set();
  const add = ([n, c]) => { if (n.length !== 2) return; whole.add(n); at.forEach((m, i) => { m[n[i]] = (m[n[i]] || 0) + c; }); };
  stats.stops.filter(y => y >= RECENT).forEach(y => stats.national(g, y).forEach(add));
  Object.keys(stats.sido[g]).filter(w => w >= String(RECENT)).forEach(w => stats.regions.forEach(r => stats.regional(g, w, r).forEach(add)));
  const top = at.map(m => Math.max(...Object.values(m)));
  return (taste[g] = n => (n.length === 2 ? at.reduce((sum, m, i) => sum + 0.4 * Math.sqrt((m[n[i]] || 0) / top[i]), whole.has(n) ? 0.2 : 0) : 0));
}
const best = name => (stats.listed(name, chart.gender) ? stats.years(name, chart.gender).filter(e => e.hit).sort((a, b) => a.hit.rank - b.hit.rank || b.y - a.y)[0] : null);
const rankText = name => { const b = best(name); return b ? `${b.y}년 전국 ${b.hit.rank}위` : stats.listed(name, chart.gender) ? '시도별 20위 안' : ''; };
const reading = letter => `${letter.mean ? letter.mean + ' ' : ''}`;

function findNames() {
  showUse();
  const { family, use, aid, gender, count, school, fixed, skip } = chart;
  list = suggest({ family: family.ko, strokes: family.strokes, use, aid, gender, count, school, fixed, skip }, data.pool, data.picks, flow(gender));
  shown = 0;
  $('cards').replaceChildren();
  if (list.length) {
    $('nameTitle').textContent = `모두 통과한 이름 ${num(list.length)}개`;
    const fixedNote = fixed && restrainedBy(use) === fixed.element ? ` 돌림자 ${fixed.hanja}의 ${fixed.element} 기운은 용신을 누르지만, 돌림자라서 그대로 두었습니다.` : '';
    $('nameNote').textContent = `용신을 담은 한자가 있고, ${count === 1 ? '바꿀 수 있는 수리가' : '네 수리가'} 모두 길하며, 성부터 끝 글자까지 소리가 부딪치지 않습니다. 용신과 희신을 많이 담고 요즘 이름에 가까운 순서입니다.${fixedNote}`;
  } else {
    $('nameTitle').textContent = '모두 통과한 이름이 없습니다';
    const clash = fixed && !fixed.at && sound(family.ko, fixed.syllable, school).joins.find(j => j.how === '극');
    $('nameNote').textContent = clash ? `‘${family.ko}’ 다음에 ‘${fixed.syllable}’${josa(fixed.syllable, '이', '가').slice(1)} 오면 소리가 ${clash.a}(${HANJA[clash.a]})와 ${clash.b}(${HANJA[clash.b]})로 부딪칩니다. 돌림자를 끝 글자로 옮기거나, 세부 기준에서 발음오행을 바꿔 보세요.` : fixed ? '돌림자의 획수나 소리가 성과 맞지 않습니다. 돌림자 자리를 바꾸거나, 돌림자 없이 다시 찾아 보세요.'
      : count === 1 ? '한 글자 이름은 맞는 획수가 적습니다. 두 글자로 바꿔 보세요.' : skip.length ? '피하고 싶은 글자를 줄여 보세요.' : `희신인 ${aid}(${HANJA[aid]})를 눌러 찾아 보세요.`;
  }
  more();
}
function pair(name, letters) { return el('span', { className: 'pair' }, ...letters.map((x, i) => marked('span', x.element, { className: 'block', textContent: name[i] }))); }
function more() {
  const next = list.slice(shown, shown + 12);
  $('cards').append(...next.map(n => {
    const { letters } = n.spell[0], rank = rankText(n.name);
    return el('button', { type: 'button', className: 'card', onclick: () => { unlock(); choose(n); } }, pair(n.name, letters),
      el('span', { className: 'han', textContent: letters.map(x => x.hanja).join('') }),
      el('span', { className: 'mean', textContent: letters.map((x, i) => `${reading(x)}${n.name[i]}`).join(', ') }),
      rank ? el('span', { className: 'rank', textContent: rank }) : null);
  }));
  shown += next.length;
  $('more').hidden = shown >= list.length;
}
$('more').onclick = () => { const at = shown; more(); $('cards').children[at]?.focus(); };

/* ---------- a name someone already has in mind ---------- */
function showCheck() {
  const { family, gender } = chart, mine = kept(gender).filter(n => SYLLABLES.test(n));
  $('checkFamily').textContent = family.ko;
  $('givenKept').replaceChildren(...(mine.length ? [el('p', { className: 'quiet', textContent: '담아 둔 후보' }), ...mine.map(n => el('button', { type: 'button', className: 'chip', textContent: n, onclick: () => check(n) }))] : []));
}
$('checkForm').onsubmit = e => {
  e.preventDefault();
  let v = $('given').value.replace(/\s/g, '');
  if (v.length > 2 && v.startsWith(chart.family.ko)) v = v.slice(chart.family.ko.length); // the whole name was typed
  if (!v) return say('givenMsg', '성을 뺀 이름을 적어 주세요.', true);
  if (!/^[가-힣]+$/.test(v)) return say('givenMsg', '이름은 한글로 적어 주세요.', true);
  if (v.length > 2) return say('givenMsg', '한자 이름은 두 글자까지 풀이합니다.', true);
  $('given').value = v;
  check(v);
};
/** Every 인명용 한자 for a syllable, the familiar ones first. */
async function letters(syllable) {
  const known = data.picks[syllable] ?? [], order = new Map(known.map((h, i) => [h[0], i + (h[4] ? 11 : 0)])), mean = new Map(known.map(h => [h[0], h[1]]));
  return (await spellings(syllable)).map(o => ({ ...o, mean: mean.get(o.hanja), order: order.get(o.hanja) ?? 20 })).sort((a, b) => a.order - b.order);
}
async function check(name) {
  unlock();
  say('givenMsg');
  try {
    // Only letters with a known meaning are offered: the full list also holds the likes of 餕, leftover food. Those can still be picked by hand.
    const lists = await Promise.all([...name].map(letters)), good = lists.map(l => l.filter(x => x.mean && !x.avoid));
    const { spell, pass } = good.every(l => l.length) ? spellName({ strokes: chart.family.strokes, use: chart.use, aid: chart.aid }, good) : { spell: [], pass: false };
    choose({ name, sound: sound(chart.family.ko, name, chart.school), spell, near: !pass }, lists);
  } catch (err) {
    console.error(err);
    say('givenMsg', '한자 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', true);
  }
}

/* ---------- one name ---------- */
/** n: { name, sound, spell: [{ letters }], near } — near means no spelling passes both hanja checks. lists: every hanja per syllable, when already loaded. */
function choose(n, lists = null) {
  pluck(4);
  open = { n, lists, letters: n.spell[0]?.letters ?? [...n.name].map(() => null) };
  say('pickMsg');
  $('pickName').replaceChildren(el('span', { className: 'pair' }, ...[...chart.family.ko].map(c => el('span', { className: 'block fam', textContent: c }))));
  chips($('spells'), n.spell.map(x => ({ hanja: x.letters.map(l => l.hanja).join(''), x })), null, o => { clack(0.5); open.letters = o.x.letters; detail(); });
  $('letters').replaceChildren();
  $('hand').open = !n.spell.length && !!lists?.every(l => l.length);
  if ($('hand').open) showLetters();
  detail();
  $('pick').showModal();
  $('pick').scrollTop = 0;
}
$('hand').addEventListener('toggle', () => { if ($('hand').open && !$('letters').children.length) showLetters(); });
async function showLetters() {
  const at = open, name = at.n.name, given = i => at.letters[i]?.fixed; // a 돌림자 stays as it is
  try { at.lists ??= await Promise.all([...name].map(letters)); } catch { $('letters').textContent = '한자 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'; return; }
  if (open !== at) return;
  $('letters').replaceChildren(...at.lists.map((list, i) => {
    const box = el('div', { className: 'chips scroll' });
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', `${name[i]} 한자`);
    if (given(i)) box.append(el('p', { textContent: `돌림자 ${at.letters[i].hanja}` }));
    else if (!list.length) box.append(el('p', { textContent: '이 소리로 읽는 인명용 한자가 없습니다. 한글로만 올릴 수 있습니다.' }));
    else {
      chips(box, list, null, o => { clack(0.5); open.letters = open.letters.map((x, k) => (k === i ? o : x)); detail(); }, o => [o.mean, o.avoid && '불용'].filter(Boolean).join(' '));
      list.forEach((o, k) => { box.children[k].dataset.e = o.element ?? '?'; });
    }
    return el('div', { className: 'letter' }, el('b', { textContent: name[i] }), box);
  }));
  paintChosen();
}
/** Marks the chips that match the letters on show, in both places they can be picked. */
function paintChosen() {
  const now = open.letters.map(x => x?.hanja), press = (b, on) => b.setAttribute('aria-pressed', on);
  open.n.spell.forEach((x, k) => press($('spells').children[k], x.letters.every((l, i) => l.hanja === now[i])));
  [...$('letters').querySelectorAll('.chips')].forEach((box, i) => box.querySelectorAll('button').forEach((b, k) => press(b, open.lists[i][k].hanja === now[i])));
}

const chip = (e, text) => marked('span', e, { className: 'el', textContent: text });
const MARK = { ok: '통과', bad: '어긋남', open: '보류' }, COUNT = ['', '한', '두', '세', '네'];
function detail() {
  const { n } = open, { family, use, aid } = chart, A = family.strokes, name = n.name;
  const chosen = open.letters.every(Boolean), pure = !!open.lists?.some(l => !l.length), pair2 = name.length === 2;
  const head = $('pickName').firstChild;
  while (head.children.length > family.ko.length) head.lastChild.remove();
  head.append(...pair(name, open.letters.map(x => x ?? {})).children);
  head.setAttribute('aria-label', family.ko + name);
  paintChosen();

  const by = open.letters.map((x, i) => x && { ...x, ko: name[i] }).filter(Boolean);
  const after = (x, withFinal, without) => x.hanja + josa(x.ko, withFinal, without).slice(1); // the particle follows the reading
  const j = chosen ? judge({ strokes: A, use }, open.letters) : null, state = {};
  const later = pure ? '한자가 없는 소리가 있어 보지 않습니다.' : '한자를 고르면 나옵니다.';
  const section = (key, title, ...kids) => {
    const mark = el('span', { className: 'mark ' + state[key], textContent: key === 'avoid' && state[key] === 'bad' ? '주의' : MARK[state[key]] });
    return el('section', {}, el('h3', {}, title, mark), ...kids);
  };
  const p = textContent => el('p', { textContent });

  state.use = j?.element ?? 'open';
  let one;
  if (!chosen) one = section('use', '용신오행', p(later));
  else {
    const role = e => (e === use ? '용신' : e === aid ? '희신' : null), carry = by.filter(x => role(x.element));
    const bring = carry.length === 2 && carry[0].element === carry[1].element
      ? `${after(carry[0], '과', '와')} ${after(carry[1], '이', '가')} 모두 ${role(carry[0].element)}인 ${carry[0].element}`
      : carry.map(x => `${after(x, '은', '는')} ${role(x.element)}인 ${x.element}`).join(', ');
    const press = by.filter(x => x.element === restrainedBy(use)), unsure = by.filter(x => !x.element);
    const said = [bring && `${bring} 기운을 담았습니다.`];
    if (!carry.some(x => x.element === use)) said.push(`용신인 ${use}(${HANJA[use]}) 기운을 담은 글자가 없습니다.`);
    for (const x of press) said.push(`${after(x, '은', '는')} 용신을 누르는 ${x.element}(${HANJA[x.element]}) 기운입니다.${x.fixed ? ' 돌림자라서 그대로 두었습니다.' : ''}`);
    for (const x of unsure) said.push(`${after(x, '은', '는')} 자료마다 오행을 다르게 봅니다.`);
    one = section('use', '용신오행', el('div', { className: 'chain' }, ...by.map(x => chip(x.element, `${x.hanja} ${reading(x)}${x.ko} · ${x.element ?? '오행 이견'}`))), p(said.filter(Boolean).join(' ')));
  }

  state.numbers = j ? (j.numbers ? 'ok' : 'bad') : 'open';
  let two;
  if (!chosen) two = section('numbers', '수리오행 (81수리)', p(later));
  else {
    const [a, b] = open.letters.map(x => x.strokes), sums = pair2 ? [[a, b], [A, a], [A, b], [A, a, b]] : [[a], [A, a], [A], [A, a]];
    const off = FRAMES.map((f, i) => !GOOD.has(j.frames[i]) && (pair2 || i !== 2)), wrong = FRAMES.filter((f, i) => off[i]).map(([title], k) => title);
    const dl = el('dl', { className: 'frames' }, ...FRAMES.map(([title, life], i) => el('div', { className: off[i] ? 'off' : '' }, el('dt', { textContent: title }), el('dd', { textContent: j.frames[i] }), el('small', { textContent: sums[i].length > 1 ? sums[i].join('+') : !pair2 && i === 2 ? '성만' : '이름만' }), el('small', { textContent: life }))));
    const verdict = wrong.length ? `${josa(wrong.join('·'), '은', '는')} 두 표가 함께 꼽은 길수가 아닙니다.` : pair2 ? '네 수가 모두 길수입니다.' : '나머지는 모두 길수입니다.';
    two = section('numbers', '수리오행 (81수리)', dl, p(`원획으로 ${[[family.hanja, A], ...by.map(x => [x.hanja, x.strokes])].map(([h, k]) => `${h} ${k}획`).join(', ')}. ${pair2 ? '' : '이격은 성만으로 정해져 바꿀 수 없으므로 판단에서 뺐습니다. '}${verdict}`));
  }

  state.sound = n.sound.ok ? 'ok' : 'bad';
  const how = { 생: '상생', 비: '같은 기운', 극: '상극' }, other = chart.school === 'common' ? 'haerye' : 'common';
  const joins = n.sound.joins.map(x => el('div', { className: 'chain' }, chip(x.a, `${x.from} ${x.a}`), '→', chip(x.b, `${x.to} ${x.b}`), how[x.how]));
  const heard = n.sound.ok ? `${[...family.ko + name].join('·')}, 이어지는 소리에 상극이 없습니다.${n.sound.leadsOk ? ' 첫소리끼리만 보아도 부딪치지 않습니다.' : ' 첫소리끼리만 보는 유파에서는 상극으로 볼 수 있습니다.'}`
    : `이어지는 소리에 상극이 있습니다. 소리는 한자를 바꿔도 그대로입니다.${n.sound.leadsOk ? ' 첫소리끼리만 보는 유파에서는 부딪치지 않습니다.' : ''}${sound(family.ko, name, other).ok ? ` 세부 기준의 발음오행을 ${other === 'haerye' ? '해례본' : '통용'}으로 바꾸면 부딪치지 않습니다.` : ''}`;
  const three = section('sound', '발음오행', ...joins, p(heard));

  const flagged = by.filter(x => x.avoid), rank = rankText(name);
  state.avoid = flagged.length ? 'bad' : chosen ? 'ok' : 'open';
  const four = section('avoid', '불용한자', p(flagged.length ? `${flagged.map(x => `${x.fixed ? '돌림자 ' : ''}${x.hanja}`).join(', ')}${josa(flagged.at(-1).ko, '은', '는').slice(1)} 불용한자로 보는 자료가 있습니다.${flagged.length < by.length ? ' 나머지 글자는 네 자료 어디에도 없습니다.' : ''}` : chosen ? '네 자료의 불용한자 목록에 없는 글자입니다.' : later), rank ? p(`이 이름은 ${josa(rank, '이', '가')} 가장 높은 순위였습니다.`) : null);

  const names = { use: '용신오행', numbers: '수리오행', sound: '발음오행', avoid: '불용한자' }, which = v => Object.keys(names).filter(k => state[k] === v).map(k => names[k]);
  const ok = which('ok'), bad = which('bad').filter(x => x !== names.avoid), wait = which('open');
  const unread = by.filter(x => !x.mean);
  $('verdict').textContent = pure ? `소리만 보았습니다. 발음오행을 ${n.sound.ok ? '통과했습니다' : '통과하지 못했습니다'}. 한자가 없는 소리가 있어 나머지는 보지 않습니다.` : [
    ok.length === 4 ? '네 가지를 모두 통과했습니다.' : ok.length ? `네 가지 가운데 ${COUNT[ok.length]} 가지를 통과했습니다.` : '',
    bad.length ? `${josa(bad.join(', '), '은', '는')} 어긋납니다.` : '',
    flagged.length ? '불용한자로 보는 글자가 있습니다.' : '',
    wait.length ? (chosen ? `${josa(wait.join(', '), '은', '는')} 자료가 갈려 보류했습니다.` : `${josa(wait.join(', '), '은', '는')} 한자를 고르면 나옵니다.`) : '',
    n.near && n.spell.length && open.letters === n.spell[0].letters ? '추천 한자 가운데에는 용신과 수리를 함께 맞추는 것이 없어, 가장 가까운 한자를 먼저 보여 드립니다.' : '',
    unread.length ? `${unread.map(x => x.hanja).join(', ')}의 뜻은 싣지 않았으니 한자 사전에서 확인해 주세요.` : '',
  ].filter(Boolean).join(' ');
  $('checks').replaceChildren(one, two, three, four);
  $('onMap').href = `./#${chart.gender}-${encodeURIComponent(name)}`;
  paintKeep();
}
const paintKeep = () => { if (open) $('keep').textContent = keepText(open.n.name, chart.gender); };
$('keep').onclick = () => { unlock(); say('pickMsg', toggleKept(open.n.name, chart.gender)); paintKeep(); showCheck(); };
$('call').onclick = () => {
  unlock();
  const text = `${chart.family.ko}${open.n.name}! ${calling(open.n.name)}`;
  say('pickMsg', callName(text + '~') ? `“${text}”` : `이 기기에는 한국어 음성이 없습니다. 소리 내어 “${calling(open.n.name)}” 하고 불러 보세요.`);
};
$('pickClose').onclick = () => $('pick').close();
setupShell({
  open: (name, g) => { location.href = `./#${g}-${encodeURIComponent(name)}`; },
  cup: g => { location.href = `./#cup-${g}`; },
  changed: () => { paintKeep(); if (chart) showCheck(); },
});
document.body.classList.toggle('boy', s.gender === 'M');
restore().catch(() => {});
ready.catch(() => say('familyMsg', '한자 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.', true));

// Game state and screens: map → province → name → tournament → stamp.
import { loadStats, isName, calling, num, GENDER } from './data.js';
import { createWorld, ANCHOR, NATIONAL } from './scene.js';
import { unlock, clack, pluck, callName } from './sound.js';
import { drawPicture } from './picture.js';
import { $, el, store, savedGender, board, keepText, toggleKept, setupShell, showTab } from './shell.js';

const phone = matchMedia('(max-width: 760px), (max-width: 900px) and (min-height: 501px)'); // the same rule as in style.css
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const version = new URL(import.meta.url).search; // the ?v= from index.html, passed on to the data files

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});

async function start(saved) {
  const s = {
    g: savedGender(), y: 2025, lens: 'top', view: 'map', region: null, name: null, cup: null, page: 0,
    surname: store.get('surname', ''), ...saved?.state,
  };
  if (s.view === 'duel' && !s.cup) s.view = 'map';
  // saju.html links here with #F-이름 or #M-이름, and with #cup, #cup-F or #cup-M.
  const readLink = () => {
    let name = null;
    try { name = decodeURIComponent(location.hash).match(/^#([FM])-([가-힣]{1,5})$/); } catch { /* not one of our links */ }
    const cup = location.hash.match(/^#cup(?:-([FM]))?$/);
    if (name || cup) history.replaceState(null, '', location.pathname + location.search);
    return { name, cup };
  };
  const { name: asked, cup: cupAsked } = readLink();
  if (asked) Object.assign(s, { g: asked[1], view: 'name', name: asked[2] });
  if (cupAsked?.[1]) s.g = cupAsked[1];
  let stats, map, world;
  try {
    const mapReq = fetch('data/map.json' + version).then(r => r.json());
    stats = await loadStats('data/names.json' + version, 'data/rare.json' + version);
    map = await mapReq;
    // Blocks are painted on canvas, so the display font has to be ready first (but never block on it).
    const font = Promise.all([document.fonts.load('800 100px Hahmlet', stats.allText), document.fonts.load('600 100px Hahmlet', '동서남해')]);
    await Promise.race([font, new Promise(r => setTimeout(r, 2500))]);
    world = createWorld({ canvas: $('world'), labels: $('labels'), map, reduced: () => motion.matches, onPick, onHover });
    font.then(() => world.redrawFaces()).catch(() => {});
  } catch (e) {
    console.error(e);
    $('loading').firstElementChild.textContent = '3D 지도를 열지 못했습니다. 브라우저의 WebGL을 켜거나 다른 브라우저에서 열어 주세요.';
    return;
  }
  hot?.snapshot?.(() => ({ state: s }));

  const allYears = Object.keys(stats.nat.F).map(Number);
  const tone = () => (s.g === 'F' ? 'girl' : 'boy');
  const win = () => stats.windowOf(s.y);
  const span = w => w.replace('-', '–') + '년';
  const era = () => stats.isEra(s.y); // 1988 and 1998: a national top ten with ranks only
  const lens = () => (win() || (s.lens === 'rare' && !era()) ? s.lens : 'nation');
  const outside = y => (stats.isEra(y) ? '10위 밖' : '20위 밖');
  const people = count => (count == null ? '' : num(count) + '명');
  // The slider is 25 units wide: three for each early year, which leaves room for its label, then one per year from 2008.
  const unitOf = y => (stats.isEra(y) ? stats.eraYears.indexOf(y) * 3 + 1 : stats.eraYears.length * 3 + y - 2008);
  const yearAt = u => stats.eraYears[Math.floor(u / 3)] ?? 2008 + u - stats.eraYears.length * 3;
  // Plain white type for names the court's top 20 has never listed for this gender.
  const nameTone = n => (stats.listed(n, s.g) ? tone() : 'rare');
  // The rare list, ten at a time from the least used. A tournament takes sixteen and wraps round at the end.
  const rareTen = () => stats.rare(s.g, s.y).slice(s.page * 10, s.page * 10 + 10);
  const rareSixteen = () => { const all = stats.rare(s.g, s.y); return Array.from({ length: 16 }, (_, i) => all[(s.page * 10 + i) % all.length]); };
  let standing = []; // blocks on the map now
  const withFont = text => document.fonts.load('800 100px Hahmlet', text).then(() => world.redrawFaces()).catch(() => {});
  const full = () => s.surname + s.name;
  const places = list => (list.length > 3 ? `${list.slice(0, 2).join('·')} 등 ${list.length}곳` : list.join('·'));

  /* ---------- what stands on the map ---------- */
  function mapBlocks() {
    const size = world.portrait ? 1 : 0.92;
    if (lens() === 'rare') {
      return rareTen().map(([name, count], i) => ({
        key: 'n' + i, name, tone: nameTone(name), region: NATIONAL[i].region, x: NATIONAL[i].pos[0], z: NATIONAL[i].pos[1], size: size * 1.12 * Math.min(1, 2.2 / name.length), // long names stay as tall as short ones
        height: (count / stats.cap) * 1.6, count, tip: `${name} · 2008년부터 전국에서 모두 ${count}명`,
      }));
    }
    if (lens() === 'nation') {
      const top = stats.national(s.g, s.y).slice(0, 10), max = top[0][1];
      return top.map(([name, count], i) => ({
        key: 'n' + i, name, tone: tone(), region: NATIONAL[i].region, x: NATIONAL[i].pos[0], z: NATIONAL[i].pos[1], size,
        height: era() ? (10 - i) * 0.2 : (count / max) * 2.2, count, tip: [name, `${s.y}년 전국 ${stats.rankIn(top, name).rank}위`, people(count)].filter(Boolean).join(' · '), rank: stats.rankIn(top, name).rank,
      }));
    }
    return stats.regions.map(r => {
      const pick = lens() === 'top' ? { name: stats.regional(s.g, win(), r)[0][0] } : stats.special(s.g, win(), r);
      const hit = stats.regionRank(pick.name, s.g, win(), r);
      const how = lens() === 'top' ? '1위' : `${hit.rank}위 (전국 ${pick.nat === 99 ? '20위 밖' : pick.nat + '위'})`;
      return { key: 'r' + r, name: pick.name, tone: tone(), region: r, x: ANCHOR[r][0], z: ANCHOR[r][1], size, tip: `${pick.name} · ${r} ${how} · ${num(hit.count)}명`, how };
    });
  }
  // Label offsets (percent of the label's own size) that keep the Seoul and Daejeon areas apart.
  const NUDGE = { 인천: [-92, -40], 서울: [-50, -105], 경기: [-18, -70], 세종: [-94, -60], 충남: [-72, 20], 대전: [-22, -20], 울산: [-15, -60], 광주: [-70, -50] };
  const mapLabel = r => ({ x: ANCHOR[r][0], z: ANCHOR[r][1], region: r, dx: NUDGE[r]?.[0] ?? -50, dy: NUDGE[r]?.[1] ?? -50 });
  const isles = [
    { key: 'ul', text: '울릉도', x: 11.45, z: -7.1, y: 0.2, cls: 'isle', dy: 25 },
    { key: 'dok', text: '독도', x: 15.05, z: -5.95, y: 0, cls: 'isle', dy: 45 },
  ];

  // Free area for the map, measured from the panels that are actually showing.
  function insets() {
    const small = phone.matches, box = id => $(id).getBoundingClientRect();
    if (s.view === 'name') return small ? { top: 58, bottom: innerHeight - box('panel').top } : { top: 50, bottom: 24, right: innerWidth - box('panel').left };
    if (s.view === 'duel') return { top: 60, bottom: innerHeight - box('duel').top };
    return { top: small ? box('filters').bottom - (s.view === 'region' ? 0 : 6) : s.view === 'region' ? 66 : 24, bottom: innerHeight - box('dock').top + 34 };
  }

  /* ---------- render ---------- */
  function render({ camera = true } = {}) {
    if (s.view === 'region' && !win()) { s.view = 'map'; s.region = null; camera = true; } // no provincial lists before 2019
    document.body.dataset.view = s.view;
    document.body.classList.toggle('boy', s.g === 'M');
    for (const b of $('gender').children) b.setAttribute('aria-pressed', b.dataset.v === s.g);
    for (const b of $('lens').children) { b.setAttribute('aria-pressed', b.dataset.v === lens()); b.disabled = b.dataset.v !== 'nation' && !win() && (era() || b.dataset.v !== 'rare'); }
    $('tip').hidden = true;
    showTab(s.view === 'duel' ? 'cup' : 'map');
    dock();
    ({ map: showMap, region: showRegion, name: showName, duel: showDuel })[s.view]();
    // Re-aim when the screen changes, or when a panel grew enough to cover the map.
    const i = insets(), moved = Math.abs(i.bottom - (render.bottom ?? i.bottom)) > 8;
    render.bottom = i.bottom;
    if (camera || moved) { world.setInset(i); world.look(s.view, s.region); }
  }

  function showMap() {
    world.releaseAll();
    world.setDish(null);
    world.setRegions(() => ({}));
    const blocks = standing = mapBlocks();
    world.setBlocks(blocks);
    if (lens() === 'rare') withFont(blocks.map(b => b.name).join(''));
    world.setLabels([
      ...(lens() === 'rare'
        ? blocks.map(b => ({ key: b.key, text: b.count + '명', x: b.x, z: b.z + 0.62, region: b.region, aria: `${b.tip}, 자세히 보기`, onClick: () => pickName(b.name, b.key) }))
        : lens() === 'nation'
        ? blocks.map(b => ({ key: b.key, text: `${b.rank}위`, sub: people(b.count), x: b.x, z: b.z + 0.62, region: b.region, aria: `${b.tip}, 자세히 보기`, onClick: () => pickName(b.name, b.key) }))
        : blocks.map(b => ({ key: b.key, text: b.region, x: b.x, z: b.z + 0.55, region: b.region, aria: `${b.region}: ${b.name} ${b.how}. 이 지역 열 이름 보기`, onClick: () => openRegion(b.region) }))),
      ...isles,
    ]);
  }

  function showRegion() {
    const r = s.region, w = win();
    world.releaseAll();
    world.setRegions(n => (n === r ? { lift: 1.3, color: world.pal[tone()], amount: 0.16 } : { lift: -0.2 }));
    world.setDish(r);
    const top = stats.regional(s.g, w, r).slice(0, 10), max = top[0][1], [ax, az] = ANCHOR[r];
    const blocks = top.map(([name, count], i) => {
      const back = i < 5, col = (i % 5) - 2, rank = stats.rankIn(top, name).rank;
      return {
        key: 'c' + i, name, tone: tone(), region: r, size: 1.05, x: ax + col * 1.55, z: az + (back ? -2.5 + Math.abs(col) * 0.12 : 2.2 - Math.abs(col) * 0.15), y: 0.22,
        height: (count / max) * 1.5, count, rank, tip: `${name} · ${r} ${rank}위 · ${num(count)}명`,
      };
    });
    world.setBlocks(blocks, { gap: 70 });
    world.setLabels(blocks.map(b => ({ key: b.key, text: `${b.rank}위`, sub: num(b.count) + '명', x: b.x, z: b.z + 0.62, y: 0.2 + b.height, region: r, cls: 'plinth', aria: `${b.tip}, 고르기`, onClick: () => pickName(b.name, b.key) })));
  }

  const regionHits = (name, g) => stats.regions.map(r => ({ r, hit: stats.regionRank(name, g, win(), r) }));

  function showName() {
    world.setDish(null);
    world.release('left');
    world.release('right');
    world.hold('center', s.name, nameTone(s.name), s.from);
    s.from = null;
    world.setBlocks([]);
    const hits = regionHits(s.name, s.g), order = hits.filter(h => h.hit).sort((a, b) => b.hit.rank - a.hit.rank);
    const wait = r => 620 + order.findIndex(o => o.r === r) * 85;
    world.setRegions(n => {
      const hit = hits.find(h => h.r === n).hit;
      return hit ? { lift: 0.2 + ((21 - hit.rank) / 20) * 1.9, color: world.pal[tone()], amount: 0.2 + 0.72 * ((21 - hit.rank) / 20) ** 1.4, delay: wait(n) + 380 } : {};
    });
    world.setThreads(order.map((o, i) => ({ slot: 'center', region: o.r, tone: tone(), delay: wait(o.r), step: i, width: 0.03 + 0.05 * ((21 - o.hit.rank) / 20) })));
    world.setLabels([
      ...hits.map(({ r, hit }) => ({ key: 'h' + r, text: hit ? `${r} ${hit.rank}위` : r, cls: hit ? (hit.rank <= 3 ? 'on' : '') : 'off', ...mapLabel(r), aria: hit ? `${r} ${hit.rank}위 ${num(hit.count)}명` : `${r} 20위 밖` })),
      ...isles,
    ]);
    panel(hits);
  }

  function panel(hits) {
    const { name, g } = s, known = stats.listed(name, g), w = win(), years = stats.years(name, g), inTop = years.filter(e => e.hit);
    $('pname').textContent = name;
    $('surname').value = s.surname;
    $('callmsg').textContent = $('smsg').textContent = '';
    const on = hits.filter(h => h.hit), first = on.filter(h => h.hit.rank === 1).map(h => h.r);
    const other = g === 'F' ? 'M' : 'F';
    const total = stats.rareTotal(name, g), few = known || !total ? [] : stats.rareYears(name, g);
    let t;
    if (few.length) t = `2008년부터 전국에서 모두 ${total}명이 받은 드문 ${GENDER[g]} 이름입니다. 시도별 순위는 20위까지만 공개되어 지도에는 나타나지 않습니다.`;
    else if (!known) t = stats.listed(name, other)
      ? `${GENDER[g]} 이름으로는 법원이 공개한 상위 20위에 든 적이 없습니다. ${GENDER[other]} 이름으로는 순위에 있었어요.`
      : '2008년 이후 법원이 공개한 상위 20위에 한 번도 없던 이름입니다. 20위까지만 공개되어 지도에는 나타나지 않습니다.';
    else if (!w) t = `${s.y}년 전국 ${stats.rankIn(stats.national(g, s.y), name) ? stats.rankIn(stats.national(g, s.y), name).rank + '위' : outside(s.y)}. ${era() ? '이때 자료는 전국 상위 10위뿐이라 지도에는 나타나지 않습니다.' : '이 지도의 지역별 자료는 2019년부터입니다.'}`;
    else if (!on.length) t = `${span(w)}에는 어느 시도에서도 20위 안에 들지 않았습니다.`;
    else {
      const best = Math.min(...on.map(h => h.hit.rank)), where = on.filter(h => h.hit.rank === best).map(h => h.r);
      t = `${span(w)} ${on.length === 17 ? '17개 시도 모두에서' : `17개 시도 가운데 ${on.length}곳에서`} 20위 안. ${first.length ? `${places(first)}에서 1위입니다.` : `${places(where)}에서 ${best}위로 가장 높습니다.`}`;
    }
    $('story').textContent = t;
    const max = Math.max(1, ...inTop.map(e => e.hit.count));
    $('skyline').hidden = $('skynote').hidden = !known && !few.length;
    $('skyline').replaceChildren(...years.filter(e => !few.length || !stats.isEra(e.y)).map(({ y, hit }) => {
      const five = few.includes(y), text = few.length ? `${y}년 ${five ? `전국에서 ${stats.floor}명` : '자료 없음'}` : `${y}년 전국 ${hit ? [`${hit.rank}위`, people(hit.count)].filter(Boolean).join(', ') : outside(y)}`;
      const b = el('button', { type: 'button', title: text, className: (hit || five ? '' : 'none') + (stats.isEra(y) ? ' era' : ''), onclick: () => setYear(y) }, el('i'));
      b.setAttribute('aria-label', text);
      b.setAttribute('aria-pressed', y === s.y);
      if (hit) b.firstChild.style.height = (stats.isEra(y) ? (11 - hit.rank) / 10 : hit.count / max) * 100 + '%';
      else if (five) b.firstChild.style.height = '45%';
      return b;
    }));
    const now = years.find(e => e.y === s.y);
    $('skynote').textContent = few.length ? `막대는 전국에서 꼭 ${stats.floor}명이 받은 해(${few.join(', ')}년)입니다. 다른 해의 수는 싣지 않았습니다.` : `${s.y}년 전국 ${now.hit ? [`${now.hit.rank}위`, people(now.hit.count)].filter(Boolean).join(' · ') : outside(s.y)}${s.y === stats.partialYear ? ' (10월까지)' : ''}. 막대를 눌러 해를 오가세요.${years.some(e => e.hit && stats.isEra(e.y)) ? ' 빈 막대(1988·1998년)는 건수가 아니라 순위입니다.' : ''}`;
    $('keep').textContent = keepText(name, g);
    $('flip').hidden = known || !stats.listed(name, other);
    $('flip').textContent = `${GENDER[other]} 이름으로 보기`;
    const like = stats.similar(name, g);
    $('alike').replaceChildren(...(like.length ? [el('p', { textContent: '소리가 닮은 이름' }), ...like.map(n => el('button', { type: 'button', textContent: n, onclick: () => pickName(n) }))] : []));
  }

  function dock() {
    const top = stats.national(s.g, s.y), max = Math.max(...allYears.map(y => stats.national(s.g, y)[0][1]));
    const h = $('headline'), w = win();
    const lead = el('strong', { textContent: s.view === 'region' ? s.region : s.y });
    let text;
    if (s.view === 'region') text = `${span(w)} ${GENDER[s.g]} 이름. 마음에 드는 활자를 집어 보세요.${w === '2025-2026' && (s.region === '광주' || s.region === '전남') ? ' (2026년 7월 통합 전 신고분)' : ''}`;
    else if (lens() === 'rare') {
      const all = stats.rare(s.g, s.y).length, from = s.page * 10 + 1, to = Math.min(all, from + 9);
      text = `${s.y === stats.partialYear ? `올해는 집계 중이라 ${stats.rareYear(s.y)}년에 ` : ''}${stats.floor}명만 받은 드문 ${GENDER[s.g]} 이름 ${all}개 중 적은 순 ${from}–${to}번째. 숫자는 2008년부터 받은 사람 수이고, 자리는 지역과 관계없습니다.`;
    }
    else if (era()) text = `전국 1위 ${top[0][0]}. 대법원이 발표한 그해 상위 10위입니다. 순위만 공개되어 활자 높이도 순위이고, 자리는 지역과 관계없습니다.`;
    else text = `전국 1위 ${top[0][0]} ${num(top[0][1])}명${s.y === stats.partialYear ? ' (10월까지)' : ''}. ${w ? (lens() === 'nation' ? '활자 높이는 신고 건수입니다.' : `지도는 ${span(w)} 지역별 이름입니다.`) : '이 지도의 지역별 자료는 2019년부터입니다.'}`;
    $('again').hidden = s.view !== 'map' || lens() !== 'rare';
    h.replaceChildren(lead, el('span', { textContent: text }));
    $('year').value = unitOf(s.y);
    $('year').setAttribute('aria-valuetext', `${s.y}년, 전국 1위 ${top[0][0]}`);
    $('ticks').replaceChildren(...stats.stops.map(y => {
      const i = el('i', { className: (y === s.y ? 'now' : y < s.y ? 'past' : '') + (stats.isEra(y) ? ' era' : '') });
      if (!stats.isEra(y)) i.style.height = (stats.national(s.g, y)[0][1] / max) * 100 + '%';
      return i;
    }));
  }

  /* ---------- moves ---------- */
  function setGender(g) {
    if (g === s.g) return;
    s.g = g;
    s.page = 0;
    store.set('gender', g);
  }
  async function pickName(name, from) {
    unlock();
    clack();
    if (!s.name || s.view !== 'name') s.prev = s.view === 'region' ? s.region : null;
    if (!stats.listed(name, s.g) && !stats.listed(name, s.g === 'F' ? 'M' : 'F')) await Promise.race([document.fonts.load('800 100px Hahmlet', name), new Promise(r => setTimeout(r, 900))]).catch(() => {});
    const same = s.view === 'name';
    Object.assign(s, { view: 'name', name, from });
    render({ camera: !same });
    $('panel').scrollTop = 0;
  }
  function openRegion(r) { unlock(); pluck(3); Object.assign(s, { view: 'region', region: r }); render(); }
  function goMap() { Object.assign(s, { view: 'map', region: null, name: null }); render(); }
  function setYear(y) {
    if (y === s.y) return;
    s.y = y;
    s.page = 0;
    clack(0.4);
    render({ camera: false });
    if (s.view === 'map' && !win()) world.setDish(null);
  }
  function onPick(h) {
    unlock();
    if (h.stack) return pickName(h.spec.name, h.stack);
    if (h.hero) return s.view === 'duel' ? choose(h.hero === 'left' ? 0 : 1) : call($('callmsg'));
    if (h.region && s.view === 'map') {
      if (win() && lens() !== 'rare') return openRegion(h.region);
      // No provincial list to open here, so a tap on the land picks the nearest name.
      const [x, z] = ANCHOR[h.region], near = [...standing].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      return pickName(near.name, near.key);
    }
    if (h.region && s.view === 'region' && h.region !== s.region) openRegion(h.region);
  }
  function onHover(spec, e) {
    $('tip').hidden = !spec;
    if (!spec) return;
    $('tip').textContent = spec.tip;
    $('tip').style.left = Math.min(e.clientX, innerWidth - 240) + 'px';
    $('tip').style.top = e.clientY + 'px';
  }
  function call(out) {
    unlock();
    const ok = callName(`${s.surname ? full() + '! ' : ''}${calling(s.name)}~`);
    out.textContent = ok ? `“${s.surname ? full() + '! ' : ''}${calling(s.name)}”` : `이 기기에는 한국어 음성이 없습니다. 소리 내어 “${calling(s.name)}” 하고 불러 보세요.`;
  }

  /* ---------- tournament ---------- */
  // Sixteen names: the saved ones first (with the family's, when they sent some), then whatever the map was showing. Also says where they came from.
  function seeds() {
    const pool = board(s.g).slice(0, 16), mine = pool.length, region = win() && (s.view === 'region' ? s.region : s.view === 'name' && s.prev);
    const [from, source] = region ? [stats.regional(s.g, win(), region), `${region} 이름`] // short enough for one line on a phone
      : lens() === 'rare' ? [rareSixteen(), '희귀 이름']
      : era() ? [[s.y, ...stats.eraYears, 2008].flatMap(y => stats.national(s.g, y)), `${s.y}년부터`] // a top ten is too short for sixteen, so later lists fill in
      : [stats.national(s.g, s.y), `${s.y}년 전국`];
    for (const [n] of from) if (pool.length < 16 && !pool.includes(n)) pool.push(n);
    return { names: pool.slice(0, 16), source: mine >= 16 ? '담아 둔 후보' : mine ? `후보 ${mine}개와 ${source}` : source };
  }
  /** The tab goes back to a tournament that was left halfway. */
  function openCup() {
    if (s.view === 'duel') return;
    if (s.cup?.g !== s.g) return startCup();
    unlock();
    stopPlay();
    s.view = 'duel';
    render();
  }
  function startCup() {
    unlock();
    stopPlay();
    const { names: p, source } = seeds(), order = [0, 15, 7, 8, 3, 12, 4, 11, 1, 14, 6, 9, 2, 13, 5, 10];
    s.cup = { g: s.g, source, alive: order.map(i => p[i]), next: [], i: 0, past: [] };
    s.view = 'duel';
    withFont(p.join(''));
    render();
  }
  function showDuel() {
    const c = s.cup, [a, b] = [c.alive[c.i * 2], c.alive[c.i * 2 + 1]], size = c.alive.length;
    world.setDish(null);
    world.setBlocks([]);
    world.release('center');
    world.hold('left', a, 'girl');
    world.hold('right', b, 'boy');
    const w = win(), side = {};
    for (const r of stats.regions) {
      const ra = stats.regionRank(a, s.g, w, r)?.rank ?? 99, rb = stats.regionRank(b, s.g, w, r)?.rank ?? 99;
      side[r] = ra === rb ? null : ra < rb ? 'girl' : 'boy';
    }
    // The land stays white here. Filling provinces in two colours looks like an election map, whatever the colours are.
    world.setRegions(r => (side[r] ? { lift: 0.55, delay: 420 } : {}));
    world.setThreads(stats.regions.filter(r => side[r]).map((r, i) => ({ slot: side[r] === 'girl' ? 'left' : 'right', region: r, tone: side[r], delay: 500 + i * 40, width: 0.035 })));
    world.setLabels([...stats.regions.map(r => ({ key: 'd' + r, text: r, cls: side[r] ? (side[r] === 'girl' ? 'one' : 'two') : 'off', ...mapLabel(r) })), ...isles]);
    $('round').replaceChildren(el('b', { textContent: size === 2 ? '결승' : `${size}강 ${c.i + 1} / ${size / 2}` }), el('small', { textContent: c.source }));
    for (const [id, n, t] of [['left', a, 'girl'], ['right', b, 'boy']]) {
      const won = stats.regions.filter(r => side[r] === t), nat = stats.rankIn(stats.national(s.g, s.y), n), total = stats.listed(n, s.g) ? null : stats.rareTotal(n, s.g), few = total && `2008년부터 모두 ${total}명`;
      $(id).replaceChildren(el('b', { textContent: n }), el('span', { textContent: w ? (won.length ? `${places(won)}에서 더 높아요` : few || '앞서는 지역이 없어요') : few ? few : `${s.y}년 전국 ${nat ? nat.rank + '위' : outside(s.y)}` }));
    }
    $('undo').disabled = !c.past.length;
  }
  let busy = false;
  function choose(i) {
    if (busy || s.view !== 'duel') return;
    busy = true;
    unlock();
    pluck(5 + i * 2);
    const c = s.cup, winner = c.alive[c.i * 2 + i];
    c.past.push(JSON.stringify([c.alive, c.next, c.i]));
    world.release(i ? 'left' : 'right', { drown: true });
    world.setThreads([]);
    setTimeout(() => {
      busy = false;
      if (s.view !== 'duel' || s.cup !== c) { c.past.pop(); return; } // left before the loser sank, so this pair is asked again
      c.next.push(winner);
      c.i++;
      if (c.i * 2 >= c.alive.length) { c.alive = c.next; c.next = []; c.i = 0; }
      world.releaseAll();
      if (c.alive.length === 1) { s.cup = null; s.champion = winner; return pickName(winner); }
      render({ camera: false });
    }, motion.matches ? 60 : 850);
  }

  /* ---------- the stamp ---------- */
  function decide() {
    if (busy) return;
    busy = true;
    unlock();
    $('stamp').disabled = true;
    world.setLabels([]);
    world.stamp('center', () => {
      busy = false;
      $('stamp').disabled = false;
      if (s.view === 'name') openCard(); // unless another tab was opened while the stamp fell
    });
  }
  function openCard() {
    const n = full(), { name, g } = s, d = new Date();
    const w = stats.windows.at(-1), on = stats.regions.map(r => ({ r, hit: stats.regionRank(name, g, w, r) })).filter(h => h.hit).sort((a, b) => a.hit.rank - b.hit.rank);
    const yrs = stats.years(name, g).filter(e => e.hit), best = [...yrs].sort((a, b) => a.hit.rank - b.hit.rank || b.hit.count - a.hit.count)[0];
    document.querySelector('.made').textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일에 고른 이름`;
    $('cname').textContent = n;
    const seal = document.querySelector('.seal'), chars = n.length === 3 ? [...n, '인'] : [...n].slice(0, 4);
    seal.className = 'seal ' + (['', 'one', 'two'][chars.length] || '');
    seal.replaceChildren(...chars.map(c => el('span', { textContent: c })));
    const facts = [
      on.length ? `${span(w)} ${on[0].r} ${on[0].hit.rank}위, 17개 시도 가운데 ${on.length}곳에서 20위 안` : `${span(w)} 어느 시도에서도 20위 밖`,
      best ? `전국 최고 순위는 ${best.y}년 ${best.hit.rank}위${best.hit.count == null ? '' : ` (${people(best.hit.count)})`}` : '전국 20위 안에 든 해는 없음',
      `부를 때는 “${calling(name)}”`,
    ];
    const few = stats.listed(name, g) ? null : stats.rareTotal(name, g);
    if (few) facts.splice(1, 1, `2008년부터 전국에서 모두 ${few}명이 받은 드문 이름`);
    if (s.champion === name) facts.unshift('이름 월드컵 우승');
    $('facts').replaceChildren(...facts.map(f => el('li', { textContent: f })));
    $('cmsg').textContent = '';
    s.cardText = [`${n} (${GENDER[g]})`, ...facts, `자료: 대한민국 법원 상위 출생신고 이름 현황${few ? ', 네임차트' : ''}`].join('\n');
    paint({
      name: n, gender: g, made: document.querySelector('.made').textContent, seal: chars, facts, ranks: Object.fromEntries(on.map(h => [h.r, h.hit.rank])),
      where: on.length ? `${span(w)}, 진할수록 순위가 높은 곳` : `${span(w)} 시도별 순위에는 없는 이름`, source: `자료: 대한민국 법원${few ? ', 네임차트' : ''}`,
    });
    if (!$('card').open) $('card').showModal();
  }
  // The picture is drawn as soon as the card opens, because a phone only lets a tap share something that is already there.
  let picture = null;
  function paint(card) {
    picture = { file: null, url: null };
    const mine = picture, file = `K-Namer-${card.name}.png`;
    $('cpic').hidden = $('csend').hidden = true;
    $('csave').disabled = true;
    mine.ready = drawPicture(card, map).then(blob => {
      if (picture !== mine) return;
      mine.file = new File([blob], file, { type: 'image/png' });
      mine.url = URL.createObjectURL(blob);
      $('csave').disabled = false;
      $('csend').hidden = !navigator.canShare?.({ files: [mine.file] });
    }).catch(e => { console.error(e); if (picture === mine) $('cmsg').textContent = '그림을 만들지 못했습니다. 글로 복사해 주세요.'; });
  }
  $('csave').onclick = () => {
    el('a', { href: picture.url, download: picture.file.name }).click();
    const touch = matchMedia('(pointer: coarse)').matches; // some phone apps block downloads, and there a long press on the picture works
    $('cpic').hidden = !touch;
    $('cpic').src = picture.url;
    $('cpic').alt = `${$('cname').textContent} 이름 그림`;
    $('cmsg').textContent = touch ? '그림을 저장했습니다. 보이지 않으면 아래 그림을 길게 눌러 저장하세요.' : '그림을 저장했습니다. 내려받은 파일에서 볼 수 있습니다.';
  };
  $('csend').onclick = async () => {
    try { await navigator.share({ files: [picture.file] }); $('cmsg').textContent = '그림을 보냈습니다.'; } catch (e) { if (e.name !== 'AbortError') $('csave').click(); }
  };

  /* ---------- autoplay ---------- */
  let timer = null;
  function stopPlay() { clearInterval(timer); timer = null; $('play').textContent = '재생'; $('play').setAttribute('aria-label', '연도 자동 재생'); }
  $('play').onclick = () => {
    unlock();
    if (timer) return stopPlay();
    const next = () => stats.stops[stats.stops.indexOf(s.y) + 1];
    setYear(next() ?? stats.stops[0]);
    $('play').textContent = '멈춤';
    $('play').setAttribute('aria-label', '재생 멈춤');
    timer = setInterval(() => (!next() || s.view !== 'map' ? stopPlay() : setYear(next())), 1700);
  };

  /* ---------- controls ---------- */
  $('year').oninput = e => { stopPlay(); unlock(); setYear(yearAt(+e.target.value)); e.target.value = unitOf(s.y); };
  $('year').onkeydown = e => { // one key press, one stop
    const i = stats.stops.indexOf(s.y), to = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: stats.stops.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    stopPlay();
    setYear(stats.stops[Math.max(0, Math.min(stats.stops.length - 1, to))]);
  };
  $('gender').onclick = e => { const v = e.target.dataset.v; if (v && v !== s.g) { unlock(); clack(); setGender(v); render({ camera: false }); } };
  $('flip').onclick = () => { unlock(); clack(); setGender(s.g === 'F' ? 'M' : 'F'); render({ camera: false }); };
  $('lens').onclick = e => { const v = e.target.dataset.v; if (v && v !== s.lens) { unlock(); clack(); s.lens = v; s.page = 0; render({ camera: false }); } };
  $('again').onclick = () => { unlock(); clack(); s.page = (s.page + 1) % Math.ceil(stats.rare(s.g, s.y).length / 10); render({ camera: false }); };
  $('back').onclick = goMap;
  $('close').onclick = () => { if (s.prev && win()) { s.view = 'region'; s.region = s.prev; s.name = null; render(); } else goMap(); };
  setupShell({
    open: (name, g) => { stopPlay(); setGender(g); pickName(name); },
    cup: g => { setGender(g); startCup(); },
    changed: () => { if (s.view === 'name') $('keep').textContent = keepText(s.name, s.g); },
  });
  const here = (tab, go) => document.querySelector(`[data-tab=${tab}]`).addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(); });
  here('map', () => { unlock(); if (s.view !== 'map') goMap(); });
  here('cup', openCup);
  addEventListener('hashchange', () => {
    const { name, cup } = readLink();
    if (name) { stopPlay(); setGender(name[1]); pickName(name[2]); }
    if (cup) { if (cup[1]) setGender(cup[1]); startCup(); }
  });
  $('left').onclick = () => choose(0);
  $('right').onclick = () => choose(1);
  $('undo').onclick = () => { if (busy || !s.cup.past.length) return; [s.cup.alive, s.cup.next, s.cup.i] = JSON.parse(s.cup.past.pop()); render({ camera: false }); };
  $('quit').onclick = () => { s.cup = null; goMap(); };
  $('call').onclick = () => call($('callmsg'));
  $('ccall').onclick = () => call($('cmsg'));
  $('stamp').onclick = decide;
  $('keep').onclick = () => {
    unlock();
    $('callmsg').textContent = toggleKept(s.name, s.g);
    $('keep').textContent = keepText(s.name, s.g);
  };
  $('surname').oninput = e => {
    const v = e.target.value.trim(), ok = !v || /^[가-힣]{1,2}$/.test(v);
    // Half-typed Hangul (ㄱ, 기) passes through here, so only finished syllables are kept.
    $('smsg').textContent = ok || /^[ㄱ-ㅎㅏ-ㅣ가-힣]+$/.test(v) ? '' : '성은 한글 한두 글자로 적어 주세요.';
    if (ok) { s.surname = v; store.set('surname', v); }
  };
  $('ccopy').onclick = async () => {
    try { await navigator.clipboard.writeText(s.cardText); $('cmsg').textContent = '복사했습니다.'; } catch { $('cmsg').textContent = '복사가 막혀 있습니다. 화면을 길게 눌러 글을 선택해 주세요.'; }
  };
  $('cdone').onclick = () => $('card').close();
  $('card').addEventListener('close', () => { if (picture?.url) URL.revokeObjectURL(picture.url); picture = null; world.releaseAll(); goMap(); });

  const hits = $('hits');
  const choice = n => el('button', { type: 'button', className: 'chip', textContent: n, onclick: () => found(n) });
  function found(n) { hits.hidden = true; $('q').value = ''; $('qmsg').textContent = ''; $('q').blur(); pickName(n); }
  $('q').oninput = () => {
    const list = stats.search($('q').value.trim(), s.g, lens() === 'rare');
    $('qmsg').textContent = '';
    hits.hidden = !list.length;
    hits.replaceChildren(...list.map(choice));
  };
  $('search').onsubmit = e => {
    e.preventDefault();
    const q = $('q').value.trim(), list = stats.search(q, s.g, lens() === 'rare');
    if (isName(q)) return found(q);
    if (list.length) return found(list[0]);
    hits.hidden = true;
    $('qmsg').textContent = q ? '한글 이름이나 초성으로 찾을 수 있습니다. 이름은 다섯 글자까지예요.' : '찾을 이름을 적어 주세요.';
  };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#search')) { hits.hidden = true; $('qmsg').textContent = ''; } });
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.matches('input')) return;
    if (s.view === 'duel' && e.key === 'ArrowLeft') choose(0);
    if (s.view === 'duel' && e.key === 'ArrowRight') choose(1);
    if (e.key === 'Escape' && s.view !== 'map') { if (s.view === 'name') $('close').click(); else { s.cup = null; goMap(); } }
  });
  let rs;
  addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { world.setInset(insets()); world.look(s.view, s.region, true); }, 120); });
  const recolour = () => { world.repaint(); render({ camera: false }); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
  new MutationObserver(recolour).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  world.setInset(insets());
  world.look(s.view, s.region, true);
  render({ camera: false });
  if (asked) { withFont(s.name); world.setInset(insets()); world.look(s.view, s.region, true); } // the name panel is only measurable once drawn
  if (cupAsked) startCup();
  $('loading').classList.add('gone');
}

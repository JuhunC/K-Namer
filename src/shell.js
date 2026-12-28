// What both pages share: the tabs, the sound button, the saved names, choosing with family, and how dialogs close.
import { josa, GENDER } from './data.js';
import { sound, unlock, clack } from './sound.js';
import { LIMIT, people, writeLink, readLink, merge, newId, cleanWho } from './together.js';

export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('knamer:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('knamer:' + k, JSON.stringify(v)); return true; } catch { return false; } }, // private mode
};
export const savedGender = () => (store.get('gender', 'F') === 'M' ? 'M' : 'F');

/* ---------- saved names ---------- */
const read = () => { const t = store.get('tray', {}); return { F: [...(t.F ?? [])], M: [...(t.M ?? [])] }; };
let saved = read();
export const kept = g => saved[g];
// Everyone else's picks, and who I am to them.
let family = people(store.get('family', [])), me = store.get('me', null);
if (!/^[a-z0-9]{6}$/.test(me?.id)) me = { id: newId(), who: '' };
const called = p => p.who || '가족';
const fans = (name, g) => family.filter(p => p[g].includes(name)).map(called);
const votes = (name, g) => saved[g].includes(name) + fans(name, g).length;
/** Every name somebody picked, the most picked first, mine before others on a tie. */
export const board = g => [...new Set([...saved[g], ...family.flatMap(p => p[g])])].sort((a, b) => votes(b, g) - votes(a, g));
export const keepText = (name, g) => (saved[g].includes(name) ? '후보에서 빼기' : '후보에 담기');

/** Saves or removes a name and returns the sentence to show. */
export function toggleKept(name, g) {
  const list = saved[g], i = list.indexOf(name);
  if (i < 0 && list.length >= LIMIT) return `후보는 ${LIMIT}개까지 담을 수 있습니다. ‘후보’에서 몇 개를 빼 주세요.`;
  if (i < 0) list.push(name); else list.splice(i, 1);
  const stored = store.set('tray', saved);
  clack();
  count();
  if (i >= 0) return `${josa(name, '을', '를')} 후보에서 뺐습니다.`;
  return stored ? `${josa(name, '을', '를')} 담았습니다. ‘후보’에 모입니다.` : `${josa(name, '을', '를')} 담았지만, 이 브라우저에서는 창을 닫으면 사라집니다.`;
}
function count() {
  const n = saved.F.length + saved.M.length;
  $('keptCount').textContent = n;
  $('keptCount').hidden = !n;
}

/** on: { open(name, gender), cup(gender), changed() } — what this page does with a saved name. */
export function setupShell(on) {
  const list = el('div'), note = el('p', { className: 'note' }), sent = el('p', { className: 'note' }), sheet = el('dialog', { id: 'keepers' },
    el('div', { className: 'head' }, el('h2', { id: 'kh', textContent: '이름 후보' }), el('button', { type: 'button', textContent: '닫기', onclick: () => sheet.close() })), note, list);
  for (const p of [note, sent]) p.setAttribute('aria-live', 'polite');
  sheet.setAttribute('aria-labelledby', 'kh');
  document.body.append(sheet);
  const button = (textContent, onclick, className = '') => el('button', { type: 'button', className, textContent, onclick });

  let order = {}; // rows keep their places while the sheet is open, so nothing jumps away from a finger
  const rows = g => { const all = board(g); return (order[g] = [...(order[g] ?? []).filter(n => all.includes(n)), ...all.filter(n => !order[g]?.includes(n))]); };
  function row(name, g) {
    const mine = saved[g].includes(name), by = [...(mine ? ['나'] : []), ...fans(name, g)];
    const flip = button(mine ? '빼기' : '담기', () => {
      note.textContent = toggleKept(name, g);
      fill();
      on.changed?.();
      (list.querySelector(`[data-name="${g}${name}"] .out`) ?? list.querySelector('button') ?? sheet.querySelector('button')).focus();
    }, 'out');
    flip.setAttribute('aria-label', `${name} ${mine ? '빼기' : '담기'}`);
    const li = el('li', {}, button(name, () => { sheet.close(); on.open(name, g); }, family.length && by.length < 2 ? 'chip one' : 'chip'), flip, family.length ? el('small', { textContent: by.join(', ') }) : null);
    li.dataset.name = g + name;
    return li;
  }
  function fill() {
    const groups = ['F', 'M'].filter(g => rows(g).length), shared = groups.flatMap(g => order[g].filter(n => votes(n, g) > 1));
    list.replaceChildren(
      ...(family.length ? [el('p', { className: 'match' }, ...(shared.length ? [family.length === 1 ? '둘 다 고른 이름' : '두 사람 이상 고른 이름', el('b', { textContent: shared.slice(0, 6).join(', ') + (shared.length > 6 ? ` 등 ${shared.length}개` : '') })] : ['아직 겹치는 이름이 없습니다. 마음에 드는 이름을 담아 보세요.']))] : []),
      ...(groups.length ? groups.map(g => el('section', { className: g === 'M' ? 'group boy' : 'group' },
        el('div', { className: 'line' }, el('h3', { textContent: `${GENDER[g]} ${order[g].length}` }), button(`${GENDER[g]} 월드컵`, () => { sheet.close(); on.cup(g); }, 'main')),
        el('ul', {}, ...order[g].map(name => row(name, g)))))
        : [el('p', { textContent: '아직 담은 이름이 없습니다. 지도나 사주 작명에서 이름을 열고 ‘후보에 담기’를 누르면 여기에 모입니다.' })]),
      groups.length ? el('p', { className: 'hint', textContent: `이름을 누르면 지도에서 봅니다. 월드컵에는 ${family.length ? '여럿이 고른 이름부터' : '후보가 먼저'} 나가고, 모자란 자리는 순위에 있는 이름이 채웁니다.` }) : '',
      together());
  }

  /* ---------- sending and receiving ---------- */
  function together() {
    const some = saved.F.length + saved.M.length, who = el('input', { id: 'who', type: 'text', maxLength: 6, placeholder: '예: 엄마', value: me.who, autocomplete: 'off' });
    who.oninput = () => { me.who = cleanWho(who.value); store.set('me', me); };
    const label = el('label', { textContent: '보내는 사람' });
    label.htmlFor = 'who';
    return el('section', { className: 'together' },
      el('h3', { textContent: '함께 고르기' }),
      el('p', { textContent: some ? '후보를 링크로 보내세요. 받은 사람이 마음에 드는 이름을 담아 다시 보내면, 둘 다 고른 이름이 위에 모입니다.' : '이름을 하나라도 담으면 가족에게 링크로 보낼 수 있습니다.' }),
      ...(some ? [el('div', { className: 'who2' }, label, who),
        el('div', { className: 'acts' }, navigator.share ? button('링크 복사', () => copy(link())) : null, navigator.share ? button('후보 보내기', send, 'main') : button('후보 링크 복사', () => copy(link()), 'main')),
        sent, el('p', { className: 'hint', textContent: '링크에는 이름 후보와 보내는 사람만 들어가고, 성과 생년월일은 들어가지 않습니다. 이 앱은 후보를 서버에 저장하지 않습니다.' })] : []),
      ...(family.length ? [el('h3', { textContent: '받은 후보' }), el('ul', { className: 'from' }, ...family.map(p => {
        const drop = button('지우기', () => { family = family.filter(x => x.id !== p.id); store.set('family', family); order = {}; note.textContent = `${called(p)}의 후보를 지웠습니다.`; fill(); sheet.querySelector('button').focus(); });
        drop.setAttribute('aria-label', `${called(p)}에게 받은 후보 지우기`);
        return el('li', {}, el('span', { textContent: `${called(p)} · 이름 ${p.F.length + p.M.length}개` }), drop);
      }))] : []));
  }
  const link = () => { store.set('me', me); return new URL('./', location.href).href.split(/[?#]/)[0] + writeLink([{ ...me, t: Math.floor(Date.now() / 60000), ...saved }, ...family]); };
  async function copy(url) {
    try { await navigator.clipboard.writeText(url); sent.textContent = '링크를 복사했습니다. 대화창에 붙여 넣으세요.'; } catch {
      const box = el('input', { type: 'text', readOnly: true, value: url });
      box.setAttribute('aria-label', '후보 링크');
      sent.replaceChildren('복사가 막혀 있습니다. 아래 링크를 길게 눌러 복사하세요.', box);
      box.select();
    }
  }
  async function send() {
    const url = link();
    try { await navigator.share({ title: 'K-Namer 이름 후보', text: '우리 아이 이름 후보입니다. 마음에 드는 이름을 골라 주세요.', url }); sent.textContent = '후보를 보냈습니다.'; } catch (e) { if (e.name !== 'AbortError') copy(url); }
  }
  /** A link somebody sent opens the list with their picks next to mine. */
  function receive() {
    const got = readLink(location.hash);
    if (!got) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (got.broken) note.textContent = '링크가 잘려서 후보를 읽지 못했습니다. 보낸 사람에게 다시 받아 주세요.';
    else {
      const from = got.list[0], crowd = new Set([...family, ...got.list].map(p => p.id).filter(id => id !== me.id)).size;
      family = merge(family, got.list, me.id);
      store.set('family', family);
      note.textContent = from.id === me.id ? '내가 보낸 후보 링크입니다. 가족이 이 링크를 열면 후보를 볼 수 있습니다.' : `${called(from)}의 후보를 받았습니다. 마음에 드는 이름을 담고, 아래에서 다시 보내 주세요.`;
      if (crowd > family.length) note.textContent += ` 받은 후보는 ${family.length}명까지 보관해서, 오래된 후보는 지웠습니다.`;
    }
    show();
  }
  function show() { order = {}; sent.textContent = ''; fill(); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
  addEventListener('hashchange', receive);
  setTimeout(receive); // after the page has finished setting itself up
  document.querySelector('[data-tab=keep]').onclick = () => { unlock(); note.textContent = ''; show(); };
  addEventListener('pageshow', e => { if (e.persisted) { saved = read(); family = people(store.get('family', [])); count(); on.changed?.(); } }); // back button: the other page may have changed the list
  count();

  sound.on = store.get('sound', true);
  const paint = () => { $('mute').setAttribute('aria-pressed', sound.on); $('mute').title = sound.on ? '소리 끄기' : '소리 켜기'; };
  $('mute').onclick = () => { sound.on = !sound.on; store.set('sound', sound.on); unlock(); clack(); paint(); };
  paint();

  $('aboutOpen').onclick = () => { $('about').showModal(); $('about').scrollTop = 0; };
  $('aboutClose').onclick = () => $('about').close();
  for (const d of document.querySelectorAll('dialog:not(#card)')) d.addEventListener('click', e => { if (e.target === d) d.close(); });
}
/** Marks the open tab. */
export function showTab(name) {
  for (const t of document.querySelectorAll('#tabs [data-tab]')) { if (t.dataset.tab === name) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); }
}

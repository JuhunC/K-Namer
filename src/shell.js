// What both pages share: the tabs, the sound button, the saved names and how dialogs close.
import { josa, GENDER } from './data.js';
import { sound, unlock, clack } from './sound.js';

export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('knamer:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('knamer:' + k, JSON.stringify(v)); return true; } catch { return false; } }, // private mode
};
export const savedGender = () => (store.get('gender', 'F') === 'M' ? 'M' : 'F');

/* ---------- saved names ---------- */
const LIMIT = 16; // one full tournament
const read = () => { const t = store.get('tray', {}); return { F: [...(t.F ?? [])], M: [...(t.M ?? [])] }; };
let saved = read();
export const kept = g => saved[g];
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
  const list = el('div'), sheet = el('dialog', { id: 'keepers' },
    el('div', { className: 'head' }, el('h2', { id: 'kh', textContent: '담아 둔 후보' }), el('button', { type: 'button', textContent: '닫기', onclick: () => sheet.close() })), list);
  sheet.setAttribute('aria-labelledby', 'kh');
  document.body.append(sheet);

  function fill() {
    const groups = ['F', 'M'].filter(g => saved[g].length);
    list.replaceChildren(...(groups.length ? groups.map(g => el('section', { className: g === 'M' ? 'group boy' : 'group' },
      el('div', { className: 'line' }, el('h3', { textContent: `${GENDER[g]} ${saved[g].length}` }), el('button', { type: 'button', className: 'main', textContent: `${GENDER[g]} 월드컵`, onclick: () => { sheet.close(); on.cup(g); } })),
      el('ul', {}, ...saved[g].map(name => {
        const out = el('button', { type: 'button', className: 'out', textContent: '빼기', onclick: () => { toggleKept(name, g); fill(); on.changed?.(); (list.querySelector('button') ?? sheet.querySelector('button')).focus(); } });
        out.setAttribute('aria-label', `${name} 빼기`);
        return el('li', {}, el('button', { type: 'button', className: 'chip', textContent: name, onclick: () => { sheet.close(); on.open(name, g); } }), out);
      })))) : [el('p', { textContent: '아직 담은 이름이 없습니다. 지도나 사주 작명에서 이름을 열고 ‘후보에 담기’를 누르면 여기에 모입니다.' })]),
    groups.length ? el('p', { className: 'hint', textContent: '이름을 누르면 지도에서 봅니다. 월드컵에는 후보가 먼저 나가고, 모자란 자리는 순위에 있는 이름이 채웁니다.' }) : '');
  }
  document.querySelector('[data-tab=keep]').onclick = () => { unlock(); fill(); sheet.showModal(); };
  addEventListener('pageshow', e => { if (e.persisted) { saved = read(); count(); on.changed?.(); } }); // back button: the other page may have changed the list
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

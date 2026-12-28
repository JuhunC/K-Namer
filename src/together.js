// Choosing with family. No server is involved: everyone's picks travel inside the link, after the #, which browsers never send to the site.
import { isName } from './data.js';

export const LIMIT = 16, CROWD = 5; // names per person and gender (one full tournament), other people on one list
const MARK = '#t1-', END = 'Z';     // a capital appears nowhere else at the start of a part, so its absence shows that a chat app cut the link short
const ID = /^[a-z0-9]{6}$/;

/** Each syllable becomes three characters, so sixteen names stay shorter than three would as %EC%84%9C. */
const pack = name => [...name].map(c => (c.charCodeAt(0) - 0xac00).toString(36).padStart(3, '0')).join('');
const unpack = s => (s.match(/.{3}/g) ?? []).map(k => String.fromCharCode(0xac00 + parseInt(k, 36))).join('');
const names = list => [...new Set(list)].filter(n => typeof n === 'string' && isName(n)).slice(0, LIMIT);
/** What the sender calls themselves: 엄마, 이모, Mom. */
export const cleanWho = s => String(s ?? '').replace(/[^가-힣A-Za-z0-9 ]/g, '').trim().slice(0, 6);
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');

/** Links and saved data both pass through here, so nothing unexpected reaches the page. */
export function person(p) {
  if (!p || !ID.test(p.id) || !Number.isSafeInteger(p.t) || p.t < 0) return null;
  return { id: p.id, t: p.t, who: cleanWho(p.who), F: names(p.F ?? []), M: names(p.M ?? []) };
}
export const people = list => (Array.isArray(list) ? list.map(person).filter(Boolean).slice(0, CROWD) : []);

/** list: the sender first, then everyone whose picks they already have, so a reply opened on any device shows the whole family. */
export const writeLink = list => MARK + list.map(p => [p.id, p.t.toString(36), encodeURIComponent(p.who), p.F.map(pack).join('_'), p.M.map(pack).join('_')].join('.')).join('-') + '-' + END;

/** Returns null for other links, { broken: true } for one that arrived damaged, else { list }. */
export function readLink(hash) {
  if (!hash.startsWith(MARK)) return null;
  const parts = hash.slice(MARK.length).split('-');
  if (parts.pop() !== END) return { broken: true };
  const list = parts.slice(0, CROWD + 1).map(s => {
    const [id, t, who, F = '', M = ''] = s.split('.');
    try { return person({ id, t: parseInt(t, 36), who: decodeURIComponent(who ?? ''), F: F.split('_').map(unpack), M: M.split('_').map(unpack) }); } catch { return null; }
  }).filter(Boolean);
  return list.length ? { list } : { broken: true };
}

/** Adds what arrived to what is already here. Newer picks from the same person replace older ones, and my own entry is skipped. */
export function merge(here, arrived, me) {
  const out = new Map(here.map(p => [p.id, p]));
  for (const p of arrived) if (p.id !== me && !(out.get(p.id)?.t > p.t)) out.set(p.id, p);
  return [...out.values()].sort((a, b) => b.t - a.t).slice(0, CROWD);
}

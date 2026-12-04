import {
  Game, Character, County, Memory, Trait, LogEntry, year, CouncilSeat, Title,
} from './model';

// ---- global state ---------------------------------------------------------
export let G: Game = null as unknown as Game;
export function setGame(g: Game) { G = g; hhTurn = -1; }

// ---- rng (seeded, stored in state) ----------------------------------------
export function rnd(): number {
  G.seed = (G.seed * 16807) % 2147483647;
  return (G.seed - 1) / 2147483646;
}
export const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
export const chance = (p: number) => rnd() < p;
export function pick<T>(a: T[]): T { return a[Math.floor(rnd() * a.length)]; }
export function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const newId = () => G.nextId++;

// ---- lookups ---------------------------------------------------------------
export const C = (id: number | undefined): Character => G.chars[id as number];
export const has = (c: Character, t: Trait) => c.traits.includes(t);
export const age = (c: Character) => (c.alive ? year(G.turn) : (c.died ?? year(G.turn))) - c.born;
/** the living, cached until someone is born or dies (or a new game is loaded). Frozen: copy before sorting. */
let livC: { g: unknown; next: number; deaths: number; arr: readonly Character[] } | undefined;
let deaths = 0;
export const noteDeath = () => { deaths++; };
export const living = (): Character[] => {
  if (!livC || livC.g !== G || livC.next !== G.nextId || livC.deaths !== deaths)
    livC = { g: G, next: G.nextId, deaths, arr: Object.freeze(Object.values(G.chars).filter(c => c.alive)) };
  return livC.arr as Character[];
};
/** the living lords who hold land, each once */
export function landedLords(): Character[] {
  const seen = new Set<number>(); const out: Character[] = [];
  for (const k of G.counties) { if (seen.has(k.holder)) continue; seen.add(k.holder); const c = G.chars[k.holder]; if (c?.alive) out.push(c); }
  return out;
}
export const countiesOf = (id: number) => G.counties.filter(k => k.holder === id);
export const isLanded = (c: Character) => G.counties.some(k => k.holder === c.id);
export const houseName = (c: Character) => G.houses[c.house]?.name ?? '';
export const fullName = (c: Character) => `${c.name}${c.epithet ? ' ' + c.epithet : ''} ${housePrefix(c)}`;
function housePrefix(c: Character) {
  const h = houseName(c);
  return /^[aeiouhAEIOUH]/.test(h) ? `d'${h}` : `de ${h}`;
}
export const link = (c: Character | number) => {
  const ch = typeof c === 'number' ? C(c) : c;
  return ch ? `[[${ch.id}|${ch.name} ${housePrefix(ch)}]]` : '?';
};
export const klink = (k: County) => `{{${k.id}|${k.seat}}}`;

/** who holds what and who answers to whom, among landed lords. Rebuilt only when a county changes
 *  hands, a holder dies, or a holder's liege changes: every call checks that cheaply first. */
let rx: { g: unknown; hold: Int32Array; lg: Int32Array; under: Map<number, Character[]>; byHolder: Map<number, number[]> } | undefined;
function realmIndex() {
  const n = G.counties.length;
  if (rx && rx.g === G && rx.hold.length === n) {
    let same = true;
    for (let i = 0; i < n; i++) {
      const h = G.counties[i].holder, c = G.chars[h];
      if (rx.hold[i] !== h || rx.lg[i] !== (c?.alive ? c.liege ?? -1 : -2)) { same = false; break; }
    }
    if (same) return rx;
  }
  const hold = new Int32Array(n), lg = new Int32Array(n);
  const under = new Map<number, Character[]>(), byHolder = new Map<number, number[]>(); const seen = new Set<number>();
  for (let i = 0; i < n; i++) {
    const h = G.counties[i].holder, c = G.chars[h];
    hold[i] = h; lg[i] = c?.alive ? c.liege ?? -1 : -2;
    const l = byHolder.get(h); if (l) l.push(i); else byHolder.set(h, [i]);
    if (!c?.alive || seen.has(h)) continue; seen.add(h);
    if (c.liege !== undefined && c.liege !== c.id) { const u = under.get(c.liege); if (u) u.push(c); else under.set(c.liege, [c]); }
  }
  for (const u of under.values()) u.sort((a, b) => a.id - b.id);
  return (rx = { g: G, hold, lg, under, byHolder });
}
export function vassalsOf(id: number): Character[] {
  return [...(realmIndex().under.get(id) ?? [])];
}
export function topLiege(id: number): number {
  let c = C(id); let guard = 0;
  while (c.liege !== undefined && C(c.liege)?.alive && guard++ < 10) c = C(c.liege);
  return c.id;
}
/** all landed characters under id (recursive), excluding id */
export function realmMembers(id: number): Character[] {
  const { under } = realmIndex();
  const out: Character[] = []; const seen = new Set<number>([id]);
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const v of under.get(cur) ?? []) if (!seen.has(v.id)) { seen.add(v.id); out.push(v); stack.push(v.id); }
  }
  return out;
}
export function realmCounties(id: number): County[] {
  const { byHolder } = realmIndex();
  const ix = [...(byHolder.get(id) ?? [])];
  for (const m of realmMembers(id)) ix.push(...(byHolder.get(m.id) ?? []));
  return ix.sort((a, b) => a - b).map(i => G.counties[i]);
}
export function isAbove(liege: number, vassal: number): boolean {
  let c = C(vassal); let g = 0;
  while (c?.liege !== undefined && g++ < 10) { if (c.liege === liege) return true; c = C(c.liege); }
  return false;
}
export function courtOf(id: number): Character[] {
  const held = new Set(G.counties.map(k => k.holder));
  return living().filter(c => c.liege === id && !held.has(c.id) && c.id !== id && c.prisonerOf === undefined);
}

// ---- culture and region -----------------------------------------------------
/** cultures sit in groups; groups can be near each other. Distance costs opinion and limits allegiance. */
export const CULTURES: Record<string, { name: string; group: string; color: string }> = {
  french: { name: 'French', group: 'oil', color: '#3f63b5' },
  angevin: { name: 'Angevin', group: 'oil', color: '#7a5fb0' },
  norman: { name: 'Norman', group: 'norman', color: '#b3343a' },
  'anglo-norman': { name: 'Anglo-Norman', group: 'norman', color: '#c9603a' },
  english: { name: 'English', group: 'english', color: '#d98c3a' },
  breton: { name: 'Breton', group: 'breton', color: '#8a8a8a' },
  poitevin: { name: 'Poitevin', group: 'occitan', color: '#c8a02a' },
  limousin: { name: 'Limousin', group: 'occitan', color: '#b58a2e' },
  auvergnat: { name: 'Auvergnat', group: 'occitan', color: '#9f8a3a' },
  gascon: { name: 'Gascon', group: 'occitan', color: '#c4b04a' },
  toulousain: { name: 'Toulousain', group: 'occitan', color: '#d4a64a' },
  catalan: { name: 'Catalan', group: 'iberian', color: '#7fa13a' },
  aragonese: { name: 'Aragonese', group: 'iberian', color: '#4f8a3a' },
  navarrese: { name: 'Navarrese', group: 'iberian', color: '#3a7a5a' },
  german: { name: 'German', group: 'german', color: '#5a5a5a' },
  burgundian: { name: 'Burgundian', group: 'oil', color: '#5a7ac0' },
  scottish: { name: 'Scottish', group: 'gaelic', color: '#3a7a8a' },
  castilian: { name: 'Castilian', group: 'iberian', color: '#8a3a3a' },
  galician: { name: 'Galician-Portuguese', group: 'iberian', color: '#5a8a6a' },
  welsh: { name: 'Welsh', group: 'brythonic', color: '#3a8a3a' },
  flemish: { name: 'Flemish', group: 'german', color: '#c9a83a' },
  andalusi: { name: 'Andalusi', group: 'arab', color: '#2a7a6a' },
  lombard: { name: 'Lombard', group: 'italian', color: '#4a90a0' },
  venetian: { name: 'Venetian', group: 'italian', color: '#c0703a' },
  tuscan: { name: 'Tuscan', group: 'italian', color: '#a04a6a' },
  roman: { name: 'Roman', group: 'italian', color: '#8a2a4a' },
  campanian: { name: 'Campanian', group: 'italian', color: '#d07a5a' },
  apulian: { name: 'Apulian', group: 'italian', color: '#b89040' },
  greek: { name: 'Greek', group: 'greek', color: '#3a5aa0' },
  'italo-norman': { name: 'Italo-Norman', group: 'norman', color: '#5a6ab0' },
  'siculo-arab': { name: 'Siculo-Arab', group: 'arab', color: '#2a8a7a' },
};
const NEAR_GROUPS = new Set(['oil|norman', 'norman|english', 'occitan|iberian', 'oil|occitan', 'oil|breton', 'english|gaelic', 'oil|german', 'brythonic|english', 'brythonic|breton', 'brythonic|gaelic', 'brythonic|norman',
  'italian|occitan', 'italian|german', 'italian|norman', 'italian|greek', 'italian|oil', 'greek|arab']);
export const cultureOf = (c: Character | undefined) => c?.culture ?? 'french';
export const groupOf = (cul: string) => CULTURES[cul]?.group ?? cul;
/** 0 same, 1 same group, 2 near groups, 3 foreign */
export function cultureDistance(a: string, b: string): number {
  if (a === b) return 0;
  const ga = groupOf(a), gb = groupOf(b);
  if (ga === gb) return 1;
  return NEAR_GROUPS.has(`${ga}|${gb}`) || NEAR_GROUPS.has(`${gb}|${ga}`) ? 2 : 3;
}
/** the kingdom a county belongs to by right: its region */
export const kingdomOf = (countyId: number) => G.titles.find(t => t.tier === 4 && t.dejure.includes(countyId));
/** can this lord take his lands into the allegiance of "to"? Only to the rightful crown of those lands,
 *  or to a lord of his own culture. An English shire will not go over to Paris. */
export function canSwearTo(actor: number, to: number): boolean {
  const top = topLiege(to), mine = cultureOf(C(actor)), theirs = cultureOf(C(to));
  return countiesOf(actor).every(k => {
    const K = kingdomOf(k.id);
    if (K) return K.holder === top || K.holder === to || mine === theirs;
    return groupOf(mine) === groupOf(theirs);
  });
}
/** homage: titles this character holds of another crown */
export function homageOwed(id: number): { title: Title; lord: number }[] {
  return G.titles.filter(t => t.holder === id && t.heldOf !== undefined).flatMap(t => {
    const K = G.titles.find(x => x.id === t.heldOf); const lord = K?.holder;
    return lord !== undefined && lord !== id && C(lord)?.alive ? [{ title: t, lord }] : [];
  });
}
/** those who owe this character homage for some title */
export function homageDue(id: number): { title: Title; holder: number }[] {
  const crowns = new Set(G.titles.filter(t => t.holder === id).map(t => t.id));
  return G.titles.filter(t => t.heldOf !== undefined && crowns.has(t.heldOf) && t.holder !== undefined && t.holder !== id && C(t.holder)?.alive)
    .map(t => ({ title: t, holder: t.holder! }));
}

// rank derived from the highest title held
export const titlesOf = (id: number) => G.titles.filter(t => t.holder === id);
export function tierOf(id: number): number {
  const ts = titlesOf(id);
  if (ts.length) return Math.max(...ts.map(t => t.tier));
  return G.counties.some(k => k.holder === id) ? 2 : 0;
}
/** which pope this person obeys: in a schism, their overlord's choice (the player's own if they choose) */
export function popeOf(c: Character): number | undefined {
  const P = G.papacy; if (!P) return undefined;
  const p = P.pope !== undefined && G.chars[P.pope]?.alive ? P.pope : undefined;
  const a = P.anti !== undefined && G.chars[P.anti]?.alive ? P.anti : undefined;
  if (a === undefined || p === undefined) return p ?? a;
  if (c.id === a || c.id === p) return c.id;
  const top = G.chars[topLiege(c.id)] ?? c;
  if (top.id === G.player && (P.obey === p || P.obey === a)) return P.obey;
  if (choosing) return p;   // opinion of a pope itself depends on obedience: do not loop
  choosing = true;
  try { return opinion(top.id, a) > opinion(top.id, p) + 10 ? a : p; } finally { choosing = false; }
}
let choosing = false;
export function rank(c: Character): { title: string; tier: number } {
  if (c.cleric && c.id === G.papacy?.pope) return { title: 'Pope', tier: 5 };
  if (c.cleric && c.id === G.papacy?.anti) return { title: 'Antipope', tier: 5 };
  const M = c.sex === 'M';
  const tier = tierOf(c.id);
  const pt = titlesOf(c.id).sort((a, b) => b.tier - a.tier)[0];
  if (pt?.rank) return { title: M ? pt.rank[0] : pt.rank[1], tier };
  if (tier === 4) return { title: M ? 'King' : 'Queen', tier };
  if (tier === 3) return { title: M ? 'Duke' : 'Duchess', tier };
  if (tier === 2) return { title: countiesOf(c.id).length > 1 || vassalsOf(c.id).length ? (M ? 'Count' : 'Countess') : (M ? 'Lord' : 'Lady'), tier };
  return { title: M ? 'Sire' : 'Dame', tier: 0 };
}
export function primaryTitle(id: number) { return titlesOf(id).sort((a, b) => b.tier - a.tier)[0]; }
export function styleOf(c: Character): string {
  if (c.cleric && (c.id === G.papacy?.pope || c.id === G.papacy?.anti)) return c.id === G.papacy?.pope ? 'Bishop of Rome' : 'Antipope';
  if (c.cleric) return c.liege !== undefined ? `Churchman at the court of ${C(c.liege)?.name ?? '?'}` : 'Churchman';
  const t = primaryTitle(c.id);
  if (t) return `${rank(c).title} of ${t.short}`;
  const k = countiesOf(c.id)[0];
  if (k) return `${rank(c).title} of ${k.seat}`;
  return c.liege !== undefined ? `at the court of ${C(c.liege)?.name ?? '?'}` : 'Landless';
}
export const titled = (c: Character) => `${rank(c).title} ${c.name}`;


// ---- dynasty -------------------------------------------------------------
export function kin(a: Character, b: Character): 'spouse' | 'parent' | 'child' | 'sibling' | 'house' | null {
  if (a.spouse === b.id) return 'spouse';
  if (a.father === b.id || a.mother === b.id) return 'parent';
  if (b.father === a.id || b.mother === a.id) return 'child';
  if ((a.father && a.father === b.father) || (a.mother && a.mother === b.mother)) return 'sibling';
  if (a.house === b.house) return 'house';
  return null;
}
/** living blood kin one step away: parents, siblings, children */
export function closeKin(c: Character): Character[] {
  const out = new Set<number>();
  for (const p of [c.father, c.mother]) if (p !== undefined) { out.add(p); for (const s of C(p)?.children ?? []) out.add(s); }
  for (const ch of c.children) out.add(ch);
  out.delete(c.id);
  return [...out].map(C).filter(x => x?.alive);
}
const g3 = (c: Character, m: string, f: string) => c.sex === 'M' ? m : f;
/** ties by marriage: a living couple joins the two families, and each side's close kin to the other's.
 *  Returns how `a` sees `b`, or null if no marriage joins them. */
export function affinity(a: Character, b: Character): { text: string; value: number } | null {
  if (a.house === b.house || kin(a, b)) return null;
  let best: { text: string; value: number } | null = null;
  const take = (text: string, value: number) => { if (!best || value > best.value) best = { text, value }; };
  for (const m of [a, ...closeKin(a)]) {
    const sid = m.spouse ?? m.betrothed, bet = m.spouse === undefined;
    const s = sid !== undefined ? C(sid) : undefined; if (!s?.alive || s.id === a.id) continue;
    const near = s.id === b.id || closeKin(s).some(x => x.id === b.id);
    if (!near) continue;
    const mIsChild = a.children.includes(m.id), mIsSib = m.id !== a.id && !mIsChild && m.id !== a.father && m.id !== a.mother;
    if (bet) { take(m.id === a.id ? (s.id === b.id ? 'Betrothed' : 'Kin of my betrothed') : mIsChild ? (s.id === b.id ? "My child's betrothed" : 'Our children are betrothed') : 'Kin by betrothal', m.id === a.id && s.id === b.id ? 10 : mIsChild && s.id !== b.id ? 10 : 5); continue; }
    if (m.id === a.id) take(b.father === s.id || b.mother === s.id ? 'Stepchild' : s.father === b.id || s.mother === b.id ? g3(b, 'Father-in-law', 'Mother-in-law') : g3(b, 'Brother-in-law', 'Sister-in-law'), 15);
    else if (mIsChild) take(s.id === b.id ? g3(b, 'Son-in-law', 'Daughter-in-law') : (s.father === b.id || s.mother === b.id) ? 'Our children are wed' : 'Kin by marriage', s.id === b.id || s.father === b.id || s.mother === b.id ? 15 : 8);
    else if (mIsSib) take(s.id === b.id ? g3(b, 'Brother-in-law', 'Sister-in-law') : 'Kin by marriage', s.id === b.id ? 12 : 6);
  }
  return best;
}
// ---- treaties: pacts between houses, which weaken with time and with the deaths of those who swore them
export const treaties = () => (G.treaties ??= []);
/** the strongest live treaty between two houses, and the sum of all, capped at 1 */
export function treatyStrength(ha: number, hb: number, kind?: string): number {
  if (ha === hb) return 0;
  let s = 0;
  for (const t of treaties()) if (((t.a === ha && t.b === hb) || (t.a === hb && t.b === ha)) && (!kind || t.kind === kind)) s += t.strength;
  return Math.min(1, s);
}
/** how many live pacts a house carries: the more it has sworn, the thinner each is spread */
export const commitments = (h: number) => treaties().filter(t => (t.a === h || t.b === h) && t.strength > 0.2).length;

/** the landed lords of other houses this ruler is joined to by marriage: the makings of a power bloc */
export function marriageBloc(id: number): { c: Character; text: string; value: number; pact: number }[] {
  const a = C(id); if (!a) return [];
  const seen = new Set<number>(); const out: { c: Character; text: string; value: number; pact: number }[] = [];
  for (const m of [a, ...closeKin(a)]) {
    const sid = m.spouse ?? m.betrothed; const s = sid !== undefined ? C(sid) : undefined; if (!s?.alive) continue;
    for (const b of [s, ...closeKin(s)]) {
      if (seen.has(b.id) || b.id === id || !isLanded(b)) continue; seen.add(b.id);
      const f = affinity(a, b); if (f) out.push({ c: b, ...f, pact: treatyStrength(a.house, b.house) });
    }
  }
  return out;
}
export function houseMembers(h: number) { return living().filter(c => c.house === h); }

/** the house head: oldest landed man, else most-landed, else eldest member */
const hhCache = new Map<number, number | undefined>(); let hhTurn = -1;
export function houseHead(h: number): Character | undefined {
  // cached for the season: re-picked only if the head has died meanwhile
  if (hhTurn !== G.turn || hhCache.size > 2000) { hhCache.clear(); hhTurn = G.turn; }
  if (hhCache.has(h)) { const id = hhCache.get(h); const c = id !== undefined ? C(id) : undefined; if (id === undefined || c?.alive && c.house === h) return c; }
  const r = houseHeadNow(h); hhCache.set(h, r?.id); return r;
}
export function houseHeadNow(h: number): Character | undefined {
  const m = houseMembers(h);
  if (!m.length) return undefined;
  const held = new Set(G.counties.map(k => k.holder));
  const size = new Map(m.map(c => [c.id, held.has(c.id) ? realmCounties(c.id).length : 0]));
  return m.sort((a, b) =>
    size.get(b.id)! - size.get(a.id)! ||
    (a.sex === b.sex ? 0 : a.sex === 'M' ? -1 : 1) || a.born - b.born)[0];
}

// ---- memory & opinion -----------------------------------------------------
export function remember(who: number, m: Omit<Memory, 't'>) {
  const c = C(who); if (!c || !c.alive || who === m.about) return;
  let v = m.value; let fade = m.fade;
  if (v < 0 && has(c, 'vengeful')) { fade = 0; v *= 1.25; }
  if (v < 0 && has(c, 'forgiving')) fade = fade ? Math.ceil(fade / 2) : 24;
  if (v < 0 && has(c, 'proud') && m.tag === 'insult') v *= 1.5;
  if (v < 0 && has(c, 'humble')) fade = fade ? Math.ceil(fade * 0.6) : 40;
  if (m.tag === 'gift' && has(c, 'greedy')) v *= 1.5;
  // merge repeated memory of same tag to avoid list blowups
  const same = c.memories.find(x => x.about === m.about && x.text === m.text);
  if (same) { same.value = clamp(same.value + v * 0.5, -150, 150); same.t = G.turn; return; }
  c.memories.push({ ...m, value: Math.round(v), fade, t: G.turn });
  if (c.memories.length > 60) c.memories.splice(0, c.memories.length - 60);
}

export function memStrength(m: Memory): number {
  if (!m.fade) return m.value;
  const elapsed = G.turn - m.t;
  if (elapsed >= m.fade) return 0;
  return m.value * (1 - elapsed / m.fade);
}

export interface OpinionPart { text: string; value: number; secret?: boolean }
export function opinionParts(of: number, about: number): OpinionPart[] {
  const a = C(of), b = C(about); if (!a || !b) return [];
  const parts: OpinionPart[] = [];
  const k = kin(a, b);
  if (k === 'spouse') parts.push({ text: 'Spouse', value: 20 });
  else if (k === 'parent' || k === 'child') parts.push({ text: k === 'parent' ? 'Parent' : 'Child', value: 25 });
  else if (k === 'sibling') parts.push({ text: 'Sibling', value: 10 });
  else if (k === 'house') parts.push({ text: 'Same house', value: 5 });
  else { const f = affinity(a, b); if (f) parts.push(f); }
  if (b.excommunicated !== undefined && has(a, 'pious')) {
    // the devout shun only those cast out by the pope they themselves obey
    const by = b.excommunicatedBy; if (by === undefined || !C(by)?.alive || popeOf(a) === by) parts.push({ text: 'Excommunicate', value: -15 });
  }
  if (b.cleric && (b.id === G.papacy?.pope || b.id === G.papacy?.anti) && has(a, 'pious') && !a.cleric) {
    if (popeOf(a) === b.id) parts.push({ text: 'Holy Father', value: 20 }); else if (G.papacy?.anti !== undefined) parts.push({ text: 'Schismatic pope', value: -20 });
  }
  // a pact binds the heads of the two houses, as strongly as it still stands
  if (a.house !== b.house && houseHead(a.house)?.id === a.id && houseHead(b.house)?.id === b.id) {
    const ts = treaties().filter(t => (t.a === a.house && t.b === b.house) || (t.a === b.house && t.b === a.house));
    for (const t of ts) { const v = Math.round((t.kind === 'peace' ? 6 : 12) * t.strength); if (v) parts.push({ text: t.kind === 'peace' ? 'Sworn peace' : t.kind === 'marriage' ? 'Marriage alliance' : 'Alliance', value: v }); }
  }
  if (a.hostageOf?.holder === about) parts.push({ text: 'Holds me hostage', value: -5 });
  // a family of the county and the lord over it
  if (a.native !== undefined && a.liege === about && !isLanded(a)) {
    const k0 = G.counties.find(x => x.id === a.native);
    if (k0?.holder === about) parts.push(cultureDistance(cultureOf(a), cultureOf(b)) >= 2 ? { text: `A stranger rules ${k0.name}`, value: -10 } : { text: `Lord of ${k0.name}`, value: 5 });
  }
  // trait affinities
  let tv = 0;
  for (const t of a.traits) { if (b.traits.includes(t)) tv += 5; if (b.traits.includes(TRAIT_OPP[t])) tv -= 5; }
  if (tv) parts.push({ text: tv > 0 ? 'Kindred spirit' : 'Clashing temperament', value: tv });
  if (has(a, 'pious') && has(b, 'pious')) parts.push({ text: 'Shared devotion', value: 5 });
  if (a.liege === about && isLanded(a)) {
    const ratio = realmCounties(about).length;
    const v = Math.min(15, ratio * 2);
    if (v) parts.push({ text: 'Respect for liege\'s power', value: v });
    if (has(a, 'ambitious')) parts.push({ text: 'Ambitious vassal', value: -15 });
  }
  if (b.prestige > 300) parts.push({ text: 'Renown', value: Math.min(15, Math.floor(b.prestige / 100)) });
  // culture: strangers are mistrusted
  const cd = cultureDistance(cultureOf(a), cultureOf(b));
  if (cd && k !== 'spouse' && k !== 'parent' && k !== 'child') parts.push({ text: ['', 'Different customs', 'Foreign customs', 'Foreign tongue and ways'][cd], value: [0, -5, -10, -20][cd] });
  // homage for a fief: a king who kneels for part of his lands resents it, and his overlord resents him
  for (const h of homageOwed(of)) if (h.lord === about) parts.push(tierOf(of) >= 4 ? { text: `A king should not kneel for ${h.title.short}`, value: -15 } : { text: `My lord for ${h.title.short}`, value: 5 });
  // a crown remembers lands that were once its own
  for (const K of G.titles) if (K.holder === of && K.historic?.length && G.counties.some(x => x.holder === about && K.historic!.includes(x.id))) parts.push({ text: `Holds lands of the ${K.short} crown`, value: -10 });
  for (const h of homageDue(of)) if (h.holder === about) parts.push(tierOf(about) >= 4 ? { text: `An overmighty vassal for ${h.title.short}`, value: -10 } : { text: `My man for ${h.title.short}`, value: 3 });
  for (const m of a.memories) {
    if (m.about !== about) continue;
    const s = Math.round(memStrength(m));
    if (s) parts.push({ text: m.text, value: s, secret: m.secret });
  }
  return parts;
}
export function opinion(of: number, about: number): number {
  return clamp(Math.round(opinionParts(of, about).reduce((s, p) => s + p.value, 0)), -100, 100);
}

const TRAIT_OPP: Record<string, Trait> = {
  brave: 'craven', craven: 'brave', proud: 'humble', humble: 'proud', greedy: 'generous', generous: 'greedy',
  pious: 'cynical', cynical: 'pious', vengeful: 'forgiving', forgiving: 'vengeful', ambitious: 'content',
  content: 'ambitious', honest: 'deceitful', deceitful: 'honest', wrathful: 'calm', calm: 'wrathful',
};

/** Can viewer read target's true feelings? */
export function seesThrough(viewer: number, target: number): boolean {
  const v = C(viewer), t = C(target);
  if (!v || !t) return false;
  if (viewer === target) return true;
  const k = kin(v, t);
  if (k && k !== 'house') return true;
  const spy = G.council[viewer]?.spymaster;
  const myInt = Math.max(v.skills.intrigue, spy ? C(spy)?.skills.intrigue ?? 0 : 0);
  return myInt >= t.skills.intrigue + (has(t, 'deceitful') ? 4 : 0);
}
/** what viewer *thinks* target feels about `about` */
export function apparentOpinion(viewer: number, target: number, about: number): { value: number; masked: boolean } {
  const real = opinion(target, about);
  if (seesThrough(viewer, target)) return { value: real, masked: false };
  const t = C(target);
  // public face: secret memories hidden, deceitful lift hostility toward neutral
  const pub = clamp(Math.round(opinionParts(target, about).filter(p => !p.secret).reduce((s, p) => s + p.value, 0)), -100, 100);
  const masked = has(t, 'deceitful') && pub < 0 ? Math.round(pub * 0.3) : pub;
  return { value: masked, masked: true };
}
export function demeanour(v: number): string {
  if (v >= 60) return 'Devoted'; if (v >= 25) return 'Warm'; if (v >= 5) return 'Cordial';
  if (v > -10) return 'Neutral'; if (v > -30) return 'Cool'; if (v > -60) return 'Resentful'; return 'Hostile';
}

/**
 * Gossip: an event between actor and subject is heard by people close to the subject.
 * They form a weaker memory about actor.
 */
export function gossip(actor: number, subject: number, text: string, value: number, fade: number, circle: 'kin' | 'peers' | 'all' = 'kin') {
  const s = C(subject); if (!s) return;
  const hearers = new Set<number>();
  for (const c of living()) {
    if (c.id === actor || c.id === subject) continue;
    const k = kin(c, s);
    if (k && k !== 'house') hearers.add(c.id);
    else if (k === 'house' && isLanded(c)) hearers.add(c.id);
    if (circle !== 'kin' && isLanded(c) && c.liege !== undefined && c.liege === C(actor)?.id) hearers.add(c.id);
    if (circle === 'all' && isLanded(c) && c.liege === s.liege) hearers.add(c.id);
  }
  for (const h of hearers) remember(h, { about: actor, text, value, fade });
}

// ---- council ----------------------------------------------------------------
export const SEAT_SKILL: Record<CouncilSeat, keyof Character['skills']> = {
  marshal: 'martial', steward: 'stewardship', spymaster: 'intrigue', chancellor: 'diplomacy',
};
export function seatOf(id: number): { liege: number; seat: CouncilSeat } | undefined {
  for (const [l, seats] of Object.entries(G.council)) {
    for (const [s, who] of Object.entries(seats)) if (who === id) return { liege: +l, seat: s as CouncilSeat };
  }
}
export function councilSkill(liege: number, seat: CouncilSeat): number {
  const who = G.council[liege]?.[seat];
  const c = who !== undefined ? C(who) : undefined;
  return c && c.alive ? c.skills[SEAT_SKILL[seat]] : 0;
}

// ---- log --------------------------------------------------------------------
export function log(text: string, kind: LogEntry['kind'], involves: number[] = [], why?: string[]) {
  const ph = G.playerHouse;
  const mine = involves.some(i => C(i)?.house === ph || C(i)?.liege === G.player || i === G.player);
  G.log.push({ t: G.turn, text, kind, why, mine });
  if (G.log.length > 600) G.log.splice(0, G.log.length - 600);
}
/** A compact why-chain from the strongest opinion parts */
export function why(of: number, about: number, n = 3): string[] {
  const parts = opinionParts(of, about).filter(p => Math.abs(p.value) >= 3)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, n);
  return [`${C(of).name}'s opinion of ${C(about).name}: ${fmt(opinion(of, about))}`,
    ...parts.map(p => `  ${p.text} (${fmt(p.value)})`)];
}
export const fmt = (v: number) => (v > 0 ? '+' : '') + Math.round(v);

// ---- economy -----------------------------------------------------------------
export function countyIncome(k: County): number {
  const h = k.holdings;
  return (1 + h.town * 1.6 + h.port * 1.4 + h.abbey * 0.4 + h.castle * 0.2) * (1 - k.devastation * 0.6);
}
export function countyLevy(k: County): number {
  const h = k.holdings;
  return Math.round((90 + h.castle * 70 + h.town * 30 + h.abbey * 10) * (1 - k.devastation * 0.5));
}
export function demesneLimit(c: Character): number {
  return 2 + Math.floor((c.skills.stewardship + councilSkill(c.id, 'steward') / 2) / 6);
}
export function income(id: number): number {
  const c = C(id);
  let inc = countiesOf(id).reduce((s, k) => s + countyIncome(k), 0);
  inc *= 1 + councilSkill(id, 'steward') * 0.02;
  const vas = vassalsOf(id);
  for (const v of vas) inc += countiesOf(v.id).reduce((s, k) => s + countyIncome(k), 0) * 0.2;
  if (c.liege !== undefined && isLanded(c)) inc *= 0.8;
  // over demesne limit: lose efficiency
  const over = countiesOf(id).length - demesneLimit(c);
  if (over > 0) inc *= Math.max(0.4, 1 - over * 0.12);
  return Math.round(inc * 10) / 10;
}

export function adjacentCounties(k: County, maxDeg = 1.45): County[] {
  return G.counties.filter(o => o !== k && dist(k, o) < maxDeg);
}
export function dist(a: { lon: number; lat: number }, b: { lon: number; lat: number }) {
  const dx = (a.lon - b.lon) * 0.7, dy = a.lat - b.lat;
  return Math.sqrt(dx * dx + dy * dy);
}
export function bordering(aId: number, bId: number): boolean {
  const A = realmCounties(aId), B = realmCounties(bId);
  return A.some(a => B.some(b => dist(a, b) < 1.45));
}

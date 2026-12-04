// The Holy See. The Pope is a person: elected when his predecessor dies, with the great families of
// Rome and the Emperor each pushing their own man, and a close vote can split the Church in two.
// His goodwill is an ordinary opinion, moved by gifts and grudges, and it is a lever: he excommunicates,
// annuls, legitimises bastards, and can make a duke a king.
import { Character, Title } from './model';
import {
  G, C, living, opinion, has, age, chance, log, link, remember, isLanded, realmCounties, tierOf, titlesOf, pick, ri, rnd,
  houseHead, cultureOf, groupOf, popeOf,
} from './core';
import { BASE_TYPES, ACTIONS, BaseType, perform, Res, ok, no } from './actions';
import { makeChar, pickName, houseNamed, lesserHouse } from './setup';

Object.assign(BASE_TYPES, {
  PAPACY: {
    id: 'PAPACY', label: 'The Holy See', desc: 'Petitions to the Pope: gifts, curses, legitimacy and crowns.',
    prestige: { actor: 5 },
    reactions: [
      { group: 'pious', value: 4, fade: 30, text: 'Honours the Holy See' },
    ],
  },
  CROWN: {
    id: 'CROWN', label: 'A royal crown', desc: 'A duke or count made king by the Pope.',
    prestige: { actor: 300 },
    reactions: [
      { group: 'actorVassals', value: 10, fade: 80, text: 'Our lord wears a crown' },
      { group: 'neighbours', value: -12, fade: 80, text: 'Grasps at a crown' },
      { group: 'peers', value: -10, fade: 60, text: 'Set himself above us' },
    ],
  },
} as Record<string, BaseType>);
Object.assign(ACTIONS, {
  gift_rome: { id: 'gift_rome', base: 'PAPACY', label: 'Send gifts to Rome', extra: [{ group: 'target', value: 14, fade: 40, text: 'Generous to the Holy See' }] },
  seek_excommunication: { id: 'seek_excommunication', base: 'PAPACY', label: 'Ask the Pope to excommunicate', scale: 0,
    extra: [{ group: 'target', value: -40, fade: 0, text: 'Had the Pope curse me' }, { group: 'targetKin', value: -15, fade: 80, text: 'Had the Pope curse my kin' }] },
  legitimise: { id: 'legitimise', base: 'PAPACY', label: 'Legitimise a bastard', scale: 0,
    extra: [{ group: 'target', value: 40, fade: 0, text: 'Made me legitimate' }, { group: 'actorKin', value: -10, fade: 60, text: 'Raised a bastard among us' }] },
  papal_crown: { id: 'papal_crown', base: 'CROWN', label: 'Ask the Pope for a crown' },
});

const REGNAL: Record<string, number> = { Innocent: 2, Anacletus: 2, Celestine: 2, Lucius: 2, Eugene: 3, Anastasius: 4, Adrian: 4, Alexander: 3,
  Victor: 4, Gregory: 8, Urban: 3, Clement: 3, Paschal: 3, Callixtus: 3, Gelasius: 3, Honorius: 3 };
const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n] ?? String(n);
const S = () => (G.papacy ??= {});
/** a pope in the chronicle: his name and his papal name */
const pn = (c: Character | number) => { const x = typeof c === 'number' ? C(c) : c; return `${link(x)}${x.epithet ? ` (${x.epithet})` : ''}`; };

export { pn };
export const pope = (): Character | undefined => { const id = G.papacy?.pope; return id !== undefined && C(id)?.alive ? C(id) : undefined; };
export const antipope = (): Character | undefined => { const id = G.papacy?.anti; return id !== undefined && C(id)?.alive ? C(id) : undefined; };
export const christian = (c: Character) => groupOf(cultureOf(c)) !== 'arab';
/** the Pope this lord obeys, and how he stands with him */
export function favour(c: Character): { p?: Character; value: number } {
  const id = popeOf(c); if (id === undefined || !christian(c)) return { value: 0 };
  return { p: C(id), value: opinion(id, c.id) };
}
/** a new Pope takes a name and a number */
function crown(c: Character, anti: boolean) {
  const st = S(); st.names ??= { ...REGNAL };
  const name = pick(Object.keys(st.names));
  c.epithet = `${anti ? 'antipope ' : ''}${name} ${roman(st.names[name])}`; st.names[name]++;
  c.cleric = true; c.liege = undefined; c.spouse = undefined; c.betrothed = undefined;
  c.prestige += 500;
}

// ---- elections -----------------------------------------------------------------------------
interface Faction { patron: Character; why: string; cand: Character; weight: number }
const ROME = () => G.counties.find(k => k.seat === 'Rome');
/** those who can make a pope: whoever holds Rome, the old Roman families, and the Emperor */
function patrons(): { patron: Character; why: string; weight: number }[] {
  const out: { patron: Character; why: string; weight: number }[] = [];
  const add = (c: Character | undefined, why: string, w: number) => {
    if (!c?.alive || c.cleric || out.some(o => o.patron.id === c.id)) return;
    out.push({ patron: c, why, weight: w });
  };
  const rome = ROME(); const lord = rome ? C(rome.holder) : undefined;
  add(lord, `the lord of Rome`, 40);
  for (const hn of ['Frangipane', 'Pierleoni']) {
    const h = Object.values(G.houses).find(x => x.name === hn); const hd = h ? houseHead(h.id) : undefined;
    add(hd, `the ${hn === 'Pierleoni' ? 'Pierleoni bankers' : 'Frangipani'}`, hn === 'Pierleoni' ? 20 + Math.min(40, (hd?.gold ?? 0) / 6) : 30);
  }
  const emp = G.titles.find(t => t.short === 'Germany')?.holder ?? G.titles.find(t => t.short === 'Italy')?.holder;
  add(emp !== undefined ? C(emp) : undefined, 'the Emperor', 35);
  return out;
}
/** each faction's man: a cardinal already at their court, or one of their house or culture */
function candidateFor(patron: Character): Character {
  const own = living().find(x => x.cleric && x.id !== G.papacy?.pope && x.id !== G.papacy?.anti && age(x) >= 35 && (x.liege === patron.id || x.house === patron.house));
  if (own) return own;
  const cul = groupOf(cultureOf(patron)) === 'italian' ? cultureOf(patron) : 'lombard';
  const house = chance(0.4) && cul === cultureOf(patron) ? patron.house : houseNamed(lesserHouse(cul)).id;
  let name = pickName(cul, 'M'); for (let i = 0; i < 6 && living().some(x => x.house === patron.house && x.name === name); i++) name = pickName(cul, 'M');
  return makeChar({ name, house, sex: 'M', born: Math.floor(G.turn / 4) + 1125 - ri(46, 62), culture: cul, liege: patron.id, cleric: true,
    traits: [chance(0.6) ? 'pious' : 'cynical', chance(0.5) ? 'ambitious' : 'calm'] });
}
export function openElection(askPlayer: (cands: Faction[]) => void) {
  const st = S(); st.vacant = G.turn; st.backing = {};
  const fs: Faction[] = patrons().map(p => ({ ...p, cand: candidateFor(p.patron) }))
    .filter((f, i, a) => a.findIndex(x => x.cand.id === f.cand.id) === i);
  st.cands = fs.map(f => ({ cand: f.cand.id, patron: f.patron.id, why: f.why, weight: f.weight }));
  log(`The throne of Saint Peter is empty. ${fs.map(f => `${link(f.cand)}, the candidate of ${f.why}`).join('; ')} ${fs.length > 1 ? 'stand' : 'stands'} for election.`, 'politics', fs.map(f => f.cand.id));
  // the Christian princes put their gold where their friendships lie
  for (const r of living().filter(x => isLanded(x) && x.liege === undefined && christian(x) && x.id !== G.player && x.gold > 120)) {
    const best = fs.map(f => ({ f, o: opinion(r.id, f.patron.id) })).sort((a, b) => b.o - a.o)[0];
    if (best && best.o > 30 && chance(0.3)) { r.gold -= 50; back(best.f.cand.id, r.id, 50); }
  }
  if (fs.length > 1 && christian(C(G.player)) && isLanded(C(G.player))) askPlayer(fs);
}
export function back(cand: number, by: number, gold: number) {
  const st = S(); st.backing ??= {}; st.backing[cand] = (st.backing[cand] ?? 0) + gold;
  remember(cand, { about: by, text: 'Spent gold to make me Pope', value: Math.min(40, gold / 2), fade: 0 });
}
function closeElection() {
  const st = S(); const cs = (st.cands ?? []).filter(x => C(x.cand)?.alive);
  st.vacant = undefined; st.cands = undefined;
  if (!cs.length) return;
  const scored = cs.map(x => ({ ...x, w: x.weight + (st.backing?.[x.cand] ?? 0) / 2 + rnd() * 30 })).sort((a, b) => b.w - a.w);
  const win = scored[0], second = scored[1];
  st.pope = win.cand; crown(C(win.cand), false);
  log(`The cardinals elected ${link(win.cand)} Pope, the candidate of ${win.why}. He takes the name ${C(win.cand).epithet}.`, 'politics', [win.cand, win.patron]);
  remember(win.cand, { about: win.patron, text: 'Made me Pope', value: 40, fade: 0 });
  for (const x of scored.slice(1)) remember(x.patron, { about: win.cand, text: 'Stole the papal election', value: -30, fade: 0 });
  // a near thing, and a faction that will not yield: a second pope
  const P2 = second && C(second.patron);
  if (second && P2?.alive && second.w >= win.w * 0.8 && (has(P2, 'ambitious') || has(P2, 'proud') || has(P2, 'deceitful')) && chance(0.6)) {
    st.anti = second.cand; crown(C(second.cand), true);
    remember(second.cand, { about: win.cand, text: 'Usurps the throne of Peter', value: -60, fade: 0 });
    remember(win.cand, { about: second.cand, text: 'A schismatic antipope', value: -60, fade: 0 });
    remember(second.cand, { about: second.patron, text: 'Stood by me', value: 40, fade: 0 });
    log(`${link(P2)} and his faction would not accept it and set up their own man, ${pn(second.cand)}. The Church is in schism: every prince must choose his pope.`, 'politics', [second.cand, win.cand, P2.id]);
  }
  for (const x of scored) if (C(x.cand)?.alive && C(x.patron)?.alive && x.cand !== st.pope && x.cand !== st.anti) C(x.cand).liege = x.patron;
}

// ---- petitions ---------------------------------------------------------------------------
export function giftToRome(actor: number, gold = 50): Res {
  const A = C(actor); const { p } = favour(A);
  if (!p) return no('There is no pope to receive it.');
  if (A.gold < gold) return no(`Requires ${gold} gold.`);
  A.gold -= gold; p.gold += gold;
  perform('gift_rome', { actor, target: p.id });
  log(`${link(A)} sent ${gold} gold to ${pn(p)} at Rome.`, 'politics', [actor, p.id]);
  return ok('The Pope is pleased.');
}
export const excommCost = 100;
export function askExcommunication(actor: number, target: number, curse: (id: number, why: string, by?: number) => void): Res {
  const A = C(actor), T = C(target); const { p, value } = favour(A);
  if (!p) return no('There is no pope to ask.');
  if (!christian(T)) return no('The Pope cannot cast out one who was never in the Church.');
  if (T.excommunicated !== undefined) return no('Already excommunicated.');
  if (A.gold < excommCost) return no(`Requires ${excommCost} gold for the Curia.`);
  const theirs = opinion(p.id, target);
  A.gold -= excommCost; p.gold += excommCost;
  if (value < 30 || theirs > value - 20) {
    remember(p.id, { about: actor, text: 'Asked me to curse a son of the Church', value: -10, fade: 40 });
    log(`${pn(p)} took ${link(A)}'s gold and would not excommunicate ${link(T)}.`, 'politics', [actor, p.id, target]);
    return no(`${p.name} will not curse ${T.name}: ${value < 30 ? 'you are not close enough to him' : 'he thinks too well of them'}. The gold is gone.`);
  }
  perform('seek_excommunication', { actor, target });
  curse(target, `defying the Holy See, at the plea of ${A.name}`, p.id);
  return ok(`${T.name} is excommunicated.`);
}
export const legitCost = 60;
export const annulCost = 50;
export function legitimise(actor: number, who: number): Res {
  const A = C(actor), B = C(who); const { p, value } = favour(A);
  if (!p) return no('There is no pope to ask.');
  if (!B?.bastard) return no('Not a bastard.');
  if (A.gold < legitCost) return no(`Requires ${legitCost} gold.`);
  if (value < 10) return no(`${p.name} does not favour you enough (needs 10, is ${value}).`);
  A.gold -= legitCost; p.gold += legitCost; B.bastard = false;
  perform('legitimise', { actor, target: who });
  log(`At ${link(A)}'s plea, ${pn(p)} declared ${link(B)} legitimate.`, 'family', [actor, who, p.id]);
  return ok(`${B.name} is legitimate, and may inherit.`);
}
export const crownCost = 200;
/** a duke or count who answers to no one may ask the Pope to make his title a kingdom */
export function crownable(actor: number): Title | undefined {
  const A = C(actor); if (A.liege !== undefined || !christian(A)) return undefined;
  if (titlesOf(actor).some(t => t.tier === 4)) return undefined;
  if (realmCounties(actor).filter(k => k.within === undefined).length < 4) return undefined;
  return titlesOf(actor).filter(t => t.tier === 3).sort((a, b) => b.dejure.length - a.dejure.length)[0];
}
export function askCrown(actor: number): Res {
  const A = C(actor); const t = crownable(actor);
  if (!t) return no('Only an independent duke or count of at least four counties may ask for a crown.');
  const { p, value } = favour(A); if (!p) return no('There is no pope to ask.');
  const anti = p.id === G.papacy?.anti; const need = anti ? 10 : 40;   // an antipope needs friends, and sells crowns cheaper
  if (A.gold < crownCost) return no(`Requires ${crownCost} gold.`);
  if (value < need) return no(`${p.name} does not favour you enough (needs ${need}, is ${value}).`);
  A.gold -= crownCost; p.gold += crownCost;
  const old = t.name;
  t.tier = 4; t.name = `Kingdom of ${t.short}`; t.rank = undefined; t.heldOf = undefined;
  perform('papal_crown', { actor });
  remember(actor, { about: p.id, text: 'Crowned me king', value: 50, fade: 0 });
  for (const K of G.titles.filter(k => k.tier === 4 && k.id !== t.id && k.holder !== undefined && t.dejure.some(id => k.dejure.includes(id)))) remember(K.holder!, { about: actor, text: `Took a crown from lands of the ${K.short} crown`, value: -40, fade: 0 });
  const other = anti ? pope() : antipope(); if (other) remember(other.id, { about: actor, text: 'Took a crown from the schismatic', value: -30, fade: 0 });
  log(`${pn(p)} crowned ${link(A)} king. The ${old} is now the ${t.name}.`, 'politics', [actor, p.id]);
  return ok(`You are King of ${t.short}.`);
}
/** the Pope's assent to an annulment, or his refusal */
export function annulmentAssent(actor: number): string | undefined {
  const A = C(actor); const { p, value } = favour(A);
  if (!p) return undefined;
  const wife = A.spouse !== undefined ? C(A.spouse) : undefined;
  const her = wife ? Math.max(opinion(p.id, wife.id), ...[houseHead(wife.house)].filter(Boolean).map(h => opinion(p.id, h!.id))) : 0;
  if (value < 0 || her > value + 10) return `${p.name} will not dissolve the marriage${her > value + 10 ? `: ${wife!.name}'s family stands higher with him` : ''}.`;
  return undefined;
}

// ---- the season ----------------------------------------------------------------------------
export function papacyTick(o: { ask: (cands: Faction[]) => void; schism: (pope: Character, anti: Character) => void; curse: (id: number, why: string, by?: number) => void; isPlayer: (id: number) => boolean }) {
  const st = S();
  // deaths: a schism ends with one of its popes; an empty throne is filled
  if (st.anti !== undefined && !antipope()) {
    const dead = C(st.anti); st.anti = undefined;
    if (dead && st.pope !== undefined && pope()) log(`With ${pn(dead)} dead, the schism is over. All the Church obeys ${pn(st.pope)}.`, 'politics', [st.pope]);
  }
  if (!pope()) {
    if (antipope()) { st.pope = st.anti; st.anti = undefined; const p = pope()!; p.epithet = p.epithet?.replace('antipope ', ''); log(`The Pope is dead, and ${pn(p)}, once called the antipope, is accepted by all the Church.`, 'politics', [p.id]); }
    else if (st.vacant === undefined) { openElection(o.ask); return; }
    else if (G.turn > st.vacant) { closeElection(); const a = antipope(), p = pope(); if (a && p) o.schism(p, a); return; }
    else return;
  }
  const p = pope()!;
  const rulers = living().filter(x => isLanded(x) && christian(x) && !x.cleric);
  for (const r of rulers) {
    if (o.isPlayer(r.id)) continue;
    const top = r.liege === undefined;
    const f = favour(r);
    // the pious and the rich send gifts; an ambitious prince courts the Pope he needs
    const wantsCrown = top && (has(r, 'ambitious') || has(r, 'proud')) && !!crownable(r.id);
    if (top && r.gold > 200 && (has(r, 'pious') || (has(r, 'ambitious') && f.value < 30)) && chance(0.04)) giftToRome(r.id, 50);
    else if (wantsCrown && r.gold > crownCost + 60 && f.value < 40 && chance(0.25)) giftToRome(r.id, 60);
    // a bastard son and no other: buy him legitimacy
    if (r.gold >= legitCost && f.value >= 10 && chance(0.05)) {
      const sons = r.children.map(C).filter(x => x?.alive && x.sex === 'M');
      const bastard = sons.find(x => x.bastard);
      if (bastard && !sons.some(x => !x.bastard)) legitimise(r.id, bastard.id);
    }
    // a crown for a great prince who stands well at Rome
    if (wantsCrown && r.gold >= crownCost && f.value >= (f.p?.id === st.anti ? 10 : 40) && chance(0.15)) askCrown(r.id);
    // a curse on an enemy the Pope dislikes
    if (top && r.gold >= excommCost + 50 && f.value >= 40 && chance(0.04)) {
      const foe = G.wars.filter(w => w.attacker === r.id || w.defender === r.id).map(w => C(w.attacker === r.id ? w.defender : w.attacker))
        .find(x => x?.alive && christian(x) && x.excommunicated === undefined && opinion(f.p!.id, x.id) < f.value - 30);
      if (foe) askExcommunication(r.id, foe.id, o.curse);
    }
  }
  // the Pope's own wrath: a prince he hates and who has crossed him
  for (const P of [p, antipope()].filter((x): x is Character => !!x)) {
    for (const r of rulers) {
      if (r.excommunicated !== undefined || tierOf(r.id) < 3 || popeOf(r) !== P.id) continue;
      if (opinion(P.id, r.id) < -50 && chance(0.03)) o.curse(r.id, 'defying the Holy See', P.id);
    }
  }
  // Rome: a Pope cannot live in a city held by a lord who hates him
  const rome = ROME(); if (rome && C(rome.holder)?.alive && opinion(rome.holder, p.id) < -40 && opinion(p.id, rome.holder) < -20 && chance(0.03) && C(rome.holder).excommunicated === undefined && christian(C(rome.holder)))
    o.curse(rome.holder, 'holding the Holy City against its bishop', p.id);
}

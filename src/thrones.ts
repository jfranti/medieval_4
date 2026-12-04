// Weak thrones. A crown is only as strong as the one who wears it: an empty throne, a child, a
// captive, an exile, a ruler who holds little of the kingdom's own lands or who is wholly foreign
// to its people. A strong lord of the land's own culture may claim it: acclaimed if it stands
// empty, by war if someone sits on it.
import { Title, War } from './model';
import {
  G, C, landedLords, realmCounties, cultureOf, cultureDistance, isAbove, chance, log, link, klink, remember, has,
  age, opinion, titlesOf, tierOf, adjacentCounties, CULTURES, topLiege,
} from './core';
import * as A from './actions';
import { isMinorRuler } from './family';

/** the people of a throne: the culture most of its de jure lands share, the seat counting extra */
export function throneCulture(t: Title): string {
  const n = new Map<string, number>();
  for (const id of t.dejure) {
    const k = G.counties.find(x => x.id === id); if (!k || k.within !== undefined) continue;
    n.set(k.culture, (n.get(k.culture) ?? 0) + (id === t.seat ? 1.5 : 1));
  }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? G.counties.find(k => k.id === t.seat)?.culture ?? 'french';
}

/** why a throne is weak, or undefined if it is not */
export function throneWeakness(t: Title): string | undefined {
  const h = t.holder !== undefined ? C(t.holder) : undefined;
  if (!h?.alive) return 'the throne stands empty';
  if (h.prisonerOf !== undefined) return `${h.name} is a captive`;
  if (h.exiled) return `${h.name} is in exile`;
  if (isMinorRuler(h)) return `${h.name} is a child`;
  const land = t.dejure.filter(id => G.counties.find(k => k.id === id)?.within === undefined);
  const held = realmCounties(h.id).filter(k => land.includes(k.id)).length;
  if (land.length >= 3 && held * 3 < land.length) return `${h.name} holds ${held ? 'little' : 'none'} of its lands`;
  if (cultureDistance(cultureOf(h), throneCulture(t)) >= 3) return `${h.name} is a stranger to its people`;
  return undefined;
}

export interface Claimant { id: number; power: number; inside: number }
/** strong lords of the throne's own people, strongest first: those holding its lands lead */
export function throneClaimants(t: Title): Claimant[] {
  const cul = throneCulture(t);
  const h = t.holder !== undefined && C(t.holder)?.alive ? C(t.holder) : undefined;
  const theirs = h ? realmCounties(h.id).length : 0;
  return landedLords()
    .filter(c => c.id !== h?.id && cultureOf(c) === cul && c.prisonerOf === undefined && !c.exiled && age(c) >= 16 && !isMinorRuler(c)
      && !(h && isAbove(c.id, h.id))                            // his overlord has other remedies
      && !titlesOf(c.id).some(x => x.tier > t.tier))            // already wears a greater crown
    .map(c => {
      const realm = realmCounties(c.id);
      const inside = realm.filter(k => t.dejure.includes(k.id)).length;
      const near = inside > 0 || realm.some(k => adjacentCounties(k).some(a => t.dejure.includes(a.id)));
      return { id: c.id, power: realm.length, inside, near };
    })
    .filter(x => x.near && x.power >= 2 && x.power >= theirs * 1.5)
    .sort((a, b) => b.inside - a.inside || b.power - a.power)
    .map(({ id, power, inside }) => ({ id, power, inside }));
}

/** an empty throne: the land's own magnates acclaim the strongest of their people */
export function acclaim(t: Title, who: number) {
  const c = C(who); const old = c.liege;
  t.holder = who; t.repudiated = undefined;
  c.prestige += 150;
  // a crown at least as great as his lord's: he answers to no one now
  if (old !== undefined && C(old)?.alive && tierOf(old) <= t.tier) {
    c.liege = undefined;
    remember(old, { about: who, text: `Took the ${t.short} crown and left my allegiance`, value: -40, fade: 0 });
  }
  for (const v of landedLords()) if (v.id !== who && t.dejure.some(id => realmCounties(v.id).some(k => k.id === id)) && cultureOf(v) === cultureOf(c))
    remember(v.id, { about: who, text: `Acclaimed ${t.short}, one of our own`, value: 15, fade: 60 });
  log(`The ${CULTURES[cultureOf(c)]?.name ?? ''} magnates acclaimed ${link(c)} to the empty throne of ${t.short}.`, 'politics', [who]);
}

/** a throne war won: the crown, and the homage of its lords, pass to the claimant */
export function winThrone(w: War, t: Title) {
  const att = C(w.attacker), def = C(w.defender);
  t.holder = att.id; t.repudiated = undefined; att.prestige += 150; def.prestige -= 100;
  if (att.liege === def.id) att.liege = def.liege;
  // the fallen ruler's lords in the kingdom swear to the new one; he does homage for what he keeps
  for (const v of landedLords()) if (v.liege === def.id && v.id !== att.id && t.dejure.some(id => realmCounties(v.id).some(k => k.id === id))) v.liege = att.id;
  if (realmCounties(def.id).some(k => t.dejure.includes(k.id)) && !isAbove(def.id, att.id) && def.liege !== att.id) def.liege = att.id;
  remember(def.id, { about: att.id, text: `Took the crown of ${t.short} from me`, value: -70, fade: 0 });
  log(`${link(att)} won the crown of ${t.short} from ${link(def)}.`, 'war', [att.id, def.id]);
}
export function loseThrone(w: War, t: Title) {
  const att = C(w.attacker), def = C(w.defender);
  att.prestige -= 80; def.prestige += 60;
  remember(def.id, { about: att.id, text: `Reached for my crown of ${t.short}`, value: -40, fade: 0 });
  log(`${link(def)} kept the crown of ${t.short}. ${link(att)}'s claim came to nothing.`, 'war', [att.id, def.id]);
}

const offered = new Map<number, number>();   // title -> turn last put to the player
const emptySince = new Map<number, number>();
/** an empty crown that none of its own people can claim: after two years it passes to whoever rules its seat */
function lapse(t: Title) {
  if (t.holder !== undefined && C(t.holder)?.alive) return;
  const since = emptySince.get(t.id); if (since === undefined) { emptySince.set(t.id, G.turn); return; }
  if (G.turn - since < 8) return;
  const seat = G.counties.find(k => k.id === t.seat); if (!seat || !C(seat.holder)?.alive) return;
  const lord = topLiege(seat.holder);
  t.holder = lord; t.repudiated = undefined; emptySince.delete(t.id);
  log(`No lord of its own people is left to claim it: the empty crown of ${t.short} passes to ${link(lord)}, who rules ${klink(seat)}.`, 'politics', [lord]);
}
/** each season: empty thrones are filled, weak ones challenged */
export function throneTick(ask: (who: number, t: Title, why: string) => void, isPlayer: (id: number) => boolean) {
  for (const t of G.titles) {
    const why = throneWeakness(t); if (!why) { emptySince.delete(t.id); continue; }
    const top = throneClaimants(t)[0];
    if (!top) { lapse(t); continue; }
    const c = C(top.id);
    const empty = t.holder === undefined || !C(t.holder)?.alive;
    if (isPlayer(c.id)) {
      if ((offered.get(t.id) ?? -99) > G.turn - 8) continue;
      offered.set(t.id, G.turn); ask(c.id, t, why); continue;
    }
    if (empty) { if (chance(0.5)) acclaim(t, c.id); continue; }
    const h = C(t.holder!);
    if (G.wars.some(x => x.attacker === c.id || x.defender === c.id)) continue;
    if (G.truces.some(x => ((x.a === c.id && x.b === h.id) || (x.b === c.id && x.a === h.id)) && x.until > G.turn)) continue;
    const p = 0.06 + (has(c, 'ambitious') ? 0.08 : 0) + (opinion(c.id, h.id) < -20 ? 0.06 : 0) - (has(c, 'content') ? 0.04 : 0) + (top.inside ? 0.04 : 0);
    if (!chance(p)) continue;
    claimThrone(c.id, t, why);
  }
}

export function claimThrone(who: number, t: Title, why: string): War | undefined {
  const h = t.holder !== undefined && C(t.holder)?.alive ? C(t.holder) : undefined;
  if (!h) { acclaim(t, who); return; }
  log(`${link(who)} claims the throne of ${t.short}: ${why}, and the ${CULTURES[cultureOf(C(who))]?.name ?? ''} lords look to a stronger hand.`, 'politics', [who, h.id]);
  const seat = G.counties.find(k => k.id === t.seat && realmCounties(h.id).includes(k))
    ?? realmCounties(h.id).find(k => t.dejure.includes(k.id));
  const w = A.startWar(who, h.id, 'throne', seat, t.id);
  if (w && seat) w.log.push(`Fought for the crown of ${t.short}, about ${klink(seat)}`);
  return w;
}

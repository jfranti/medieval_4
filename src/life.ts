import { Character, Sex } from './model';
import {
  G, C, age, living, countiesOf, titlesOf, vassalsOf, courtOf, chance, pick, ri, log, link, remember, memStrength,
  has, houseHead, isLanded, klink, adjacentCounties, topLiege, noteDeath,
} from './core';
import { makeChar, randomTraits, pickName } from './setup';
import { year } from './model';
const yr = year;

/** heir by male-preference primogeniture among children, then siblings, then house */
export function heirsOf(c: Character): Character[] {
  const kids = c.children.map(C).filter(x => x?.alive && !x.bastard)
    .sort((a, b) => (a.sex === b.sex ? a.born - b.born : a.sex === 'M' ? -1 : 1));
  const L = living();
  const sib = L.filter(x => x.id !== c.id && !x.bastard && x.father !== undefined && x.father === c.father)
    .sort((a, b) => (a.sex === b.sex ? a.born - b.born : a.sex === 'M' ? -1 : 1));
  const grandkids = kids.length ? [] : c.children.map(C).flatMap(d => d ? d.children.map(C) : []).filter(x => x?.alive);
  const near = new Set([...kids, ...sib]);
  const house = L.filter(x => x.house === c.house && x.id !== c.id && !x.bastard && !near.has(x))
    .sort((a, b) => (a.sex === b.sex ? a.born - b.born : a.sex === 'M' ? -1 : 1));
  const nephews = c.father === undefined ? [] : L.filter(x => !x.bastard && [x.father, x.mother].some(p => p !== undefined && p !== c.id && C(p)?.father === c.father))
    .filter(x => !near.has(x)).sort((a, b) => (a.sex === b.sex ? a.born - b.born : a.sex === 'M' ? -1 : 1));
  const nep = new Set(nephews);
  const houseRest = house.filter(x => !nep.has(x));
  return [...kids, ...grandkids, ...sib, ...nephews, ...houseRest];
}

/** everyone at a lord's court, captives in other hands included: they all need a new lord when he dies */
const household = (id: number) => living().filter(x => x.liege === id && x.id !== id && !isLanded(x));
export function killChar(id: number, cause: string) {
  const c = C(id); if (!c?.alive) return;
  c.alive = false; c.died = year(G.turn); noteDeath();
  const lands = countiesOf(id); const titles = titlesOf(id);
  const spouse = c.spouse !== undefined ? C(c.spouse) : undefined;
  if (spouse) spouse.spouse = undefined;
  const heirs = heirsOf(c);
  const heir = heirs[0];
  const kindTxt = lands.length || titles.length ? 'politics' : 'death';
  log(`${link(c)} died, aged ${year(G.turn) - c.born} (${cause}).${heir && lands.length ? ` ${link(heir)} inherits.` : ''}`,
    lands.length ? kindTxt : 'death', [id, heir?.id ?? id]);
  // council seats
  for (const seats of Object.values(G.council)) for (const s of Object.keys(seats) as (keyof typeof seats)[]) if (seats[s] === id) delete seats[s];
  if (G.council[id]) { if (heir) G.council[heir.id] = G.council[id]; delete G.council[id]; }
  G.plots = G.plots.filter(p => p.owner !== id && p.target !== id);
  for (const p of G.plots) p.members = p.members.filter(m => m !== id);
  for (const x of living()) if (x.prisonerOf === id) x.prisonerOf = heir?.id;

  if (heir) {
    // partition: a younger son receives one county if the realm is large
    const sons = heirs.filter(h => c.children.includes(h.id) && h.sex === 'M');
    const keep = [...lands];
    if (sons.length >= 2 && lands.length >= 3) {
      const gift = keep.pop()!; gift.holder = sons[1].id; sons[1].liege = heir.id;
      log(`${link(sons[1])} receives ${klink(gift)} as his portion and swears to his brother ${link(heir)}.`, 'family', [sons[1].id, heir.id]);
      if (has(sons[1], 'ambitious')) remember(sons[1].id, { about: heir.id, text: 'Took the lion\'s share of our father\'s lands', value: -25, fade: 0 });
    }
    for (const k of keep) k.holder = heir.id;
    for (const t of titles) t.holder = heir.id;
    // the heir takes the dead man's place in the hierarchy, unless he already stands above it
    if ((keep.length || titles.length) && c.liege !== heir.id) {
      const heirWasRuler = heir.liege === undefined && countiesOf(heir.id).length > keep.length;
      if (heir.liege === id || !heirWasRuler) heir.liege = c.liege;
    }
    // a landless man's heir, who lived at his court, now serves the man he served
    if (heir.liege === id) { let l = c.liege; while (l !== undefined && (l === heir.id || !C(l)?.alive)) l = l === heir.id ? undefined : C(l)?.liege; heir.liege = l; }
    if (heir.liege === heir.id) heir.liege = undefined;
    for (const v of vassalsOf(id)) if (v.id !== heir.id) v.liege = heir.id;
    for (const ct of household(id)) if (ct.id !== heir.id) ct.liege = heir.id;
    for (const w of G.wars) {
      if (w.attacker === id) w.attacker = heir.id; if (w.defender === id) w.defender = heir.id;
      w.attackers = w.attackers.map(x => x === id ? heir.id : x); w.defenders = w.defenders.map(x => x === id ? heir.id : x);
    }
    heir.claims.push(...c.claims);
    // grudges and loyalties carry over to the heir, weakened
    for (const x of living()) {
      for (const m of x.memories.filter(m => m.about === id)) {
        const s = memStrength(m);
        if (Math.abs(s) >= 25) remember(x.id, { about: heir.id, text: s < 0 ? `Heir of ${c.name}, whom I hated` : `Heir of ${c.name}, my friend`, value: Math.round(s * 0.4), fade: 60 });
      }
    }
    for (const m of c.memories) if (memStrength(m) <= -40 && C(m.about)?.alive) {
      remember(heir.id, { about: m.about, text: `Wronged my ${c.sex === 'M' ? 'father' : 'mother'}`, value: Math.round(memStrength(m) * 0.5), fade: 80 });
    }
    if (lands.length && heir.house !== c.house) {
      log(`The lands of ${link(c)} pass to the house of ${G.houses[heir.house].name}.`, 'politics', [heir.id]);
      // the men of the old house, and ambitious nephews through a sister, do not forget
      const sisterSons = living().filter(x => x.sex === 'M' && x.mother !== undefined && C(x.mother)?.father !== undefined && C(x.mother).father === c.father && c.father !== undefined && has(x, 'ambitious') && x.id !== heir.id);
      const malesOfHouse = living().filter(x => x.house === c.house && x.sex === 'M' && x.id !== heir.id && age(x) >= 14).slice(0, 2);
      const claim = (keep[0] ?? lands[0]);
      for (const x of [...malesOfHouse, ...sisterSons]) if (claim && !x.claims.includes(claim.id)) {
        x.claims.push(claim.id);
        remember(x.id, { about: heir.id, text: `Holds ${claim.seat}, which should be mine`, value: -20, fade: 0 });
        log(`${link(x)} holds that ${klink(claim)} is rightfully his.`, 'politics', [x.id, heir.id]);
      }
    }
  } else {
    let l = c.liege;
    while (l !== undefined && !C(l)?.alive) l = C(l)?.liege;   // never escheat to the dead
    if (l === undefined && (lands.length || titles.length)) {
      // no heir and no overlord: the greatest magnate of the realm is raised up, or failing that a courtier
      const elect = vassalsOf(id).sort((a, b) => countiesOf(b.id).length - countiesOf(a.id).length || b.prestige - a.prestige)[0]
        ?? courtOf(id).filter(x => x.sex === 'M' && age(x) >= 16).sort((a, b) => b.prestige - a.prestige)[0];
      if (elect) {
        elect.liege = undefined;
        for (const k of lands) k.holder = elect.id;
        for (const t of titles) t.holder = elect.id;
        for (const v of vassalsOf(id)) if (v.id !== elect.id) v.liege = elect.id;
        for (const ct of household(id)) if (ct.id !== elect.id) ct.liege = elect.id;
        elect.prestige += 200;
        log(`${link(c)} died without heir. The magnates raised ${link(elect)} in his place.`, 'politics', [id, elect.id]);
        for (const v of vassalsOf(elect.id)) if (countiesOf(v.id).length >= countiesOf(elect.id).length - 1 && has(v, 'ambitious')) remember(v.id, { about: elect.id, text: 'Raised above his betters', value: -25, fade: 60 });
        G.wars = G.wars.filter(w => w.attacker !== id && w.defender !== id);
        if (c.house === G.playerHouse && id === G.player) { const h = houseHead(G.playerHouse); if (h) G.player = h.id; else G.over = `The house of ${G.houses[G.playerHouse].name} is extinct.`; }
        return;
      }
      // nobody at all: the nearest ruler takes the empty lands
      const n = lands.flatMap(k => adjacentCounties(k)).map(k => C(k.holder)).find(x => x?.alive && x.id !== id);
      if (n) l = topLiege(n.id);
    }
    for (const k of lands) k.holder = l ?? k.holder;
    for (const t of titles) t.holder = l;
    for (const v of vassalsOf(id)) v.liege = l;
    for (const ct of household(id)) ct.liege = l;
    if (lands.length) log(`${link(c)} died without heir. The lands escheat to ${l !== undefined ? link(l) : 'nobody'}.`, 'politics', [id]);
    G.wars = G.wars.filter(w => w.attacker !== id && w.defender !== id);
  }
  if (c.house === G.playerHouse && id === G.player) {
    const h = houseHead(G.playerHouse);
    if (h) { G.player = h.id; log(`You now play as ${link(h)}, head of the house of ${G.houses[h.house].name}.`, 'you', [h.id]); }
    else G.over = `The house of ${G.houses[G.playerHouse].name} is extinct.`;
  }
}

export function lifeTick() {
  const y = yr(G.turn);
  for (const c of living()) {
    const a = y - c.born;
    let p = a < 3 ? 0.012 : a < 16 ? 0.003 : a < 40 ? 0.003 : a < 50 ? 0.008 : a < 60 ? 0.016 : a < 70 ? 0.035 : 0.07;
    if (c.wounded) { p += 0.04; c.wounded--; if (c.wounded <= 0) c.wounded = undefined; }
    if (c.prisonerOf !== undefined) p += 0.006;
    if (chance(p)) { killChar(c.id, c.wounded ? 'of wounds' : a < 16 ? 'childhood fever' : a > 55 ? 'old age' : 'illness'); continue; }
    if ((c.levyLost ?? 0) > 0) c.levyLost = Math.max(0, (c.levyLost ?? 0) - 0.08);
    // births
    if (c.sex === 'F' && c.spouse !== undefined && a >= 16 && a <= 42 && c.prisonerOf === undefined) {
      const h = C(c.spouse);
      // great houses breed heirs; minor courtiers fade from the story
      const relevant = isLanded(h) || isLanded(c) || h.house === G.playerHouse || c.house === G.playerHouse || [h.father, c.father].some(f => f !== undefined && isLanded(C(f)));
      const kids = c.children.filter(k => C(k)?.alive).length;
      if (h?.alive && kids < 7 && chance((a < 35 ? 0.075 : 0.035) * (relevant ? 1 : 0.25))) birth(h, c);
    }
  }
  // ageing out of the memory list
  if (G.turn % 4 === 0) for (const c of living()) c.memories = c.memories.filter(m => (!m.fade || G.turn - m.t < m.fade) && C(m.about)?.alive);
  if (G.turn % 4 === 0) for (const c of Object.values(G.chars)) if (!c.alive) c.memories = [];
}

export function birth(father: Character, mother: Character) {
  const sex: Sex = chance(0.51) ? 'M' : 'F';
  const used = new Set([...father.children, ...mother.children].map(id => C(id)?.name));
  const cul = father.culture;
  let name = sex === 'M' ? (chance(0.4) && !used.has(father.name) ? father.name : pickName(cul, 'M')) : (chance(0.3) && !used.has(mother.name) ? mother.name : pickName(cul, 'F'));
  if (used.has(name)) name = pickName(cul, sex);
  const ch = makeChar({
    name, sex, house: father.house, born: year(G.turn), father: father.id, mother: mother.id,
    liege: isLanded(father) ? father.id : father.liege, native: isLanded(father) ? undefined : father.native ?? mother.native, traits: randomTraits(3, [...father.traits, ...mother.traits]),
    skills: { martial: ri(2, 12), diplomacy: ri(2, 12), stewardship: ri(2, 12), intrigue: ri(2, 12) }, gold: 0, prestige: 0,
  });
  father.children.push(ch.id); mother.children.push(ch.id);
  log(`${link(mother)} gave birth to ${sex === 'M' ? 'a son' : 'a daughter'}, ${link(ch)}.`, 'birth', [ch.id, father.id]);
}
void age;

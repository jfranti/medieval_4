/**
 * Court incidents: the small, trait-driven interactions between people who know each other.
 * These are the main source of emergent friendships and grudges. Each incident is an action
 * of a base type (SLIGHT, BOND, SCANDAL, EXACTION...) so the action-type tally sees them too.
 */
import { Character } from './model';
import {
  G, C, has, age, living, isLanded, countiesOf, vassalsOf, courtOf, opinion, chance, pick, ri, log, link, klink, remember,
  kin, adjacentCounties, demesneLimit, why, rnd,
} from './core';
import { killChar } from './life';
import { perform } from './actions';

/** people c actually meets */
function acquaintances(c: Character): Character[] {
  const out = new Set<Character>();
  if (c.liege !== undefined) {
    const L = C(c.liege); if (L?.alive) out.add(L);
    for (const p of [...vassalsOf(c.liege), ...courtOf(c.liege)]) out.add(p);
  }
  for (const v of [...vassalsOf(c.id), ...courtOf(c.id)]) out.add(v);
  for (const k of countiesOf(c.id)) for (const n of adjacentCounties(k)) out.add(C(n.holder));
  out.delete(c);
  return [...out].filter(x => x.alive && age(x) >= 16 && x.prisonerOf === undefined);
}

type Incident = { id: string; w: (a: Character, b: Character) => number; run: (a: Character, b: Character) => void };

const clash = (a: Character, b: Character) => a.traits.filter(t => b.traits.includes(OPP[t])).length;
const share = (a: Character, b: Character) => a.traits.filter(t => b.traits.includes(t)).length;
const OPP: Record<string, any> = {
  brave: 'craven', craven: 'brave', proud: 'humble', humble: 'proud', greedy: 'generous', generous: 'greedy',
  pious: 'cynical', cynical: 'pious', vengeful: 'forgiving', forgiving: 'vengeful', ambitious: 'content',
  content: 'ambitious', honest: 'deceitful', deceitful: 'honest', wrathful: 'calm', calm: 'wrathful',
};
const visible = (...ids: number[]) => ids.some(i => i === G.player || C(i)?.house === G.playerHouse || C(i)?.liege === G.player);

const INCIDENTS: Incident[] = [
  {
    id: 'quarrel',
    w: (a, b) => (has(a, 'proud') ? 2 : 0) + (has(a, 'wrathful') ? 2 : 0) + clash(a, b) * 1.5 + (opinion(a.id, b.id) < -10 ? 1 : 0),
    run: (a, b) => {
      perform('quarrel', { actor: a.id, target: b.id });
      remember(a.id, { about: b.id, text: 'Would not yield precedence', value: -10, fade: 30 });
      if (visible(a.id, b.id)) log(`${link(a)} and ${link(b)} quarrelled bitterly over precedence.`, 'court', [a.id, b.id]);
      // a proud man insulted in public may draw steel
      if (has(b, 'proud') && has(a, 'proud') && chance(0.25)) duel(a, b);
    },
  },
  {
    id: 'friendship',
    w: (a, b) => share(a, b) * 1.5 + (has(a, 'generous') ? 1 : 0) + (opinion(a.id, b.id) > 20 ? 1.5 : 0) - clash(a, b),
    run: (a, b) => {
      perform('friendship', { actor: a.id, target: b.id });
      remember(a.id, { about: b.id, text: 'A true friend', value: 15, fade: 40 });
      if (visible(a.id, b.id)) log(`${link(a)} and ${link(b)} have become close friends.`, 'court', [a.id, b.id]);
    },
  },
  {
    id: 'slander',
    w: (a, b) => (has(a, 'deceitful') ? 2.5 : 0) + (opinion(a.id, b.id) < -20 ? 2 : 0) + (a.skills.intrigue > 9 ? 1 : 0) - (has(a, 'honest') ? 3 : 0),
    run: (a, b) => {
      const ear = b.liege !== undefined ? C(b.liege) : undefined;
      if (!ear?.alive || ear.id === a.id) return;
      remember(ear.id, { about: b.id, text: `Rumours spread by ${a.name}`, value: -12, fade: 24 });
      if (chance(0.25 + b.skills.intrigue * 0.02)) {
        perform('slander', { actor: a.id, target: b.id });
        if (visible(a.id, b.id, ear.id)) log(`${link(b)} learned that ${link(a)} has been spreading lies about them.`, 'court', [a.id, b.id]);
      }
    },
  },
  {
    id: 'border',
    w: (a, b) => isLanded(a) && isLanded(b) && neighbours(a, b) ? (has(a, 'ambitious') ? 2 : 0) + (has(a, 'greedy') ? 2 : 0) + (has(b, 'ambitious') ? 1 : 0) : 0,
    run: (a, b) => {
      const k = countiesOf(a.id).flatMap(x => adjacentCounties(x)).find(x => x.holder === b.id);
      if (!k) return;
      perform('border_dispute', { actor: a.id, target: b.id, county: k });
      remember(a.id, { about: b.id, text: `Encroaches on my land near ${k.seat}`, value: -15, fade: 60 });
      if (!a.claims.includes(k.id) && has(a, 'ambitious') && chance(0.3)) a.claims.push(k.id);
      if (visible(a.id, b.id)) log(`A border dispute flares between ${link(a)} and ${link(b)} over ${klink(k)}.`, 'court', [a.id, b.id]);
    },
  },
  {
    id: 'affair',
    w: (a, b) => a.sex !== b.sex && (a.spouse !== undefined || b.spouse !== undefined) && a.spouse !== b.id && Math.abs(a.born - b.born) < 18
      ? (has(a, 'deceitful') ? 0.8 : 0.2) + (has(a, 'pious') ? -0.5 : 0) + (opinion(a.id, b.id) > 30 ? 0.6 : 0) : 0,
    run: (a, b) => {
      remember(a.id, { about: b.id, text: 'Secret lover', value: 35, fade: 0, secret: true });
      remember(b.id, { about: a.id, text: 'Secret lover', value: 35, fade: 0, secret: true });
      const wronged = [a.spouse, b.spouse].filter((x): x is number => x !== undefined && C(x)?.alive);
      for (const s of wronged) {
        if (!chance(0.35)) continue;
        const lover = C(s).spouse === a.id ? b : a;
        const spouseOfLover = C(s);
        perform('affair_exposed', { actor: lover.id, target: s });
        remember(s, { about: spouseOfLover.spouse!, text: 'Unfaithful to me', value: -40, fade: 0 });
        log(`Scandal! ${link(spouseOfLover)} discovered that their spouse is the lover of ${link(lover)}.`, 'court', [s, lover.id], why(s, lover.id, 2));
      }
    },
  },
  {
    id: 'counsel',
    w: (a, b) => b.liege === a.id || a.liege === b.id ? (a.skills.diplomacy > 10 ? 2 : 0.5) + (has(a, 'calm') ? 1 : 0) : 0,
    run: (a, b) => {
      perform('counsel', { actor: a.id, target: b.id });
      if (visible(a.id, b.id)) log(`${link(b)} heeded the wise counsel of ${link(a)}.`, 'court', [a.id, b.id]);
    },
  },
  {
    id: 'demand_aid',
    w: (a, b) => b.liege === a.id && isLanded(b) ? (has(a, 'greedy') ? 3 : 0) + (a.gold < 30 ? 2 : 0) : 0,
    run: (a, b) => {
      const amt = Math.min(Math.floor(b.gold * 0.4), ri(10, 35));
      if (amt < 5) return;
      b.gold -= amt; a.gold += amt;
      perform('demand_aid', { actor: a.id, target: b.id });
      if (visible(a.id, b.id)) log(`${link(a)} demanded ${amt} gold in aid from ${link(b)}.`, 'court', [a.id, b.id]);
    },
  },
];

function neighbours(a: Character, b: Character) {
  return countiesOf(a.id).some(k => adjacentCounties(k).some(x => x.holder === b.id));
}

function duel(a: Character, b: Character) {
  const sa = a.skills.martial + ri(0, 10) + (has(a, 'brave') ? 3 : 0), sb = b.skills.martial + ri(0, 10) + (has(b, 'brave') ? 3 : 0);
  const [w, l] = sa >= sb ? [a, b] : [b, a];
  w.prestige += 40; l.prestige -= 20;
  remember(l.id, { about: w.id, text: 'Bested me in a duel', value: -25, fade: 0, tag: 'insult' });
  log(`${link(a)} and ${link(b)} fought a duel. ${link(w)} won.`, 'court', [a.id, b.id]);
  if (chance(0.15)) killChar(l.id, `killed in a duel with ${w.name}`);
  else if (chance(0.3)) l.wounded = 3;
}

export function incidents() {
  const actors = living().filter(c => age(c) >= 16 && c.prisonerOf === undefined && (isLanded(c) || c.liege !== undefined));
  for (const a of actors) {
    if (!chance(0.12)) continue;
    const pool = acquaintances(a); if (!pool.length) continue;
    const b = pick(pool);
    const ws = INCIDENTS.map(i => Math.max(0, i.w(a, b)));
    const tot = ws.reduce((s, x) => s + x, 0); if (tot <= 0) continue;
    let r = rnd() * tot;
    for (let i = 0; i < INCIDENTS.length; i++) { r -= ws[i]; if (r <= 0) { INCIDENTS[i].run(a, b); break; } }
  }
  // land hoarding: an overextended liege breeds resentment among the ambitious
  for (const l of living().filter(c => countiesOf(c.id).length > demesneLimit(c))) {
    for (const v of [...vassalsOf(l.id), ...courtOf(l.id)]) {
      if (has(v, 'ambitious') && v.sex === 'M' && age(v) >= 18) remember(v.id, { about: l.id, text: 'Hoards land while I go without', value: -4, fade: 12 });
    }
  }
  void kin;
}

/**
 * BETROTHAL AND REGENCY
 * Children are promised long before they can marry: a betrothal binds two houses at once and
 * is honoured when both come of age, unless someone breaks it for a better match.
 * A child who inherits has a guardian. A vassal's wardship belongs to his lord (unless the lord
 * trusts the mother); an independent child's to the mother, an uncle, or the greatest magnate.
 * Guardians skim the revenues, marry the ward into their own house, and sometimes have them killed.
 */
import { Character } from './model';
import {
  G, C, has, age, living, isLanded, countiesOf, realmCounties, vassalsOf, opinion, chance, log, link, klink,
  remember, houseHead, closeKin, income, kin, groupOf, cultureOf,
} from './core';
import { perform, marryWillingness, marry, Res, ok, no } from './actions';
import { heirsOf } from './life';
import { marriageTreaty } from './treaties';

export const MAJORITY = 16;
export const isMinorRuler = (c: Character) => c.alive && isLanded(c) && age(c) < MAJORITY;

export function betroth(actor: number, a: number, b: number, force = false): Res {
  const A = C(a), B = C(b);
  if (!A?.alive || !B?.alive) return no('They must be alive.');
  if (A.spouse !== undefined || B.spouse !== undefined) return no('Already married.');
  if (A.betrothed !== undefined || B.betrothed !== undefined) return no('Already promised to another.');
  if (A.cleric || B.cleric) return no('A churchman cannot marry.');
  if (A.sex === B.sex) return no('Must be a boy and a girl.');
  if (A.house === B.house) return no('Same house.');
  if ((groupOf(cultureOf(A)) === 'arab') !== (groupOf(cultureOf(B)) === 'arab')) return no('They are of different faiths.');
  if (age(A) >= 15 && age(B) >= 15) return no('Both are of age: arrange a marriage instead.');
  const head = houseHead(B.house) ?? B;
  if (!force) {
    const w = marryWillingness(actor, a, b);
    if (w.score < 0) { remember(actor, { about: head.id, text: 'Refused my betrothal offer', value: -8, fade: 20 }); return no(`${head.name} refuses (${w.score}).`); }
  }
  A.betrothed = b; B.betrothed = a;
  marriageTreaty(A.sex === 'M' ? a : b, A.sex === 'M' ? b : a);
  perform('betrothal', { actor, target: head.id });
  log(`${link(A)} (${age(A)}) was betrothed to ${link(B)} (${age(B)}).`, 'family', [a, b, actor]);
  return ok(`${A.name} and ${B.name} are betrothed.`);
}

export function breakBetrothal(actor: number, a: number, why = 'a better match'): Res {
  const A = C(a); if (A.betrothed === undefined) return no('Not betrothed.');
  const B = C(A.betrothed); A.betrothed = undefined; if (B) B.betrothed = undefined;
  if (B?.alive) {
    perform('break_betrothal', { actor, target: houseHead(B.house)?.id ?? B.id });
    log(`${link(actor)} broke off the betrothal of ${link(A)} and ${link(B)} for ${why}.`, 'family', [actor, a, B.id]);
  }
  return ok('The betrothal is broken.');
}

/** betrothals become marriages when both are of age; a death ends them */
export function betrothalTick() {
  for (const c of living()) {
    if (c.betrothed === undefined || c.sex !== 'M') continue;
    const w = C(c.betrothed);
    if (!w?.alive) { c.betrothed = undefined; continue; }
    if (age(c) >= 15 && age(w) >= 15 && c.prisonerOf === undefined) {
      const r = marry(c.id, c.id, w.id, true);
      if (!r.ok) { c.betrothed = undefined; w.betrothed = undefined; }
    }
  }
  for (const c of living()) if (c.betrothed !== undefined && !C(c.betrothed)?.alive) c.betrothed = undefined;
}

// ---- guardianship ---------------------------------------------------------------------
const fit = (x?: Character) => !!x && x.alive && age(x) >= 18 && x.prisonerOf === undefined && !isMinorRuler(x);
export const guardianOf = (c: Character) => c.regency ? C(c.regency.guardian) : undefined;

function pickGuardian(w: Character): Character | undefined {
  const mother = w.mother !== undefined ? C(w.mother) : undefined;
  if (w.liege !== undefined && fit(C(w.liege))) {
    const L = C(w.liege);
    // the lord's right of wardship: he may leave the child with its mother, if he trusts her
    if (fit(mother) && mother!.spouse === undefined && opinion(L.id, mother!.id) > 15 && !has(L, 'greedy') && !has(L, 'ambitious')) return mother;
    return L;
  }
  if (fit(mother)) return mother;
  const father = w.father !== undefined ? C(w.father) : undefined;
  const uncles = father ? closeKin(father).filter(x => x.sex === 'M' && x.house === w.house && x.father === father.father) : [];
  const sibs = closeKin(w).filter(x => x.father === w.father && x.id !== w.id);
  const fam = [...uncles, ...sibs].filter(fit).sort((a, b) => a.born - b.born)[0];
  if (fam) return fam;
  return vassalsOf(w.id).filter(fit).sort((a, b) => realmCounties(b.id).length - realmCounties(a.id).length)[0];
}

const relation = (g: Character, w: Character) => {
  if (g.id === w.mother) return 'the mother';
  if (g.id === w.liege) return 'by right of wardship';
  const k = kin(g, w); if (k === 'sibling') return 'the elder sibling';
  if (g.house === w.house) return 'the uncle';
  return 'the greatest magnate';
};
const seatOf = (c: Character) => countiesOf(c.id).find(k => k.within === undefined) ?? countiesOf(c.id)[0];

export function regencyTick(decide?: (c: Character, g: Character, spouse: Character) => void) {
  for (const c of living()) {
    if (!isLanded(c)) { c.regency = undefined; continue; }
    // coming of age
    if (age(c) >= MAJORITY) {
      if (!c.regency) continue;
      const g = C(c.regency.guardian), took = Math.round(c.regency.took);
      c.regency = undefined;
      if (g?.alive && g.id !== c.id) {
        if (took > 40 && g.id !== c.mother) remember(c.id, { about: g.id, text: `Plundered my inheritance (${took} gold)`, value: -Math.min(45, 10 + took / 4), fade: 0 });
        else remember(c.id, { about: g.id, text: 'Guarded my inheritance', value: 15, fade: 80 });
        log(`${link(c)} came of age and took the rule of ${seatOf(c) ? klink(seatOf(c)!) : 'his lands'} from the guardian ${link(g)}${took > 40 ? `, who had taken ${took} gold from the treasury` : ''}.`, 'politics', [c.id, g.id]);
      }
      continue;
    }
    // a child holds land: a guardian must rule for them
    let g = guardianOf(c);
    if (!fit(g)) {
      const ng = pickGuardian(c);
      if (!ng) continue;
      c.regency = { guardian: ng.id, since: G.turn, took: c.regency?.took ?? 0 };
      perform('appoint_guardian', { actor: ng.id, target: c.id });
      log(`${link(ng)} became guardian of ${link(c)} (${age(c)}), ${relation(ng, c)}.`, 'politics', [ng.id, c.id]);
      g = ng;
    }
    const R = c.regency!;
    // revenues: a guardian takes a share, the greedy a great deal more
    const rate = g!.id === c.mother ? 0.05 : has(g!, 'greedy') ? 0.45 : has(g!, 'honest') || has(g!, 'generous') ? 0.08 : 0.2;
    const take = Math.max(0, income(c.id) * rate);
    if (take > 0 && c.gold > take) { c.gold -= take; g!.gold += take; R.took += take; }
    // the ward's hand: the guardian's own house first
    if (c.spouse === undefined && c.betrothed === undefined && age(c) >= 4 && chance(has(g!, 'ambitious') ? 0.12 : 0.06)) {
      const own = living().filter(x => x.house === (g!.id === c.mother ? C(c.mother!).house : g!.house) && x.house !== c.house && x.sex !== c.sex
        && x.spouse === undefined && x.betrothed === undefined && Math.abs(age(x) - age(c)) <= 10 && x.prisonerOf === undefined)
        .sort((a, b) => (g!.children.includes(b.id) ? 1 : 0) - (g!.children.includes(a.id) ? 1 : 0));
      const s = own[0];
      if (s) {
        if (decide && (c.id === G.player)) decide(c, g!, s);
        else {
          const r = age(c) >= 15 && age(s) >= 15 ? marry(g!.id, c.id, s.id, true) : betroth(g!.id, c.id, s.id, true);
          if (r.ok && g!.id !== c.mother) {
            log(`${link(g!)} promised the hand of ${g!.sex === 'M' ? 'his' : 'her'} ward ${link(c)} to ${g!.children.includes(s.id) ? `${g!.sex === 'M' ? 'his' : 'her'} own ${s.sex === 'M' ? 'son' : 'daughter'}` : `${link(s)} of ${g!.sex === 'M' ? 'his' : 'her'} own house`}.`, 'family', [g!.id, c.id, s.id]);
            remember(c.id, { about: g!.id, text: 'Sold my hand to their own house', value: -8, fade: 80 });
            if (c.mother !== undefined && c.mother !== g!.id) remember(c.mother, { about: g!.id, text: `Married my child to their own house`, value: -15, fade: 60 });
          }
        }
      }
    }
    // a guardian who would inherit is a danger to the child
    const heir = heirsOf(c)[0];
    if (heir?.id === g!.id && has(g!, 'ambitious') && (has(g!, 'deceitful') || has(g!, 'wrathful')) && !G.plots.some(p => p.owner === g!.id && p.kind === 'murder') && chance(0.04)) {
      G.plots.push({ id: G.nextId++, kind: 'murder', owner: g!.id, target: c.id, members: [], progress: 0, discovered: false, started: G.turn });
      remember(g!.id, { about: c.id, text: 'I am plotting their death', value: -5, fade: 0, secret: true, tag: 'plot' });
    }
    // an uncle or a magnate who thinks he should hold the child
    const rivals = [...closeKin(c).filter(x => x.house === c.house), ...vassalsOf(c.id)]
      .filter(x => fit(x) && x.id !== g!.id && has(x, 'ambitious') && opinion(x.id, g!.id) < 0 && realmCounties(x.id).length >= realmCounties(g!.id).length);
    const usurper = rivals[0];
    if (usurper && g!.id !== c.liege && chance(0.04)) {
      const old = g!; R.guardian = usurper.id;
      perform('seize_guardianship', { actor: usurper.id, target: old.id });
      log(`${link(usurper)} seized the guardianship of ${link(c)} from ${link(old)}.`, 'politics', [usurper.id, old.id, c.id]);
    }
  }
}

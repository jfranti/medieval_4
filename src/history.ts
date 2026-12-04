/**
 * THE HISTORY SET
 * Action types drawn from the 12th to 14th centuries (see docs/history-mapping.md):
 * exile, execution, deposition, annulment, escape, the Church, calamity, guarantees (hostages),
 * constraint (ordinances), and the upstart: favour shown to a low-born favourite costs double.
 * Each is a base type with stakeholder reactions, concrete actions, and an AI rule for when it happens.
 */
import { Character, County, War } from './model';
import {
  G, C, has, age, living, isLanded, countiesOf, realmCounties, realmMembers, vassalsOf, opinion, chance, pick, log, link, klink,
  remember, houseHead, houseMembers, tierOf, titlesOf, topLiege, isAbove, kingdomOf, countyLevy, adjacentCounties, closeKin, dist,
} from './core';
import { BASE_TYPES, ACTIONS, BaseType, perform, startWar, Res, ok, no, appoint, upstartHook } from './actions';
import { killChar, heirsOf } from './life';
import * as PP from './papacy';

Object.assign(BASE_TYPES, {
  EXILE: {
    id: 'EXILE', label: 'Exile', desc: 'Banishment from the realm: lands forfeit, a claimant abroad.',
    prestige: { actor: 10, target: -60 },
    reactions: [
      { group: 'target', value: -60, fade: 0, text: 'Drove me into exile' },
      { group: 'targetKin', value: -30, fade: 120, text: 'Exiled my kin' },
      { group: 'rivalsOfTarget', value: 15, fade: 40, text: 'Rid the realm of {target}' },
      { group: 'peers', value: -5, fade: 30, text: 'Banishes the great' },
    ],
  },
  EXECUTION: {
    id: 'EXECUTION', label: 'Execution', desc: 'Putting a noble to death: the blood feud of generations.',
    prestige: { actor: 15 },
    reactions: [
      { group: 'targetKin', value: -70, fade: 0, text: 'Put my kin to death', about: 'actor' },
      { group: 'peers', value: -15, fade: 80, text: 'Spills noble blood' },
      { group: 'pious', value: -8, fade: 40, text: 'Killed a captive' },
      { group: 'rivalsOfTarget', value: 10, fade: 30, text: 'Dealt with {target}' },
      { group: 'actorVassals', value: -6, fade: 40, text: 'No lord is safe from the block' },
    ],
  },
  DEPOSITION: {
    id: 'DEPOSITION', label: 'Deposition', desc: 'Unmaking a crowned ruler and setting up the heir.',
    prestige: { actor: 50, target: -300 },
    reactions: [
      { group: 'target', value: -100, fade: 0, text: 'Took my crown' },
      { group: 'peers', value: -10, fade: 60, text: 'Laid hands on the Lord\'s anointed' },
      { group: 'pious', value: -10, fade: 60, text: 'Unmade an anointed ruler' },
      { group: 'rivalsOfTarget', value: 20, fade: 60, text: 'Rid us of {target}' },
    ],
  },
  ANNULMENT: {
    id: 'ANNULMENT', label: 'Annulment', desc: 'Undoing a marriage: an heirless ruler sets aside a wife, and her lands go with her.',
    prestige: { actor: -20, target: -30 },
    reactions: [
      { group: 'target', value: -50, fade: 0, text: 'Set me aside' },
      { group: 'targetKin', value: -30, fade: 100, text: 'Set aside my kinswoman' },
      { group: 'pious', value: -6, fade: 30, text: 'Unmade a marriage' },
    ],
  },
  ESCAPE: {
    id: 'ESCAPE', label: 'Escape', desc: 'Breaking out of captivity.',
    prestige: { actor: 30, target: -20 },
    reactions: [
      { group: 'target', value: -20, fade: 40, text: 'Escaped my prison' },
      { group: 'actorKin', value: 10, fade: 30, text: 'Came home to us' },
    ],
  },
  CHURCH: {
    id: 'CHURCH', label: 'The Church', desc: 'Excommunication, interdict and penance: the Church\'s weapons and their remedy.',
    prestige: { actor: -100 },
    reactions: [
      { group: 'pious', value: -20, fade: 0, text: 'Cast out of the Church' },
      { group: 'actorVassals', value: -5, fade: 40, text: 'Brought the Church\'s anger on us' },
      { group: 'rivalsOfTarget', value: 0, fade: 1, text: '' },
    ],
  },
  CALAMITY: {
    id: 'CALAMITY', label: 'Calamity', desc: 'Famine and pestilence: what a lord does when his people starve.',
    prestige: { actor: 20 },
    reactions: [
      { group: 'actorVassals', value: 10, fade: 60, text: 'Fed the people in the famine' },
      { group: 'actorCourt', value: 6, fade: 40, text: 'Opened the granaries' },
      { group: 'pious', value: 6, fade: 40, text: 'Charity in hard times' },
    ],
  },
  GUARANTEE: {
    id: 'GUARANTEE', label: 'Guarantee', desc: 'Hostages and sureties that bind a peace.',
    prestige: { actor: -15, target: 15 },
    reactions: [
      { group: 'actorKin', value: -10, fade: 40, text: 'Gave our child as a hostage' },
    ],
  },
  CONSTRAINT: {
    id: 'CONSTRAINT', label: 'Constraint', desc: 'Ordinances and councils that bind a ruler to the advice of his magnates.',
    prestige: { actor: 40, target: -120 },
    reactions: [
      { group: 'target', value: -45, fade: 0, text: 'Bound me with ordinances' },
      { group: 'realm', value: 8, fade: 40, text: 'Made the king hear counsel' },
      { group: 'friendsOfTarget', value: -20, fade: 60, text: 'Shackled {target}' },
    ],
  },
} as Record<string, BaseType>);

Object.assign(ACTIONS, {
  exile: { id: 'exile', base: 'EXILE', label: 'Exile' },
  execute: { id: 'execute', base: 'EXECUTION', label: 'Execute a prisoner' },
  execute_hostage: { id: 'execute_hostage', base: 'EXECUTION', label: 'Put a hostage to death', scale: 1.3, extra: [{ group: 'witnesses', value: -20, fade: 80, text: 'Killed a child hostage' }] },
  depose: { id: 'depose', base: 'DEPOSITION', label: 'Depose a ruler' },
  annul: { id: 'annul', base: 'ANNULMENT', label: 'Seek an annulment' },
  escape: { id: 'escape', base: 'ESCAPE', label: 'Escape' },
  excommunication: { id: 'excommunication', base: 'CHURCH', label: 'Excommunication' },
  penance: { id: 'penance', base: 'CHURCH', label: 'Do penance', scale: -0.6, prestige: { actor: 40 }, override: { pious: { text: 'Did penance before the Church', fade: 60 }, actorVassals: { text: 'Made peace with the Church' } } },
  famine_relief: { id: 'famine_relief', base: 'CALAMITY', label: 'Relieve a famine' },
  hoard: { id: 'hoard', base: 'CALAMITY', label: 'Let them starve', scale: -1.2, prestige: { actor: -10 }, override: { actorVassals: { text: 'Let us starve in the famine' }, actorCourt: { text: 'Kept the granaries shut' }, pious: { text: 'No charity in the famine' } } },
  give_hostage: { id: 'give_hostage', base: 'GUARANTEE', label: 'Give a hostage' },
  ordinances: { id: 'ordinances', base: 'CONSTRAINT', label: 'Impose ordinances' },
  defy_ordinances: { id: 'defy_ordinances', base: 'BETRAYAL', label: 'Repudiate the ordinances', scale: 1.2, extra: [{ group: 'dispossessed', value: -35, fade: 0, text: 'Broke his oath to the ordinances' }] },
});

const P = () => G.player;
const seatOf = (id: number) => countiesOf(id).find(k => k.within === undefined) ?? countiesOf(id)[0];
const his = (c: Character) => c.sex === 'M' ? 'his' : 'her';

// ---- upstarts ---------------------------------------------------------------------------
/** a low-born favourite: favour and elevation shown to them is resented twice over */
export function isUpstart(id: number): boolean {
  const c = C(id); if (!c || c.historical) return false;
  const landedKin = houseMembers(c.house).filter(x => x.id !== id && isLanded(x)).length;
  return landedKin === 0 && c.prestige < 250 && tierOf(id) <= 2;
}
export function favourCount(actor: number, target: number) {
  return G.acts.filter(a => a.actor === actor && a.target === target && (a.base === 'FAVOUR' || a.base === 'ELEVATION') && G.turn - a.t < 24).length;
}
upstartHook.is = isUpstart; upstartHook.count = favourCount;

// ---- exile ------------------------------------------------------------------------------
function hostFor(exiler: number, who: Character): Character | undefined {
  const top = topLiege(exiler);
  return living().filter(c => c.liege === undefined && isLanded(c) && c.id !== top && c.id !== who.id && !isAbove(top, c.id))
    .map(c => ({ c, v: opinion(c.id, who.id) - opinion(c.id, exiler) / 2 + (closeKin(who).some(k => k.id === c.id) ? 30 : 0) }))
    .sort((a, b) => b.v - a.v)[0]?.c;
}
export function exile(actor: number, who: number): Res {
  const W = C(who);
  if (W.prisonerOf !== actor && W.liege !== actor) return no('Only your prisoners, vassals or courtiers.');
  const host = hostFor(actor, W); if (!host) return no('No court abroad would take them.');
  const lost = countiesOf(who);
  for (const k of lost) { k.holder = actor; W.claims.push(k.id); }
  for (const t of titlesOf(who)) { t.holder = actor; }
  W.prisonerOf = undefined; W.exiled = { by: actor, since: G.turn, from: lost[0]?.id };
  perform('exile', { actor, target: who, county: lost[0] });
  W.liege = host.id; W.raised = undefined;
  // the family follows into exile
  for (const f of [W.spouse, ...W.children].map(x => x !== undefined ? C(x) : undefined)) if (f?.alive && !isLanded(f) && f.liege !== undefined && (f.liege === actor || f.liege === who)) f.liege = host.id;
  log(`${link(actor)} drove ${link(W)} into exile${lost.length ? `, taking ${lost.map(klink).join(', ')}` : ''}. ${W.sex === 'M' ? 'He' : 'She'} has found refuge with ${link(host)}.`, 'politics', [actor, who, host.id]);
  return ok(`${W.name} is banished.`);
}

// ---- execution --------------------------------------------------------------------------
export function execute(actor: number, who: number): Res {
  const W = C(who);
  const hostage = W.hostageOf?.holder === actor;
  if (W.prisonerOf !== actor && !hostage) return no('Not your prisoner.');
  const lands = countiesOf(who);
  perform(hostage ? 'execute_hostage' : 'execute', { actor, target: who, county: lands[0] });
  // putting kin or a child to death brings the Church down on you
  if (hostage || closeKin(C(actor)).some(k => k.id === who) || age(W) < 16) excommunicate(actor, hostage ? 'putting a child hostage to death' : `executing ${W.name}`);
  log(`${link(actor)} had ${link(W)} put to death${hostage ? ', a hostage for a broken peace' : ''}.`, 'politics', [actor, who]);
  killChar(who, `executed by ${C(actor).name}`);
  return ok(`${W.name} is dead.`);
}

// ---- the Church -------------------------------------------------------------------------
/** cast out of the Church, by the given pope or by the one this sinner obeys */
export function excommunicate(id: number, why: string, by?: number) {
  const c = C(id); if (!c?.alive || c.excommunicated !== undefined || c.cleric) return;
  const p = by !== undefined ? C(by) : PP.favour(c).p;
  if (!p?.alive) return;                                        // no pope, no anathema
  c.excommunicated = G.turn; c.excommunicatedBy = p.id;
  perform('excommunication', { actor: id });
  remember(id, { about: p.id, text: 'Cast me out of the Church', value: -40, fade: 0 });
  log(`${PP.pn(p)} excommunicated ${link(c)} for ${why}.`, 'politics', [id, p.id]);
}
export function penance(id: number): Res {
  const c = C(id); if (c.excommunicated === undefined) return no('Not excommunicated.');
  const cost = 80 + tierOf(id) * 20;
  if (c.gold < cost) return no(`Penance costs ${cost} gold in gifts to the Church.`);
  const by = c.excommunicatedBy !== undefined && C(c.excommunicatedBy)?.alive ? C(c.excommunicatedBy) : undefined;
  if (by && opinion(by.id, id) < -60) return no(`${by.name} will not lift the sentence: he hates you too much. Win his favour, or outlive him.`);
  c.gold -= cost; c.excommunicated = undefined; c.excommunicatedBy = undefined;
  if (by) { by.gold += cost; remember(by.id, { about: id, text: 'Humbled himself before me', value: 15, fade: 40 }); }
  perform('penance', { actor: id });
  log(`${link(c)} walked barefoot to do penance, and was received back into the Church.`, 'politics', [id]);
  return ok('Absolved.');
}
export const penanceCost = (id: number) => 80 + tierOf(id) * 20;

// ---- annulment --------------------------------------------------------------------------
export function annul(actor: number): Res {
  const A = C(actor); const W = A.spouse !== undefined ? C(A.spouse) : undefined;
  if (!W) return no('Not married.');
  if (A.excommunicated !== undefined) return no('The Church will not hear an excommunicate.');
  const refused = PP.annulmentAssent(actor); if (refused) return no(refused);
  if (A.gold < PP.annulCost) return no(`The Curia's fees are ${PP.annulCost} gold.`);
  const pope = PP.favour(A).p; A.gold -= PP.annulCost; if (pope) pope.gold += PP.annulCost;
  A.spouse = undefined; W.spouse = undefined; A.wed = W.wed = undefined;
  const wife = A.sex === 'M' ? W : A, hus = A.sex === 'M' ? A : W;
  // she goes home, and her lands go with her (though her lord may still be the king)
  if (!isLanded(wife)) wife.liege = houseHead(wife.house)?.id !== wife.id ? houseHead(wife.house)?.id ?? wife.liege : wife.liege;
  else if (wife.liege === hus.id && tierOf(hus.id) < 4) wife.liege = hus.liege;
  perform('annul', { actor, target: W.id });
  const lands = countiesOf(wife.id);
  log(`${link(A)} had ${his(A)} marriage to ${link(W)} annulled${lands.length ? `. ${link(wife)} keeps ${lands.map(klink).join(', ')}` : ''}.`, 'family', [actor, W.id]);
  // a refusal is possible: a cynical petitioner without friends at Rome may be refused and censured
  return ok('The marriage is annulled.');
}
const sonsOf = (c: Character) => c.children.map(C).filter(x => x?.alive && x.sex === 'M' && !x.bastard);

// ---- hostages ---------------------------------------------------------------------------
export function takeHostage(winner: number, loser: number) {
  const L = C(loser);
  const kid = L.children.map(C).filter(x => x?.alive && !isLanded(x) && age(x) >= 5 && age(x) <= 16 && !x.hostageOf && x.prisonerOf === undefined)
    .sort((a, b) => (heirsOf(L)[0]?.id === a.id ? 1 : 0) - (heirsOf(L)[0]?.id === b.id ? 1 : 0))[0];
  if (!kid) return;
  kid.hostageOf = { holder: winner, from: loser, until: G.turn + 24 };
  kid.liege = winner;
  perform('give_hostage', { actor: loser, target: winner });
  log(`${link(L)} gave ${his(L)} ${kid.sex === 'M' ? 'son' : 'daughter'} ${link(kid)} to ${link(winner)} as a hostage for the peace.`, 'politics', [loser, winner, kid.id]);
}
export const hostageHeldBy = (parent: number, holder: number) => living().some(c => c.hostageOf?.from === parent && c.hostageOf.holder === holder);

// ---- ordinances -------------------------------------------------------------------------
export const constrained = (id: number) => G.titles.find(t => t.holder === id && t.constrained && t.constrained.until > G.turn);

// ---- deposition -------------------------------------------------------------------------
/** should a rising against this ruler aim at his crown rather than at independence? */
export function depositionHeir(owner: number, target: number): number | undefined {
  const T = C(target); if (tierOf(target) < 3) return;
  const vs = vassalsOf(target); if (vs.length < 2) return;
  const hated = vs.filter(v => opinion(v.id, target) < -20).length / vs.length;
  if (hated < 0.5) return;
  const heir = heirsOf(T).find(h => h.alive && h.prisonerOf === undefined && h.id !== target);
  if (!heir) return;
  // the conspiracy needs the heir's consent, or his mother's, or an heir who is a child to be ruled
  const consent = heir.id === owner || opinion(heir.id, target) < 0 || age(heir) < 16 || (T.spouse === owner);
  return consent ? heir.id : undefined;
}
export function depose(w: War) {
  const king = C(w.defender), heir = w.for !== undefined ? C(w.for) : undefined, by = C(w.attacker);
  const titles = titlesOf(king.id).filter(t => t.tier >= 3), lands = countiesOf(king.id);
  if (!heir?.alive || !titles.length) { log(`The rising against ${link(king)} ended: there was no crown left to take.`, 'war', [king.id, by.id]); return; }
  for (const t of titles) t.holder = heir.id;
  for (const k of lands) k.holder = heir.id;
  if (heir.liege !== undefined && (heir.liege === king.id || titles.some(t => t.tier === 4))) heir.liege = king.liege;
  for (const v of living()) if (v.liege === king.id && v.id !== heir.id) v.liege = heir.id;
  king.liege = heir.id; king.prisonerOf = by.id;
  perform('depose', { actor: by.id, target: king.id, title: titles[0] });
  log(`${link(king)} was deposed. ${link(heir)} now holds the ${titles.map(t => t.name).join(' and ')}, and ${link(by)} keeps the fallen ${king.sex === 'M' ? 'king' : 'queen'} prisoner.`, 'war', [king.id, heir.id, by.id]);
  remember(heir.id, { about: by.id, text: 'Made me ruler', value: 25, fade: 80 });
}

// ---- AI and the world -------------------------------------------------------------------
export function historyTick(decide: { famine?: (ruler: number, region: County[]) => void; annul?: () => void } = {}) {
  const y = G.turn % 4 === 0;
  // escape: a clever or strong prisoner gets out
  for (const p of living().filter(x => x.prisonerOf !== undefined)) {
    const cap = C(p.prisonerOf!); if (!cap?.alive) continue;
    const spy = G.council[cap.id]?.spymaster; const watch = spy ? C(spy)?.skills.intrigue ?? 0 : 0;
    const chanceOut = Math.max(0.005, 0.015 + (p.skills.intrigue + p.skills.martial / 2 - watch) * 0.002);
    if (p.id === P() || !chance(chanceOut)) continue;
    p.prisonerOf = undefined;
    perform('escape', { actor: p.id, target: cap.id });
    log(`${link(p)} escaped from ${link(cap)}'s prison${has(p, 'brave') ? ' over the walls' : ' in disguise'}.`, 'politics', [p.id, cap.id]);
  }
  // captors decide the fate of crushed rebels and traitors
  for (const p of living().filter(x => x.prisonerOf !== undefined)) {
    const cap = C(p.prisonerOf!); if (!cap?.alive || cap.id === P() || p.id === P()) continue;
    const op = opinion(cap.id, p.id), rebel = cap.memories.some(m => m.about === p.id && /Tore away|Rebelled|plotting|conspiracy|Took my crown/.test(m.text));
    if (!rebel) continue;
    if (op < -50 && (has(cap, 'wrathful') || has(cap, 'vengeful')) && !has(cap, 'forgiving') && chance(0.12)) execute(cap.id, p.id);
    else if (op < -30 && (has(cap, 'proud') || has(cap, 'ambitious')) && chance(0.1)) exile(cap.id, p.id);
  }
  // exiles: a host may fight to restore them; the exiler's death may bring them home
  for (const e of living().filter(x => x.exiled)) {
    const ex = e.exiled!, by = C(ex.by);
    if (!by?.alive || G.turn - ex.since > 60) { e.exiled = undefined; continue; }
    const host = e.liege !== undefined ? C(e.liege) : undefined;
    const k = ex.from !== undefined ? G.counties.find(x => x.id === ex.from) : undefined;
    if (!host || !k || host.id === P() || G.wars.some(w => w.for === e.id)) continue;
    if (opinion(host.id, e.id) > 15 && opinion(host.id, by.id) < 0 && chance(0.05) && !isAbove(host.id, k.holder)) {
      const w = startWar(host.id, k.holder, 'claim', k);
      if (w) { (w as War).for = e.id; log(`${link(host)} takes up the cause of the exile ${link(e)}, to restore ${his(e)} lands at ${klink(k)}.`, 'war', [host.id, e.id]); }
    }
  }
  // hostages come home when the peace has held
  for (const h of living().filter(x => x.hostageOf)) {
    const H = h.hostageOf!; const parent = C(H.from);
    if (G.turn < H.until && parent?.alive && C(H.holder)?.alive) continue;
    h.hostageOf = undefined;
    if (parent?.alive) h.liege = isLanded(parent) ? parent.id : parent.liege;
    if (C(H.holder)?.alive) { remember(h.id, { about: H.holder, text: 'Raised me at their court', value: opinion(H.holder, h.id) > 0 ? 20 : 5, fade: 120 }); log(`${link(h)} came home from ${his(h)} years as a hostage at ${link(H.holder)}'s court.`, 'family', [h.id, H.holder]); }
  }
  // the excommunicate: the pious reconcile, the rest when the realm grows restless
  for (const c of living().filter(x => x.excommunicated !== undefined)) {
    if (c.id === P()) continue;
    const restless = vassalsOf(c.id).filter(v => has(v, 'pious') && opinion(v.id, c.id) < -10).length;
    if ((has(c, 'pious') || restless >= 2 || G.turn - c.excommunicated! > 20) && c.gold >= penanceCost(c.id) && chance(0.2)) penance(c.id);
  }
  if (!y) return;
  // annulment: an heirless ruler with a wife past bearing, and no scruple
  for (const c of living()) {
    if (c.id === P() || c.sex !== 'M' || !isLanded(c) || c.spouse === undefined || c.excommunicated !== undefined || age(c) > 55) continue;
    if (sonsOf(c).length) continue;
    const w = C(c.spouse); const yrs = c.wed !== undefined ? (G.turn - c.wed) / 4 : 15;
    if (yrs < 8 || (age(w) < 34 && w.children.some(k => C(k)?.alive))) continue;
    let p = 0.04; if (has(c, 'ambitious')) p *= 2; if (has(c, 'cynical')) p *= 1.5; if (has(c, 'pious') || has(c, 'honest')) p *= 0.4;
    if (isLanded(w) && countiesOf(w.id).length > 0) p *= 0.3; // her lands would go with her
    if (c.gold >= PP.annulCost + 30 && chance(p)) annul(c.id);
  }
  // excommunication for adultery: a married ruler who keeps a mistress in the open
  for (const c of living()) {
    if (!isLanded(c) || c.excommunicated !== undefined || tierOf(c.id) < 2) continue;
    // an affair is open once a wronged spouse has found it out
    const lover = c.memories.find(m => m.text === 'Secret lover' && m.about !== c.spouse && C(m.about)?.alive)?.about;
    const open = lover !== undefined && [c, C(lover)].some(x => x.spouse !== undefined && C(x.spouse)?.memories.some(m => m.text === 'Unfaithful to me' && m.about === x.id));
    const f = PP.favour(c); if (!f.p || f.value > 40) continue;   // the Pope overlooks the sins of his friends
    if (open && chance(0.04)) excommunicate(c.id, `living openly with ${C(lover!).name}`);
  }
  // ordinances: the magnates bind a ruler they hate, if together they outweigh him
  for (const t of G.titles.filter(x => x.tier >= 3 && x.holder !== undefined && !x.constrained)) {
    const k = C(t.holder!); if (!k?.alive || age(k) < 16) continue;
    const foes = vassalsOf(k.id).filter(v => opinion(v.id, k.id) < -30 && v.prisonerOf === undefined && !G.wars.some(w => [...w.attackers, ...w.defenders].includes(v.id)));
    const own = countiesOf(k.id).reduce((s, x) => s + countyLevy(x), 0);
    const theirs = foes.reduce((s, v) => s + realmCounties(v.id).reduce((a, x) => a + countyLevy(x), 0), 0);
    if (foes.length < 3 || theirs < own * 1.2 || !chance(0.15)) continue;
    const lead = foes.sort((a, b) => realmCounties(b.id).length - realmCounties(a.id).length)[0];
    t.constrained = { until: G.turn + 24, by: foes.map(f => f.id) };
    perform('ordinances', { actor: lead.id, target: k.id, title: t });
    for (const f of foes) remember(f.id, { about: k.id, text: 'Bound by the ordinances', value: 25, fade: 40 });
    // the ordainers take the council
    for (const [seat, f] of [['chancellor', lead], ['marshal', foes[1]]] as const) if (f) appoint(k.id, seat, f.id);
    log(`The magnates of the ${t.name}, led by ${link(lead)}, forced ${link(k)} to accept their ordinances: no war, no grants and no revocations without their counsel.`, 'politics', [k.id, ...foes.map(f => f.id)]);
  }
  // a proud ruler may tear up the ordinances, and then the magnates rise
  for (const t of G.titles.filter(x => x.constrained)) {
    const k = t.holder !== undefined ? C(t.holder) : undefined;
    if (!k?.alive || t.constrained!.until <= G.turn) { if (k) log(`The ordinances binding ${link(k)} have lapsed.`, 'politics', [k.id]); t.constrained = undefined; continue; }
    if (k.id !== P() && (has(k, 'proud') || has(k, 'wrathful')) && chance(0.08)) {
      const by = t.constrained!.by.filter(id => C(id)?.alive); t.constrained = undefined;
      perform('defy_ordinances', { actor: k.id, dispossessed: by });
      log(`${link(k)} repudiated the ordinances and called the magnates traitors.`, 'politics', [k.id, ...by]);
      const lead = by.find(id => C(id).liege === k.id);
      if (lead !== undefined && !G.plots.some(p => p.owner === lead)) G.plots.push({ id: G.nextId++, kind: 'rebellion', owner: lead, target: k.id, members: by.filter(x => x !== lead && C(x).liege === k.id), progress: 70, discovered: false, started: G.turn });
    }
  }
  // famine: a bad harvest in one region; plague, rarely, through a whole kingdom
  if (chance(0.25)) {
    const centre = pick(G.counties.filter(k => k.within === undefined));
    const region = G.counties.filter(k => dist(k, centre) < 1.6);
    for (const k of region) { k.devastation = Math.min(1, k.devastation + 0.25); k.famine = G.turn + 4; }
    log(`Famine in ${centre.name} and the lands around it: the harvest failed.`, 'court', []);
    const rulers = [...new Set(region.map(k => topLiege(k.holder)))];
    for (const r of rulers) {
      if (r === P()) { decide.famine?.(r, region); continue; }
      const R = C(r); const cost = 10 * region.filter(k => realmCounties(r).includes(k)).length;
      if (R.gold > cost * 2 && (has(R, 'generous') || has(R, 'pious') || chance(0.3))) { R.gold -= cost; perform('famine_relief', { actor: r }); log(`${link(r)} opened the granaries.`, 'court', [r]); }
      else if (has(R, 'greedy')) perform('hoard', { actor: r });
    }
    for (const c of living()) {
      const at = c.liege !== undefined && !isLanded(c) ? seatOf(c.liege) : seatOf(c.id);
      if (at && region.includes(at) && (age(c) < 6 || age(c) > 60) && chance(0.08)) killChar(c.id, 'hunger');
    }
  }
  if (chance(0.03)) {
    const K = pick(G.titles.filter(t => t.tier === 4 && t.dejure.length > 2)); if (!K) return;
    log(`Pestilence swept the ${K.name}.`, 'court', []);
    const lands = new Set(K.dejure);
    for (const c of living()) { const at = seatOf(isLanded(c) ? c.id : c.liege ?? c.id); if (at && lands.has(at.id) && chance(0.06)) killChar(c.id, 'the pestilence'); }
  }
  void kingdomOf; void adjacentCounties; void realmMembers;
}

import { Character, CouncilSeat, Plot, Decision, HoldingKind, AmbitionKind, year } from './model';
import {
  G, C, has, age, living, isLanded, countiesOf, vassalsOf, courtOf, opinion, chance, pick, ri, rnd, log, link, klink,
  income, demesneLimit, kin, realmCounties, tierOf, titlesOf, remember, newId, why, houseHead, adjacentCounties,
  shuffle, countyLevy, isAbove, seesThrough, councilSkill, topLiege, fmt, homageOwed, clamp, cultureDistance, cultureOf, affinity, marriageBloc, bordering, treatyStrength,
} from './core';
import * as A from './actions';
import * as F from './family';
import * as H from './history';
import * as T from './treaties';
import * as TH from './thrones';
import * as PP from './papacy';
import { warTick } from './war';
import { lifeTick, killChar, heirsOf } from './life';
import { incidents } from './incidents';

const SEATS: CouncilSeat[] = ['marshal', 'steward', 'spymaster', 'chancellor'];
const SKILL: Record<CouncilSeat, keyof Character['skills']> = { marshal: 'martial', steward: 'stewardship', spymaster: 'intrigue', chancellor: 'diplomacy' };

const isPlayer = (id: number) => id === G.player;
const levyOf = (id: number) => realmCounties(id).reduce((s, k) => s + countyLevy(k), 0);
/** a lord's strength including a liege who would come to their aid */
const defenceOf = (id: number) => {
  const l = C(id).liege;
  // kin by marriage who like them may come too: a would-be attacker counts on some of them
  const bloc = marriageBloc(id).filter(b => b.c.id !== l && opinion(b.c.id, id) > 20).reduce((s, b) => s + levyOf(b.c.id) * 0.5 * (0.25 + 0.75 * b.pact), 0);
  return levyOf(id) + bloc + (l !== undefined && opinion(l, id) > 10 ? countiesOf(l).reduce((s, k) => s + countyLevy(k), 0) : 0);
};

/**
 * Every decision to go to war passes through here. A lord fights only when all three hold:
 *  a legitimate cause (claim, historical claim, homage, grievance against a liege),
 *  a belief that he can win (his own reading of the odds, coloured by temperament and skill),
 *  and a temper for it (wrathful, ambitious, brave, proud, greedy, or hatred of the enemy).
 */
export function warResolve(actor: number, target: number, cause: string | undefined, opts: { allies?: number[]; stakes?: number; boldness?: number } = {}): { go: boolean; why: string[] } {
  const c = C(actor);
  if (!cause) return { go: false, why: ['No just cause'] };
  if (age(c) < F.MAJORITY) return { go: false, why: ['A child rules: the guardian will not risk a war in his name'] };
  if (H.constrained(actor)) return { go: false, why: ['Bound by the ordinances: the magnates will not consent'] };
  if (H.hostageHeldBy(actor, target)) return { go: false, why: ['His child is their hostage'] };
  if (G.truces.some(t => ((t.a === actor && t.b === target) || (t.a === target && t.b === actor)) && t.until > G.turn)) return { go: false, why: ['A truce holds'] };
  // belief: how the odds look to him
  const mine = levyOf(actor) + (opts.allies ?? []).filter(a => C(a)?.alive).reduce((s, a) => s + levyOf(a), 0);
  // the defender's strength, less his own vassals who are on the other side or would not answer his summons
  const against = new Set([actor, ...(opts.allies ?? [])]);
  const deserters = vassalsOf(target).filter(v => against.has(v.id) || isAbove(v.id, actor) || opinion(v.id, target) < -15);
  const lost = deserters.reduce((s, v) => s + levyOf(v.id), 0);
  const ratio = mine / Math.max(1, defenceOf(target) - lost);
  let bias = 1;
  if (has(c, 'proud')) bias *= 1.25; if (has(c, 'brave')) bias *= 1.15; if (has(c, 'wrathful')) bias *= 1.1; if (has(c, 'craven')) bias *= 0.7;
  const misread = clamp(1.1 - c.skills.martial * 0.05, 0.15, 1);       // the unskilled misjudge more widely
  const believed = ratio * bias * (1 + (rnd() - 0.5) * misread);
  // temper: does he want this fight?
  const T: [string, number][] = [['wrathful', 2], ['ambitious', 2], ['brave', 1], ['proud', 1], ['greedy', 1], ['content', -2], ['craven', -2], ['calm', -1], ['humble', -1], ['forgiving', -1], ['pious', -0.5]];
  const moved = T.filter(([t]) => has(c, t as any));
  let temper = moved.reduce((s, [, v]) => s + v, 0) + (opts.stakes ?? 0);
  const op = opinion(actor, target);
  if (op < -30) temper += 1; if (op < -60) temper += 1; if (op > 20) temper -= 2;
  const aff = affinity(c, C(target));
  if (aff) temper -= aff.value >= 15 ? 2 : 1;
  const peace = treatyStrength(c.house, C(target).house, 'peace');
  if (peace > 0.1) temper -= Math.round(peace * 3);
  const needed = temper >= 3 ? 0.9 : temper >= 1 ? 1.1 : 1.4;
  const why = [
    `Cause: ${cause}`,
    `Reads the odds at ${believed.toFixed(1)} to 1 (in truth ${ratio.toFixed(1)})`,
    `Temper: ${moved.length ? moved.map(([t, v]) => `${t} ${v > 0 ? '+' : ''}${v}`).join(', ') : 'unremarkable'}${op < -30 ? ', hates them' : op > 20 ? ', likes them' : ''}${aff ? `, but they are kin by marriage (${aff.text.toLowerCase()})` : ''}${peace > 0.1 ? `, and a sworn peace holds (${Math.round(peace * 100)}%)` : ''}`,
  ];
  if (temper <= -1 || believed < needed) return { go: false, why };
  return { go: chance(clamp(0.04 + temper * 0.04 + (opts.boldness ?? 0), 0.02, 0.35)), why };
}
/** attach the reasoning to the chronicle entry that the war just wrote */
const explain = (why: string[]) => { const e = G.log[G.log.length - 1]; if (e && e.kind === 'war') e.why = why; };

/** homage for fiefs: kings resent kneeling; overlords must enforce a repudiation, or let it go */
function homageTick() {
  for (const t of G.titles.filter(x => x.heldOf !== undefined && x.holder !== undefined)) {
    const h = t.holder!, o = homageOwed(h).find(x => x.title.id === t.id); if (!o) continue;
    const lord = o.lord, atWarTogether = G.wars.some(w => [w.attacker, w.defender].includes(h) && [w.attacker, w.defender].includes(lord));
    if (atWarTogether) continue;
    if (t.repudiated === undefined) {
      // the holder: a king who resents kneeling, and thinks he could hold his fief by force
      const foreignCrown = cultureDistance(cultureOf(C(h)), cultureOf(C(lord))) >= 2 && (has(C(h), 'proud') || has(C(h), 'ambitious'));
      if (!isPlayer(h) && (tierOf(h) >= 4 || foreignCrown) && opinion(h, lord) < -20 && chance(0.25)) {
        const r = warResolve(h, lord, tierOf(h) >= 4 ? `A king should hold ${t.short} of no one` : `${t.short} owes nothing to a foreign crown`);
        if (r.go) { A.repudiateHomage(h, t.id); const e = G.log[G.log.length - 1]; if (e) e.why = r.why; continue; }
      }
      // the lord: confiscate the fief of a vassal who defied his summons
      if (!isPlayer(lord) && C(lord).memories.some(m => m.about === h && m.text.startsWith('Defied my summons')) && opinion(lord, h) < -35) {
        const r = warResolve(lord, h, `${C(h).name} defied his summons for ${t.short}`);
        if (r.go) { A.enforceHomage(lord, t.id); explain(r.why); }
      }
      continue;
    }
    // repudiated: enforce it, or accept it
    if (isPlayer(lord)) {
      pushDecision({ kind: 'homage', a: t.id, b: h, text: `${link(h)} has cast off his homage for ${t.short}. Enforce it by war, or accept that ${t.short} is no longer held of your crown? (It would remain a historical claim.)`,
        options: [{ label: 'Enforce it by war', act: 'homage_enforce' }, { label: 'Let it go', act: 'homage_accept' }] });
      continue;
    }
    const r = warResolve(lord, h, `${C(h).name} cast off his homage for ${t.short}`, { stakes: 1, boldness: 0.2 });
    if (r.go) { A.enforceHomage(lord, t.id); explain(r.why); }
    else if (G.turn - t.repudiated >= (has(C(lord), 'proud') ? 8 : 3)) A.concedeSovereignty(lord, t.id);
  }
}

// ------------------------------------------------------------------ season tick
/** a county's families stay with the land: when it changes hands they come under its new lord's roof */
function nativesFollowTheLand() {
  const moved = new Map<number, { k: number; n: number }>();
  for (const c of living()) {
    if (c.native === undefined || isLanded(c) || c.prisonerOf !== undefined) continue;
    const k = G.counties.find(x => x.id === c.native); if (!k || c.liege === k.holder) continue;
    if (c.liege !== undefined && countiesOf(c.liege).some(x => x.id === k.id)) continue;
    // married into another household elsewhere: no longer of this land
    const sp = c.spouse !== undefined ? C(c.spouse) : undefined;
    if (sp?.alive && sp.native !== c.native) { c.native = sp.native; continue; }
    const old = c.liege; c.liege = k.holder;
    if (old !== undefined && C(old)?.alive && cultureDistance(cultureOf(c), cultureOf(C(k.holder))) >= 2) remember(c.id, { about: k.holder, text: `Took ${k.name} from our lord`, value: -15, fade: 40 });
    const m = moved.get(c.house) ?? { k: k.id, n: 0 }; m.n++; moved.set(c.house, m);
  }
  for (const [h, m] of moved) { const k = G.counties.find(x => x.id === m.k)!; log(`The ${G.houses[h].name} family of ${k.name} now serve ${link(k.holder)} at ${klink(k)}.`, 'politics', [k.holder]); }
}
export function endSeason() {
  if (G.over || G.pendingBattle) return;
  repairHierarchy();
  nativesFollowTheLand();
  // economy
  for (const c of living()) if (isLanded(c)) {
    c.gold = Math.round((c.gold + income(c.id) - A.upkeep(c.id) - A.castleUpkeep(c.id)) * 10) / 10;
    if (c.gold < -20 && c.raised !== undefined && !A.atWar(c.id)) { c.raised = undefined; if (isPlayer(c.id)) log('Unpaid, your levies drifted home.', 'you', [c.id]); }
  }
  for (const k of G.counties) { A.finishBuild(k); k.devastation = Math.max(0, k.devastation - 0.05); }
  lifeTick();
  if (G.over) return;
  F.betrothalTick();
  T.treatyTick();
  H.historyTick({ famine: (r, region) => pushDecision({
    kind: 'info', a: r, text: `Famine in ${region[0].name} and the lands about it. Your people are starving.`,
    options: [{ label: `Open the granaries (${10 * region.filter(k => realmCounties(r).includes(k)).length} gold)`, act: 'famine_relief' }, { label: 'Keep the granaries shut', act: 'hoard' }],
  }) });
  TH.throneTick((who, t, why) => pushDecision({
    kind: 'info', a: who, c: t.id,
    text: `The throne of ${t.short} is weak: ${why}. You are the strongest lord of its people, and could claim it${t.holder !== undefined && C(t.holder)?.alive ? ` from ${link(t.holder)} by war` : ''}.`,
    options: [{ label: t.holder !== undefined && C(t.holder)?.alive ? 'Claim the throne by war' : 'Take the empty throne', act: 'claim_throne' }, { label: 'Let it be', act: 'claim_throne_no' }],
  }), isPlayer);
  PP.papacyTick({
    ask: cands => pushDecision({
      kind: 'info', a: G.player,
      text: `The Pope is dead. ${cands.map(f => `${link(f.cand)} is the man of ${f.why}`).join('; ')}. Gold spent in Rome now buys a friend on the throne of Peter.`,
      options: [...cands.map(f => ({ label: `Back ${f.cand.name} (100 gold)`, act: 'pope_back', arg: f.cand.id })), { label: 'Stay out of it', act: 'pope_back_no' }],
    }),
    schism: (p, a) => { if (!PP.christian(C(G.player)) || !isLanded(C(G.player)) || C(G.player).liege !== undefined) return; pushDecision({
      kind: 'info', a: G.player, b: p.id, c: a.id,
      text: `Two popes: ${link(p)} at the Lateran and ${link(a)}, the rival elected by his enemies. Every prince must choose whom to obey; your vassals will follow you.`,
      options: [{ label: `Obey ${p.epithet ?? p.name}`, act: 'obey_pope', arg: p.id }, { label: `Obey ${a.epithet ?? a.name}`, act: 'obey_pope', arg: a.id }],
    }); },
    curse: (id, why, by) => H.excommunicate(id, why, by),
    isPlayer,
  });
  F.regencyTick((c, g, s) => pushDecision({
    kind: 'marriage', a: g.id, b: c.id, c: s.id,
    text: `Your guardian ${link(g)} means to promise your hand to ${link(s)} (${age(s)}), of ${g.sex === 'M' ? 'his' : 'her'} own house.`,
    options: [{ label: 'Submit to it', act: 'betroth_yes' }, { label: 'Refuse', act: 'marry_no' }],
  }));
  ambitions();
  incidents();
  plotTick();
  for (const c of shuffle([...living()])) if (!isPlayer(c.id) && A.canAct(c) && (isLanded(c) || c.house !== undefined)) think(c);
  prisoners();
  homageTick();
  warTick();
  G.truces = G.truces.filter(t => t.until > G.turn);
  G.turn++;
  // the dynasty: if the head is landless but a landed relative exists, that relative leads
  const head = houseHead(G.playerHouse);
  if (head && head.id !== G.player && !isLanded(C(G.player)) && isLanded(head)) {
    G.player = head.id; log(`${link(head)} now leads the house of ${G.houses[head.house].name}.`, 'you', [head.id]);
  }
}

// ------------------------------------------------------------------ ambitions
function ambitions() {
  for (const c of living()) {
    if (age(c) < 16) { c.ambition = undefined; continue; }
    if (c.ambition && G.turn - c.ambition.since < 8 && chance(0.85)) continue;
    let kind: AmbitionKind = 'favour'; let target: number | undefined;
    const hated = c.memories.filter(m => C(m.about)?.alive).map(m => m.about)
      .map(id => ({ id, o: opinion(c.id, id) })).sort((a, b) => a.o - b.o)[0];
    if (c.liege !== undefined && isLanded(c) && opinion(c.id, c.liege) < -30) { kind = 'independence'; target = c.liege; }
    else if (hated && hated.o < -45 && (has(c, 'vengeful') || has(c, 'wrathful'))) { kind = 'revenge'; target = hated.id; }
    else if (c.spouse === undefined && age(c) < 45) kind = 'marry';
    else if (has(c, 'ambitious') || (!isLanded(c) && c.sex === 'M')) kind = 'land';
    else if (has(c, 'pious') && isLanded(c)) kind = 'build';
    else if (has(c, 'content')) kind = 'peace';
    c.ambition = { kind, target, since: G.turn };
  }
}
export const AMBITION_TEXT: Record<AmbitionKind, string> = {
  land: 'Wants more land', independence: 'Wants to be free of their liege', revenge: 'Wants revenge',
  marry: 'Wants a good marriage', build: 'Wants to build', favour: 'Wants favour at court', peace: 'Wants a quiet life',
};

// ------------------------------------------------------------------ the agent
function think(c: Character) {
  if (!chance(0.45) || (c.cleric && (c.id === G.papacy?.pope || c.id === G.papacy?.anti))) return;
  const id = c.id;
  const landed = isLanded(c);
  // 1. ruler duties
  if (landed) {
    const own = countiesOf(id);
    if (own.length > demesneLimit(c) && chance(0.35)) grantSurplus(c);
    fillCouncil(c);
    if (c.gold > 160 && vassalsOf(id).length >= 2 && chance(0.15)) {
      const avg = vassalsOf(id).reduce((s, v) => s + opinion(v.id, id), 0) / vassalsOf(id).length;
      if (avg < 15) A.feast(id);
    }
    if (tierOf(id) >= 3 && c.gold > 180 && chance(0.04)) elevate(c);
    if (c.gold > 120 && chance(0.25)) buildSomething(c);
  }
  // 2. family
  const head = houseHead(c.house);
  if (head?.id === id && chance(0.5)) arrangeMarriage(c);
  // 3. discontent
  if (landed && c.liege !== undefined && !G.wars.some(w => w.attacker === id && w.defender === c.liege)) {
    const op = opinion(id, c.liege);
    if (op < -25) {
      const cands = A.fealtyCandidates(id).filter(x => opinion(x.id, id) > -10 && opinion(id, x.id) > op + 35);
      if (cands.length && chance(0.2)) {
        const to = cands.sort((a, b) => opinion(id, b.id) - opinion(id, a.id))[0];
        if (isPlayer(to.id)) askFealty(c, to.id); else A.transferFealty(id, to.id);
        return;
      }
      if ((has(c, 'ambitious') || has(c, 'vengeful') || has(c, 'wrathful') || op < -60) && !G.plots.some(p => p.owner === id) && chance(0.25)) {
        startPlot(c, 'rebellion', c.liege);
      }
    }
  }
  // 4. hatred
  const foe = c.ambition?.kind === 'revenge' ? c.ambition.target : undefined;
  if (foe !== undefined && C(foe)?.alive && !G.plots.some(p => p.owner === id)) {
    if (c.skills.intrigue >= 7 && !has(c, 'honest') && chance(0.12)) startPlot(c, 'murder', foe);
    else if ((has(c, 'proud') || has(c, 'wrathful')) && chance(0.08)) A.insult(id, foe);
  }
  // 4b. arms: raise when threatened or at war, stand down in peace
  if (landed) {
    const war = A.atWar(id);
    if (c.raised === undefined && war) A.raiseLevies(id);
    else if (c.raised === undefined && !war && c.gold > 60) {
      const threat = countiesOf(id).flatMap(k => adjacentCounties(k)).map(k => C(k.holder)).some(n => n.id !== id && n.raised !== undefined && opinion(id, n.id) < -15);
      if (threat && chance(0.35)) A.raiseLevies(id);
      else if (has(c, 'ambitious') && A.warTargets(id).length && chance(0.08)) A.raiseLevies(id);
    } else if (c.raised !== undefined && !war && G.turn - c.raised > 4 && (c.gold < 40 || chance(0.3))) A.standDown(id);
  }
  // 5. conquest
  if (landed && !G.wars.some(w => w.attacker === id || w.defender === id)) {
    const targets = A.warTargets(id).filter(t => t.holder !== c.liege && !isAbove(t.holder, id));
    for (const t of targets) {
      const r = warResolve(id, t.holder, `${t.historic ? 'Historical claim' : 'Claim'} on ${t.county.seat}`);
      if (r.go) { A.declareWar(id, t.county); explain(r.why); break; }
    }
    if (has(c, 'ambitious') && c.skills.intrigue >= 6 && !G.plots.some(p => p.owner === id) && chance(0.05)) {
      const near = countiesOf(id).flatMap(k => adjacentCounties(k)).filter(k => k.holder !== id && !c.claims.includes(k.id) && !isAbove(id, k.holder) && k.holder !== c.liege);
      if (near.length) startPlot(c, 'claim', pick(near).holder, pick(near).id);
    }
  }
  // 6. courtiers want land
  if (!landed && c.sex === 'M' && age(c) >= 18 && c.liege !== undefined && has(c, 'ambitious') && chance(0.06)) petition(c, c.liege);
}

function grantSurplus(c: Character) {
  const own = countiesOf(c.id);
  const k = own.filter(x => !titlesOf(c.id).some(t => t.seat === x.id)).sort((a, b) => a.holdings.town - b.holdings.town)[0];
  if (!k) return;
  const cands = [...courtOf(c.id), ...living().filter(x => x.house === c.house && !isLanded(x) && x.liege !== c.id)]
    .filter(x => x.sex === 'M' && !x.cleric && age(x) >= 16 && x.prisonerOf === undefined && x.id !== c.id && x.alive);
  if (!cands.length) return;
  const best = cands.sort((a, b) => score(b) - score(a))[0];
  function score(x: Character) { return opinion(c.id, x.id) + (kin(c, x) ? 30 : 0) + x.skills.martial + x.skills.stewardship; }
  A.grantCounty(c.id, k, best.id);
}

function fillCouncil(c: Character) {
  const seats = (G.council[c.id] ??= {});
  const pool = [...courtOf(c.id), ...vassalsOf(c.id), ...living().filter(x => (x.spouse === c.id || c.children.includes(x.id)))]
    .filter(x => age(x) >= 16 && x.alive && x.prisonerOf === undefined);
  for (const s of SEATS) {
    if (seats[s] !== undefined && C(seats[s])?.alive) continue;
    const taken = new Set(Object.values(seats));
    const best = pool.filter(x => !taken.has(x.id)).sort((a, b) => b.skills[SKILL[s]] + opinion(c.id, b.id) / 10 - a.skills[SKILL[s]] - opinion(c.id, a.id) / 10)[0];
    if (best) A.appoint(c.id, s, best.id);
  }
}

function elevate(c: Character) {
  const cands = vassalsOf(c.id).filter(v => tierOf(v.id) < 3 && realmCounties(v.id).filter(k => k.within === undefined).length >= 2 && countiesOf(v.id).some(k => k.within === undefined) && opinion(c.id, v.id) > 0);
  if (!cands.length) {
    // a ruler with two duchies may give one to his heir
    const ds = titlesOf(c.id).filter(t => t.tier === 3);
    if (ds.length >= 2 && tierOf(c.id) === 3) {
      const son = c.children.map(C).find(x => x?.alive && x.sex === 'M' && age(x) >= 20);
      if (son && chance(0.3)) A.grantDuchy(c.id, ds[ds.length - 1], son.id);
    }
    return;
  }
  const v = cands.sort((a, b) => opinion(c.id, b.id) - opinion(c.id, a.id))[0];
  A.createDuchy(c.id, v.id, countiesOf(v.id).find(k => k.within === undefined)!);
}

function buildSomething(c: Character) {
  const k = pick(countiesOf(c.id)); if (!k || k.building) return;
  let kind: HoldingKind = has(c, 'pious') ? 'abbey' : (has(c, 'ambitious') || has(c, 'brave') || has(c, 'wrathful')) ? 'castle' : 'town';
  if (has(c, 'greedy') && k.coastal) kind = 'port';
  if (k.holdings[kind] >= 3) kind = 'town';
  A.build(c.id, k, kind);
}

/** a scratch memo for one pure scoring pass, where nothing changes hands */
class Memo {
  private r = new Map<number, number>(); private h = new Map<number, Character[]>();
  realm(id: number) { let n = this.r.get(id); if (n === undefined) { n = realmCounties(id).length; this.r.set(id, n); } return n; }
  heirs(c: Character) { let l = this.h.get(c.id); if (!l) { l = heirsOf(c); this.h.set(c.id, l); } return l; }
}
/** what a match could bring in land: an heiress, or a spouse near the head of a succession */
export function prospect(x: Character, memo?: Memo): number {
  let v = 0;
  for (const p of [x.father, x.mother].filter((p): p is number => p !== undefined).map(C)) {
    if (!p?.alive || !isLanded(p)) continue;
    const at = (memo ? memo.heirs(p) : heirsOf(p)).indexOf(x); if (at < 0) continue;
    v += (memo ? memo.realm(p.id) : realmCounties(p.id).length) * (at === 0 ? 20 : at === 1 ? 6 : 2);
  }
  if (isLanded(x)) v += countiesOf(x.id).length * 15;
  return v;
}
/** a match with a neighbouring or powerful house joins their lands to ours in a bloc */
function bindingValue(head: Character, x: Character): number {
  const th = houseHead(x.house); if (!th || !isLanded(th) || !isLanded(head)) return -cultureDistance(cultureOf(head), cultureOf(x)) * 15;
  let v = 0;
  if (bordering(head.id, th.id)) v += 20;                                            // a neighbour
  if (marriageBloc(head.id).some(b => b.c.id === th.id)) v -= 10;                     // already joined
  const rivals = G.wars.filter(w => [w.attacker, w.defender].includes(head.id)).map(w => w.attacker === head.id ? w.defender : w.attacker);
  if (rivals.some(r => opinion(th.id, r) < -20)) v += 15;                            // the enemy of my enemy
  if (has(head, 'ambitious') || has(head, 'deceitful')) v *= 1.3;
  // matches are made among people who share a tongue, and mostly among neighbours
  v -= cultureDistance(cultureOf(head), cultureOf(x)) * 15;
  const near = countiesOf(head.id)[0], far = countiesOf(th.id)[0];
  if (near && far) v -= Math.max(0, Math.hypot((near.lon - far.lon) * 0.7, near.lat - far.lat) - 3) * 6;
  return Math.round(v);
}
function arrangeMarriage(head: Character) {
  // children are promised young, above all heirs and heiresses; wards are their guardian's business
  if (!isLanded(head) && head.house !== G.playerHouse) return;
  const memo = new Memo();
  const singles = living().filter(x => x.house === head.house && !x.cleric && x.spouse === undefined && x.betrothed === undefined && x.prisonerOf === undefined && !x.regency
    && (age(x) >= 16 ? age(x) <= 40 : age(x) >= 3 && (memo.heirs(head)[0]?.id === x.id || x.father === head.id) && chance(0.35)));
  const s = pick(singles); if (!s) return;
  const minAge = age(s) < 15 ? 1 : 16;
  const pool = living().filter(x => x.house !== s.house && !x.cleric && x.sex !== s.sex && x.spouse === undefined && x.betrothed === undefined && !x.regency && age(x) >= minAge && Math.abs(age(x) - age(s)) < 14 && x.prisonerOf === undefined && (age(s) >= 15 || age(x) < 30));
  // a first, cheap cut: the great, the landed and those of a near tongue; the full weighing is for these only
  const cul = cultureOf(head);
  const rough = (x: Character) => memo.realm(houseHead(x.house)?.id ?? x.id) * 4 + (isLanded(x) ? 30 : 0) - cultureDistance(cul, cultureOf(x)) * 15 + rnd() * 20;
  pool.splice(0, pool.length, ...pool.map(x => ({ x, r: rough(x) })).sort((a, b) => b.r - a.r).slice(0, 40).map(o => o.x));
  const scored = pool.map(x => ({ x, w: A.marryWillingness(head.id, s.id, x.id).score + memo.realm(houseHead(x.house)?.id ?? x.id) * 4 + (isLanded(x) ? 30 : 0) + prospect(x, memo) + bindingValue(head, x) }))
    .filter(o => o.w >= 0).sort((a, b) => b.w - a.w).slice(0, 4);
  const pickd = scored.length ? pick(scored).x : undefined; if (!pickd) return;
  const theirHead = houseHead(pickd.house);
  if (theirHead && isPlayer(theirHead.id)) {
    pushDecision({
      kind: 'marriage', a: head.id, b: s.id, c: pickd.id,
      text: `${link(head)} proposes a ${age(s) < 15 || age(pickd) < 15 ? 'betrothal' : 'marriage'} between ${link(s)} (${age(s)}) and your ${pickd.sex === 'F' ? 'kinswoman' : 'kinsman'} ${link(pickd)} (${age(pickd)}).`,
      options: [{ label: 'Accept the match', act: 'marry_yes' }, { label: 'Refuse', act: 'marry_no' }],
    });
    return;
  }
  if (isPlayer(s.id) || (houseHead(s.house) && isPlayer(houseHead(s.house)!.id))) return; // player arranges their own
  if (age(s) < 15 || age(pickd) < 15) F.betroth(head.id, s.id, pickd.id); else A.marry(head.id, s.id, pickd.id);
}

// ------------------------------------------------------------------ plots
function startPlot(c: Character, kind: Plot['kind'], target: number, county?: number) {
  if (target === undefined || !C(target)?.alive) return;
  G.plots.push({ id: newId(), kind, owner: c.id, target, county, members: [], progress: 0, discovered: false, started: G.turn });
  remember(c.id, { about: target, text: kind === 'murder' ? 'I am plotting their death' : kind === 'rebellion' ? 'I am plotting rebellion' : 'Forging a claim on their land', value: -5, fade: 0, secret: true, tag: 'plot' });
}
function plotTick() {
  for (const p of [...G.plots]) {
    const o = C(p.owner), t = C(p.target);
    if (!o?.alive || !t?.alive || o.prisonerOf !== undefined) { G.plots = G.plots.filter(x => x !== p); continue; }
    // recruitment for rebellions: discontent neighbours join
    if (p.kind === 'rebellion') {
      for (const v of vassalsOf(p.target)) {
        if (v.id === o.id || p.members.includes(v.id) || isPlayer(v.id)) continue;
        const tied = marriageBloc(o.id).some(b => b.c.id === v.id) && opinion(v.id, o.id) > 20;
        if ((opinion(v.id, p.target) < -20 || (tied && opinion(v.id, p.target) < 5)) && opinion(v.id, o.id) > -10 && chance(tied ? 0.45 : 0.25)) {
          p.members.push(v.id);
          remember(v.id, { about: p.target, text: `Sworn to ${o.name}'s conspiracy`, value: -5, fade: 0, secret: true });
          log(`${link(v)} secretly joined ${link(o)}'s conspiracy${tied ? `, standing by ${v.sex === 'M' ? 'his' : 'her'} kin by marriage` : ''}.`, 'plot', []);
        }
      }
    }
    const power = o.skills.intrigue + p.members.reduce((s, m) => s + C(m).skills.intrigue / 2, 0);
    p.progress += 4 + power * 0.8 + ri(0, 6);
    const det = (t.skills.intrigue + councilSkill(t.id, 'spymaster')) / 260 + p.members.length * 0.02;
    if (!p.discovered && chance(det)) { discover(p); continue; }
    if (p.progress >= 100) completePlot(p);
  }
}
function discover(p: Plot) {
  p.discovered = true;
  const o = C(p.owner), t = C(p.target);
  A.perform('plot_exposed', { actor: o.id, target: t.id });
  for (const m of p.members) remember(t.id, { about: m, text: `Joined ${o.name}'s conspiracy`, value: -40, fade: 0 });
  const kindTxt = p.kind === 'murder' ? 'a plot to murder' : p.kind === 'rebellion' ? 'a conspiracy against' : 'forged claims against';
  log(`${link(t)} uncovered ${kindTxt} them, led by ${link(o)}${p.members.length ? ` with ${p.members.map(link).join(', ')}` : ''}.`, 'plot', [o.id, t.id], why(o.id, t.id));
  if (isPlayer(t.id)) {
    pushDecision({
      kind: 'plot', a: o.id, b: p.id,
      text: `Your spies have uncovered ${kindTxt} you, led by ${link(o)}${p.members.length ? `, with ${p.members.map(link).join(', ')}` : ''}.`,
      why: why(o.id, t.id),
      options: [
        ...(o.liege === t.id ? [{ label: 'Imprison the plotter', act: 'plot_imprison' }] : []),
        { label: 'Pardon them publicly', act: 'plot_pardon' },
        { label: 'Say nothing, watch them', act: 'plot_ignore' },
      ],
    });
  } else if (o.liege === t.id && (has(t, 'wrathful') || (!has(t, 'forgiving') && chance(0.5)))) A.imprison(t.id, o.id);
  else if (has(t, 'forgiving')) { A.perform('pardon', { actor: t.id, target: o.id }); G.plots = G.plots.filter(x => x !== p); }
  else remember(t.id, { about: o.id, text: 'Plotted against me', value: -30, fade: 0 });
  if (p.kind !== 'rebellion') G.plots = G.plots.filter(x => x !== p);
}
function completePlot(p: Plot) {
  G.plots = G.plots.filter(x => x !== p);
  const o = C(p.owner), t = C(p.target);
  if (p.kind === 'murder') {
    if (chance(0.45 + (o.skills.intrigue - t.skills.intrigue) * 0.03)) {
      killMurder(o.id, t.id);
    } else { p.discovered = false; discover(p); }
  } else if (p.kind === 'claim') {
    if (p.county !== undefined) { o.claims.push(p.county); log(`${link(o)} has forged a claim on ${klink(G.counties.find(k => k.id === p.county)!)}.`, 'plot', [o.id]); }
  } else {
    if (o.liege !== p.target) return;
    // conspirators rise only when they believe they can win, and still want to
    const r = warResolve(o.id, p.target, `Grievances against ${t.name}`, { allies: p.members, stakes: 1, boldness: 0.5 });
    if (!r.go) { p.progress = Math.floor(p.progress * 0.6); G.plots.push(p); return; }
    // a rising already under way against the same ruler: the conspirators join it
    const already = G.wars.find(x => x.defender === p.target && (x.kind === 'deposition' || x.kind === 'independence'));
    if (already) { for (const m of [o.id, ...p.members]) if (!already.attackers.includes(m)) already.attackers.push(m); log(`${link(o)} and ${p.members.length} others joined the rising against ${link(t)}.`, 'war', [o.id, t.id]); return; }
    const heir = H.depositionHeir(o.id, p.target);
    const w = heir !== undefined ? A.startWar(o.id, p.target, 'deposition', undefined, undefined, heir) : A.startWar(o.id, p.target, 'independence');
    if (w) explain(r.why);
    if (w) for (const m of p.members) if (C(m)?.alive && C(m).liege === p.target) w.attackers.push(m);
    log(`The conspiracy erupts: ${[o, ...p.members.map(C)].map(link).join(', ')} rise against ${link(t)}.`, 'war', [o.id, t.id, ...p.members], why(o.id, t.id));
  }
}
function killMurder(by: number, victim: number) {
  const v = C(victim);
  const exposed = chance(0.4);
  killChar(victim, exposed ? `murdered by ${C(by).name}` : 'a sudden illness');
  if (exposed) A.perform('murder', { actor: by, target: victim });
  log(exposed ? `${link(by)} is named as the murderer of ${link(v)}.` : `Whispers follow the death of ${link(v)}.`, 'plot', [by, victim]);
}

// ------------------------------------------------------------------ prisoners
function prisoners() {
  for (const p of living().filter(x => x.prisonerOf !== undefined)) {
    const cap = C(p.prisonerOf!);
    if (!cap?.alive) { p.prisonerOf = undefined; continue; }
    if (isPlayer(cap.id)) continue;
    if (chance(0.25)) {
      if (has(cap, 'greedy') || chance(0.6)) { const r = A.ransom(cap.id, p.id); if (!r.ok && chance(0.3)) A.release(cap.id, p.id); }
      else if (chance(0.3)) A.release(cap.id, p.id);
    }
  }
}

// ------------------------------------------------------------------ petitions & decisions
function petition(c: Character, liege: number) {
  const L = C(liege);
  const spare = countiesOf(liege).filter(k => !titlesOf(liege).some(t => t.seat === k.id));
  if (isPlayer(liege)) {
    pushDecision({
      kind: 'petition', a: c.id,
      text: `${link(c)} kneels before you and asks for land of his own.`,
      why: why(c.id, liege),
      options: [...spare.slice(0, 3).map(k => ({ label: `Grant ${k.seat}`, act: 'pet_grant', arg: k.id })), { label: 'Refuse', act: 'pet_no' }],
    });
    return;
  }
  if (spare.length > 1 && opinion(liege, c.id) > 10 && chance(0.4)) A.grantCounty(liege, spare[spare.length - 1], c.id);
  else A.perform('deny_petition', { actor: liege, target: c.id });
  void L;
}
function askFealty(c: Character, to: number) {
  pushDecision({
    kind: 'fealty', a: c.id,
    text: `${link(c)} offers to break with ${link(c.liege!)} and swear fealty to you instead.`,
    why: why(c.id, c.liege!),
    options: [{ label: 'Accept their oath', act: 'fealty_yes' }, { label: 'Decline', act: 'fealty_no' }],
  });
}
export function pushDecision(d: Omit<Decision, 'id'>) {
  if (G.decisions.some(x => x.kind === d.kind && x.a === d.a)) return;
  G.decisions.push({ ...d, id: newId() });
}

export function resolveDecision(id: number, act: string, arg?: number): string {
  const d = G.decisions.find(x => x.id === id); if (!d) return '';
  G.decisions = G.decisions.filter(x => x !== d);
  const P = G.player;
  switch (act) {
    case 'marry_yes': return (age(C(d.b!)) < 15 || age(C(d.c!)) < 15 ? F.betroth(d.a!, d.b!, d.c!, true) : A.marry(d.a!, d.b!, d.c!, true)).msg;
    case 'famine_relief': { const cost = 10 * Math.max(1, G.counties.filter(k => k.famine && k.famine > G.turn && realmCounties(P).includes(k)).length); if (C(P).gold < cost) return 'Not enough gold.'; C(P).gold -= cost; A.perform('famine_relief', { actor: P }); return 'The granaries are opened.'; }
    case 'hoard': A.perform('hoard', { actor: P }); return 'The granaries stay shut.';
    case 'claim_throne': {
      const t = G.titles.find(x => x.id === d.c); if (!t) return '';
      const why = TH.throneWeakness(t); if (!why || !TH.throneClaimants(t).some(x => x.id === P)) return 'The moment has passed.';
      if (t.holder !== undefined && C(t.holder)?.alive && G.wars.some(x => (x.attacker === P && x.defender === t.holder) || (x.attacker === t.holder && x.defender === P))) return 'You are already at war with them.';
      TH.claimThrone(P, t, why); return t.holder === P ? `You are acclaimed to the throne of ${t.short}.` : `You claim the throne of ${t.short}.`;
    }
    case 'claim_throne_no': return 'You let the moment pass.';
    case 'pope_back': {
      if (G.papacy?.vacant === undefined || !G.papacy.cands?.some(x => x.cand === arg)) return 'The cardinals have already chosen.';
      if (C(P).gold < 100) return 'Not enough gold.';
      C(P).gold -= 100; PP.back(arg!, P, 100); return `Your gold works for ${C(arg!).name} among the cardinals.`;
    }
    case 'pope_back_no': return 'You leave Rome to the Romans.';
    case 'obey_pope': {
      if (!C(arg!)?.alive) return 'He is dead.';
      G.papacy!.obey = arg; const other = arg === G.papacy!.pope ? G.papacy!.anti : G.papacy!.pope;
      remember(arg!, { about: P, text: 'Recognised me as Pope', value: 30, fade: 0 });
      if (other !== undefined) remember(other, { about: P, text: 'Obeys the schismatic', value: -30, fade: 0 });
      return `Your lands obey ${C(arg!).epithet ?? C(arg!).name}.`;
    }
    case 'betroth_yes': return (age(C(d.b!)) >= 15 && age(C(d.c!)) >= 15 ? A.marry(d.a!, d.b!, d.c!, true) : F.betroth(d.a!, d.b!, d.c!, true)).msg;
    case 'marry_no': remember(d.a!, { about: P, text: 'Refused my marriage offer', value: -10, fade: 20 }); return 'Refused.';
    case 'pet_grant': { const k = G.counties.find(x => x.id === arg)!; return A.grantCounty(P, k, d.a!).msg; }
    case 'pet_no': A.perform('deny_petition', { actor: P, target: d.a! }); return 'Refused.';
    case 'plot_imprison': return A.imprison(P, d.a!).msg;
    case 'plot_pardon': A.perform('pardon', { actor: P, target: d.a! }); G.plots = G.plots.filter(p => p.owner !== d.a); return 'Pardoned.';
    case 'plot_ignore': return 'You keep your counsel.';
    case 'fealty_yes': {
      const c = C(d.a!); const old = c.liege!;
      c.liege = P; A.perform('transfer_fealty', { actor: c.id, oldLiege: old, newLiege: P });
      log(`${link(c)} broke with ${link(old)} and swore fealty to ${link(P)}.`, 'politics', [c.id, P, old]);
      C(old).claims.push(...countiesOf(c.id).map(k => k.id));
      return `${c.name} is now your vassal.`;
    }
    case 'fealty_no': return 'Declined.';
    case 'homage_enforce': return A.enforceHomage(P, d.a!).msg;
    case 'homage_accept': return A.concedeSovereignty(P, d.a!).msg;
  }
  return '';
}

export { seesThrough, topLiege, fmt, rnd };

/** safety net: no one answers to the dead, to themselves, or round a loop */
export function repairHierarchy() {
  for (const c of living()) {
    let l = c.liege;
    while (l !== undefined && (l === c.id || !C(l)?.alive)) l = l === c.id ? undefined : C(l)?.liege;
    const seen = new Set([c.id]);
    for (let x = l; x !== undefined; x = C(x).liege) { if (seen.has(x)) { l = undefined; break; } seen.add(x); }
    if (l !== c.liege) {
      if ((globalThis as any).DEBUG_HIER) {
        const old = c.liege !== undefined ? C(c.liege) : undefined;
        const why = c.liege === c.id ? 'self' : !old?.alive ? `dead liege (died ${old?.died}, landed ${isLanded(c)}, captive ${c.prisonerOf !== undefined}, exiled ${!!c.exiled}, native ${c.native !== undefined})` : 'loop';
        console.warn('repaired liege of', c.name, c.id, c.liege, '->', l, why, 'now', year(G.turn), 'born', c.born, 'house', G.houses[c.house]?.name, 'deadHouse', G.houses[old?.house ?? -1]?.name);
      }
      c.liege = l;
    }
  }
}

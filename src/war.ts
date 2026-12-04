import { War, Army, Retinue, PendingBattle, County } from './model';
import {
  G, C, has, opinion, vassalsOf, countiesOf, countyLevy, chance, rnd, ri, log, link, klink, remember, realmCounties,
  clamp, why, isLanded, tierOf, councilSkill, houseHead, homageDue, marriageBloc, isAbove, affinity, commitments,
} from './core';
import { perform, sever } from './actions';
import { killChar } from './life';
import { depose, takeHostage } from './history';
import { makeTreaty } from './treaties';
import { winThrone, loseThrone } from './thrones';


export function retinueOf(lord: number, only?: number[]): Retinue {
  const c = C(lord);
  const ks = countiesOf(lord).filter(k => !only || only.includes(k.id));
  let men = 0, cav = 0, arch = 0;
  for (const k of ks) {
    const l = countyLevy(k) * (1 - (c.levyLost ?? 0));
    men += l; cav += l * (0.08 + k.holdings.castle * 0.05); arch += l * (0.12 + k.holdings.town * 0.04);
  }
  return { lord, men: Math.round(men), cav: Math.round(cav), arch: Math.round(arch) };
}

/** who answers the call to arms. Resentful vassals stay home: and remember that they did. */
export function raiseArmy(w: War, side: 'att' | 'def'): Army {
  const leader = side === 'att' ? w.attacker : w.defender;
  const allies = side === 'att' ? w.attackers : w.defenders;
  const rets: Retinue[] = [];
  const seen = new Set<number>();
  const add = (id: number, only?: number[]) => {
    if (seen.has(id)) return; seen.add(id);
    const c = C(id); if (!c?.alive || c.prisonerOf !== undefined || c.wounded) return;
    const r = retinueOf(id, only);
    // levies not mustered before the war arrive late and half-strength
    const ready = c.raised !== undefined && c.raised < w.started;
    if (!ready && G.turn - w.started < 2) { r.men = Math.round(r.men * 0.5); r.cav = Math.round(r.cav * 0.5); r.arch = Math.round(r.arch * 0.5); }
    r.ready = ready;
    if (r.men > 20) rets.push(r);
  };
  for (const a of allies) add(a);
  // vassals of the leader (not the enemy)
  const enemy = side === 'att' ? w.defender : w.attacker;
  for (const v of vassalsOf(leader)) {
    if (v.id === enemy || seen.has(v.id) || v.prisonerOf !== undefined) continue;
    // nobody is summoned to fight for the man he is in arms against, in this war or another
    const foes = side === 'att' ? w.defenders : w.attackers;
    if (foes.includes(v.id)) continue;
    if (G.wars.some(x => (x.attackers.includes(v.id) && x.defenders.includes(leader)) || (x.defenders.includes(v.id) && x.attackers.includes(leader)))) continue;
    const op = opinion(v.id, leader);
    const willing = (op > -15 || (has(v, 'honest') && op > -40)) && !(C(leader).excommunicated !== undefined && has(v, 'pious') && op < 20);
    if (willing) { add(v.id); if (!allies.includes(v.id)) allies.push(v.id); }
    else if (!w.log.includes(`refused:${v.id}`)) {
      w.log.push(`refused:${v.id}`);
      remember(leader, { about: v.id, text: 'Ignored my call to arms', value: -20, fade: 40 });
      log(`${link(v)} ignored ${link(leader)}'s call to arms.`, 'war', [v.id, leader], why(v.id, leader));
    }
  }
  // those who hold a fief of the leader owe its levies, and only its levies
  for (const h of homageDue(leader)) {
    if (h.holder === enemy || seen.has(h.holder) || h.title.repudiated !== undefined) continue;
    if ((side === 'att' ? w.defenders : w.attackers).includes(h.holder)) continue;
    const op = opinion(h.holder, leader);
    if (op > -15 || (has(C(h.holder), 'honest') && op > -40)) { add(h.holder, h.title.dejure); if (!allies.includes(h.holder)) allies.push(h.holder); }
    else if (!w.log.includes(`refused:${h.holder}`)) {
      w.log.push(`refused:${h.holder}`);
      remember(leader, { about: h.holder, text: `Defied my summons for ${h.title.short}`, value: -25, fade: 60 });
      log(`${link(h.holder)} would not answer ${link(leader)}'s summons for ${h.title.short}.`, 'war', [h.holder, leader], why(h.holder, leader));
    }
  }
  // a liege defends a vassal they value
  const dl = C(leader).liege;
  if (side === 'def' && dl !== undefined && dl !== enemy && C(dl)?.alive && opinion(dl, leader) > 10 && !G.wars.some(x => x !== w && (x.attacker === dl || x.defender === dl))) {
    if (!allies.includes(dl)) { allies.push(dl); log(`${link(dl)} rides to the defence of ${link(leader)}.`, 'war', [dl, leader]); }
    add(dl);
  }
  // kin by marriage: a father-in-law rides for his daughter's husband, a lord for the man his son wed into
  for (const b of marriageBloc(leader)) {
    const id = b.c.id, foes = side === 'att' ? w.defenders : w.attackers;
    if (id === enemy || seen.has(id) || allies.includes(id) || foes.includes(id) || b.c.prisonerOf !== undefined) continue;
    if (isAbove(enemy, id) || isAbove(id, enemy) || G.wars.some(x => x !== w && [...x.attackers, ...x.defenders].includes(id))) continue;
    const torn = marriageBloc(enemy).some(x => x.c.id === id);
    const op = opinion(id, leader), need = (side === 'def' ? 20 : 35) + (torn ? 25 : 0) - (opinion(id, enemy) < -30 ? 15 : 0);
    // the pact between the houses, not kinship alone, brings the banners: and a house sworn to many comes to few
    const pull = (0.25 + 0.75 * b.pact) / (1 + 0.25 * Math.max(0, commitments(b.c.house) - 1));
    if (op < need || !chance((side === 'def' ? 0.7 : 0.45) * pull)) continue;
    allies.push(id); add(id);
    const f = affinity(b.c, C(leader)), pos = b.c.sex === 'M' ? 'his' : 'her', t = (f?.text ?? 'kin by marriage').toLowerCase();
    log(t.startsWith('our') ? `${link(id)} rides to the aid of ${link(leader)}, whose child is wed to ${pos} own.`
      : `${link(id)} rides to the aid of ${pos} ${t === 'kin by marriage' ? 'kin by marriage' : t} ${link(leader)}.`, 'war', [id, leader]);
  }
  return { leader, side, retinues: rets };
}

export const armySize = (a: Army) => a.retinues.reduce((s, r) => s + r.men, 0);

function battleCounty(w: War): County {
  if (w.county) return G.counties.find(k => k.id === w.county)!;
  const ks = countiesOf(w.attacker);
  return ks[0] ?? countiesOf(w.defender)[0] ?? G.counties[0];
}

export interface RetinueOutcome { lord: number; fate: 'held' | 'fled' | 'treason' | 'routed' | 'valour'; lordFate?: 'killed' | 'captured' | 'wounded'; losses: number }
export interface BattleResult { winner: 'att' | 'def'; outcomes: RetinueOutcome[]; attLoss: number; defLoss: number }

export function autoResolve(pb: PendingBattle): BattleResult {
  const power = (a: Army) => {
    const m = C(a.leader).skills.martial + councilSkill(a.leader, 'marshal') / 2;
    return a.retinues.reduce((s, r) => s + r.men + r.cav * 1.5 + r.arch * 0.4, 0) * (1 + m * 0.03) * (0.75 + rnd() * 0.5);
  };
  const pa = power(pb.attackers), pd = power(pb.defenders);
  const winner: 'att' | 'def' = pa >= pd ? 'att' : 'def';
  const outcomes: RetinueOutcome[] = [];
  for (const [army, won] of [[pb.attackers, winner === 'att'], [pb.defenders, winner === 'def']] as [Army, boolean][]) {
    for (const r of army.retinues) {
      const L = C(r.lord);
      let fate: RetinueOutcome['fate'] = won ? 'held' : 'routed';
      if (has(L, 'craven') && chance(0.4)) fate = 'fled';
      else if (has(L, 'brave') && chance(0.35)) fate = 'valour';
      const losses = Math.round(r.men * (won ? 0.08 + rnd() * 0.12 : 0.25 + rnd() * 0.25));
      const o: RetinueOutcome = { lord: r.lord, fate, losses };
      const risk = (won ? 0.02 : 0.08) + (fate === 'valour' ? 0.05 : 0) - (fate === 'fled' ? 0.04 : 0);
      if (chance(risk * 0.4)) o.lordFate = 'killed';
      else if (!won && chance(risk * 1.5)) o.lordFate = 'captured';
      else if (chance(risk)) o.lordFate = 'wounded';
      outcomes.push(o);
    }
  }
  return {
    winner, outcomes,
    attLoss: outcomes.filter(o => pb.attackers.retinues.some(r => r.lord === o.lord)).reduce((s, o) => s + o.losses, 0),
    defLoss: outcomes.filter(o => pb.defenders.retinues.some(r => r.lord === o.lord)).reduce((s, o) => s + o.losses, 0),
  };
}

/** feed a battle (auto or live) back into the world: losses, fates, and memories. */
export function applyBattle(pb: PendingBattle, res: BattleResult) {
  const w = G.wars.find(x => x.id === pb.war); if (!w) return;
  const k = G.counties.find(x => x.id === pb.county)!;
  const winLeader = res.winner === 'att' ? pb.attackers.leader : pb.defenders.leader;
  const loseLeader = res.winner === 'att' ? pb.defenders.leader : pb.attackers.leader;
  const allLords = [...pb.attackers.retinues, ...pb.defenders.retinues].map(r => r.lord);
  const why: string[] = [];
  for (const o of res.outcomes) {
    const L = C(o.lord); if (!L?.alive) continue;
    const r = [...pb.attackers.retinues, ...pb.defenders.retinues].find(x => x.lord === o.lord);
    const base = countiesOf(o.lord).reduce((s, x) => s + countyLevy(x), 0);
    if (r && base) L.levyLost = clamp((L.levyLost ?? 0) + o.losses / base, 0, 0.9);
    const sideLeader = pb.attackers.retinues.some(x => x.lord === o.lord) ? pb.attackers.leader : pb.defenders.leader;
    const comrades = allLords.filter(id => id !== o.lord && (pb.attackers.retinues.some(x => x.lord === id) === pb.attackers.retinues.some(x => x.lord === o.lord)));
    const base0 = countiesOf(o.lord).reduce((s, x) => s + countyLevy(x), 0);
    const won = res.winner === (pb.attackers.retinues.some(x => x.lord === o.lord) ? 'att' : 'def');
    if (o.lord !== sideLeader && !won && base0 && o.losses / base0 > 0.2 && !has(L, 'brave'))
      remember(o.lord, { about: sideLeader, text: `Squandered my men at ${k.seat}`, value: -12, fade: 40 });
    else if (o.lord !== sideLeader && won) remember(o.lord, { about: sideLeader, text: `Victory together at ${k.seat}`, value: 8, fade: 40 });
    if (o.fate === 'valour') { perform('valour', { actor: o.lord, county: k, witnesses: comrades }); why.push(`${L.name} fought with distinction`); }
    if (o.fate === 'fled') { perform('flight', { actor: o.lord, county: k, witnesses: comrades }); why.push(`${L.name} fled the field`); }
    if (o.fate === 'treason') {
      perform('battle_treason', { actor: o.lord, county: k, oldLiege: sideLeader, witnesses: comrades });
      why.push(`${L.name} turned coat`);
      // the traitor joins the other side of the war
      if (w.attackers.includes(o.lord)) { w.attackers = w.attackers.filter(x => x !== o.lord); w.defenders.push(o.lord); }
      else { w.defenders = w.defenders.filter(x => x !== o.lord); w.attackers.push(o.lord); }
    }
    if (o.lordFate === 'killed') { why.push(`${L.name} was slain`); killChar(o.lord, `slain at ${k.seat}`); }
    else if (o.lordFate === 'captured') {
      const captor = res.winner === 'att' ? pb.attackers.leader : pb.defenders.leader;
      L.prisonerOf = captor; why.push(`${L.name} was taken prisoner`);
    } else if (o.lordFate === 'wounded') { L.wounded = 4; why.push(`${L.name} was wounded`); }
  }
  w.score += (res.winner === 'att' ? 1 : -1) * clamp(20 + Math.round(Math.abs(res.attLoss - res.defLoss) / 30), 20, 45);
  k.devastation = clamp(k.devastation + 0.2, 0, 1);
  C(winLeader).prestige += 30;
  log(`Battle of ${klink(k)}: ${link(winLeader)} defeated ${link(loseLeader)}. Losses ${res.attLoss} to ${res.defLoss}.`, 'battle', allLords, why);
  w.log.push(`battle:${G.turn}`);
}

export function canFightLive(pb: PendingBattle): boolean {
  return [...pb.attackers.retinues, ...pb.defenders.retinues].some(r => r.lord === G.player) ||
    pb.attackers.leader === G.player || pb.defenders.leader === G.player;
}

/** One season of every war. May set G.pendingBattle for the player. */
export function warTick() {
  for (const w of [...G.wars]) {
    const att = C(w.attacker), def = C(w.defender);
    if (!att || !def) { G.wars = G.wars.filter(x => x !== w); continue; }
    if (!att?.alive || !def?.alive) { endWar(w, 'white'); continue; }
    if (G.turn - w.started > 20) { endWar(w, 'white'); continue; }
    if (w.score >= 100) { endWar(w, 'att'); continue; }
    if (w.score <= -100) { endWar(w, 'def'); continue; }
    const A = raiseArmy(w, 'att'), D = raiseArmy(w, 'def');
    const as = armySize(A), ds = armySize(D);
    if (as < 30 && ds < 30) continue;
    if (ds < 30) {   // undefended: siege, slowed by castles
      const k = battleCounty(w); w.score += Math.max(5, 15 - k.holdings.castle * 3); continue;
    }
    if (as < 30) { w.score -= 15; continue; }
    if (!chance(0.75)) { w.score += as > ds ? 5 : -5; continue; }
    const k = battleCounty(w);
    const pb: PendingBattle = { war: w.id, county: k.id, attackers: A, defenders: D };
    if (canFightLive(pb) && !G.pendingBattle) { G.pendingBattle = pb; continue; }
    applyBattle(pb, autoResolve(pb));
  }
}

export function endWar(w: War, outcome: 'att' | 'def' | 'white') {
  G.wars = G.wars.filter(x => x !== w);
  G.truces.push({ a: w.attacker, b: w.defender, until: G.turn + 12 });
  const A = C(w.attacker), D = C(w.defender);
  const k = w.county ? G.counties.find(x => x.id === w.county) : undefined;
  if (outcome === 'white') {
    if (w.kind === 'confiscation' && w.title !== undefined) { const t = G.titles.find(x => x.id === w.title); if (t?.repudiated !== undefined) { t.repudiated = undefined; log(`The old homage for ${t.short} stands, as before the war.`, 'politics', [A.id, D.id]); } }
    log(`The war between ${link(A)} and ${link(D)} ended in a white peace.`, 'war', [A.id, D.id]);
    makeTreaty('peace', A.house, D.house, [A.id, D.id], undefined, 'White peace');
    return;
  }
  if (w.kind === 'throne' && w.title !== undefined) {
    const t = G.titles.find(x => x.id === w.title)!;
    if (outcome === 'att') winThrone(w, t); else loseThrone(w, t);
    return;
  }
  if (w.kind === 'deposition') {
    if (outcome === 'att') depose(w);
    else { A.prisonerOf = D.id; A.prestige -= 100; log(`The rising to depose ${link(D)} was crushed. ${link(A)} is in chains.`, 'war', [A.id, D.id]); }
    return;
  }
  if (w.kind === 'independence') {
    if (outcome === 'att') {
      A.liege = D.liege; // now answers to the liege's liege, or to nobody
      // fully free of the crown: its right over these lands lapses into a historical claim
      if (A.liege === undefined) {
        const lands = new Set(realmCounties(A.id).map(x => x.id));
        for (const K of G.titles.filter(t => t.tier === 4 && t.holder !== A.id && t.dejure.some(id => lands.has(id)))) {
          const lost = K.dejure.filter(id => lands.has(id));
          K.dejure = K.dejure.filter(id => !lands.has(id)); K.historic = [...new Set([...(K.historic ?? []), ...lost])];
          log(`The ${K.name} keeps only a historical claim on ${lost.length} ${lost.length === 1 ? 'county' : 'counties'} of ${link(A)}'s realm.`, 'politics', [A.id, K.holder ?? A.id]);
        }
      }
      log(`${link(A)} won independence from ${link(D)}${A.liege !== undefined ? ` and now answers to ${link(A.liege)}` : ''}.`, 'war', [A.id, D.id]);
      remember(D.id, { about: A.id, text: 'Tore away from my realm', value: -60, fade: 0 });
      for (const m of w.attackers) if (m !== A.id && C(m)?.alive && C(m).liege === D.id) C(m).liege = A.id;
    } else {
      const lost = countiesOf(A.id);
      if (lost.length > 1) { const k2 = lost[lost.length - 1]; k2.holder = D.id; }
      A.prisonerOf = D.id; A.prestige -= 100;
      log(`${link(A)}'s revolt was crushed. ${link(D)} holds the rebel in chains.`, 'war', [A.id, D.id]);
    }
  } else if (w.kind === 'confiscation' && w.title !== undefined) {
    const t = G.titles.find(x => x.id === w.title)!;
    if (outcome === 'att') {
      const seized = G.counties.filter(x => x.holder === D.id && t.dejure.includes(x.id));
      for (const x of seized) x.holder = A.id;
      t.holder = A.id; t.repudiated = undefined;
      for (const x of seized) D.claims.push(x.id);
      log(`${link(A)} has confiscated ${t.name} from ${link(D)}: ${seized.map(x => klink(x)).join(', ') || 'the title'} forfeit to the crown.`, 'war', [A.id, D.id]);
      remember(D.id, { about: A.id, text: `Confiscated ${t.short} from me`, value: -60, fade: 0 });
    } else sever(t, `${D.name} defended it in war`);
  } else if (outcome === 'att' && k) {
    const prev = k.holder;
    // a historical claim made good: the lands are the crown's by right again
    for (const K of G.titles.filter(t => t.holder === A.id && t.historic?.includes(k.id))) {
      K.historic = K.historic!.filter(x => x !== k.id); K.dejure.push(k.id);
      log(`${klink(k)} is restored to the ${K.name}.`, 'politics', [A.id]);
    }
    const exile = w.for !== undefined ? C(w.for) : undefined;
    if (exile?.alive) {
      // the exile restored: his lands again, as the man of the lord who banished him or of his champion
      k.holder = exile.id; exile.exiled = undefined; exile.claims = exile.claims.filter(x => x !== k.id);
      exile.liege = isAbove(prev, k.holder) || C(prev)?.liege === undefined ? prev : C(prev).liege;
      remember(exile.id, { about: A.id, text: 'Restored me to my lands', value: 40, fade: 0 });
      C(prev)?.claims.push(k.id);
      log(`${link(A)} won the war and restored the exile ${link(exile)} to ${klink(k)}.`, 'war', [A.id, prev, exile.id]);
    } else {
    k.holder = A.id; A.claims = A.claims.filter(x => x !== k.id);
    C(prev)?.claims.push(k.id);
    log(`${link(A)} won the war and took ${klink(k)} from ${link(prev)}.`, 'war', [A.id, prev]);
    }
    if (tierOf(prev) >= 2 && C(prev)?.alive) { takeHostage(A.id, prev); makeTreaty('peace', A.house, C(prev).house, [A.id, prev], undefined, `Peace after ${k.seat}`); }
    if (k.holdings.castle >= 2 && A.id !== G.player && (has(A, 'wrathful') || chance(0.3))) {
      k.holdings.castle--; perform('slight_conquered', { actor: A.id, target: prev, county: k });
      log(`${link(A)} slighted the walls of ${klink(k)}.`, 'war', [A.id, prev]);
    }
  } else {
    const pay = Math.max(0, Math.round(Math.min(A.gold, 50))); A.gold -= pay; D.gold += pay;
    if (tierOf(A.id) >= 2 && w.kind !== 'confiscation') { takeHostage(D.id, A.id); makeTreaty('peace', A.house, D.house, [A.id, D.id], undefined, 'Peace after a failed war'); }
    log(`${link(D)} repelled ${link(A)}, who paid ${pay} gold in reparations.`, 'war', [A.id, D.id]);
  }
}
void houseHead; void tierOf; void ri; void isLanded; void realmCounties;

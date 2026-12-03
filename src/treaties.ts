/**
 * TREATY DECAY
 * Alliances in the 12th century were personal: they bound the men who swore them, and their heirs
 * only loosely. So every treaty here has a strength that falls each season:
 *  - marriage: holds at full strength while the couple lives and their fathers rule; ends when either spouse dies
 *  - peace: a slow fade while its signers live, then quickly once they are dead
 *  - alliance: as peace, a little slower
 * A house with many pacts spreads itself thin: allies called by it come less often.
 */
import { Treaty } from './model';
import { G, C, newId, log, link, treaties, houseHead, isLanded } from './core';

const RATE: Record<Treaty['kind'], { alive: number; dead: number }> = {
  marriage: { alive: 0.005, dead: 0.04 },   // per season; the couple's death ends it outright
  peace: { alive: 0.02, dead: 0.08 },
  alliance: { alive: 0.012, dead: 0.06 },
};

export function makeTreaty(kind: Treaty['kind'], ha: number, hb: number, signers: number[], couple?: [number, number], note?: string) {
  if (ha === hb) return;
  const t: Treaty = { id: newId(), kind, a: ha, b: hb, signers, couple, made: G.turn, strength: 1, note };
  treaties().push(t);
  return t;
}

/** a marriage between two landed houses is a treaty between their heads */
export function marriageTreaty(hus: number, wife: number) {
  const H = C(hus), W = C(wife);
  const hh = houseHead(H.house), wh = houseHead(W.house);
  if (!hh || !wh || hh.house === wh.house || !isLanded(hh) || !isLanded(wh)) return;
  // one marriage pact per pair of houses: a new match renews it and rests it on the new couple
  const old = treaties().find(t => t.kind === 'marriage' && ((t.a === H.house && t.b === W.house) || (t.a === W.house && t.b === H.house)));
  if (old) { old.couple = [hus, wife]; old.signers = [hh.id, wh.id]; old.strength = 1; old.made = G.turn; return; }
  makeTreaty('marriage', H.house, W.house, [hh.id, wh.id], [hus, wife]);
}

export function treatyTick() {
  const list = treaties();
  for (const t of [...list]) {
    if (t.couple && t.couple.some(id => !C(id)?.alive)) {
      const dead = C(t.couple.find(id => !C(id)?.alive)!);
      if (t.strength > 0.3) log(`The marriage alliance of the houses of ${G.houses[t.a]?.name} and ${G.houses[t.b]?.name} ended with the death of ${link(dead)}.`, 'politics', t.signers.filter(id => C(id)?.alive));
      G.treaties = G.treaties!.filter(x => x !== t); continue;
    }
    const r = RATE[t.kind];
    const signersDead = t.signers.filter(id => !C(id)?.alive).length;
    // each signer's death speeds the fade; with both gone it is only a memory
    const rate = signersDead === 0 ? r.alive : signersDead === 1 ? (r.alive + r.dead) / 2 : r.dead;
    t.strength = Math.max(0, t.strength - rate);
    if (t.strength <= 0.05) G.treaties = G.treaties!.filter(x => x !== t);
  }
}

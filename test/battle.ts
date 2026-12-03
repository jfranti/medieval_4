// Headless battle: both sides AI. Prints the plan, phase changes and formation snapshots.
import { newGame } from '../src/setup';
import { G, C, countiesOf } from '../src/core';
import { startWar } from '../src/actions';
import { raiseArmy } from '../src/war';
import { Battle } from '../src/battle';
const seed = +(process.argv[2] ?? 3);
newGame(seed, 'poitiers');
const duke = G.titles.find(t => t.short === 'Aquitaine' || t.name.includes('Aquitaine'))!.holder!;
const tou = G.counties.find(k => k.seat === 'Toulouse')!.holder;
G.player = Object.values(G.chars).find(c => c.alive && c.id !== duke && c.id !== tou && !countiesOf(c.id).length)!.id;
startWar(duke, tou, 'conquest', G.counties.find(k => k.seat === 'Toulouse'));
const w = G.wars[G.wars.length - 1];
const pb = { war: w.id, county: G.counties.find(k => k.seat === 'Toulouse')!.id, attackers: raiseArmy(w, 'att'), defenders: raiseArmy(w, 'def') } as any;
let result: any;
const b = new Battle(pb, null, r => (result = r), () => {});
const seen = new Set<string>();
const snap = () => {
  const row = (s: string) => b.units.filter(u => u.side === s && !u.gone).map(u => `${u.kind[0]}${u.reserve ? 'R' : ''}${u.routing ? '!' : ''}(${Math.round(u.x)},${Math.round(u.y)})`).join(' ');
  console.log(`  t=${b.t.toFixed(0)} att: ${row('att')}\n        def: ${row('def')}`);
};
console.log(`${C(duke).name} (${b.units.filter(u=>u.side==='att').length} units) vs ${C(tou).name} (${b.units.filter(u=>u.side==='def').length} units)`);
snap();
let lastSnap = 0;
while (!b.done) {
  b.step(0.05);
  for (const f of [...b.feed].reverse()) if (!seen.has(f)) { seen.add(f); console.log(`[${b.t.toFixed(1)}s] ${f}`); }
  if (b.t - lastSnap > 30) { lastSnap = b.t; snap(); }
}
console.log('winner', result.winner, 'losses', result.attLoss, result.defLoss, result.outcomes.map((o: any) => `${C(o.lord).name}:${o.fate}`).join(', '));

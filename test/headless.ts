(globalThis as any).DEBUG_HIER = true;
import { newGame } from '../src/setup';
import { G } from '../src/core';
import { endSeason } from '../src/sim';
import { applyBattle, autoResolve } from '../src/war';
import { dateStr } from '../src/model';
const seed = +(process.argv[2] ?? 7);
newGame(seed, process.argv[3] ?? 'w9');
const years = +(process.argv[4] ?? 50);
const all: typeof G.log = []; const seen = new Set<object>();
const collect = () => { for (const e of G.log) if (!seen.has(e)) { seen.add(e); all.push(e); } };
for (let i = 0; i < years * 4 && !G.over; i++) {
  collect();
  G.decisions = [];
  if (G.pendingBattle) { const pb = G.pendingBattle; G.pendingBattle = undefined; applyBattle(pb, autoResolve(pb)); }
  endSeason();
}
const strip = (s: string) => s.replace(/\[\[\d+\|([^\]]+)\]\]/g, '$1').replace(/\{\{\d+\|([^}]+)\}\}/g, '$1');
const only = process.argv[5];
collect();
for (const e of all) if (!only || only.split(',').includes(e.kind)) console.log(dateStr(e.t).padEnd(12), e.kind.padEnd(8), strip(e.text), e.why ? '\n' + e.why.map(w => '              · ' + strip(w)).join('\n') : '');
const counts: Record<string, number> = {};
for (const a of G.acts) counts[a.base] = (counts[a.base] ?? 0) + 1;
console.log('\nACTS', JSON.stringify(counts));
console.log('alive', Object.values(G.chars).filter(c => c.alive).length, 'titles', G.titles.map(t => t.name + ':' + (t.holder ? G.chars[t.holder].name + ' ' + G.houses[G.chars[t.holder].house].name : '-')).join(' | '));
console.log('over', G.over, 'player', G.chars[G.player].name);

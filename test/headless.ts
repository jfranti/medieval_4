(globalThis as any).DEBUG_HIER = true;
import { newGame } from '../src/setup';
import { G, houseHead, isLanded } from '../src/core';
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

// bloc structure: connected groups of ruling houses through treaties stronger than 0.3
{
  const ts = (G.treaties ?? []).filter(t => t.strength > 0.3);
  const ruling = new Set(Object.values(G.houses).map(h => houseHead(h.id)).filter(c => c && isLanded(c)).map(c => c!.house));
  const adj = new Map<number, number[]>(); for (const t of ts) { if (!ruling.has(t.a) || !ruling.has(t.b)) continue; (adj.get(t.a) ?? adj.set(t.a, []).get(t.a)!).push(t.b); (adj.get(t.b) ?? adj.set(t.b, []).get(t.b)!).push(t.a); }
  const seen = new Set<number>(); const sizes: number[] = [];
  for (const h of adj.keys()) { if (seen.has(h)) continue; let n = 0; const st = [h]; seen.add(h); while (st.length) { const x = st.pop()!; n++; for (const y of adj.get(x)!) if (!seen.has(y)) { seen.add(y); st.push(y); } } sizes.push(n); }
  console.log('TREATIES', (G.treaties ?? []).length, 'strong', ts.length, 'ruling houses', ruling.size, 'blocs', sizes.sort((a, b) => b - a).join(','));
}

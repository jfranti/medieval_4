import { newGame } from '../src/setup';
import { G } from '../src/core';
import { endSeason } from '../src/sim';
newGame(11, 'hu7');
for (let i = 0; i < 400; i++) {
  G.decisions = []; G.pendingBattle = undefined;
  const t = Date.now(); endSeason();
  if (i % 20 === 0) console.log('year', 1125 + i / 4, 'ms', Date.now() - t, 'alive', Object.values(G.chars).filter(c => c.alive).length, 'chars', Object.keys(G.chars).length);
}

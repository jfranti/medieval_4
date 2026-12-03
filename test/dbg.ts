import { newGame } from '../src/setup';
import { G, C, realmCounties, countyLevy } from '../src/core';
import * as A from '../src/actions';
newGame(7, 'arn');
const f = Object.values(G.chars).find(c => c.name === 'Foulques')!;
console.log(f.claims, A.warTargets(f.id), realmCounties(f.id).map(k=>k.seat), A.canAct(f), f.prisonerOf);
import { endSeason } from '../src/sim';
for (let i=0;i<12;i++){ endSeason(); }
console.log(G.wars.length, G.log.filter(l=>l.kind!=='politics').slice(0,10).map(l=>l.text));
console.log(G.acts.filter(a=>a.actor===f.id).map(a=>a.act));

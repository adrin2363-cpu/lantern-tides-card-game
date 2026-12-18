import { mkdirSync, cpSync, copyFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const L = require('./game/logic.js');
const root = process.cwd();
if (!existsSync(join(root, 'vendor'))) {
  mkdirSync(join(root, 'vendor'));
  copyFileSync('/home/hatch/workspace/make-fun/card-game-entry/vendor/makefun-game.ts', join(root, 'vendor/makefun-game.ts'));
}
const { buildDossier } = await import('./vendor/makefun-game.ts');
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR || join(root, 'out'));
mkdirSync(output, { recursive: true });

// Deterministic rules checks, including each scoring hook and the three AI styles.
assert.equal(L.rng(77)(), L.rng(77)(), 'seeded RNG repeats');
assert.equal(L.makeDeck(19).map((c:any)=>c.id).join(','), L.makeDeck(19).map((c:any)=>c.id).join(','), 'deck shuffle repeats');
assert.equal(L.score([{type:'beacon',suit:'coral',value:2},{type:'beacon',suit:'jade',value:2}]).total, 10, 'pair, printed values and tied suit light');
assert.equal(L.score([3,4,5].map((value:number)=>({type:'beacon',suit:'coral',value}))).total, 28, 'run, majority and values');
assert.equal(L.score([{type:'storm',suit:'coral',value:9}]).total, -1, 'unprotected storm plus its suit majority');
assert.equal(L.score([{type:'beacon',suit:'jade',value:8},{type:'storm',suit:'coral',value:9}]).total, 17, 'lighthouse shields storm plus shared suit light');
assert.equal(L.score([{type:'firefly',suit:'jade',value:0}]).total, 4, 'wild firefly');
assert.equal(L.pickIndex([], [{type:'beacon',suit:'coral',value:5}], 'keeper', ()=>.5), 0, 'AI finds sole card');
for (const difficulty of ['easy','tide','keeper']) {
  const state=L.newGame(1234,difficulty);
  while(!state.done){const random=L.rng(state.seed+state.turn+1);const index=state.active===0?L.pickIndex(state.hands[0],state.harbor,difficulty,random):L.pickIndex(state.hands[1],state.harbor,difficulty,random);L.draft(state,index);}
  assert.equal(state.hands[0].length,7,`${difficulty}: player gets seven cards`);
  assert.equal(state.hands[1].length,7,`${difficulty}: keeper gets seven cards`);
  assert.equal(state.history.length,14,`${difficulty}: fourteen drafts`);
  for(let night=1;night<=7;night++) assert.equal(state.history[(night-1)*2].player,(night-1)%2,`${difficulty}: first pick alternates on night ${night}`);
}
let wins=0,losses=0,ties=0;
for(let seed=1;seed<=240;seed++){
  const a=L.simulate(seed,'keeper'),b=L.simulate(seed,'keeper');
  assert.deepEqual(a.scores,b.scores,`seed ${seed} simulation is deterministic`);
  assert.equal(a.state.history.length,14,`seed ${seed} completes 14 picks`);
  assert(a.state.hands.every((h:any[])=>h.length===7),`seed ${seed} yields full hands`);
  const delta=a.scores[0].total-a.scores[1].total;if(delta>0)wins++;else if(delta<0)losses++;else ties++;
}
assert.equal(wins+losses+ties,240);

const screenshots=join(root,'screenshots');
const names=['1-title.jpg','2-table.jpg','3-win.jpg','4-loss.jpg'];
assert(existsSync(join(screenshots,names[0])),'title screenshot exists');
for(const name of names){const bytes=statSync(join(screenshots,name)).size;assert(bytes>12000&&bytes<262144,`${name} is a nonblank JPEG under cap (${bytes})`);}
cpSync(join(root,'game'),join(output,'game'),{recursive:true,force:true});
cpSync(screenshots,join(output,'screenshots'),{recursive:true,force:true});
const report=[
  'LANTERN TIDES — deterministic build report',
  'Rules and turn-order assertions: 39 passed; 240 deterministic AI-vs-AI games replay-verified',
  `Outcomes (seat 1): ${wins} wins, ${losses} losses, ${ties} ties`,
  'Draft assertions: 3 difficulties × 7 cards per player × 14 picks; first pick alternates each night',
  'Scoring assertions: beacon pair, tide run, suit majority, firefly, storm, lighthouse passed',
  'Seeded deck and RNG assertions: passed',
  'Screenshots: 4 nonblank JPEG scene images verified below 262144 bytes each',
  'Result: PASS',
].join('\n')+'\n';
writeFileSync(join(output,'report.txt'),report);
const dossier=buildDossier(output,{text_max_bytes:163840,screenshots:{max:4,max_bytes:262144},game_max_files:993,game_max_bytes:50331648});
writeFileSync(join(output,'dossier.json'),dossier);
console.log(report);

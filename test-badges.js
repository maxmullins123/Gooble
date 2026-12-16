const assert=require('node:assert/strict'), Game=require('./simulation'), {badge}=require('./rules');
const make=(attrs={})=>({h:76,w:210,span:78,attrs});
const zones=[64,65,76,87,94,99].map(three=>{const g=new Game(make({three}),make());Object.assign(g.players[0],{x:0,z:8.2});Object.assign(g.players[1],{x:6,z:8.2});return {tier:badge(g.players[0].build,'Deep Range'),...g.zone(0)};});
assert.deepEqual(zones.map(z=>z.tier),[0,1,2,3,4,5]);for(let i=1;i<zones.length;i++)assert(zones[i].half>zones[i-1].half);assert(zones[1].half-zones[0].half>.01);
const guards=[50,65,78,85].map(vertical=>{const g=new Game(make({dunk:85}),make({block:99,vertical}));return g.posterWindow(1,0);});for(let i=1;i<guards.length;i++){assert(guards[i].half>guards[i-1].half);assert(guards[i].chance>=guards[i-1].chance);}
console.log('PASS: badge thresholds, progressive shot timing windows, and stronger poster defense across Rim Protector tiers');

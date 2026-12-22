const assert=require('node:assert/strict');const Game=require('./simulation');const {validate,defaults}=require('./rules');
const b={h:74,w:190,span:77,attrs:defaults},g=new Game(b,b);const tick=(s)=>{for(let i=0;i<Math.round(s*60);i++)g.tick(1/60);};
assert.equal(g.owner,0);const start=g.players[0].x;g.input(0,'d',true);tick(.5);g.input(0,'d',false);tick(.2);assert(g.players[0].x>start+1);g.players[1].x=g.players[0].x+.68;g.players[1].z=g.players[0].z;const tight=g.zone(0);g.players[1].x=-6;const open=g.zone(0);assert(tight.c>open.c&&tight.half<open.half);g.input(0,' ',true);tick(.57);g.input(0,' ',false);assert.equal(g.phase,'flight');assert.equal(g.shot.perfect,true);tick(1.6);assert(g.score[0]>=2);tick(1);assert.equal(g.owner,1);assert.equal(g.snapshot().score[0],g.score[0]);g.players[0].x=g.players[1].x+.8;g.players[0].z=g.players[1].z;g.input(0,'j',true);assert(g.players[0].reach>0);g.input(1,'j',true);assert(g.players[0].reachCounter);const old=Math.random;Math.random=()=>0;tick(.25);Math.random=old;assert(g.players[0].stun>0);assert.equal(g.contest(1),0);const max=validate({h:87,w:300,span:95,attrs:Object.fromEntries(Object.keys(defaults).map(k=>[k,99]))});assert(max.attrs.speed<99);console.log('PASS: movement, contest window, shot timing, score, possession, ankle breaker, build validation');
for(const n of [4,6]){const match=new Game(...Array(n).fill(b));const p=match.players[0];Object.assign(p,{x:0,z:8});Object.assign(match.players[1],{x:1,z:8});Object.assign(match.players[2],{x:3,z:8});if(n===6)Object.assign(match.players[4],{x:-1,z:8});match.input(0,'d',true);match.input(0,'i',true);assert.equal(match.phase,'pass');assert.equal(match.passData.to,2);match.input(0,'d',false);for(let i=0;i<60;i++)match.tick(1/60);assert.equal(match.owner,2);assert.equal(match.phase,'held');}
const directional=new Game(...Array(6).fill(b));Object.assign(directional.players[0],{x:0,z:8,face:-Math.PI/2});Object.assign(directional.players[2],{x:1,z:8});Object.assign(directional.players[4],{x:-3,z:8});directional.input(0,'i',true);assert.equal(directional.passData.to,4);const solo=new Game(b,b);solo.input(0,'i',true);assert.equal(solo.phase,'held');console.log('PASS: I-key directional passing, closest teammate in direction, standing facing fallback, opponent exclusion, 2v2 and 3v3, no pass in 1v1');
const sprint=new Game(b,b),walk=new Game(b,b);for(const m of [sprint,walk])m.input(0,'d',true);sprint.input(0,'shift',true);for(let i=0;i<30;i++){sprint.tick(1/60);walk.tick(1/60);}assert(sprint.players[0].x>walk.players[0].x*1.25);
const setupScreen=()=>{const m=new Game(b,b,b,b);Object.assign(m.players[0],{x:-3,z:8});Object.assign(m.players[2],{x:0,z:7});Object.assign(m.players[1],{x:.82,z:7});Object.assign(m.players[3],{x:5,z:12});return m;};const screen=setupScreen();screen.input(2,'o',true);screen.tick(1/60);assert(screen.players[2].screen);assert(screen.players[1].screenCooldown>0);assert.equal(screen.owner,0);const moving=setupScreen();moving.input(2,'o',true);moving.input(2,'d',true);moving.tick(1/60);assert.equal(moving.players[moving.owner].team,1);assert(moving.notice[0].includes('MOVING SCREEN'));const dunk=new Game({...b,attrs:{...defaults,dunk:85,vertical:80},appearance:{dunkStyle:'tomahawk'}},b);Object.assign(dunk.players[0],{x:0,z:2.7});Object.assign(dunk.players[1],{x:5,z:6});assert(dunk.players[0].build.attrs.dunk>=65);dunk.input(0,'shift',true);dunk.shoot(0,.76);assert(dunk.shot.dunk);assert(dunk.players[0].dunking);assert.equal(dunk.snapshot().players[0].dunkStyle,'tomahawk');for(let i=0;i<50;i++)dunk.tick(1/60);assert.equal(dunk.score[0],2);console.log('PASS: sprint speed, stationary screen, moving screen turnover, dunk animation state and scoring');


// Test the actual hold and release path, including the exact green boundaries.
for(const count of [2,4,6]){
 for(const close of [false,true]){
  const match=new Game(...Array(count).fill(b));
  for(let i=1;i<count;i++)Object.assign(match.players[i],{x:5,z:2+i});
  const guard=match.players[0],seconds=close?.60:.75;
  const setup=()=>{match.reset(0);match.clear(0);Object.assign(guard,{x:0,z:close?3:8.3});for(let i=1;i<count;i++)Object.assign(match.players[i],{x:5,z:2+i});};
  setup();const zone=match.zone(0);
  for(const offset of [-1.1,-.9,0,.9,1.1]){
   setup();match.input(0,' ',true);assert.equal(guard.chargeTime,seconds);
   const elapsed=seconds*(zone.mid+offset*zone.half);
   for(let step=0;step<60;step++)match.tick(elapsed/60);
   match.input(0,' ',false);assert.equal(match.shot.perfect,Math.abs(offset)<1);
  }
  setup();match.input(0,' ',true);for(let step=0;step<48;step++)match.tick(1/60);match.input(0,' ',false);assert(!match.shot.perfect);
 }
}
console.log('PASS: quick release on jumpers and layups, both sides of green, late holds, 2/4/6 players');

for(const direction of ['','a','d','s','w']){
 const m=new Game(b,b),w=m.players[0],x=w.x,z=w.z;
 m.input(0,'h',true);assert.equal(w.charge,null);m.input(0,'h',false);
 if(direction)m.input(0,direction,true);
 m.input(0,' ',true);for(let i=0;i<5;i++)m.tick(1/60);m.input(0,' ',false);
 assert.equal(m.phase,'held');assert.equal(m.owner,0);assert(m.snapshot().players[0].fake>0);
 if(direction)m.input(0,direction,false);
 for(let i=0;i<22;i++)m.tick(1/60);
 if(!direction)assert(w.x===x&&w.z===z);
 if(direction==='a')assert(w.x<x-.6);
 if(direction==='d')assert(w.x>x+.6);
 if(direction==='s')assert(w.z>z+.8);
 if(direction==='w')assert(w.z<z-.5);
 m.input(0,' ',true);for(let i=0;i<34;i++)m.tick(1/60);m.input(0,' ',false);
 assert(m.shot.perfect);
}
console.log('PASS: pump fakes, directional plants, follow-up shots');

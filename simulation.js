const {validate,badge,clamp}=require('./rules');
const hoop={x:0,z:1.38,y:3.05},dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),lerp=(a,b,t)=>a+(b-a)*t;
function player(b,i){
  return {
    build:validate(b),x:0,z:0,vx:0,vz:0,face:0,...appearance(b),team:i%2,number:i+1,
    jump:0,jumpDur:.65,move:0,hand:1,dribble:0,moveType:'',cool:0,block:0,steal:0,rebound:0,
    reach:0,reachCounter:false,stun:0,stunMax:1,stunSide:1,keys:new Set(),fake:0,charge:null,lastJ:-10,
    screen:false,screenMoving:false,screenCooldown:0,dunking:false,posterPose:false,chase:false
  };
}
const color=(v,d)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
const DUNK_STYLES=['twoHand','oneHand','tomahawk','windmill','cockback','cradle'];
const appearance=b=>({
  skin:color(b?.appearance?.skin,'#a1a9ae'),shirt:color(b?.appearance?.shirt,'#c8ef74'),shorts:color(b?.appearance?.shorts,'#293a40'),shoes:color(b?.appearance?.shoes,'#dbe2dd'),
  hair:['bald','buzz','curly','afro','fade'].includes(b?.appearance?.hair)?b.appearance.hair:'bald',
  hairColor:color(b?.appearance?.hairColor,'#211710'),
  dunkStyle:DUNK_STYLES.includes(b?.appearance?.dunkStyle)?b.appearance.dunkStyle:'twoHand'
});
const rating=(p,k)=>p.build.attrs[k],tier=(p,k)=>badge(p.build,k);

// Motion is integrated in court units. Use the same response curve on both courts.
// Read the direction on release. Carry a recently released movement key
// through the tap so a moving player can plant without a held direction.
function pumpFake(w,held){
  let dx=+held.has('d')-+held.has('a'),dz=+held.has('s')-+held.has('w');
  if(!dx&&!dz&&Math.hypot(w.vx,w.vz)>.85){dx=w.vx;dz=w.vz}
  const len=Math.hypot(dx,dz)||1;
  w.fake=.34;w.fakeX=dx/len;w.fakeZ=dz/len;
  w.move=0;w.dribble=0;
  w.vx=w.fakeX*5.6;w.vz=w.fakeZ*(dz>0?6.25:4.8);
}
function plantFake(w,dt){
  const time=Math.min(dt,w.fake),a=1-w.fake/.34;
  w.fake=Math.max(0,w.fake-time);
  const b=1-w.fake/.34;
  const stride=ease(b)-ease(a);
  function ease(x){return 1-(1-x)**2.35}
  w.x=clamp(w.x+w.fakeX*.87*stride,-7,7);
  w.z=clamp(w.z+w.fakeZ*(w.fakeZ>0?1.08:.68)*stride,.7,13.6);
  w.vx=w.fakeX*5.6*(1-b);w.vz=w.fakeZ*5.6*(1-b);
  w.face=Math.atan2(-w.x,w.z-hoop.z);
  w.dribble=0;
}
function drive(w,dx,dz,speed,dt,agility){
  if(w.fake>0&&w.stun<=0){plantFake(w,dt);return;}
  if(w.stun>0){
    w.vx*=Math.exp(-4.2*dt);w.vz*=Math.exp(-4.2*dt);
  }else{
    const step=w.moveType==='STEPBACK',elapsed=(step?.40:.34)-w.move;
    const burst=w.move>0&&elapsed<(step?.19:.105);
    if(burst){
      const friction=Math.exp(-2.25*dt);
      w.vx*=friction;w.vz*=friction;
    }else{
      const braking=!dx&&!dz,cut=dx*w.vx+dz*w.vz<0;
      const rate=(braking?32:cut?30:19)+(agility-60)*.17;
      const response=1-Math.exp(-rate*dt);
      w.vx+=(dx*speed-w.vx)*response;w.vz+=(dz*speed-w.vz)*response;
    }
  }
  w.x=clamp(w.x+w.vx*dt,-7,7);w.z=clamp(w.z+w.vz*dt,.7,13.6);
  if(Math.hypot(w.vx,w.vz)>.2)w.face=Math.atan2(w.vx,-w.vz);
}
function cutBurst(w,keys,type,burst){
  const side=+keys.has('d')-+keys.has('a'),forward=+keys.has('s')-+keys.has('w');
  const x=side||w.hand,z=forward*.72,v=(type==='TWEEN'?7.8:7.1)*burst/Math.hypot(x,z);
  w.vx=x*v;w.vz=z*v;
}
class Game {
 constructor(...builds){this.players=builds.map(player);this.score=[0,0];this.now=0;this.notice=this.players.map(()=> '');this.noticeTime=0;this.ball={x:0,y:1,z:8.5};this.lastShotWho=0;this.winner=null;this.reset(0);}
 say(a,b=a,d=1.2){this.notice=this.players.map(p=>p.team===0?a:b);this.noticeTime=d;}
 sayFor(i,a,b,d=1.2){this.say(...(this.players[i].team?[b,a]:[a,b]),d);}
 enemy(i){return this.players.map((p,j)=>j).filter(j=>this.players[j].team!==this.players[i].team);}
 opponent(i){return this.enemy(i).sort((a,b)=>dist(this.players[i],this.players[a])-dist(this.players[i],this.players[b]))[0];}
 teammate(i){return this.players.map((p,j)=>j).filter(j=>j!==i&&this.players[j].team===this.players[i].team);}
 reset(i){
  this.owner=i;this.phase='held';this.clock=24;this.shot=null;this.loose=null;this.resetDelay=0;
  for(let j=0;j<this.players.length;j++)Object.assign(this.players[j],{
    x:j===i?0:Math.floor(j/2)===0?.25:(Math.floor(j/2)===1?-3.6:3.6),
    z:j===i?8.5:this.players[j].team===this.players[i].team?9.8:6.5,
    vx:0,vz:0,fake:0,jump:0,block:0,steal:0,rebound:0,cool:0,move:0,reach:0,reachCounter:false,stun:0,
    fake:0,charge:null,lastJ:-10,screen:false,screenMoving:false,screenCooldown:0,dunking:false,posterPose:false,chase:false
  });
  this.sayFor(i,'YOUR BALL','OPPONENT BALL');
 }
 take(i){this.owner=i;this.phase='held';this.clock=24;this.shot=this.loose=null;for(const p of this.players){p.fake=0;p.charge=null;p.reach=0;p.reachCounter=false;p.lastJ=-10;p.stun=0;p.posterPose=false;}this.sayFor(i,'YOUR BALL','OPPONENT BALL');}
 contest(i){
  const p=this.players[i];
  return Math.max(0,...this.enemy(i).map(j=>{
    const a=this.players[j];if(a.stun>0)return 0;
    const d=dist(p,a),inside=dist(p,hoop)<2.8,r=rating(a,inside?'interior':'perimeter')+tier(a,inside?'Paint Guardian':'On-Ball Stopper')*3.2,reach=2.7+(r-80)*.018,prox=clamp((reach-d)/(reach-.68),0,1);
    return clamp(prox*(a.keys.has('h')?1:.78)*(.85+r/500)+(a.block>0?.13*prox:0),0,1);
  }));
 }
 zone(i){
  const p=this.players[i],b=p.build.attrs,c=this.contest(i),d=dist(p,hoop),r=p.keys.has('shift')&&d<2.4&&b.dunk>=65&&b.vertical>=50?b.dunk:d<1.35?Math.max(b.close,b.standing*.9+b.strength*.1):d<2.4?Math.max(b.layup,b.dunk*.85+b.vertical*.15):d<6.75?b.mid:b.three;
  const boost=p.keys.has('shift')&&d<2.4&&b.dunk>=65&&b.vertical>=50?tier(p,'Rim Attacker'):d<1.35?(b.close>=b.standing*.9+b.strength*.1?tier(p,'Paint Touch'):tier(p,'Standing Power')):d<2.4?tier(p,'Layup Artist'):d<6.75?tier(p,'Midrange Ace'):tier(p,'Deep Range');
  const base=.032+(r-60)*.00085+boost*.0095+c*tier(p,'Contest Finisher')*.005;
  return {mid:.76,half:clamp(base*(1-(.87-(d>=2.4?tier(p,'Contest Finisher')*.055:0))*c)-Math.max(0,d-6.75)*.006,.024,.115),c,d,rating:r,boost};
 }
 posterWindow(defIdx,atkIdx){
  const d=this.players[defIdx],a=this.players[atkIdx];
  const styleShift={twoHand:0,oneHand:.01,tomahawk:.025,windmill:.045,cockback:.035,cradle:.015}[a.dunkStyle||'twoHand']||0;
  const mid=clamp(.53+styleShift,.46,.66);
  const half=clamp(.05+(rating(d,'block')-70)*.0015+(rating(d,'vertical')-60)*.0009+tier(d,'Rim Protector')*.009-(rating(a,'dunk')-80)*.0005,.04,.18);
  const chance=clamp(.24+(rating(d,'block')-65)*.012+(rating(d,'vertical')-55)*.008+tier(d,'Rim Protector')*.075-(rating(a,'dunk')-75)*.007,.12,.97);
  return {mid,half,dur:.38,chance};
 }
 input(i,k,down){
  if(this.winner!==null)return;const p=this.players[i];if(!['w','a','s','d','j','k','h',' ','i','shift','o'].includes(k))return;
  if(!down){p.keys.delete(k);if(k===' '&&p.charge!==null){
    const t=p.charge;p.charge=null;
    if(this.phase==='held'&&this.owner===i&&p.stun<=0){
      if(t*p.chargeTime<=.18){pumpFake(p,p.keys);this.sayFor(i,'PUMP FAKE','',.38);}
      else this.shoot(i,t);
    }
  }return;}
  if(p.keys.has(k))return;p.keys.add(k);const own=this.phase==='held'&&this.owner===i;
  if(k===' '&&own&&p.stun<=0){p.fake=0;p.charge=0;p.chargeTime=dist(p,hoop)<2.4?.60:.75;}
  if(k==='i'&&own&&p.stun<=0)this.pass(i);
  if(k==='j'){if(own){if(this.now-p.lastJ<.29){this.move(i,'TWEEN');p.lastJ=-10;}else{this.move(i,'CROSSOVER');p.lastJ=this.now;}}else this.reach(i);}
  if(k==='k'){if(own)this.move(i,'STEPBACK');else this.jump(i,'rebound');}
  if(k===' '&&!own){if(!this.posterBlock(i)&&!this.chaseJump(i))this.jump(i,'block');}
 }
 pass(i){const p=this.players[i],mates=this.teammate(i);if(!mates.length||this.owner!==i||this.phase!=='held')return;let dx=+p.keys.has('d')-+p.keys.has('a'),dz=+p.keys.has('s')-+p.keys.has('w');if(!dx&&!dz){dx=Math.sin(p.face);dz=-Math.cos(p.face);}const len=Math.hypot(dx,dz)||1;const inDirection=j=>{const q=this.players[j],d=dist(p,q)||1;return ((q.x-p.x)*dx+(q.z-p.z)*dz)/(len*d)>=Math.cos(Math.PI/3);};const candidates=mates.filter(inDirection);const target=(candidates.length?candidates:mates).sort((a,b)=>dist(p,this.players[a])-dist(p,this.players[b]))[0];const end=this.players[target],start={...this.ball};p.fake=0;p.charge=null;this.passData={from:i,to:target,t:0,dur:clamp(dist(p,end)/(9+rating(p,'pass')*.065+tier(p,'Floor General')*.85),.2,.8),start};this.phase='pass';this.sayFor(i,'PASS','OPPONENT PASS',.6);}
 clear(i){this.players[i].keys.clear();this.players[i].charge=null;this.players[i].fake=0;}
 jump(i,type){const p=this.players[i];if(p.jump>0||p.stun>0)return;p.jump=p.jumpDur=.65;p[type]=.65;}
 chaseJump(i){
  const s=this.shot,p=this.players[i];if(this.phase!=='flight'||!s||p.team===this.players[s.who].team||p.jump>0||p.stun>0||dist(s.start,hoop)>4.5||s.t/s.dur>.72||!p.keys.has('shift')||rating(p,'block')<55||rating(p,'vertical')<50)return false;
  const d=dist(p,hoop),a=dist(s.start,hoop),speed=Math.hypot(p.vx,p.vz),toward=(-p.x*p.vx+(hoop.z-p.z)*p.vz)/Math.max(.1,d);
  if(d<a+.25||d>a+3||dist(p,this.ball)>3||speed<2.5||toward<1.8)return false;
  p.chase=true;p.jump=p.jumpDur=.72;p.block=.72;return true;
 }
 chaseHit(i,s,t){const p=this.players[i],progress=1-p.jump/p.jumpDur;if(!p.chase||p.block<=0||p.stun>0||progress<.16||progress>.78||t>.82)return false;const reach=.87+(rating(p,'block')-55)*.012+tier(p,'Rim Protector')*.11;const height=1.85*p.build.h/75+Math.sin(Math.PI*progress)*(.80+(rating(p,'vertical')-50)*.012)+.55;return dist(p,this.ball)<reach&&this.ball.y<=height&&this.ball.y>1.5;}
 move(i,type){const p=this.players[i];if(this.phase!=='held'||this.owner!==i||p.stun>0||(p.cool>0&&type!=='TWEEN'))return;const h=rating(p,'handle'),burst=.77+(h-60)*.009+tier(p,'Quick Burst')*.075;p.fake=0;p.hand*=-1;p.moveType=type;p.move=type==='STEPBACK'?.4:.34;p.cool=clamp(.26-(h-60)*.003,.145,.29);p.dribble=0;if(type==='STEPBACK'){const dx=p.x,dz=p.z-hoop.z,n=Math.hypot(dx,dz)||1;p.vx=dx/n*9.35*burst;p.vz=dz/n*9.35*burst;}else{cutBurst(p,p.keys,type,burst);}for(const j of this.enemy(i)){const a=this.players[j];if(a.reach>0&&dist(p,a)<1.75)a.reachCounter=true;}this.sayFor(i,type,'OPPONENT '+type,.65);}
 reach(i){const p=this.players[i],a=this.players[this.owner];if(p.steal>0||p.stun>0||this.phase!=='held'||p.team===a.team)return;p.steal=.72;if(dist(p,a)>1.45){this.sayFor(i,'OUT OF REACH','MISSED REACH',.6);return;}p.reach=.24;p.reachCounter=a.move>0;this.sayFor(i,'STEAL ATTEMPT','DEFENDER REACHING',.55);}
 resolve(i){const p=this.players[i],a=this.players[this.owner];if(this.phase!=='held'||p.team===a.team||p.stun>0)return;const counter=p.reachCounter;p.reachCounter=false;const h=rating(a,'handle'),chance=h<80?0:clamp(.22+(h-80)*.028+tier(a,'Ankle Artist')*.065-(rating(p,'perimeter')-80)*.008,.08,.82);if(counter&&Math.random()<chance){p.stun=p.stunMax=.85+(h-80)*.025+tier(a,'Ankle Artist')*.07;p.stunSide=a.hand;p.vx=p.stunSide*1.2;p.vz=0;p.move=p.block=p.steal=0;p.charge=null;p.cool=Math.max(p.cool,p.stun+.4);this.sayFor(this.owner,'ANKLE BREAKER!','ANKLES BROKEN!',1.4);return;}if(dist(p,a)>1.35){this.sayFor(i,'MISSED REACH','MISSED REACH',.55);return;}const steal=clamp((p.keys.has('h')?.50:.37)+(rating(p,'steal')+tier(p,'Pickpocket')*4.5-75)*.009-(h-75)*.009-tier(a,'Ball Security')*.055-(counter?.20:0),.06,.82);if(Math.random()<steal){this.take(i);this.sayFor(i,'STEAL!','BALL STOLEN');}}
 selectPosterDefender(i,c,dunk){
  if(!dunk||c<.16)return null;
  const near=this.enemy(i).map(j=>({j,d:dist(this.players[i],this.players[j])})).filter(v=>v.d<1.85).sort((a,b)=>a.d-b.d)[0];
  return near?near.j:null;
 }
 shoot(i,timing){
  const p=this.players[i];if(this.phase!=='held'||this.owner!==i||p.stun>0)return;
  const z=this.zone(i),{c,d}=z,dunk=p.keys.has('shift')&&d<2.4&&rating(p,'dunk')>=65&&rating(p,'vertical')>=50,err=Math.abs(timing-z.mid),perfect=err<=z.half,chance=clamp(.48+(z.rating-75)*.009-err*2.65-c*.56+z.boost*.025-Math.max(0,d-6.75)*.065,.015,.82),made=perfect?d<10.8:Math.random()<(dunk?clamp(.62+(rating(p,'dunk')-65)*.009-c*.65-err*1.4+z.boost*.025,.02,.88):chance);
  this.lastShotWho=i;const missSide=Math.random()<.5?-1:1,posterDef=this.selectPosterDefender(i,c,dunk),poster=posterDef!==null?this.posterWindow(posterDef,i):null;
  this.shot={who:i,points:d>=6.75?3:2,t:0,layup:!dunk&&d<2.4,dur:dunk?.72:d<2.4?.62:clamp(.48+d*.072,.74,1.2),start:{x:p.x,y:2.05,z:p.z},end:{x:made?0:missSide*(.37+Math.random()*.35),y:3.05,z:made?hoop.z:hoop.z+(Math.random()-.5)*.75},height:dunk?.55:d<2.4?.62:1.04+d*.15,made,perfect,dunk,posterDef,posterMid:poster?.mid??null,posterHalf:poster?.half??null,posterDur:poster?.dur??0,posterChance:poster?.chance??0,posterTried:false,posterSuccess:false,posterBy:null,posterLabel:dunk&&posterDef!==null};
  this.phase='flight';p.charge=null;p.dunking=dunk;p.posterPose=!!(dunk&&posterDef!==null);p.jump=p.jumpDur=dunk?.72:.45;if(dunk)p.face=Math.atan2(-p.x,p.z-hoop.z);
  this.sayFor(i,(dunk?'DUNK · ':d<2.4?'LAYUP · ':'')+(perfect?'GREEN RELEASE':timing<z.mid?'EARLY':'LATE')+(perfect?'':' '+Math.round(err*(p.chargeTime||.75)*1000)+(timing>=1?'+':'')+' ms')+' · '+Math.round(c*100)+'% CONTEST','OPPONENT SHOT · '+Math.round(c*100)+'% CONTEST',1.3);
 }
 posterBlock(i){
  const s=this.shot;if(this.phase!=='flight'||!s?.dunk||s.posterDef!==i||s.posterTried)return false;
  const p=this.players[i];this.jump(i,'block');s.posterTried=true;const progress=clamp(s.t/(s.posterDur||.38),0,1),timed=Math.abs(progress-s.posterMid)<=s.posterHalf;
  if(timed&&Math.random()<s.posterChance){s.posterSuccess=true;s.posterBy=i;this.sayFor(i,'POSTER BLOCK!','DUNK DENIED!',1.05);}else{this.sayFor(i,progress<s.posterMid?'EARLY BLOCK':'LATE BLOCK','DUNK CONTEST',.6);}return true;
 }
 drop(x,z,y,vx,vz,vy){this.phase='loose';this.shot=null;this.loose={x,z,y,vx,vz,vy,t:0};for(const p of this.players){p.charge=null;p.posterPose=false;}this.say('LOOSE BALL');}
 tick(dt){
  if(this.winner!==null)return;this.now+=dt;this.noticeTime=Math.max(0,this.noticeTime-dt);
  if(this.phase==='reset'){this.resetDelay-=dt;if(this.resetDelay<=0)this.reset(this.nextOwner);return;}
  for(let i=0;i<this.players.length;i++){
    const w=this.players[i];for(const f of ['jump','move','cool','block','steal','rebound','stun','screenCooldown'])w[f]=Math.max(0,w[f]-dt);if(w.jump===0){w.dunking=false;w.posterPose=false;w.chase=false;}w.dribble+=dt;if(w.reach>0){w.reach=Math.max(0,w.reach-dt);if(w.reach===0)this.resolve(i);}let dx=+w.keys.has('d')-+w.keys.has('a'),dz=+w.keys.has('s')-+w.keys.has('w');const n=Math.hypot(dx,dz);if(n>1){dx/=n;dz/=n;}const own=this.phase==='held'&&this.owner===i,guard=this.phase==='held'&&w.team!==this.players[this.owner].team&&w.keys.has('h'),baseSpeed=w.charge!==null?1.65:guard?3.76+(rating(w,'perimeter')-65)*.012+(rating(w,'agility')-65)*.012+tier(w,'On-Ball Stopper')*.12:4.18+(rating(w,own?'swb':'speed')-60)*.04;w.screen=this.phase==='held'&&this.owner!==i&&w.team===this.players[this.owner].team&&w.keys.has('o')&&w.stun<=0;w.screenMoving=w.screen&&n>0;const speed=w.screen?(w.screenMoving?1.35:0):baseSpeed*(w.keys.has('shift')&&!guard&&w.charge===null?1.38+(own?tier(w,'Quick Burst')*.025:0):1)*(w.screenCooldown>0?.38:1);drive(w,dx,dz,speed,dt,rating(w,'agility'));
  }
  for(let i=0;i<this.players.length;i++)for(let j=i+1;j<this.players.length;j++){
    const p=this.players[i],a=this.players[j];const dd=dist(p,a);
    if(dd<.9&&p.team!==a.team&&this.phase==='held'){
      const screen=p.screen?p:a.screen?a:null,def=screen===p?a:p;
      if(screen&&screen!==this.players[this.owner]){if(screen.screenMoving||Math.hypot(screen.vx,screen.vz)>.55){this.reset(this.opponent(this.owner));this.say('MOVING SCREEN · TURNOVER');return;}def.screenCooldown=.38+rating(screen,'strength')*.007;this.sayFor(this.owner,'SCREEN SET','SCREEN CONTACT',.5);}
    }
    if(dd<.68){const ux=dd?(p.x-a.x)/dd:1,uz=dd?(p.z-a.z)/dd:0,o=(.68-dd)*.5;p.x=clamp(p.x+ux*o,-7,7);p.z=clamp(p.z+uz*o,.7,13.6);a.x=clamp(a.x-ux*o,-7,7);a.z=clamp(a.z-uz*o,.7,13.6);}
  }
  if(this.phase==='held'){
    this.clock-=dt;if(this.clock<=0){this.reset(this.opponent(this.owner));this.say('SHOT CLOCK VIOLATION');return;}
    const w=this.players[this.owner];if(w.charge!==null)w.charge=Math.min(1,w.charge+dt/(w.chargeTime||.75));Object.assign(this.ball,{x:w.x+w.hand*.32,z:w.z-.12,y:w.fake>0?1.05+.62*Math.sin(w.fake/.34*Math.PI):w.charge!==null?1.55:.22+.85*Math.abs(Math.sin(w.dribble*8.6))});
  }
  else if(this.phase==='pass'){
    this.clock-=dt;if(this.clock<=0){this.reset(this.opponent(this.passData.from));this.say('SHOT CLOCK VIOLATION');return;}
    const s=this.passData,t=clamp((s.t+=dt)/s.dur,0,1),end=this.players[s.to];Object.assign(this.ball,{x:lerp(s.start.x,end.x,t),z:lerp(s.start.z,end.z,t),y:lerp(s.start.y,1.1,t)+Math.sin(t*Math.PI)*.3});
    const interceptor=this.enemy(s.from).find(i=>this.players[i].steal>0&&this.players[i].stun<=0&&dist(this.players[i],this.ball)<.6&&t>.1);
    if(interceptor!==undefined){this.take(interceptor);this.sayFor(interceptor,'INTERCEPTION','PASS INTERCEPTED');}
    else if(t>=1){this.owner=s.to;this.phase='held';this.sayFor(s.to,'YOUR BALL','OPPONENT BALL',.7);}
  }
  else if(this.phase==='flight'){
    const s=this.shot;s.t+=dt;const t=clamp(s.t/s.dur,0,1);
    if(s.dunk){const w=this.players[s.who],l=Math.sin(Math.PI*t*.5)*.84;w.x=lerp(s.start.x,0,l);w.z=lerp(s.start.z,hoop.z+.38,l);w.face=Math.atan2(-w.x,w.z-hoop.z);}
    Object.assign(this.ball,{x:lerp(s.start.x,s.end.x,t),z:lerp(s.start.z,s.end.z,t),y:lerp(s.start.y,s.end.y,t)+4*s.height*t*(1-t)});
    if(s.posterSuccess&&t>.16){const d=this.players[s.posterBy];this.drop(this.ball.x,this.ball.z,this.ball.y,(this.ball.x-d.x)*2,1.5,-1);this.sayFor(s.posterBy,'POSTER BLOCK!','DUNK DENIED!');return;}
    const chase=this.enemy(s.who).find(j=>this.chaseHit(j,s,t));if(chase!==undefined){const d=this.players[chase];this.drop(this.ball.x,this.ball.z,this.ball.y,(this.ball.x-d.x)*2,1.5,-1);this.sayFor(chase,'CHASEDOWN BLOCK!','CHASEDOWN DENIED!',1.4);return;}
    const di=this.enemy(s.who).find(j=>{const d=this.players[j];return !d.chase&&d.block>0&&dist(d,this.ball)<.85+(rating(d,'block')-60)*.009+tier(d,'Rim Protector')*.08;});
    if(t<.27&&di!==undefined&&this.ball.y<3.4){const d=this.players[di];this.drop(this.ball.x,this.ball.z,this.ball.y,(this.ball.x-d.x)*2,1.5,-1);this.sayFor(di,'BLOCK!','SHOT BLOCKED');return;}
    if(t>=1){
      this.players[s.who].posterPose=false;
      if(s.made){const team=this.players[s.who].team;this.score[team]+=s.points;if(this.score[team]>=11){this.winner=team;this.phase='finished';this.sayFor(s.who,'YOU WIN','OPPONENT WINS',5);}else{this.phase='reset';this.nextOwner=this.opponent(s.who);this.resetDelay=.58;const msg=s.dunk&&s.posterDef!==null?'POSTER DUNK · +'+s.points:'BUCKET · +'+s.points;this.sayFor(s.who,msg,s.dunk&&s.posterDef!==null?'POSTERED · +'+s.points:'OPPONENT SCORES · +'+s.points);}}
      else this.drop(s.end.x,s.end.z,2.95,(s.end.x>=0?1:-1)*1.6,2.4,1.5);
    }
  }
  else if(this.phase==='loose'){
    const b=this.loose;b.t+=dt;b.vy-=9.8*dt;b.y+=b.vy*dt;b.x+=b.vx*dt;b.z+=b.vz*dt;if(b.y<.14){b.y=.14;b.vy=Math.abs(b.vy)*.48;b.vx*=.65;b.vz*=.65;}if(Math.abs(b.x)>7){b.x=clamp(b.x,-7,7);b.vx*=-.45;}if(b.z<.5||b.z>13.8){b.z=clamp(b.z,.5,13.8);b.vz*=-.45;}Object.assign(this.ball,{x:b.x,y:b.y,z:b.z});
    const can=(w)=>{const off=w.team===this.players[this.lastShotWho].team,r=rating(w,off?'oreb':'dreb');return dist(w,b)<(w.rebound>0?1.1+(r-60)*.012+tier(w,off?'Offensive Glass':'Defensive Glass')*.085:.66)&&b.y<(w.rebound>0?2.55+(rating(w,'vertical')-60)*.013+(r-60)*.005+tier(w,off?'Offensive Glass':'Defensive Glass')*.07:1.15);};
    const near=this.players.map((w,i)=>i).sort((i,j)=>dist(this.players[i],b)-dist(this.players[j],b));const i=near.find(i=>can(this.players[i]));
    if(b.t>.18&&i!==undefined){this.take(i);this.sayFor(i,'REBOUND!','OPPONENT REBOUND');}else if(b.t>8)this.take(near[0]);
  }
 }
 snapshot(){return {pace:4,players:this.players.map(({keys,build,...p})=>({...p,guard:keys.has('h'),size:build.h/75})),score:this.score,owner:this.owner,phase:this.phase,clock:this.clock,ball:this.ball,shot:this.shot?{who:this.shot.who,layup:this.shot.layup,dunk:this.shot.dunk,t:this.shot.t,dur:this.shot.dur,posterDef:this.shot.posterDef,posterMid:this.shot.posterMid,posterHalf:this.shot.posterHalf,posterDur:this.shot.posterDur,posterTried:this.shot.posterTried,posterSuccess:this.shot.posterSuccess,posterBy:this.shot.posterBy}:null,notice:this.notice,noticeTime:this.noticeTime,zones:this.players.map((_,i)=>this.zone(i)),winner:this.winner};}
}
module.exports=Game;


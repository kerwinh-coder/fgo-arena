import Phaser from 'phaser';
import './style.css';
import { classMultiplier, type ClassName } from './game/rules';
import { createDrawQueue, cycleTroopCard, DEFAULT_DECK, drawCards, returnServantCard, type DeckConfig, validateDeck } from './game/deck';
import { applyShieldDamage, isCoreUnlocked } from './game/combat';
import { aiDecisionInterval, chooseThreatLane, scoreAiCard, type AiDifficulty } from './game/ai';
import { resolveTimeoutWinner } from './game/match';
import { regenerateMana } from './game/economy';


type Side = 0|1;
type CardDef = {id:string;name:string;kind:'troop'|'servant';cls:ClassName;cost:number;hp:number;damage:number;interval:number;range:number;speed:number;color:number;role:string;skill?:'shield'|'heal'|'burst'};
type Unit = {id:number;owner:Side;card:CardDef;lane:0|1;x:number;y:number;hp:number;maxHp:number;shield:number;shieldTime:number;attackCd:number;skillCd:number;np:number;damageBonus:number;targetId:string|null};
type Tower = {id:string;owner:Side;lane:0|1|'core';x:number;y:number;hp:number;maxHp:number;cd:number};
type Player = {mana:number;hand:string[];queue:string[];servants:Record<string,number>};
type Target = {kind:'unit';id:string;x:number;y:number;unit:Unit}|{kind:'tower';id:string;x:number;y:number};
type Match = {time:number;phase:'battle'|'overtime'|'ended';winner:Side|null;units:Unit[];towers:Tower[];players:[Player,Player];nextId:number;events:string[]};

const troopCards:CardDef[]=[
 {id:'saber',name:'Saber',kind:'troop',cls:'Saber',cost:3,hp:900,damage:110,interval:1,range:34,speed:48,color:0x4e8de8,role:'balanced melee'},
 {id:'archer',name:'Archer',kind:'troop',cls:'Archer',cost:3,hp:550,damage:100,interval:1.2,range:145,speed:40,color:0x5ca7d9,role:'ranged'},
 {id:'lancer',name:'Lancer',kind:'troop',cls:'Lancer',cost:3,hp:700,damage:125,interval:1.1,range:38,speed:52,color:0x46b78d,role:'anti-ranged'},
 {id:'rider',name:'Rider',kind:'troop',cls:'Rider',cost:4,hp:750,damage:140,interval:1,range:38,speed:68,color:0xd3a34c,role:'fast pressure'},
 {id:'caster',name:'Caster',kind:'troop',cls:'Caster',cost:4,hp:500,damage:90,interval:1.4,range:132,speed:37,color:0x9a78dc,role:'ranged support'},
 {id:'assassin',name:'Assassin',kind:'troop',cls:'Assassin',cost:3,hp:450,damage:150,interval:1,range:34,speed:58,color:0x8795a8,role:'fragile burst'},
 {id:'berserker',name:'Berserker',kind:'troop',cls:'Berserker',cost:5,hp:1100,damage:200,interval:1.2,range:38,speed:45,color:0xd65a65,role:'high-risk bruiser'}
];
const servants:CardDef[]=[
 {id:'vanguard',name:'Vanguard',kind:'servant',cls:'Saber',cost:5,hp:2200,damage:180,interval:1,range:42,speed:45,color:0x77aaff,role:'frontline',skill:'shield'},
 {id:'marksman',name:'Marksman',kind:'servant',cls:'Archer',cost:5,hp:1500,damage:230,interval:1.4,range:165,speed:36,color:0x74c5e8,role:'ranged',skill:'burst'},
 {id:'support',name:'Support',kind:'servant',cls:'Caster',cost:5,hp:1600,damage:90,interval:1.5,range:135,speed:36,color:0xc39bff,role:'healer',skill:'heal'},
 {id:'dragoon',name:'Dragoon',kind:'servant',cls:'Lancer',cost:5,hp:1950,damage:205,interval:1.1,range:42,speed:55,color:0x55c7a4,role:'duelist',skill:'burst'},
 {id:'courier',name:'Courier',kind:'servant',cls:'Rider',cost:5,hp:1800,damage:190,interval:1,range:42,speed:72,color:0xe3b45c,role:'raider',skill:'shield'},
 {id:'shade',name:'Shade',kind:'servant',cls:'Assassin',cost:5,hp:1350,damage:260,interval:1.05,range:38,speed:62,color:0x8998b2,role:'assassin',skill:'burst'},
 {id:'mad-knight',name:'Mad Knight',kind:'servant',cls:'Berserker',cost:6,hp:2600,damage:245,interval:1.2,range:42,speed:48,color:0xd96875,role:'bruiser',skill:'shield'}
];
const allCards=[...troopCards,...servants];
const byId=(id:string)=>allCards.find(c=>c.id===id)!;

const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

class Arena extends Phaser.Scene{
 match:Match; selected:string|null=null; training=false; acc=0; lastUi=0; graphics!:Phaser.GameObjects.Graphics; labels:Phaser.GameObjects.Text[]=[]; ui!:HTMLElement; npEffects:{x:number;y:number;age:number;owner:Side}[]=[]; aiDifficulty:AiDifficulty='normal'; playerDeck:DeckConfig={troops:[...DEFAULT_DECK.troops],servants:[...DEFAULT_DECK.servants]};
 constructor(){super('arena');this.match=this.newMatch();}
 newMatch(deck:DeckConfig=this.playerDeck):Match{
  const mkPlayer=():Player=>({mana:5,hand:[],queue:[],servants:Object.fromEntries(servants.map(card=>[card.id,0]))});
  const p0=mkPlayer(),p1=mkPlayer();
  p0.queue=createDrawQueue(deck);
  p1.queue=createDrawQueue(DEFAULT_DECK);
  for(const p of [p0,p1])p.hand=p.queue.splice(0,4);
  const towers:Tower[]=[];
  for(const owner of [0,1] as Side[]){const y=owner===0?625:75;for(const lane of [0,1] as const)towers.push({id:`${owner}-lane-${lane}`,owner,lane,x:lane===0?260:540,y: y+(owner===0?-55:55),hp:3000,maxHp:3000,cd:0});towers.push({id:`${owner}-core`,owner,lane:'core',x:400,y,hp:4500,maxHp:4500,cd:0});}
  return {time:0,phase:'battle',winner:null,units:[],towers,players:[p0,p1],nextId:1,events:['Match started. Deploy a card into either lane.']};
 }
 create(){
  this.graphics=this.add.graphics();this.ui=document.getElementById('hand')!;
  this.renderDeckBuilder();
  document.getElementById('apply-deck')!.addEventListener('click',()=>this.applyDeck());
  document.getElementById('ai-difficulty')!.addEventListener('change',(event)=>{this.aiDifficulty=(event.target as HTMLSelectElement).value as AiDifficulty;this.log(`AI difficulty: ${this.aiDifficulty}.`);});
  document.getElementById('restart')!.addEventListener('click',()=>{this.match=this.newMatch();this.selected=null;this.refreshUi();});
  document.getElementById('training')!.addEventListener('click',()=>{this.training=!this.training;document.getElementById('training')!.textContent=`Training: ${this.training?'ON':'OFF'}`;});
  this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>this.onArenaClick(p.x,p.y));
  this.refreshUi();
 }
 renderDeckBuilder(){
  const troopRoot=document.getElementById('troop-options')!;
  const servantRoot=document.getElementById('servant-options')!;
  troopRoot.innerHTML=troopCards.map(card=>`<label class="deck-option"><input type="checkbox" value="${card.id}" ${this.playerDeck.troops.includes(card.id as DeckConfig['troops'][number])?'checked':''}><span>${card.name}</span></label>`).join('');
  servantRoot.innerHTML=servants.map(card=>`<label class="deck-option"><input type="checkbox" value="${card.id}" ${this.playerDeck.servants.includes(card.id as DeckConfig['servants'][number])?'checked':''}><span>${card.name} <small>${card.cls}</small></span></label>`).join('');
 }
 applyDeck(){
  const troops=Array.from(document.querySelectorAll<HTMLInputElement>('#troop-options input:checked')).map(input=>input.value) as DeckConfig['troops'];
  const selectedServants=Array.from(document.querySelectorAll<HTMLInputElement>('#servant-options input:checked')).map(input=>input.value) as DeckConfig['servants'];
  const candidate:DeckConfig={troops,servants:selectedServants};
  const validation=validateDeck(candidate);
  const feedback=document.getElementById('deck-feedback')!;
  if(!validation.valid){feedback.textContent=validation.errors.join(' ');feedback.classList.add('error');return;}
  this.playerDeck={troops:[...candidate.troops],servants:[...candidate.servants]};
  this.match=this.newMatch(this.playerDeck);this.selected=null;
  feedback.textContent='Deck applied. New match started.';feedback.classList.remove('error');
  this.refreshUi();
 }
 onArenaClick(x:number,y:number){
  if(this.match.phase==='ended')return;
  if(!this.selected){const ready=this.match.units.find(u=>u.owner===0&&u.card.kind==='servant'&&u.np>=100&&Math.hypot(u.x-x,u.y-y)<28);if(ready){this.releaseNp(ready);return;}return;}
  if(y<350){this.log('Deploy only on your lower half.');return;}
  const lane=(x<400?0:1) as 0|1;
  const card=byId(this.selected),player=this.match.players[0];
  if(player.mana<card.cost){this.log('Not enough Mana.');return;}
  if(card.kind==='servant'&&player.servants[card.id]!==0){this.log('That Servant is already deployed or respawning.');return;}
  player.mana-=card.cost;
  this.spawn(0,card,lane,clamp(x,140,660),clamp(y,380,660));
  if(card.kind==='troop'){const next=cycleTroopCard(player.hand,player.queue,card.id);player.hand=next.hand;player.queue=next.queue;}else{player.hand=player.hand.filter(id=>id!==card.id);player.servants[card.id]=-1;this.refillHand(player);}
  this.log(`You deployed ${card.name} on ${lane===0?'left':'right'} lane.`);
  this.selected=null;this.refreshUi();
 }
 refillHand(p:Player){const next=drawCards(p.hand,p.queue);p.hand=next.hand;p.queue=next.queue;}
 releaseNp(u:Unit){if(u.np<100||u.hp<=0)return;u.np=0;this.showNpCutin(u);this.npEffects.push({x:u.x,y:u.y,age:0,owner:u.owner});const enemies=this.match.units.filter(e=>e.owner!==u.owner&&Math.hypot(e.x-u.x,e.y-u.y)<=115);for(const e of enemies)this.damageUnit(e,Math.round(350*classMultiplier(u.card.cls,e.card.cls)));const coreUnlocked=isCoreUnlocked(this.match.towers.filter(t=>t.owner!==u.owner&&t.lane!=='core').map(t=>t.hp));for(const t of this.match.towers.filter(t=>t.owner!==u.owner&&(t.lane!=='core'||coreUnlocked)&&Math.hypot(t.x-u.x,t.y-u.y)<=115))t.hp-=180;this.log(`${u.card.name} released Noble Phantasm!`);}
 showNpCutin(u:Unit){
  const root=document.getElementById('np-cutin');
  if(!root)return;
  root.innerHTML=`<div class="np-banner ${u.owner===0?'from-right':'from-left'}"><small>${u.owner===0?'PLAYER':'OPPONENT'} · NOBLE PHANTASM</small><strong>${u.card.name}</strong><span>${u.card.cls}</span></div>`;
  const banner=root.firstElementChild as HTMLElement|null;
  banner?.addEventListener('animationend',()=>banner.remove(),{once:true});
 }
 spawn(owner:Side,card:CardDef,lane:0|1,x:number,y:number){
  this.match.units.push({id:this.match.nextId++,owner,card,lane,x,y,hp:card.hp,maxHp:card.hp,shield:0,shieldTime:0,attackCd:0,skillCd:card.kind==='servant'?7:0,np:0,damageBonus:0,targetId:null});
 }
 update(_:number,delta:number){
  if(this.match.phase==='ended') {this.draw();return;}
  this.acc+=Math.min(delta,100);
  while(this.acc>=50){this.step(.05);this.acc-=50;}
  this.draw();
  if(this.time.now-this.lastUi>250){this.refreshUi();this.lastUi=this.time.now;}
 }
 step(dt:number){
  const m=this.match;m.time+=dt;
  this.npEffects=this.npEffects.map(effect=>({...effect,age:effect.age+dt})).filter(effect=>effect.age<0.65);
  if(m.time>=180&&m.phase==='battle'){m.phase='overtime';m.events.unshift('Overtime! Mana regeneration doubled.');}
  for(const p of m.players)p.mana=regenerateMana(p.mana,dt,m.phase==='overtime');if(this.training)m.players[0].mana=10;
  if(m.time>=240&&m.time-dt<240&&m.phase==='overtime'){
   const c0=m.towers.find(t=>t.id==='0-core')!,c1=m.towers.find(t=>t.id==='1-core')!;
   const result=resolveTimeoutWinner({
    laneTowerHp:[m.towers.filter(t=>t.owner===0&&t.lane!=='core').map(t=>t.hp),m.towers.filter(t=>t.owner===1&&t.lane!=='core').map(t=>t.hp)],
    coreHp:[c0.hp,c1.hp]
   });
   if(result!=='tied')this.end(result);
  }
  this.aiStep(dt);
  for(const u of [...m.units]){
   u.attackCd=Math.max(0,u.attackCd-dt);u.skillCd=Math.max(0,u.skillCd-dt);if(u.shieldTime>0){u.shieldTime=Math.max(0,u.shieldTime-dt);if(u.shieldTime===0)u.shield=0;}
   const target=this.findTarget(u);
   if(target){u.targetId=target.id;const d=Math.hypot(target.x-u.x,target.y-u.y);
    if(d<=u.card.range+(target.kind==='tower'?22:10)){
     if(u.attackCd<=0){const dmg=Math.round((u.card.damage+u.damageBonus)*(target.kind==='unit'?classMultiplier(u.card.cls,target.unit.card.cls):1));this.damage(target,dmg);u.damageBonus=0;u.attackCd=u.card.interval;u.np=Math.min(100,u.np+(u.card.kind==='servant'?4:0));}
    }else this.move(u,target.x,target.y,dt);
   }else{u.targetId=null;const dir=u.owner===0?-1:1;u.y+=dir*u.card.speed*dt;}
   if(u.card.kind==='servant'&&u.hp>0&&u.skillCd<=0)this.useSkill(u);
  }
  for(const t of m.towers){if(t.hp<=0)continue;t.cd=Math.max(0,t.cd-dt);const enemy=m.units.filter(u=>u.owner!==t.owner&&u.hp>0&&Math.hypot(u.x-t.x,u.y-t.y)<(t.lane==='core'?175:155)).sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y))[0];if(enemy&&t.cd<=0){this.damageUnit(enemy,t.lane==='core'?150:120);t.cd=1;}}
  m.units=m.units.filter(u=>{if(u.hp>0)return true;if(u.card.kind==='servant'){m.players[u.owner].servants[u.card.id]=30;m.events.unshift(`${u.card.name} defeated; respawn in 30s.`);}return false;});
  for(const p of m.players)for(const [id,t] of Object.entries(p.servants)){if(t>0){const next=Math.max(0,t-dt);p.servants[id]=next;if(next===0){p.queue=returnServantCard(p.queue,id);this.refillHand(p);m.events.unshift(`${byId(id).name} is ready to redeploy.`);}}}
  for(const owner of [0,1] as Side[]){const core=m.towers.find(t=>t.id===`${owner}-core`)!;if(core.hp<=0)this.end((1-owner) as Side);}
 }
 findTarget(u:Unit):Target|null{
  const enemies=this.match.units.filter(e=>e.owner!==u.owner&&e.hp>0&&e.lane===u.lane);
  const nearby=enemies.filter(e=>Math.hypot(e.x-u.x,e.y-u.y)<u.card.range+110).sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y));
  if(nearby.length)return{id:String(nearby[0].id),x:nearby[0].x,y:nearby[0].y,kind:'unit',unit:nearby[0]};
  const enemyTower=this.match.towers.filter(t=>t.owner!==u.owner&&t.lane===u.lane&&t.hp>0).sort((a,b)=>Math.abs(a.y-u.y)-Math.abs(b.y-u.y))[0];
  if(enemyTower)return{id:enemyTower.id,x:enemyTower.x,y:enemyTower.y,kind:'tower'};
  const core=this.match.towers.find(t=>t.owner!==u.owner&&t.lane==='core'&&t.hp>0)!;
  const unlocked=isCoreUnlocked(this.match.towers.filter(t=>t.owner!==u.owner&&t.lane!=='core').map(t=>t.hp));
  if(unlocked)return{id:core.id,x:core.x,y:core.y,kind:'tower'};
  return null;
 }
 move(u:Unit,x:number,y:number,dt:number){const dx=x-u.x,dy=y-u.y,d=Math.hypot(dx,dy)||1;u.x+=dx/d*u.card.speed*dt;u.y+=dy/d*u.card.speed*dt;}
 damageUnit(unit:Unit,amount:number){const result=applyShieldDamage(unit,amount);unit.hp=result.hp;unit.shield=result.shield;}
 damage(target:Target,amount:number){if(target.kind==='unit')this.damageUnit(target.unit,amount);else{const t=this.match.towers.find(t=>t.id===target.id);if(t)t.hp-=amount;}}
 useSkill(u:Unit){
  if(u.card.skill==='shield'){u.shield=500;u.shieldTime=4;u.skillCd=18;this.log(`${u.card.name} used Aegis.`);}
  else if(u.card.skill==='heal'){const ally=this.match.units.filter(a=>a.owner===u.owner&&a.hp<a.maxHp).sort((a,b)=>(b.maxHp-b.hp)-(a.maxHp-a.hp))[0];if(ally){ally.hp=Math.min(ally.maxHp,ally.hp+250);u.skillCd=18;}}
  else if(u.card.skill==='burst'){u.damageBonus=35;u.skillCd=18;this.log(`${u.card.name} used Focus.`);}
 }
 aiStep(dt:number){
  const p=this.match.players[1];const ready=this.match.units.find(u=>u.owner===1&&u.card.kind==='servant'&&u.np>=100);if(ready){const nearby=this.match.units.filter(u=>u.owner===0&&Math.hypot(u.x-ready.x,u.y-ready.y)<115);if(nearby.length>=1)this.releaseNp(ready);}if(!p.hand.length||p.mana<2)return;
  this.aiTimer-=dt;if(this.aiTimer>0)return;this.aiTimer=this.aiInterval();
  const threats=this.match.units.filter(u=>u.owner===0&&u.y<350);
  let candidates=p.hand.map(id=>byId(id)).filter(c=>p.mana>=c.cost&&!(c.kind==='servant'&&p.servants[c.id]!==0));
  if(!candidates.length)return;
  candidates.sort((a,b)=>this.aiScore(b,threats)-this.aiScore(a,threats));
  const card=candidates[0],lane=threats.length?this.chooseThreatLane(threats):(Math.floor(this.match.time/8)%2 as 0|1);
  p.mana-=card.cost;this.spawn(1,card,lane,lane===0?260:540,120);
  if(card.kind==='troop'){const next=cycleTroopCard(p.hand,p.queue,card.id);p.hand=next.hand;p.queue=next.queue;}else{p.hand=p.hand.filter(id=>id!==card.id);p.servants[card.id]=-1;this.refillHand(p);}
  this.log(`AI deployed ${card.name}.`);
 }
 aiTimer=1;
 aiInterval(){return aiDecisionInterval(this.aiDifficulty);}
 chooseThreatLane(threats:Unit[]):0|1{return chooseThreatLane(threats);}
 aiScore(c:CardDef,threats:Unit[]){return scoreAiCard(c,threats,this.match.players[1].mana,this.aiDifficulty);}
 end(winner:Side|null){if(this.match.phase==='ended')return;this.match.phase='ended';this.match.winner=winner;this.log(winner===null?'Draw.':winner===0?'You win!':'AI wins!');}
 log(message:string){this.match.events.unshift(message);this.match.events=this.match.events.slice(0,8);this.refreshUi();}
 refreshUi(){
  if(!this.ui)return;const p=this.match.players[0];
  this.ui.innerHTML=p.hand.map(id=>{const c=byId(id);return `<button class="card ${this.selected===id?'selected':''}" data-id="${id}" ${p.mana<c.cost?'disabled':''}><b>${c.name}</b><small>${c.cost} Mana · ${c.cls}</small></button>`;}).join('');
  this.ui.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{const id=(b as HTMLButtonElement).dataset.id||null;this.selected=this.selected===id?null:id;this.refreshUi();}));
  const status=document.getElementById('status')!;status.textContent=`${this.match.phase.toUpperCase()} · ${Math.floor(this.match.time)}s · Mana ${p.mana.toFixed(1)} · AI ${this.match.players[1].mana.toFixed(1)}`;
  document.getElementById('hint')!.textContent=this.match.phase==='ended'?(this.match.winner===null?'Draw — restart to play again.':this.match.winner===0?'Victory — restart for another match.':'Defeat — restart and try a new deck.'):(this.selected?'Selected '+byId(this.selected).name+' — click a lane in your lower half.':'Select a card, then click your half of a lane to deploy. Click a glowing Servant when its NP is ready.');
  document.getElementById('log')!.innerHTML=this.match.events.map(e=>`<li>${e}</li>`).join('');
 }
 draw(){
  const g=this.graphics;g.clear();g.fillStyle(0x111d31,1);g.fillRect(0,0,800,700);g.fillStyle(0x263b4d,1);g.fillRect(70,35,660,630);g.fillStyle(0x35506a,1);g.fillRect(70,340,660,20);g.lineStyle(2,0x66809d,.6);g.lineBetween(400,35,400,665);
  for(const x of [260,540]){g.fillStyle(0x3e5d71,.35);g.fillRect(x-82,35,164,630);}
  for(const t of this.match.towers){const col=t.owner===0?0x4f9fe8:0xd66d79;g.fillStyle(t.hp>0?col:0x333b49,1);g.fillRoundedRect(t.x-22,t.y-19,44,38,6);g.fillStyle(0x101827,1);g.fillRect(t.x-23,t.y-27,46,5);g.fillStyle(0x78d6a5,1);g.fillRect(t.x-23,t.y-27,46*clamp(t.hp/t.maxHp,0,1),5);g.fillStyle(0xffffff,1);g.fillCircle(t.x,t.y,4);}
  for(const u of this.match.units){g.fillStyle(u.card.color,1);g.fillCircle(u.x,u.y,u.card.kind==='servant'?13:9);g.lineStyle(2,u.owner===0?0xffffff:0x1b2030,1);g.strokeCircle(u.x,u.y,u.card.kind==='servant'?13:9);g.fillStyle(0x111827,1);g.fillRect(u.x-15,u.y-21,30,3);g.fillStyle(0x65d69b,1);g.fillRect(u.x-15,u.y-21,30*clamp(u.hp/u.maxHp,0,1),3);if(u.np>=100){g.fillStyle(0xffd166,1);g.fillCircle(u.x+12,u.y-12,4);g.lineStyle(2,0xfff0a8,1);g.strokeCircle(u.x,u.y,u.card.kind==='servant'?18:13);}}
  for(const effect of this.npEffects){const progress=effect.age/.65;g.lineStyle(4,effect.owner===0?0xffd166:0x91a9ff,1-progress);g.strokeCircle(effect.x,effect.y,24+progress*105);g.lineStyle(2,0xffffff,.7*(1-progress));g.strokeCircle(effect.x,effect.y,12+progress*70);}
  g.fillStyle(0xffffff,1);g.fillRect(80,346,640,2);

 }
}
const config:Phaser.Types.Core.GameConfig={type:Phaser.AUTO,parent:'game',width:800,height:700,backgroundColor:'#111d31',scene:[Arena],scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}};
new Phaser.Game(config);
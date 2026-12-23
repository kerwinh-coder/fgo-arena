import Phaser from 'phaser';
import { Peer, type DataConnection } from 'peerjs';
import './style.css';
import { byId, getCardDefinitions, registerCardDefinitions, registerExternalServants, servants, troopCards } from './game/cards';
import { DEFAULT_DECK, type DeckConfig, validateDeck } from './game/deck';
import { createInitialMatch, type Match, type Side } from './game/state';
import { BattleSimulation } from './game/simulation';
import type { AiDifficulty } from './game/ai';
import type { NoblePhantasmActivation } from './game/noble-phantasm';
import type { BattleCommand } from './game/commands';
import { PEER_PROTOCOL_VERSION, decodePeerMessage, type PeerMessage } from './game/networkProtocol';
import { deserializeMatchSnapshot, serializeMatchSnapshot } from './game/snapshot';
import { fetchAtlasServants, type AtlasRegion, type AtlasServant } from './data/atlasAcademy';

const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

class Arena extends Phaser.Scene{
 match:Match; simulation:BattleSimulation; selected:string|null=null; acc=0; lastUi=0;
 graphics!:Phaser.GameObjects.Graphics; ui!:HTMLElement;
 npEffects:{x:number;y:number;age:number;owner:Side}[]=[];
 atlasServants:AtlasServant[]=[]; atlasDeckOptions:{id:string;servant:AtlasServant;region:AtlasRegion}[]=[]; atlasAbort:AbortController|null=null;
 aiDifficulty:AiDifficulty='normal';
 networkRole:'offline'|'host'|'guest'='offline';localSide:Side=0;peer:Peer|null=null;connection:DataConnection|null=null;remoteDeck:DeckConfig|null=null;snapshotTimer=0;
 playerDeck:DeckConfig={troops:[...DEFAULT_DECK.troops],servants:[...DEFAULT_DECK.servants]};
 draftTroops:string[]=[...DEFAULT_DECK.troops];draftServants:string[]=[...DEFAULT_DECK.servants];
 constructor(){super('arena');this.match=this.newMatch();this.simulation=new BattleSimulation(this.match,this.aiDifficulty);}
 resetMatch(deck:DeckConfig=this.playerDeck){
  const training=this.simulation.training;
  this.match=this.newMatch(deck);
  this.simulation=new BattleSimulation(this.match,this.aiDifficulty);
  this.simulation.training=training;
  this.npEffects=[];this.acc=0;
  const overlay=document.getElementById('np-cutin');if(overlay)overlay.innerHTML='';
 }
 newMatch(deck:DeckConfig=this.playerDeck):Match{return createInitialMatch(deck,DEFAULT_DECK,Date.now()>>>0);}
 create(){
  this.graphics=this.add.graphics();this.ui=document.getElementById('hand')!;
  this.renderDeckBuilder();
  document.getElementById('apply-deck')!.addEventListener('click',()=>this.applyDeck());
  document.getElementById('load-atlas')!.addEventListener('click',()=>void this.loadAtlasRoster());
  document.getElementById('atlas-filter')!.addEventListener('input',()=>{this.captureDeckDraft();this.renderAtlasRoster();this.renderDeckBuilder();});
  document.getElementById('ai-difficulty')!.addEventListener('change',(event)=>{this.aiDifficulty=(event.target as HTMLSelectElement).value as AiDifficulty;this.simulation.aiDifficulty=this.aiDifficulty;this.log(`AI difficulty: ${this.aiDifficulty}.`);});
  document.getElementById('restart')!.addEventListener('click',()=>{if(this.networkRole==='guest'){this.setOnlineStatus('The host controls match restart.');return;}if(this.networkRole==='host'&&this.remoteDeck){this.startHostMatch();return;}this.resetMatch();this.selected=null;this.refreshUi();});
  document.getElementById('host-room')!.addEventListener('click',()=>this.hostRoom());
  document.getElementById('join-room')!.addEventListener('click',()=>this.joinRoom());
  document.getElementById('leave-room')!.addEventListener('click',()=>this.leaveRoom());
  document.getElementById('copy-room')!.addEventListener('click',()=>void this.copyRoomCode());
  document.getElementById('training')!.addEventListener('click',()=>{if(this.networkRole!=='offline'){this.setOnlineStatus('Training mode is unavailable during a friend match.');return;}this.simulation.training=!this.simulation.training;document.getElementById('training')!.textContent=`Training: ${this.simulation.training?'ON':'OFF'}`;});
  this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>this.onArenaClick(p.x,p.y));
  this.refreshUi();
 }
 async loadAtlasRoster(){
  const button=document.getElementById('load-atlas') as HTMLButtonElement;
  const status=document.getElementById('atlas-status')!;
  const region=(document.getElementById('atlas-region') as HTMLSelectElement).value as AtlasRegion;
  this.atlasAbort?.abort();
  const controller=new AbortController();this.atlasAbort=controller;
  button.disabled=true;button.textContent='Loading…';status.textContent=`Loading ${region} Servant metadata from Atlas Academy…`;
  try{
   this.atlasServants=await fetchAtlasServants(region,controller.signal);
   registerExternalServants(this.atlasServants,region);
   for(const servant of this.atlasServants){const id=`atlas-${region}-${servant.id}`;const existing=this.atlasDeckOptions.find(option=>option.id===id);if(existing)existing.servant=servant;else this.atlasDeckOptions.push({id,servant,region});}
   this.captureDeckDraft();this.renderDeckBuilder();
   const counts=new Map<string,number>();
   for(const servant of this.atlasServants)counts.set(servant.className,(counts.get(servant.className)||0)+1);
   status.textContent=`${this.atlasServants.length} records loaded · ${Array.from(counts.entries()).map(([name,count])=>`${name} ${count}`).join(' · ')}`;
   this.renderAtlasRoster();
  }catch(error){
   if(!controller.signal.aborted)status.textContent=`Could not load Atlas Academy data: ${error instanceof Error?error.message:String(error)}`;
  }finally{
   if(this.atlasAbort===controller){this.atlasAbort=null;button.disabled=false;button.textContent='Reload roster';}
  }
 }
 renderAtlasRoster(){
  const root=document.getElementById('atlas-roster')!;
  const fragment=document.createDocumentFragment();
  const filter=(document.getElementById('atlas-filter') as HTMLInputElement)?.value.trim().toLowerCase()||'';
  const visible=this.atlasServants.filter(servant=>!filter||`${servant.name} ${servant.className} ${servant.id}`.toLowerCase().includes(filter));
  for(const servant of visible.slice(0,80)){
   const row=document.createElement('div');row.className='atlas-row';
   const name=document.createElement('strong');name.textContent=servant.name;
   const meta=document.createElement('small');meta.textContent=`${servant.className} · ★${servant.rarity??'?'} · ID ${servant.id}`;
   row.append(name,meta);fragment.append(row);
  }
  root.replaceChildren(fragment);
 }
 renderDeckBuilder(){
  const troopRoot=document.getElementById('troop-options')!;
  const servantRoot=document.getElementById('servant-options')!;
  troopRoot.replaceChildren();
  for(const card of troopCards){
   const label=document.createElement('label');label.className='deck-option';
   const input=document.createElement('input');input.type='checkbox';input.value=card.id;input.checked=this.draftTroops.includes(card.id);
   const name=document.createElement('span');name.textContent=card.name;
   label.append(input,name);troopRoot.append(label);
  }
  servantRoot.replaceChildren();
  const filter=(document.getElementById('atlas-filter') as HTMLInputElement)?.value.trim().toLowerCase()||'';
  const options=[
   ...servants.map(card=>({id:card.id,name:card.name,cls:card.cls,detail:'Prototype template'})),
   ...this.atlasDeckOptions.map(option=>({id:option.id,name:option.servant.name,cls:option.servant.className,detail:`${option.region} · ★${option.servant.rarity??'?'} · ID ${option.servant.id}`})),
  ].filter(option=>this.draftServants.includes(option.id)||!filter||`${option.name} ${option.cls} ${option.detail}`.toLowerCase().includes(filter));
  for(const option of options){
   const label=document.createElement('label');label.className='deck-option';
   const input=document.createElement('input');input.type='checkbox';input.value=option.id;input.checked=this.draftServants.includes(option.id);
   const name=document.createElement('span');name.textContent=option.name;
   const detail=document.createElement('small');detail.textContent=`${option.cls} · ${option.detail}`;
   name.append(detail);label.append(input,name);servantRoot.append(label);
  }
  document.querySelectorAll<HTMLInputElement>('#troop-options input,#servant-options input').forEach(input=>input.addEventListener('change',()=>{this.captureDeckDraft();this.updateDeckStatus();}));
  this.updateDeckStatus();
 }
 captureDeckDraft(){
  this.draftTroops=Array.from(document.querySelectorAll<HTMLInputElement>('#troop-options input:checked')).map(input=>input.value);
  this.draftServants=Array.from(document.querySelectorAll<HTMLInputElement>('#servant-options input:checked')).map(input=>input.value);
 }
 updateDeckStatus(){
  const troopCount=document.querySelectorAll('#troop-options input:checked').length;
  const servantCount=document.querySelectorAll('#servant-options input:checked').length;
  const status=document.getElementById('deck-status')!;
  status.textContent=`Troops ${troopCount}/5 · Servants ${servantCount}/3`;
  status.classList.toggle('ready',troopCount===5&&servantCount===3);
 }
 applyDeck(){
  const troops=Array.from(document.querySelectorAll<HTMLInputElement>('#troop-options input:checked')).map(input=>input.value) as DeckConfig['troops'];
  const selectedServants=Array.from(document.querySelectorAll<HTMLInputElement>('#servant-options input:checked')).map(input=>input.value) as DeckConfig['servants'];
  const candidate:DeckConfig={troops,servants:selectedServants};
  const validation=validateDeck(candidate);
  const feedback=document.getElementById('deck-feedback')!;
  if(!validation.valid){feedback.textContent=validation.errors.join(' ');feedback.classList.add('error');return;}
  this.playerDeck={troops:[...candidate.troops],servants:[...candidate.servants]};
  this.draftTroops=[...candidate.troops];this.draftServants=[...candidate.servants];
  this.resetMatch(this.playerDeck);this.selected=null;
  feedback.textContent='Deck applied. New match started.';feedback.classList.remove('error');
  this.refreshUi();
 }
 onArenaClick(x:number,y:number){
  if(this.match.phase==='ended')return;
  if(!this.selected){
   const ready=this.match.units.find(u=>u.owner===0&&u.card.kind==='servant'&&u.np>=100&&Math.hypot(u.x-x,u.y-y)<28);
   if(ready){this.simulation.releaseNoblePhantasm(0,ready.id);this.consumePresentationEvents();return;}
   return;
  }
  const lane=(x<400?0:1) as 0|1;
  const card=byId(this.selected);
  const validation=this.simulation.deploy(0,card,lane,clamp(x,140,660),clamp(y,380,660),y);
  if(!validation.valid){this.log(validation.reason||'Invalid deployment.');return;}
  this.selected=null;this.refreshUi();
 }

 showNpCutin(activation:NoblePhantasmActivation){
  const root=document.getElementById('np-cutin');
  if(!root)return;
  root.innerHTML=`<div class="np-banner ${activation.owner===0?'from-right':'from-left'}"><small>${activation.owner===0?'PLAYER':'OPPONENT'} · NOBLE PHANTASM</small><strong>${activation.servantName}</strong><span>${activation.servantClass}</span></div>`;
  const banner=root.firstElementChild as HTMLElement|null;
  banner?.addEventListener('animationend',()=>banner.remove(),{once:true});
 }
 consumePresentationEvents(){
  for(const activation of this.simulation.takeNoblePhantasmEvents()){
   this.showNpCutin(activation);
   this.npEffects.push({x:activation.x,y:activation.y,age:0,owner:activation.owner});
  }
 }

 update(_:number,delta:number){
  this.npEffects=this.npEffects.map(effect=>({...effect,age:effect.age+Math.max(0,delta)/1000})).filter(effect=>effect.age<0.65);
  if(this.match.phase==='ended') {this.draw();return;}
  this.acc+=Math.min(delta,100);
  while(this.acc>=50){this.simulation.step(.05);this.consumePresentationEvents();this.acc-=50;}
  this.draw();
  if(this.time.now-this.lastUi>250){this.refreshUi();this.lastUi=this.time.now;}
 }
 log(message:string){this.simulation.log(message);this.refreshUi();}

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
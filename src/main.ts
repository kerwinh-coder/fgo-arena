import Phaser from 'phaser';
import { Peer, type DataConnection } from 'peerjs';
import './style.css';
import { byId, getCardDefinitions, registerCardDefinitions, registerExternalServants, servants, troopCards } from './game/cards';
import { createAiDeck, DEFAULT_DECK, type AiDeckMode, type DeckConfig, validateDeck } from './game/deck';
import { createInitialMatch, type Match, type Side } from './game/state';
import { BattleSimulation } from './game/simulation';
import type { AiDifficulty, AiPersonality } from './game/ai';
import type { NoblePhantasmActivation, NoblePhantasmEffect } from './game/noble-phantasm';
import type { BattleCommand } from './game/commands';
import { PEER_PROTOCOL_VERSION, decodePeerMessage, type PeerMessage } from './game/networkProtocol';
import { deserializeMatchSnapshot, serializeMatchSnapshot } from './game/snapshot';
import { SlidingWindowRateLimiter } from './game/rate-limit';
import { MonotonicSequenceGuard } from './game/sequence-guard';
import { parseMatchSeed } from './game/match-seed';
import { parseSimulationSpeed, scaledFrameDelta, type SimulationSpeed } from './game/simulation-speed';
import { buildMatchReport } from './game/match-report';
import { encodeDeckCode, decodeDeckCode } from './game/deck-code';
import { saveDeckPreset, loadDeckPreset, deleteDeckPreset, formatDeckPresetSummary, type DeckPresetSlot } from './game/deck-presets';
import { parseRoomInviteUrl, createRoomInviteUrl } from './game/room-invite';
import { formatAiBenchmarkReport, runAiBenchmarkBatch } from './game/ai-benchmark';
import { fetchAtlasServantDetails, fetchAtlasServants, type AtlasRegion, type AtlasServant } from './data/atlasAcademy';

const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

class Arena extends Phaser.Scene{
 match:Match; simulation:BattleSimulation; selected:string|null=null; selectedServantId:number|null=null; acc=0; lastUi=0;
 graphics!:Phaser.GameObjects.Graphics; ui!:HTMLElement; unitLabels=new Map<number,Phaser.GameObjects.Text>();
 npEffects:{x:number;y:number;age:number;owner:Side;effectType:NoblePhantasmEffect}[]=[];
 atlasServants:AtlasServant[]=[]; atlasDeckOptions:{id:string;servant:AtlasServant;region:AtlasRegion}[]=[]; atlasAbort:AbortController|null=null;
 aiDifficulty:AiDifficulty='normal';aiPersonality:AiPersonality='balanced';aiDeckMode:AiDeckMode='default';
 networkRole:'offline'|'host'|'guest'='offline';networkReady=false;localSide:Side=0;peer:Peer|null=null;connection:DataConnection|null=null;remoteDeck:DeckConfig|null=null;snapshotTimer=0;finalSnapshotSent=false;
 inboundMessageLimiter=new SlidingWindowRateLimiter(60,1000);inboundCommandLimiter=new SlidingWindowRateLimiter(12,1000);outboundCommandSequence=0;lastAcknowledgedCommandSequence=0;guestCommandSequence=new MonotonicSequenceGuard();
 playerDeck:DeckConfig={troops:[...DEFAULT_DECK.troops],servants:[...DEFAULT_DECK.servants]};
 benchmarkRunning=false;lastBenchmarkReport:string|null=null;
 simulationSpeed:SimulationSpeed=1;
 draftTroops:string[]=[...DEFAULT_DECK.troops];draftServants:string[]=[...DEFAULT_DECK.servants];
 constructor(){super('arena');this.match=this.newMatch();this.simulation=new BattleSimulation(this.match,this.aiDifficulty);this.simulation.aiPersonality=this.aiPersonality;}
 resetMatch(deck:DeckConfig=this.playerDeck){
  const training=this.simulation.training;
  this.match=this.newMatch(deck);
  this.simulation=new BattleSimulation(this.match,this.aiDifficulty);
  this.simulation.aiPersonality=this.aiPersonality;
  this.simulation.training=training;
  this.npEffects=[];this.acc=0;this.selectedServantId=null;
  const overlay=document.getElementById('np-cutin');if(overlay)overlay.innerHTML='';
 }
 readMatchSeed():number{
  const input=document.getElementById('match-seed') as HTMLInputElement|null;
  const raw=input?.value??'';
  const parsed=parseMatchSeed(raw);
  const seed=parsed??(Date.now()>>>0);
  if(input)input.value=String(seed);
  const feedback=document.getElementById('seed-feedback');
  if(feedback)feedback.textContent=parsed===null&&raw.trim()!==''?'Invalid seed; generated a new random seed.':'Use this seed to reproduce the same starting decks.';
  return seed;
 }
 newMatch(deck:DeckConfig=this.playerDeck):Match{const seed=this.readMatchSeed();return createInitialMatch(deck,createAiDeck(this.aiDeckMode,deck,seed^0x9e3779b9),seed);}
 create(){
  this.graphics=this.add.graphics();this.ui=document.getElementById('hand')!;
  (document.getElementById('match-seed') as HTMLInputElement).value=String(this.match.seed);
  this.add.text(400,12,'OPPONENT TERRITORY',{fontFamily:'Arial',fontSize:'10px',color:'#9eb3d3',letterSpacing:3}).setOrigin(.5);
  this.add.text(400,688,'YOUR TERRITORY',{fontFamily:'Arial',fontSize:'10px',color:'#9eb3d3',letterSpacing:3}).setOrigin(.5);
  this.add.text(400,350,'RIVER',{fontFamily:'Arial',fontSize:'8px',color:'#d4e8ff',letterSpacing:2}).setOrigin(.5);
  this.renderDeckBuilder();
  this.refreshDeckPresetSummary();
  document.getElementById('apply-deck')!.addEventListener('click',()=>this.applyDeck());
  document.getElementById('export-deck-code')!.addEventListener('click',()=>this.exportDeckCode());
  document.getElementById('copy-deck-code')!.addEventListener('click',()=>void this.copyDeckCode());
  document.getElementById('import-deck-code')!.addEventListener('click',()=>this.importDeckCode());
  document.getElementById('save-deck-preset')!.addEventListener('click',()=>this.saveCurrentDeckPreset());
  document.getElementById('load-deck-preset')!.addEventListener('click',()=>this.loadCurrentDeckPreset());
  document.getElementById('delete-deck-preset')!.addEventListener('click',()=>this.deleteCurrentDeckPreset());
  document.getElementById('load-atlas')!.addEventListener('click',()=>void this.loadAtlasRoster());
  document.getElementById('atlas-filter')!.addEventListener('input',()=>{this.captureDeckDraft();this.renderAtlasRoster();this.renderDeckBuilder();});
  document.getElementById('ai-difficulty')!.addEventListener('change',(event)=>{this.aiDifficulty=(event.target as HTMLSelectElement).value as AiDifficulty;this.simulation.aiDifficulty=this.aiDifficulty;this.log(`AI difficulty: ${this.aiDifficulty}.`);});
  document.getElementById('ai-personality')!.addEventListener('change',(event)=>{this.aiPersonality=(event.target as HTMLSelectElement).value as AiPersonality;this.simulation.aiPersonality=this.aiPersonality;this.log(`AI personality: ${this.aiPersonality}.`);});
  document.getElementById('ai-deck-mode')!.addEventListener('change',(event)=>{this.aiDeckMode=(event.target as HTMLSelectElement).value as AiDeckMode;this.log(`AI deck mode set to ${this.aiDeckMode}; it applies on the next match.`);});
  document.getElementById('restart')!.addEventListener('click',()=>{if(this.networkRole==='guest'){this.setOnlineStatus('The host controls match restart.');return;}if(this.networkRole==='host'){if(this.remoteDeck)this.startHostMatch();else this.setOnlineStatus('Waiting for a friend to join your room.');return;}this.resetMatch();this.selected=null;this.refreshUi();});
  document.getElementById('host-room')!.addEventListener('click',()=>this.hostRoom());
  document.getElementById('join-room')!.addEventListener('click',()=>this.joinRoom());
  document.getElementById('leave-room')!.addEventListener('click',()=>this.leaveRoom());
  document.getElementById('copy-room')!.addEventListener('click',()=>void this.copyRoomCode());
  document.getElementById('copy-invite')!.addEventListener('click',()=>void this.copyRoomInvite());
  document.getElementById('copy-report')!.addEventListener('click',()=>void this.copyMatchReport());
  document.getElementById('run-benchmark')!.addEventListener('click',()=>void this.runBalanceBenchmark());
  document.getElementById('copy-benchmark')!.addEventListener('click',()=>void this.copyBenchmarkReport());
  document.getElementById('random-seed')!.addEventListener('click',()=>{(document.getElementById('match-seed') as HTMLInputElement).value='';this.resetMatch();this.selected=null;this.refreshUi();});
  (document.getElementById('game-speed') as HTMLSelectElement).addEventListener('change',()=>this.setSimulationSpeed((document.getElementById('game-speed') as HTMLSelectElement).value));
  document.getElementById('training')!.addEventListener('click',()=>{if(this.networkRole!=='offline'){this.setOnlineStatus('Training mode is unavailable during a friend match.');return;}this.simulation.training=!this.simulation.training;document.getElementById('training')!.textContent=`Training: ${this.simulation.training?'ON':'OFF'}`;});
  this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>this.onArenaClick(p.x,p.y));
  const inviteRoom=parseRoomInviteUrl(window.location.href);
  if(inviteRoom){
   (document.getElementById('join-code') as HTMLInputElement).value=inviteRoom;
   this.setOnlineStatus('Friend invite detected. Press Join to connect.');
  }else if(new URLSearchParams(window.location.search).has('room')){
   this.setOnlineStatus('The invitation link is invalid or expired. Ask your friend for a new link.');
  }
  this.refreshUi();
 }
 setOnlineStatus(message:string){
  const status=document.getElementById('online-status');if(status)status.textContent=message;
 }
 handlePeerError(error:{message:string}){
  const message='Peer connection error: '+error.message;
  const connection=this.connection;
  const peer=this.peer;
  this.connection=null;this.peer=null;this.remoteDeck=null;
  this.networkRole='offline';this.networkReady=false;this.localSide=0;
  this.inboundMessageLimiter.reset();this.inboundCommandLimiter.reset();this.guestCommandSequence.reset();
  this.outboundCommandSequence=0;this.lastAcknowledgedCommandSequence=0;
  connection?.close();peer?.destroy();
  this.setOnlineUi(false);this.resetMatch();this.selected=null;this.refreshUi();
  this.setOnlineStatus(message+' The room was closed; local AI play is ready.');
 }
 setSimulationSpeed(value:string){
  const selected=parseSimulationSpeed(value);
  const control=document.getElementById('game-speed') as HTMLSelectElement;
  if(this.networkRole!=='offline'){
   this.simulationSpeed=1;control.value='1';return;
  }
  this.simulationSpeed=selected??1;
  control.value=String(this.simulationSpeed);
  if(!selected)this.setOnlineStatus('Unsupported speed. Returned to 1×.');
  this.refreshUi();
 }
 setOnlineUi(active:boolean){
  const speedControl=document.getElementById('game-speed') as HTMLSelectElement;
  if(active)this.simulationSpeed=1;
  speedControl.value=String(this.simulationSpeed);
  speedControl.disabled=active;
  (document.getElementById('host-room') as HTMLButtonElement).disabled=active;
  (document.getElementById('join-room') as HTMLButtonElement).disabled=active;
  (document.getElementById('leave-room') as HTMLButtonElement).disabled=!active;
  (document.getElementById('apply-deck') as HTMLButtonElement).disabled=active;
  (document.getElementById('deck-code') as HTMLInputElement).disabled=active;
  document.querySelectorAll<HTMLButtonElement>('#export-deck-code,#copy-deck-code,#import-deck-code').forEach(button=>button.disabled=active);
  (document.getElementById('deck-preset-slot') as HTMLSelectElement).disabled=active;
  document.querySelectorAll<HTMLButtonElement>('#save-deck-preset,#load-deck-preset,#delete-deck-preset').forEach(button=>button.disabled=active);
  (document.getElementById('load-atlas') as HTMLButtonElement).disabled=active;
  (document.getElementById('ai-difficulty') as HTMLSelectElement).disabled=active;
  (document.getElementById('ai-personality') as HTMLSelectElement).disabled=active;
  (document.getElementById('ai-deck-mode') as HTMLSelectElement).disabled=active;
  (document.getElementById('training') as HTMLButtonElement).disabled=active;
  (document.getElementById('match-seed') as HTMLInputElement).disabled=active;
  (document.getElementById('random-seed') as HTMLButtonElement).disabled=active;
  (document.getElementById('run-benchmark') as HTMLButtonElement).disabled=active||this.benchmarkRunning;
  (document.getElementById('benchmark-count') as HTMLInputElement).disabled=active||this.benchmarkRunning;
  (document.getElementById('join-code') as HTMLInputElement).disabled=active;
  document.querySelectorAll<HTMLInputElement>('#troop-options input,#servant-options input').forEach(input=>input.disabled=active);
 }
 hostRoom(){
  if(this.benchmarkRunning){this.setOnlineStatus('Wait for the local balance benchmark to finish.');return;}
  if(this.peer)return;
  this.networkRole='host';this.networkReady=false;this.localSide=0;this.remoteDeck=null;this.selected=null;this.setOnlineUi(true);
  (document.getElementById('room-code') as HTMLInputElement).value='';
  (document.getElementById('invite-link') as HTMLInputElement).value='';
  this.setOnlineStatus('Connecting to the PeerJS signaling service…');
  const peer=new Peer();this.peer=peer;
  peer.on('open',(id)=>{(document.getElementById('room-code') as HTMLInputElement).value=id;this.setOnlineStatus('Room ready. Share the room code and wait for one friend.');});
  peer.on('connection',(connection)=>{if(this.connection){connection.close();this.setOnlineStatus('This room already has a connection attempt or player.');return;}this.attachPeerConnection(connection,'host');});
  peer.on('error',(error)=>{if(this.peer===peer)this.handlePeerError(error);});
 }
 joinRoom(){
  if(this.benchmarkRunning){this.setOnlineStatus('Wait for the local balance benchmark to finish.');return;}
  if(this.peer)return;
  const roomId=(document.getElementById('join-code') as HTMLInputElement).value.trim();
  if(!roomId){this.setOnlineStatus('Enter your friend’s room code first.');return;}
  this.networkRole='guest';this.networkReady=false;this.localSide=1;this.selected=null;this.outboundCommandSequence=0;this.lastAcknowledgedCommandSequence=0;this.setOnlineUi(true);
  this.setOnlineStatus('Connecting to the PeerJS signaling service…');
  const peer=new Peer();this.peer=peer;
  peer.on('open',()=>{const connection=peer.connect(roomId,{reliable:true});this.attachPeerConnection(connection,'guest');});
  peer.on('error',(error)=>{if(this.peer===peer)this.handlePeerError(error);});
 }
 attachPeerConnection(connection:DataConnection,role:'host'|'guest'){
  const previousConnection=this.connection;
  this.connection=connection;
  if(previousConnection&&previousConnection!==connection){
   this.remoteDeck=null;this.networkReady=false;
   this.inboundMessageLimiter.reset();this.inboundCommandLimiter.reset();
   previousConnection.close();
  }
  connection.on('open',()=>{
   if(this.connection!==connection)return;
   if(role==='guest'){
    const ids=[...this.playerDeck.troops,...this.playerDeck.servants];
    connection.send({type:'join',protocolVersion:PEER_PROTOCOL_VERSION,deck:this.playerDeck,cardCatalogue:getCardDefinitions(ids)} satisfies PeerMessage);
    this.setOnlineStatus('Connected to host. Sending your deck…');
   }else this.setOnlineStatus('Friend connected. Validating their deck…');
  });
  connection.on('data',(data)=>{
   if(this.connection!==connection)return;
   if(!this.inboundMessageLimiter.tryAcquire(performance.now())){
    this.setOnlineStatus('Peer exceeded the inbound room message rate limit. Connection closed.');
    if(role==='host')this.remoteDeck=null;
    this.networkReady=false;
    this.inboundMessageLimiter.reset();this.inboundCommandLimiter.reset();this.guestCommandSequence.reset();
    connection.close();return;
   }
   const message=decodePeerMessage(data);
   if(!message){connection.send({type:'error',protocolVersion:PEER_PROTOCOL_VERSION,message:'Invalid room message.'} satisfies PeerMessage);return;}
   if(role==='host')void this.handleHostMessage(message);
   else this.handleGuestMessage(message);
  });
  connection.on('close',()=>{
   if(this.connection!==connection)return;
   this.connection=null;
   if(this.networkRole==='offline')return;
   this.networkReady=false;
   if(role==='host'){
    this.remoteDeck=null;this.inboundMessageLimiter.reset();this.inboundCommandLimiter.reset();this.guestCommandSequence.reset();
    this.setOnlineStatus('Friend disconnected. Room remains open for another guest.');
   }else{
    this.leaveRoom();
    this.setOnlineStatus('Friend connection lost. Returned to local AI play.');
   }
  });
  connection.on('error',(error)=>{
   if(this.connection!==connection)return;
   this.setOnlineStatus(`Room connection error: ${error.message}. Closing the unstable data channel.`);
   connection.close();
  });
 }
 handleHostMessage(message:PeerMessage){
  if(this.networkRole!=='host')return;
  if(message.type==='join'){
   if(this.networkRole!=='host'||this.remoteDeck){this.connection?.send({type:'error',protocolVersion:PEER_PROTOCOL_VERSION,message:'This room already has a player.'} satisfies PeerMessage);return;}
   registerCardDefinitions(message.cardCatalogue);
   const validation=validateDeck(message.deck);
   if(!validation.valid){this.connection?.send({type:'error',protocolVersion:PEER_PROTOCOL_VERSION,message:validation.errors.join(' ')} satisfies PeerMessage);return;}
   this.remoteDeck={troops:[...message.deck.troops],servants:[...message.deck.servants]};
   this.networkReady=true;
   this.startHostMatch();
   this.connection?.send({type:'joined',protocolVersion:PEER_PROTOCOL_VERSION,snapshot:serializeMatchSnapshot(this.match)} satisfies PeerMessage);
   this.setOnlineStatus('Friend joined. You are the host (bottom side); your friend is top side.');
   return;
  }
  if(message.type==='command'){
   if(!this.remoteDeck)return;
   if(!this.guestCommandSequence.accept(message.sequence)){this.connection?.send({type:'command-result',protocolVersion:PEER_PROTOCOL_VERSION,sequence:message.sequence,accepted:false,reason:'Duplicate, stale, or out-of-order command.'} satisfies PeerMessage);return;}
   if(message.command.owner!==1){this.connection?.send({type:'command-result',protocolVersion:PEER_PROTOCOL_VERSION,sequence:message.sequence,accepted:false,reason:'Guest commands must target the top side.'} satisfies PeerMessage);return;}
   if(!this.inboundCommandLimiter.tryAcquire(performance.now())){
    this.setOnlineStatus('Friend exceeded the command rate limit. Room connection closed.');
    this.connection?.close();this.remoteDeck=null;this.networkReady=false;this.inboundCommandLimiter.reset();return;
   }
   const result=this.simulation.executeCommand(message.command);
   this.connection?.send({type:'command-result',protocolVersion:PEER_PROTOCOL_VERSION,sequence:message.sequence,accepted:result.accepted,reason:result.reason} satisfies PeerMessage);
   if(result.accepted)this.sendNetworkSnapshot();
   return;
  }
  if(message.type==='leave'){this.remoteDeck=null;this.networkReady=false;this.inboundCommandLimiter.reset();this.guestCommandSequence.reset();this.setOnlineStatus('Friend left. Room remains open for another guest.');}
 }
 handleGuestMessage(message:PeerMessage){
  if(this.networkRole!=='guest')return;
  if(message.type==='joined'||message.type==='snapshot'){
   let incomingMatch:Match;
   try{incomingMatch=deserializeMatchSnapshot(message.snapshot);}
   catch{
    this.leaveRoom();
    this.setOnlineStatus('Host sent an invalid match snapshot. The room was closed; you are back offline.');
    return;
   }
   this.match=incomingMatch;
   this.simulation=new BattleSimulation(this.match,this.aiDifficulty);
   this.simulation.aiEnabled=false;this.localSide=1;this.selected=null;
   if(message.type==='joined'){this.networkReady=true;this.setOnlineStatus('Match started. You are the top-side player.');}
   this.refreshUi();return;
  }
  if(message.type==='command-result'){
   if(message.sequence<=this.lastAcknowledgedCommandSequence)return;
   if(message.sequence!==this.lastAcknowledgedCommandSequence+1||message.sequence>this.outboundCommandSequence){
    this.setOnlineStatus('Host sent a missing or invalid command acknowledgement. Closing the desynchronized room.');
    this.connection?.close();return;
   }
   this.lastAcknowledgedCommandSequence=message.sequence;
   if(!message.accepted)this.setOnlineStatus(message.reason||'Host rejected the command.');
   return;
  }
  if(message.type==='np-event'){
   const activation=message.activation;this.showNpCutin(activation);
   this.npEffects.push({x:activation.x,y:activation.y,age:0,owner:activation.owner,effectType:activation.effectType});return;
  }
  if(message.type==='error')this.setOnlineStatus(message.message);
 }
 startHostMatch(){
  if(!this.remoteDeck)return;
  this.inboundMessageLimiter.reset();this.inboundCommandLimiter.reset();this.guestCommandSequence.reset();
  this.match=createInitialMatch(this.playerDeck,this.remoteDeck,this.readMatchSeed());
  this.simulation=new BattleSimulation(this.match,this.aiDifficulty);
  this.simulation.aiPersonality=this.aiPersonality;
  this.simulation.aiEnabled=false;this.simulation.training=false;
  this.localSide=0;this.npEffects=[];this.acc=0;this.snapshotTimer=0;this.finalSnapshotSent=false;this.selected=null;
  this.refreshUi();
 }
 sendNetworkSnapshot(){
  if(this.networkRole!=='host'||!this.connection?.open)return;
  this.connection.send({type:'snapshot',protocolVersion:PEER_PROTOCOL_VERSION,snapshot:serializeMatchSnapshot(this.match)} satisfies PeerMessage);
 }
 sendGuestCommand(command:BattleCommand){
  if(this.networkRole!=='guest'||!this.networkReady||!this.connection?.open){this.setOnlineStatus('Not connected to a host.');return;}
  const sequence=this.outboundCommandSequence+1;
  this.connection.send({type:'command',protocolVersion:PEER_PROTOCOL_VERSION,sequence,command} satisfies PeerMessage);
  this.outboundCommandSequence=sequence;
  this.selected=null;this.refreshUi();
 }
 async copyRoomCode(){
  const code=(document.getElementById('room-code') as HTMLInputElement).value;
  if(!code){this.setOnlineStatus('Create a room before copying its code.');return;}
  try{await navigator.clipboard.writeText(code);this.setOnlineStatus('Room code copied.');}
  catch{this.setOnlineStatus('Clipboard unavailable; select and copy the room code manually.');}
 }
 async copyRoomInvite(){
  const code=(document.getElementById('room-code') as HTMLInputElement).value.trim();
  const output=document.getElementById('invite-link') as HTMLInputElement;
  if(!code){this.setOnlineStatus('Create a room before copying its invite link.');return;}
  try{
   output.value=createRoomInviteUrl(window.location.href,code);
  }catch(error){
   output.value='';
   this.setOnlineStatus(error instanceof Error?error.message:'Could not create the invite link.');
   return;
  }
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
   await navigator.clipboard.writeText(output.value);
   this.setOnlineStatus('Invite link copied. Your friend can open it and press Join.');
  }catch{
   output.focus();output.select();
   this.setOnlineStatus('Clipboard unavailable. The invite link is selected; copy it manually.');
  }
 }
 async copyMatchReport(){
  const report=buildMatchReport(this.match,{
   mode:this.networkRole==='offline'?'AI':'Friend',
   localSide:this.localSide,
   aiDifficulty:this.aiDifficulty,
   aiPersonality:this.aiPersonality,
   aiDeckMode:this.aiDeckMode,
  });
  const output=document.getElementById('report-output') as HTMLTextAreaElement;
  const status=document.getElementById('report-status')!;
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
   await navigator.clipboard.writeText(report);
   output.hidden=true;output.value='';
   status.textContent='Match report copied. Include the seed when sharing a balance issue.';
  }catch{
   output.value=report;output.hidden=false;output.focus();output.select();
   status.textContent='Clipboard unavailable. The report is shown below; select and copy it manually.';
  }
 }
 async runBalanceBenchmark(){
  const button=document.getElementById('run-benchmark') as HTMLButtonElement;
  const countInput=document.getElementById('benchmark-count') as HTMLInputElement;
  const copyButton=document.getElementById('copy-benchmark') as HTMLButtonElement;
  const status=document.getElementById('benchmark-status')!;
  const output=document.getElementById('benchmark-output') as HTMLTextAreaElement;
  if(this.networkRole!=='offline'){status.textContent='The balance lab is unavailable during a friend match.';return;}
  const count=Number(countInput.value);
  if(!Number.isSafeInteger(count)||count<1||count>20){status.textContent='Choose between 1 and 20 matches.';return;}
  const parsedSeed=parseMatchSeed((document.getElementById('match-seed') as HTMLInputElement).value);
  const baseSeed=parsedSeed??this.match.seed;
  this.captureDeckDraft();
  const playerDeck:DeckConfig={
   troops:[...this.draftTroops] as DeckConfig['troops'],
   servants:[...this.draftServants] as DeckConfig['servants'],
  };
  const deckValidation=validateDeck(playerDeck);
  if(!deckValidation.valid){status.textContent=deckValidation.errors.join(' ');return;}
  const aiMode=this.aiDeckMode;
  const aiDifficulty=this.aiDifficulty;
  const aiPersonality=this.aiPersonality;
  const profiles=[
   {difficulty:'normal' as const,personality:'aggressive' as const},
   {difficulty:aiDifficulty,personality:aiPersonality},
  ] as const;
  this.benchmarkRunning=true;this.lastBenchmarkReport=null;
  button.disabled=true;button.textContent='Running…';countInput.disabled=true;copyButton.disabled=true;
  output.hidden=true;output.value='';
  status.textContent=`Running 0/${count} · Side A: Normal / Aggressive · Side B: ${aiDifficulty} / ${aiPersonality}.`;
  try{
   const report=await runAiBenchmarkBatch({
    baseSeed,
    matches:count,
    profiles:[profiles[0],profiles[1]],
    maxSeconds:300,
    makeDecks:(seed)=>[
     playerDeck,
     createAiDeck(aiMode,playerDeck,(seed^0x9e3779b9)>>>0),
    ],
    onProgress:({completed,total,latest})=>{
     status.textContent=`Completed ${completed}/${total} · seed ${latest.seed} · ${latest.durationSeconds.toFixed(1)}s · ${latest.phase}.`;
    },
   });
   this.lastBenchmarkReport=formatAiBenchmarkReport(report);
   output.value=this.lastBenchmarkReport;output.hidden=false;copyButton.disabled=false;
   status.textContent=`Benchmark complete · A ${report.sideAWins} wins · B ${report.sideBWins} wins · ${report.draws} draws · ${report.unfinished} unfinished.`;
  }catch(error){
   status.textContent=error instanceof Error?error.message:'Benchmark failed unexpectedly.';
  }finally{
   this.benchmarkRunning=false;button.disabled=this.networkRole!=='offline';button.textContent='Run seeded benchmark';
   countInput.disabled=this.networkRole!=='offline';
  }
 }
 async copyBenchmarkReport(){
  if(!this.lastBenchmarkReport)return;
  const output=document.getElementById('benchmark-output') as HTMLTextAreaElement;
  const status=document.getElementById('benchmark-status')!;
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
   await navigator.clipboard.writeText(this.lastBenchmarkReport);
   status.textContent='Benchmark report copied.';
  }catch{
   output.hidden=false;output.focus();output.select();
   status.textContent='Clipboard unavailable. Select and copy the report below.';
  }
 }
 leaveRoom(){
  if(this.connection?.open)this.connection.send({type:'leave',protocolVersion:PEER_PROTOCOL_VERSION} satisfies PeerMessage);
  this.connection?.close();this.peer?.destroy();this.connection=null;this.peer=null;this.remoteDeck=null;
  this.networkRole='offline';this.networkReady=false;this.localSide=0;this.outboundCommandSequence=0;this.lastAcknowledgedCommandSequence=0;this.guestCommandSequence.reset();this.setOnlineUi(false);
  (document.getElementById('room-code') as HTMLInputElement).value='';
  this.resetMatch();this.selected=null;this.refreshUi();this.setOnlineStatus('Offline · play against local AI.');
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
   ...servants.map(card=>({id:card.id,name:card.name,cls:card.cls,detail:`${card.role} · NP: ${card.npName}`,description:card.npDescription??''})),
   ...this.atlasDeckOptions.map(option=>({id:option.id,name:option.servant.name,cls:option.servant.className,detail:`${option.region} · ★${option.servant.rarity??'?'} · NP: ${byId(option.id).npName??'Class NP'} · ID ${option.servant.id}`,description:byId(option.id).npDescription??''})),
  ].filter(option=>this.draftServants.includes(option.id)||!filter||`${option.name} ${option.cls} ${option.detail}`.toLowerCase().includes(filter));
  for(const option of options){
   const label=document.createElement('label');label.className='deck-option';label.title=option.description?`Atlas NP reference (gameplay uses class template): ${option.description}`:option.detail;
   const input=document.createElement('input');input.type='checkbox';input.value=option.id;input.checked=this.draftServants.includes(option.id);
   const name=document.createElement('span');name.textContent=option.name;
   const detail=document.createElement('small');detail.textContent=`${option.cls} · ${option.detail}`;
   name.append(detail);label.append(input,name);servantRoot.append(label);
  }
  document.querySelectorAll<HTMLInputElement>('#troop-options input,#servant-options input').forEach(input=>input.addEventListener('change',()=>{this.captureDeckDraft();this.updateDeckStatus();}));
  this.updateDeckStatus();
 }
 captureDeckDraft(){
  const troops=Array.from(document.querySelectorAll<HTMLInputElement>('#troop-options input:checked')).map(input=>input.value);
  const servants=Array.from(document.querySelectorAll<HTMLInputElement>('#servant-options input:checked')).map(input=>input.value);
  const changed=JSON.stringify(troops)!==JSON.stringify(this.draftTroops)||JSON.stringify(servants)!==JSON.stringify(this.draftServants);
  if(changed){
   const codeInput=document.getElementById('deck-code') as HTMLInputElement|null;
   if(codeInput)codeInput.value='';
  }
  this.draftTroops=troops;this.draftServants=servants;
 }
 updateDeckStatus(){
  const troopCount=document.querySelectorAll('#troop-options input:checked').length;
  const servantCount=document.querySelectorAll('#servant-options input:checked').length;
  const status=document.getElementById('deck-status')!;
  status.textContent=`Troops ${troopCount}/5 · Servants ${servantCount}/3`;
  status.classList.toggle('ready',troopCount===5&&servantCount===3);
 }
 getSelectedPresetSlot():DeckPresetSlot{
  const slot=Number((document.getElementById('deck-preset-slot') as HTMLSelectElement).value);
  if(slot!==1&&slot!==2&&slot!==3)throw new RangeError('Choose preset slot 1, 2, or 3.');
  return slot;
 }
 refreshDeckPresetSummary(message?:string){
  const status=document.getElementById('deck-preset-status');
  if(!status)return;
  try{
   const summary=formatDeckPresetSummary(window.localStorage);
   status.textContent=message?`${message} ${summary}`:summary;
  }catch{
   status.textContent='Browser storage is unavailable in this session.';
  }
 }
 saveCurrentDeckPreset(){
  this.captureDeckDraft();
  const status=document.getElementById('deck-preset-status')!;
  try{
   const slot=this.getSelectedPresetSlot();
   saveDeckPreset(window.localStorage,slot,{
    troops:this.draftTroops as DeckConfig['troops'],
    servants:[...this.draftServants],
   });
   this.refreshDeckPresetSummary(`Saved slot ${slot} on this browser.`);
  }catch(error){
   status.textContent=error instanceof Error?error.message:'Could not save this deck preset.';
  }
 }
 loadCurrentDeckPreset(){
  const status=document.getElementById('deck-preset-status')!;
  try{
   const slot=this.getSelectedPresetSlot();
   const result=loadDeckPreset(window.localStorage,slot);
   if(!result.valid){status.textContent=result.error;return;}
   this.draftTroops=[...result.deck.troops];
   this.draftServants=[...result.deck.servants];
   this.renderDeckBuilder();
   this.refreshDeckPresetSummary(`Loaded slot ${slot} into the draft. Apply it when ready.`);
  }catch(error){
   status.textContent=error instanceof Error?error.message:'Could not load this deck preset.';
  }
 }
 deleteCurrentDeckPreset(){
  const status=document.getElementById('deck-preset-status')!;
  try{
   const slot=this.getSelectedPresetSlot();
   deleteDeckPreset(window.localStorage,slot);
   this.refreshDeckPresetSummary(`Deleted slot ${slot}.`);
  }catch(error){
   status.textContent=error instanceof Error?error.message:'Could not delete this deck preset.';
  }
 }
 exportDeckCode():boolean{
  this.captureDeckDraft();
  const feedback=document.getElementById('deck-code-status')!;
  const input=document.getElementById('deck-code') as HTMLInputElement;
  try{
   const code=encodeDeckCode({troops:this.draftTroops as DeckConfig['troops'],servants:[...this.draftServants]});
   input.value=code;
   feedback.textContent='Deck code created. Copy it and send it to your friend.';
   return true;
  }catch(error){
   input.value='';
   feedback.textContent=error instanceof Error?error.message:'Could not encode this deck.';
   return false;
  }
 }
 importDeckCode(){
  const input=document.getElementById('deck-code') as HTMLInputElement;
  const feedback=document.getElementById('deck-code-status')!;
  const result=decodeDeckCode(input.value);
  if(!result.valid){feedback.textContent=result.error;return;}
  this.draftTroops=[...result.deck.troops];
  this.draftServants=[...result.deck.servants];
  this.renderDeckBuilder();
  feedback.textContent='Deck imported into the draft. Review the selection, then click Apply deck & restart.';
 }
 async copyDeckCode(){
  const input=document.getElementById('deck-code') as HTMLInputElement;
  const feedback=document.getElementById('deck-code-status')!;
  if(!input.value.trim()&&!this.exportDeckCode())return;
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
   await navigator.clipboard.writeText(input.value);
   feedback.textContent='Deck code copied.';
  }catch{
   input.focus();input.select();
   feedback.textContent='Clipboard unavailable. The code is selected; copy it manually.';
  }
 }
 async applyDeck(){
  if(this.networkRole!=='offline'){this.setOnlineStatus('Leave the friend match before changing decks.');return;}
  const troops=Array.from(document.querySelectorAll<HTMLInputElement>('#troop-options input:checked')).map(input=>input.value) as DeckConfig['troops'];
  const selectedServants=Array.from(document.querySelectorAll<HTMLInputElement>('#servant-options input:checked')).map(input=>input.value) as DeckConfig['servants'];
  const candidate:DeckConfig={troops,servants:selectedServants};
  const validation=validateDeck(candidate);
  const feedback=document.getElementById('deck-feedback')!;
  if(!validation.valid){feedback.textContent=validation.errors.join(' ');feedback.classList.add('error');return;}
  const applyButton=document.getElementById('apply-deck') as HTMLButtonElement;
  const deckInputs=document.querySelectorAll<HTMLInputElement>('#troop-options input,#servant-options input');
  const roomButtons=[document.getElementById('host-room'),document.getElementById('join-room')] as HTMLButtonElement[];
  applyButton.disabled=true;deckInputs.forEach(input=>input.disabled=true);roomButtons.forEach(button=>button.disabled=true);
  feedback.textContent='Loading canonical NP names for selected Atlas Servants…';feedback.classList.remove('error');
  this.playerDeck={troops:[...candidate.troops],servants:[...candidate.servants]};
  this.draftTroops=[...candidate.troops];this.draftServants=[...candidate.servants];
  const selectedAtlas=this.atlasDeckOptions.filter(option=>candidate.servants.includes(option.id));
  const detailResults=await Promise.allSettled(selectedAtlas.map(async option=>{
   const details=await fetchAtlasServantDetails(option.region,option.servant.id);
   option.servant.npName=details.npName??undefined;
   option.servant.npDescription=details.npDescription??undefined;
   registerExternalServants([option.servant],option.region);
  }));
  const failures=detailResults.filter(result=>result.status==='rejected').length;
  this.renderDeckBuilder();
  this.resetMatch(this.playerDeck);this.selected=null;
  feedback.textContent=failures>0
   ?`Deck applied. ${failures} NP detail request(s) failed; class-template names remain as fallback.`
   :'Deck applied. Selected Atlas Servant NP names loaded.';
  feedback.classList.remove('error');
  const roomActive=this.networkRole!=='offline';
  applyButton.disabled=roomActive;deckInputs.forEach(input=>input.disabled=roomActive);roomButtons.forEach(button=>button.disabled=roomActive);
  this.refreshUi();
 }
 onArenaClick(x:number,y:number){
  if(this.match.phase==='ended')return;
  if(this.networkRole==='host'&&!this.remoteDeck){this.setOnlineStatus('Waiting for a friend to join your room.');return;}
  if(this.networkRole==='guest'&&!this.networkReady){this.setOnlineStatus('Waiting for the host to accept your deck.');return;}
  if(this.networkRole==='guest'&&!this.connection?.open){this.setOnlineStatus('Not connected to the host.');return;}
  if(!this.selected){
   const clicked=this.match.units.find(u=>u.owner===this.localSide&&u.card.kind==='servant'&&u.hp>0&&Math.hypot(u.x-x,u.y-y)<28);
   if(clicked){
    this.selectedServantId=clicked.id;
    if(clicked.np>=100){
     if(this.networkRole==='guest')this.sendGuestCommand({type:'release-np',owner:1,unitId:clicked.id});
     else{this.simulation.releaseNoblePhantasm(this.localSide,clicked.id);this.consumePresentationEvents();}
    }else this.refreshUi();
    return;
   }
   this.selectedServantId=null;this.refreshUi();return;
  }
  const lane=(x<400?0:1) as 0|1;
  const card=byId(this.selected);
  const insideDeploymentZone=this.localSide===0?(y>=350&&y<=700):(y>=0&&y<=350);
  if(!insideDeploymentZone){this.log(this.localSide===0?'Deploy only on your lower half.':'Deploy only on your upper half.');return;}
  const spawnY=this.localSide===0?clamp(y,380,660):clamp(y,40,320);
  if(this.networkRole==='guest'){
   this.sendGuestCommand({type:'deploy',owner:1,cardId:card.id,lane,x:clamp(x,140,660),y:spawnY});
   return;
  }
  const validation=this.simulation.deploy(this.localSide,card,lane,clamp(x,140,660),spawnY);
  if(!validation.valid){this.log(validation.reason||'Invalid deployment.');return;}
  this.selected=null;this.refreshUi();
 }

 showNpCutin(activation:NoblePhantasmActivation){
  const root=document.getElementById('np-cutin');
  if(!root)return;
  const banner=document.createElement('div');banner.className=`np-banner ${activation.owner===0?'from-right':'from-left'}`;
  const label=document.createElement('small');label.textContent=`${activation.owner===0?'PLAYER':'OPPONENT'} · NOBLE PHANTASM`;
  const name=document.createElement('strong');name.textContent=activation.npName;
  const cls=document.createElement('span');cls.textContent=`${activation.servantName} · ${activation.servantClass}`;
  banner.append(label,name,cls);root.replaceChildren(banner);
  banner.addEventListener('animationend',()=>banner.remove(),{once:true});
 }
 consumePresentationEvents(){
  for(const activation of this.simulation.takeNoblePhantasmEvents()){
   this.showNpCutin(activation);
   this.npEffects.push({x:activation.x,y:activation.y,age:0,owner:activation.owner,effectType:activation.effectType});
   if(this.networkRole==='host'&&this.connection?.open)this.connection.send({type:'np-event',protocolVersion:PEER_PROTOCOL_VERSION,activation} satisfies PeerMessage);
  }
 }

 update(_:number,delta:number){
  this.npEffects=this.npEffects.map(effect=>({...effect,age:effect.age+Math.max(0,delta)/1000})).filter(effect=>effect.age<0.65);
  if(this.networkRole==='guest'||(this.networkRole==='host'&&!this.remoteDeck)){this.draw();if(this.time.now-this.lastUi>250){this.refreshUi();this.lastUi=this.time.now;}return;}
  if(this.match.phase==='ended'){if(this.networkRole==='host'&&!this.finalSnapshotSent){this.sendNetworkSnapshot();this.finalSnapshotSent=true;}this.draw();return;}
  this.acc+=scaledFrameDelta(delta,this.simulationSpeed);
  while(this.acc>=50){
   this.simulation.step(.05);this.consumePresentationEvents();this.acc-=50;
   if(this.networkRole==='host'&&this.connection?.open){this.snapshotTimer+=.05;if(this.snapshotTimer>=.1){this.sendNetworkSnapshot();this.snapshotTimer=0;}}
  }
  this.draw();
  if(this.time.now-this.lastUi>250){this.refreshUi();this.lastUi=this.time.now;}
 }
 log(message:string){this.simulation.log(message);this.refreshUi();}

 refreshUi(){
  if(!this.ui)return;const p=this.match.players[this.localSide],opponent=this.match.players[1-this.localSide];
  this.ui.replaceChildren();
  for(const id of p.hand){
   const card=byId(id);const button=document.createElement('button');button.className=`card ${card.kind} ${this.selected===id?'selected':''}`;button.dataset.id=id;button.disabled=p.mana<card.cost;button.style.setProperty('--card-color',`#${card.color.toString(16).padStart(6,'0')}`);button.title=`${card.name} · ${card.role}${card.npName?` · NP: ${card.npName}`:''}${card.npDescription?` · Atlas NP reference (gameplay uses class template): ${card.npDescription}`:''}`;
   const name=document.createElement('b');name.textContent=card.name;
   const detail=document.createElement('small');detail.textContent=`${card.cost} Mana · ${card.cls}`;
   button.append(name,detail);button.addEventListener('click',()=>{this.selected=this.selected===id?null:id;this.selectedServantId=null;this.refreshUi();});this.ui.append(button);
  }
  this.renderServantActions();
  const opponentLabel=this.networkRole==='offline'?'AI':'OPPONENT';
  const status=document.getElementById('status')!;status.textContent=`${this.networkRole==='offline'?'AI MATCH':this.networkRole.toUpperCase()} · ${this.match.phase.toUpperCase()} · ${Math.floor(this.match.time)}s · Mana ${p.mana.toFixed(1)} · ${opponentLabel} ${opponent.mana.toFixed(1)}`;
  const won=this.match.winner===this.localSide;
  const zone=this.localSide===0?'lower':'upper';
  document.getElementById('hint')!.textContent=this.match.phase==='ended'?(this.match.winner===null?'Draw — restart to play again.':won?'Victory — restart for another match.':'Defeat — restart and try a new deck.'):(this.networkRole==='host'&&!this.remoteDeck?'Waiting for a friend to join the room.':this.selectedServantId!==null?'Servant selected — use the skill panel, or click it again when its NP is ready.':this.selected?'Selected '+byId(this.selected).name+' — click a lane in your '+zone+' half.':'Select a card to deploy, or click one of your Servants to inspect its skill. Click a glowing Servant to release its NP.');
  const log=document.getElementById('log')!;const logItems=document.createDocumentFragment();for(const event of this.match.events){const item=document.createElement('li');item.textContent=event;logItems.append(item);}log.replaceChildren(logItems);
 }
 renderServantActions(){
  const root=document.getElementById('servant-actions');if(!root)return;
  root.replaceChildren();
  const unit=this.match.units.find(candidate=>candidate.id===this.selectedServantId&&candidate.owner===this.localSide&&candidate.card.kind==='servant'&&candidate.hp>0);
  if(!unit){this.selectedServantId=null;root.textContent='Click one of your deployed Servants to inspect its skill.';return;}
  const skill=unit.card.skill;
  if(!skill){root.textContent=`${unit.card.name} has no active skill.`;return;}
  const labels={shield:'Aegis',heal:'Mend',burst:'Focus'} as const;
  const descriptions={shield:'Gain 500 shield for 4 seconds.',heal:'Restore 350 HP to the most injured ally.',burst:'Add 35 damage to the next successful attack.'} as const;
  const title=document.createElement('strong');title.textContent=`${unit.card.name} · ${unit.card.cls}`;
  const detail=document.createElement('small');detail.textContent=descriptions[skill];
  const button=document.createElement('button');
  const cooling=unit.skillCd>0;
  const noWoundedAlly=skill==='heal'&&!this.match.units.some(ally=>ally.owner===unit.owner&&ally.hp>0&&ally.hp<ally.maxHp);
  button.textContent=cooling?`${labels[skill]} · ${Math.ceil(unit.skillCd)}s cooldown`:noWoundedAlly?'No injured ally':`Use Skill · ${labels[skill]}`;
  button.disabled=cooling||noWoundedAlly||this.match.phase==='ended'||(this.networkRole==='guest'&&(!this.networkReady||!this.connection?.open));
  button.addEventListener('click',()=>{
   const command={type:'activate-skill',owner:this.localSide,unitId:unit.id} satisfies BattleCommand;
   if(this.networkRole==='guest'){this.sendGuestCommand(command);return;}
   const result=this.simulation.executeCommand(command);
   if(!result.accepted)this.setOnlineStatus(result.reason||'Skill could not be used.');
   this.refreshUi();
  });
  root.append(title,detail,button);
 }

 draw(){
  const g=this.graphics;g.clear();
  g.fillStyle(0x0a1220,1);g.fillRect(0,0,800,700);
  g.fillStyle(0x15253a,1);g.fillRoundedRect(48,24,704,652,18);
  g.lineStyle(2,0x49617e,.9);g.strokeRoundedRect(48,24,704,652,18);
  g.fillStyle(0x1b3045,1);g.fillRoundedRect(70,35,660,630,10);
  g.fillStyle(0x7a3447,.16);g.fillRect(72,37,656,298);
  g.fillStyle(0x28608a,.16);g.fillRect(72,365,656,298);
  for(const x of [260,540]){
   g.fillStyle(0x314b63,.34);g.fillRoundedRect(x-82,42,164,616,8);
   g.lineStyle(1,0x7790aa,.22);g.strokeRoundedRect(x-82,42,164,616,8);
   for(let y=64;y<330;y+=32){g.lineStyle(1,0x8ca5bf,.18);g.lineBetween(x,y,x,y+10);}
   for(let y=372;y<645;y+=32){g.lineStyle(1,0x8ca5bf,.18);g.lineBetween(x,y,x,y+10);}
  }
  g.lineStyle(2,0x8aa0b8,.3);g.lineBetween(400,42,400,658);
  g.fillStyle(0x28506a,1);g.fillRect(72,335,656,30);
  g.lineStyle(2,0x75a5c2,.75);g.lineBetween(72,335,728,335);g.lineBetween(72,365,728,365);
  for(const x of [260,540]){
   g.fillStyle(0x6d8496,1);g.fillRoundedRect(x-39,337,78,26,4);
   g.lineStyle(1,0xc1d0dc,.55);g.strokeRoundedRect(x-39,337,78,26,4);
   for(let plank=-2;plank<=2;plank++){g.lineStyle(1,0x273c50,.8);g.lineBetween(x+plank*14,339,x+plank*14,361);}
  }
  for(const t of this.match.towers){
   const core=t.lane==='core';const w=core?54:46,h=core?48:40;
   const col=t.owner===0?0x4f9fe8:0xd66d79;
   g.fillStyle(0x0c1727,.65);g.fillRoundedRect(t.x-w/2-4,t.y-h/2-4,w+8,h+8,8);
   g.fillStyle(t.hp>0?col:0x343e4e,1);g.fillRoundedRect(t.x-w/2,t.y-h/2,w,h,core?10:7);
   g.lineStyle(core?3:2,t.owner===0?0xb5dcff:0xffc1c8,.9);g.strokeRoundedRect(t.x-w/2,t.y-h/2,w,h,core?10:7);
   if(core){g.lineStyle(2,0xffe5a8,.8);g.strokeCircle(t.x,t.y,10);g.fillStyle(0xffe5a8,1);g.fillCircle(t.x,t.y,3);}
   else{g.fillStyle(0xffffff,.85);g.fillCircle(t.x,t.y,4);g.lineStyle(1,0xffffff,.6);g.lineBetween(t.x-10,t.y,t.x+10,t.y);}
   g.fillStyle(0x091321,1);g.fillRoundedRect(t.x-w/2-1,t.y-h/2-12,w+2,5,2);
   g.fillStyle(t.owner===0?0x71d7ae:0xffa0a8,1);g.fillRoundedRect(t.x-w/2,t.y-h/2-11,(w)*clamp(t.hp/t.maxHp,0,1),3,2);
   if(core){
    const unlocked=this.match.towers.some(other=>other.owner===t.owner&&other.lane!=='core'&&other.hp<=0);
    if(!unlocked){g.lineStyle(2,0xffd889,.95);g.strokeCircle(t.x,t.y+2,8);g.fillStyle(0xffd889,1);g.fillRoundedRect(t.x-5,t.y-1,10,9,2);}
   }
  }
  const activeIds=new Set<number>();
  const symbols:Record<string,string>={Saber:'S',Archer:'A',Lancer:'L',Rider:'R',Caster:'C',Assassin:'As',Berserker:'B'};
  for(const u of this.match.units){
   activeIds.add(u.id);
   const servant=u.card.kind==='servant',radius=servant?14:10;
   g.fillStyle(0x07111e,.55);g.fillCircle(u.x+2,u.y+3,radius+3);
   g.fillStyle(u.card.color,1);g.fillCircle(u.x,u.y,radius);
   g.lineStyle(servant?3:2,u.owner===0?0xe6f5ff:0x1c2635,1);g.strokeCircle(u.x,u.y,radius);
   if(servant){g.lineStyle(1,u.owner===0?0x9ed5ff:0xffb7c1,.9);g.strokeCircle(u.x,u.y,radius+4);}
   g.fillStyle(0x081321,.9);g.fillRoundedRect(u.x-17,u.y-radius-10,34,4,2);
   g.fillStyle(u.owner===0?0x6fe0b1:0xff9aa6,1);g.fillRoundedRect(u.x-16,u.y-radius-9,32*clamp(u.hp/u.maxHp,0,1),2,1);
   if(servant){
    g.fillStyle(0x081321,.9);g.fillRoundedRect(u.x-16,u.y+radius+4,32,3,1);
    g.fillStyle(0xffd166,1);g.fillRoundedRect(u.x-16,u.y+radius+4,32*clamp(u.np/100,0,1),3,1);
   }
   let label=this.unitLabels.get(u.id);
   if(!label){label=this.add.text(u.x,u.y,symbols[u.card.cls]||'?',{fontFamily:'Arial',fontSize:servant?'10px':'9px',fontStyle:'bold',color:'#ffffff',stroke:'#102033',strokeThickness:2}).setOrigin(.5).setDepth(5);this.unitLabels.set(u.id,label);}
   label.setPosition(u.x,u.y);label.setText(symbols[u.card.cls]||'?');
   if(u.id===this.selectedServantId){g.lineStyle(2,0xf3c969,1);g.strokeCircle(u.x,u.y,radius+12);}
   if(u.np>=100){g.lineStyle(2,0xffe49a,1);g.strokeCircle(u.x,u.y,radius+8);g.fillStyle(0xffd166,1);g.fillCircle(u.x+radius-1,u.y-radius+1,4);}
  }
  for(const [id,label] of this.unitLabels){if(!activeIds.has(id)){label.destroy();this.unitLabels.delete(id);}}
  for(const effect of this.npEffects){
   const progress=effect.age/.65;const alpha=1-progress;
   const effectColor=effect.effectType==='heal'?0x6fe0b1:effect.effectType==='shield'?0x72d9ed:effect.owner===0?0xffd166:0x91a9ff;
   g.lineStyle(4,effectColor,alpha);g.strokeCircle(effect.x,effect.y,24+progress*105);
   g.lineStyle(2,0xffffff,.7*alpha);g.strokeCircle(effect.x,effect.y,12+progress*70);
   g.fillStyle(effectColor,.08*alpha);g.fillCircle(effect.x,effect.y,20+progress*65);
  }
 }
}
const config:Phaser.Types.Core.GameConfig={type:Phaser.AUTO,parent:'game',width:800,height:700,backgroundColor:'#111d31',scene:[Arena],scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}};
new Phaser.Game(config);
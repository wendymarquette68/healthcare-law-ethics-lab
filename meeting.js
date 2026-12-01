const $=id=>document.getElementById(id);
const paperTrail = ["Which ONE of these can staff act on right now?","a signed MOLST form","Mr. Ellis's written ventilation instruction","a Do Not Resuscitate tattoo","a relative saying \"he already decided.\""];
const roundNames = {paperBefore:'Paper trail: before',paperAfter:'Paper trail: after'};
const polls={
 paperBefore:paperTrail,
 paperAfter:paperTrail,
 family:['Which question should the administrator ask first?','What did Mr. Ellis mean by recovery?','Which findings support the current prognosis?','What concerns have the siblings raised?'],
 tattoo:['What should your briefing prioritize at arrival?','Describe the tattoo and its uncertainty.','Coordinate the effort to locate records.','Clarify the applicable emergency protocol.'],
 oregon:['What should your response to the family emphasize first?','Acknowledge the concern they are raising.','Explain who may make the request in Oregon.','Offer a conversation about care and comfort.']
};
for(const [k,p] of Object.entries(polls))$('poll').add(new Option(roundNames[k] || p[0],k));
function updateText(id, value) {
 const element = $(id);
 if (element.textContent !== value) element.textContent = value;
}

let pendingStatus, joining = false;
let state,auth='',rendered='',audioRoom,track,wantsTalk=false,held=false,latched=false,audioGeneration=0,busy=false;
async function api(action,data={}){
 const r=await fetch('/api/classroom',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data,key:auth})});if(!r.headers.get('content-type')?.includes('json'))throw Error('The live meeting requires the deployed classroom service.');
 const j=await r.json();if(!r.ok)throw Error(j.error);return j;
}
function render(s){
 const hadBallotFocus = $('ballot').contains(document.activeElement);
 const hadTeamFocus = $('team').contains(document.activeElement);
 const hadJoinFocus = $('join').contains(document.activeElement);
 if(state&&(s.session!==state.session||s.phase==='ended'))leave();
 state=s;const active=s.session&&s.phase!=='ended';$('join').hidden=!!(s.me&&active);$('team').hidden=!s.me||!active;
 if(s.me){$('heading').textContent='Team '+s.me.room;$('roster').textContent=s.roster.map(m=>m.name).join(' · ');$('seat').textContent='Your seat is '+s.me.seat+'. Use this seat for the role rotation on the case page.'}
 const p=polls[s.poll]||polls.family;updateText('prompt',['open','closed'].includes(s.phase)?p[0]:s.phase==='ended'?'Meeting ended.':'Waiting for the instructor to open a poll.');
 const token=s.session+s.poll+s.phase;
 if(rendered!==token){rendered=token;$('choices').replaceChildren();p.slice(1).forEach((v,i)=>{const l=document.createElement('label'),r=document.createElement('input');r.type='radio';r.name='answer';r.value=i;r.required=true;r.checked=s.ballot===i;l.append(r,' '+v);$('choices').append(l)})}
 $('ballot').hidden=!s.me||s.phase!=='open';updateText('receipt', s.ballot != null ? 'Your saved vote: ' + p[s.ballot + 1] : '');
 updateText('results', s.tally ? 'Class results: ' + s.tally.map((count, index) => p[index + 1] + ' ' + count + (count === 1 ? ' vote' : ' votes')).join(' • ') : '');
 if (s.tally && roundNames[s.poll]) {
   const key = 'hcmn441.paper.before.' + s.session;
   try {
     if (s.poll === 'paperBefore') localStorage.setItem(key, JSON.stringify(s.tally));
     if (s.poll === 'paperAfter') {
       const before = JSON.parse(localStorage.getItem(key));
       if (Array.isArray(before)) updateText('results', 'Before and after (votes). ' + paperTrail.slice(1).map((label,i)=>label + ': ' + before[i] + ' before, ' + s.tally[i] + ' after').join('. '));
     }
   } catch { /* The current round remains visible when storage is unavailable. */ }
 }
 if (hadJoinFocus && !$('team').hidden) $('heading').focus();
 if (hadBallotFocus && $('ballot').hidden) $('prompt').focus();
 if (hadTeamFocus && $('team').hidden) $('code').focus();
 $('dashboard').hidden=!s.admin;if(s.admin){updateText('phase', 'Meeting status: ' + s.phase);$('teams').replaceChildren(...s.teams.map(t=>{const li=document.createElement('li');li.textContent='Team '+t.room+' · '+t.joined+' joined · '+t.voted+' voted';return li}));$('start').disabled=!!active;$('close').disabled=s.phase!=='open';$('end').disabled=!active;$('open').disabled=!active||s.phase==='open'||s.completed.includes($('poll').value)}
}
async function run(action, data, background = false) {
 if (busy) return;
 busy = true;
 try {
  render(await api(action, data));
  if (!background) updateText('message', '');
 } catch (error) {
  if (!background) updateText('message', error.message);
 } finally {
  busy = false;
 }
}

$('joinform').onsubmit = async event => {
 event.preventDefault();
 if (joining) return;
 joining = true;
 try {
  // Let any in-flight status request establish the cookie before joining.
  await pendingStatus;
  if (!state?.me || state.phase === 'ended') {
   await run('join', {name: $('name').value, code: $('code').value});
  }
 } finally {
  joining = false;
 }
};
$('ballot').onsubmit=e=>{e.preventDefault();run('vote',{session:state.session,poll:state.poll,choice:Number(new FormData(e.target).get('answer'))})};
$('unlock').onclick=()=>{auth=$('key').value;$('key').value='';run('status')};$('poll').onchange=()=>state&&render(state);
for(const a of ['start','open','close','end'])$(a).onclick=()=>{if(a==='end'&&!confirm('End this meeting for all teams?'))return;run(a,{poll:$('poll').value})};
function leave(){audioGeneration++;wantsTalk=false;held=false;latched=false;
 $('toggle-mic').setAttribute('aria-pressed', 'false');
 $('toggle-mic').disabled = true;track?.stop();track=null;audioRoom?.disconnect();audioRoom=null;$('speakers').replaceChildren();$('mic').disabled=true;$('connect').disabled=false;$('disconnect').disabled=true;$('sound').textContent='Microphone off.'}
$('disconnect').onclick=leave;
$('connect').onclick=async()=>{
 const g=++audioGeneration;$('connect').disabled=true;
 try{const token=await api('audio');const {Room,RoomEvent,createLocalAudioTrack}=await import('https://cdn.jsdelivr.net/npm/livekit-client@2.15.6/+esm');if(g!==audioGeneration)return;
 const room=new Room();audioRoom=room;room.on(RoomEvent.TrackSubscribed,t=>{if(t.kind==='audio')$('speakers').append(t.attach())});room.on(RoomEvent.TrackUnsubscribed,t=>t.detach().forEach(e=>e.remove()));room.on(RoomEvent.Disconnected,()=>{if(g===audioGeneration)leave()});
 await room.connect(token.url,token.token);await room.startAudio();const mic=await createLocalAudioTrack({echoCancellation:true,noiseSuppression:true});if(g!==audioGeneration){mic.stop();return}track=mic;await mic.mute();await room.localParticipant.publishTrack(mic);$('mic').disabled=false;$('toggle-mic').disabled=false;$('disconnect').disabled=false;$('sound').textContent='Connected. Microphone muted.';
 }catch(e){leave();$('sound').textContent='Audio unavailable: '+e.message}
};
async function talk(on){wantsTalk=on;const t=track;if(!t)return;try{if(on){await t.unmute();if(!wantsTalk)await t.mute()}else await t.mute();$('sound').textContent=wantsTalk?'Your team can hear you.':'Microphone muted.'}catch(e){leave()}}
function setHeld(value) {
 held = value;
 talk(held || latched);
}

function setLatched(value) {
 latched = value;
 $('toggle-mic').setAttribute('aria-pressed', String(value));
 talk(held || latched);
}

$('toggle-mic').onclick = () => setLatched(!latched);
$('mic').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);setHeld(true)};
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('mic').addEventListener(event,()=>setHeld(false));
$('mic').onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)setHeld(true)}};
$('mic').onkeyup=e=>{if([' ','Enter'].includes(e.key))setHeld(false)};$('mic').addEventListener('blur', () => setHeld(false));
function muteOnLeave() {
 held = false;
 setLatched(false);
}
window.addEventListener('blur', muteOnLeave);
document.addEventListener('visibilitychange', () => {
 if (document.hidden) muteOnLeave();
});
pendingStatus = run('status');
setInterval(() => {
 if (!document.hidden && !joining && !busy) pendingStatus = run('status', undefined, true);
}, 3500);

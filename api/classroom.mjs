import {createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
const env=process.env;
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length>0&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const sign=(text,key)=>createHmac('sha256',key).update(text).digest('base64url');
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function error(status,message){throw Object.assign(new Error(message),{status})}
const roomCapacities = [...Array(12).fill(3), 4];
const pollSizes = new Map([['family', 3], ['tattoo', 3], ['oregon', 3], ['paperBefore', 4], ['paperAfter', 4]]);
const maxWriteAttempts = 64;

export function change(s,action,data,id,admin){
 if(action==='start'){
  if(!admin)error(403,'Instructor access required.');
  if(s.session&&s.phase!=='ended')error(409,'End the current meeting first.');
  return {session:randomUUID(),members:{},votes:{},poll:'family',phase:'ready'};
 }
 if(!s.session||s.phase==='ended')error(409,'Waiting for the instructor to start a meeting.');
 if(action==='join'){
  if(s.members[id])return s;
  const counts = roomCapacities.map(() => 0);
  for (const member of Object.values(s.members)) counts[member.room - 1]++;

  const available = counts.map((count, index) => ({room: index + 1, count}))
   .filter(({room, count}) => count < roomCapacities[room - 1]);
  if (!available.length) error(409, 'This meeting is full. All 40 seats are assigned. Contact your instructor.');

  const smallest = Math.min(...available.map(({count}) => count));
  const candidates = available.filter(({count}) => count === smallest);
  const {room, count} = candidates[randomInt(candidates.length)];
  const seat = count + 1;
  const name = String(data.name || '').trim().slice(0, 40);
  s.members[id] = {room, seat, name: name || 'Seat ' + seat};
  return s;
 }
 if(action==='vote'){
  if(!s.members[id]||s.phase!=='open'||data.poll!==s.poll||data.session!==s.session)error(409,'This ballot is unavailable.');
  if(!Number.isInteger(data.choice)||data.choice<0||data.choice >= pollSizes.get(s.poll))error(400,'Choose one answer.');
  (s.votes[s.poll]??={})[id]=data.choice;return s;
 }
 if(!admin)error(403,'Instructor access required.');
 if(action==='open'&&pollSizes.has(data.poll)&&!s.votes[data.poll]&&s.phase!=='open'){
  s.phase='open';s.poll=data.poll;s.votes[s.poll]={};return s;
 }
 if(action==='close'&&s.phase==='open'){s.phase='closed';return s}
 if(action==='end'){s.phase='ended';return s}
 error(409,'That action is unavailable for the current meeting.');
}
export function view(s,id,admin){
 const me=s.members[id],votes=s.votes[s.poll]||{};
 const tally=Array(pollSizes.get(s.poll) ?? 3).fill(0);for(const c of Object.values(votes))tally[c]++;
 return {session:s.session,phase:s.phase,poll:s.poll,admin,me,ballot:votes[id],completed:Object.keys(s.votes),
 roster:me?Object.values(s.members).filter(m=>m.room===me.room):[],
 teams:admin?Array.from({length:13},(_,i)=>({room:i+1,joined:Object.values(s.members).filter(m=>m.room===i+1).length,voted:Object.keys(votes).filter(k=>s.members[k]?.room===i+1).length})):undefined,
 tally:s.phase==='closed'||s.phase==='ended'?tally:undefined};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');try{
 if(req.method!=='POST')error(405,'POST required.');
 if(!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host)error(403,'Open the classroom page first.');
 if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY||!env.CLASSROOM_INSTRUCTOR_KEY||!env.CLASSROOM_JOIN_CODE)error(503,'The classroom service is awaiting configuration.');
 const data=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
 const key=env.CLASSROOM_INSTRUCTOR_KEY;
 const raw=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('hcmnroom='))?.slice(9)||'';
 const [old,sig]=raw.split('.');const id=old&&same(sig,sign(old,key))?old:randomUUID();
 res.setHeader('Set-Cookie','hcmnroom='+id+'.'+sign(id,key)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800');
 const admin=same(data.key,key);const action=data.action;
 const url=env.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/hcmn441_live_session?id=eq.1';
 const headers={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'};
 for(let attempt=0;attempt<maxWriteAttempts;attempt++){
  const r=await fetch(url,{headers});if(!r.ok)error(503,'Classroom database unavailable.');
  const row=(await r.json())[0];if(!row)error(503,'Install the classroom schema.');
  const s=row.state;
  if(action==='join'&&!s.members[id]&&!same(String(data.code||''),env.CLASSROOM_JOIN_CODE))error(403,'Check the classroom join code.');
  if(action==='status'){if(data.key&&!admin)error(403,'Check the instructor key.');return res.json(view(s,id,admin))}
  if(action==='audio'){
   const m=s.members[id];if(!m||s.phase==='ended')error(403,'Join a team first.');
   if(!env.LIVEKIT_URL||!env.LIVEKIT_API_KEY||!env.LIVEKIT_API_SECRET)error(503,'Team audio is awaiting configuration.');
   const now=Math.floor(Date.now()/1000);
   const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({iss:env.LIVEKIT_API_KEY,sub:id,name:m.name,nbf:now-5,exp:now+900,video:{roomJoin:true,room:'hcmn441-'+s.session+'-'+m.room,canPublish:true,canPublishSources:['microphone'],canSubscribe:true,canPublishData:false}});
   return res.json({url:env.LIVEKIT_URL,token:body+'.'+sign(body,env.LIVEKIT_API_SECRET)});
  }
  // A retry with the same cookie already has a seat and needs no write.
  if (action === 'join' && s.members[id] && s.phase !== 'ended') return res.json(view(s,id,admin));
  // Recalculate the smallest teams after a concurrent update wins the write.
  const updated=change(s,action,data,id,admin);
  const w=await fetch(url+'&revision=eq.'+row.revision,{method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({state:updated,revision:row.revision+1})});
  if(!w.ok)error(503,'Unable to save classroom change.');
  if((await w.json()).length)return res.json(view(updated,id,admin));
 }
 error(409,'Classroom busy. Try again.');
 }catch(e){res.status(e.status||500).json({error:e.status?e.message:'Unable to reach classroom service.'})}
}
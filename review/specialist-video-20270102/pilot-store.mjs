import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
const hash=x=>createHash('sha256').update(String(x??'')).digest();
const eq=(a,b)=>timingSafeEqual(a,hash(b));
const err=code=>{throw Object.assign(new Error(code),{code})};
const active=new Set(['ringing','accepted','connected']);
const closed=new Set(['declined','missed','failed','ended']);
export class PilotStore{
 constructor({now=()=>Date.now(),ringMs=45000,setupMs=60000,callMs=3600000,maxCalls=5,rateMs=60000}={}){Object.assign(this,{now,ringMs,setupMs,callMs,maxCalls,rateMs});this.companies=new Map();this.calls=new Map();this.rates=new Map();}
 add(id,secret){if(this.companies.has(id)||typeof secret!=='string'||!secret)err('invalid_company');this.companies.set(id,{id,key:hash(secret),enabled:false,online:false})}
 company(id){let c=this.companies.get(id);if(!c)err('not_found');return c}
 owner(id,token){let c=this.company(id);if(!eq(c.key,token))err('forbidden');return c}
 configure(id,token,patch){let c=this.owner(id,token);if(typeof patch.enabled==='boolean')c.enabled=patch.enabled;if(typeof patch.online==='boolean')c.online=patch.online;return this.status(id)}
 status(id){let {enabled,online}=this.company(id);return {id,enabled,online}}
 cleanup(c){let now=this.now();if(c.state==='ringing'&&now-c.startedAt>=this.ringMs)this.finish(c,'missed');else if(c.state==='accepted'&&now-c.acceptedAt>=this.setupMs)this.finish(c,'failed');else if(c.state==='connected'&&now-c.connectedAt>=this.callMs)this.finish(c,'ended')}
 finish(c,state){c.state=state;c.endedAt=this.now();c.signals=[];}
 dial(companyId,ip){let b=this.company(companyId);if(!b.enabled)err('disabled');if(!b.online)err('offline');for(let c of this.calls.values()){this.cleanup(c);if(c.companyId===companyId&&active.has(c.state))err('busy')}
 const ik=JSON.stringify([companyId,String(ip)]),now=this.now();let hits=(this.rates.get(ik)||[]).filter(t=>now-t<this.rateMs);if(hits.length>=this.maxCalls)err('rate_limited');hits.push(now);this.rates.set(ik,hits);let token=randomBytes(32).toString('base64url'),id=randomUUID();let c={id,companyId,guestKey:hash(token),state:'ringing',startedAt:now,acceptedAt:null,connectedAt:null,endedAt:null,signals:[],seq:0,offer:false,answer:false,connectedRoles:new Set()};this.calls.set(id,c);return {...this.public(c),token};}
 call(id){let c=this.calls.get(id);if(!c)err('not_found');this.cleanup(c);return c}
 role(c,t){if(eq(c.guestKey,t))return 'guest';if(eq(this.company(c.companyId).key,t))return 'operator';err('forbidden')}
 public(c){return {id:c.id,companyId:c.companyId,state:c.state,startedAt:c.startedAt,acceptedAt:c.acceptedAt,connectedAt:c.connectedAt,endedAt:c.endedAt}}
 read(id,t){let c=this.call(id);this.role(c,t);return this.public(c)}
 incoming(company,token){this.owner(company,token);return [...this.calls.values()].filter(c=>{this.cleanup(c);return c.companyId===company&&active.has(c.state)}).map(c=>this.public(c));}
 accept(id,t){let c=this.call(id);if(this.role(c,t)!=='operator')err('forbidden');if(c.state!=='ringing'||!this.company(c.companyId).enabled)err('invalid_state');c.state='accepted';c.acceptedAt=this.now();return this.public(c)}
 decline(id,t){let c=this.call(id);if(this.role(c,t)!=='operator')err('forbidden');if(c.state!=='ringing')err('invalid_state');this.finish(c,'declined');return this.public(c)}
 signal(id,t,type,data){let c=this.call(id),from=this.role(c,t);if(!['accepted','connected'].includes(c.state))err('not_accepted');if(!['offer','answer','ice'].includes(type)||!data||typeof data!=='object'||Array.isArray(data)||JSON.stringify(data).length>65536)err('bad_signal');if(type==='offer'||type==='answer'){if((type==='offer'&&from!=='guest')||(type==='answer'&&from!=='operator'))err('wrong_role');if(data.type!==type||typeof data.sdp!=='string'||!data.sdp.length)err('bad_signal');if(c[type])err('replayed_signal');if(type==='answer'&&!c.offer)err('invalid_state');c[type]=true;data={type:data.type,sdp:data.sdp};}else{if(typeof data.candidate!=='string'||data.candidate.length>4096)err('bad_signal');data={candidate:data.candidate,sdpMid:typeof data.sdpMid==='string'?data.sdpMid:null,sdpMLineIndex:Number.isInteger(data.sdpMLineIndex)?data.sdpMLineIndex:null,usernameFragment:typeof data.usernameFragment==='string'?data.usernameFragment:null}}if(c.signals.length>=256)err('signal_limit');c.signals.push({seq:++c.seq,from,type,data});return {ok:true,seq:c.seq};}
 poll(id,t,after){let c=this.call(id),role=this.role(c,t);if(!Number.isSafeInteger(after)||after<0)err('bad_cursor');return c.signals.filter(x=>x.from!==role&&x.seq>after).map(({seq,type,data})=>({seq,type,data}));}
 connected(id,t){let c=this.call(id),role=this.role(c,t);if(!['accepted','connected'].includes(c.state))err('invalid_state');c.connectedRoles.add(role);if(c.connectedRoles.size===2&&c.state==='accepted'){c.state='connected';c.connectedAt=this.now()}return this.public(c)}
 hangup(id,t){let c=this.call(id);this.role(c,t);if(!closed.has(c.state))this.finish(c,c.state==='connected'?'ended':c.state==='ringing'?'missed':'failed');return this.public(c)}
 stats(id,t){this.owner(id,t);let a=[...this.calls.values()].filter(c=>{this.cleanup(c);return c.companyId===id});return {initiated:a.length,answered:a.filter(c=>c.acceptedAt!==null).length,completed:a.filter(c=>c.state==='ended').length,missed:a.filter(c=>c.state==='missed').length,declined:a.filter(c=>c.state==='declined').length,failed:a.filter(c=>c.state==='failed').length,durationMs:a.filter(c=>c.state==='ended'&&c.connectedAt!==null).reduce((s,c)=>s+Math.max(0,c.endedAt-c.connectedAt),0)}}
}

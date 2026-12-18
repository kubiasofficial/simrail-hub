const SESSION_TTL_MS=180_000;
const MAX_BODY_BYTES=128;
const SESSION_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

async function readSession(request){
  if(!request.body)return null;
  const reader=request.body.getReader();
  const buffer=new Uint8Array(MAX_BODY_BYTES);
  let length=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(length+value.length>buffer.length){await reader.cancel();return null;}
      buffer.set(value,length);
      length+=value.length;
    }
    const data=JSON.parse(new TextDecoder().decode(buffer.subarray(0,length)));
    return data&&Object.keys(data).length===1&&typeof data.sessionId==='string'&&SESSION_ID.test(data.sessionId)
      ? data.sessionId:null;
  }catch{return null;}
  finally{reader.releaseLock();}
}

export default {
  async fetch(request,env){
    if(new URL(request.url).pathname!=='/v1/presence')return reply({error:'Not found'},404);
    if(request.method!=='POST')return reply({error:'Method not allowed'},405);
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Invalid content type'},415);
    try{
      const {success}=await env.LIMITER.limit({key:request.headers.get('CF-Connecting-IP')??'unknown'});
      if(!success)return reply({error:'Too many requests'},429);
      const sessionId=await readSession(request);
      if(!sessionId)return reply({error:'Invalid session'},400);
      const now=Date.now();
      const [,active]=await env.DB.batch([
        env.DB.prepare('INSERT INTO presence_sessions (id,expires) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET expires=max(expires,excluded.expires)').bind(sessionId,now+SESSION_TTL_MS),
        env.DB.prepare('SELECT COUNT(*) AS count FROM presence_sessions WHERE expires > ?').bind(now)
      ]);
      return reply({count:active.results[0].count});
    }catch{return reply({error:'Presence unavailable'},503);}
  },
  async scheduled(_event,env){
    await env.DB.prepare('DELETE FROM presence_sessions WHERE expires <= ?').bind(Date.now()).run();
  }
};

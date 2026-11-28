const PROVIDER='https://steamcommunity.com/openid/login';
export const NS='http://specs.openid.net/auth/2.0';
export function loginUrl(callback,realm){const u=new URL(PROVIDER);for(const [k,v] of Object.entries({ns:NS,mode:'checkid_setup',return_to:callback,realm,identity:NS+'/identifier_select',claimed_id:NS+'/identifier_select'}))u.searchParams.set('openid.'+k,v);return u.href;}
export function assertion(params,callback,now){
 const p=new Map();for(const [k,v] of params){if(p.has(k))throw Error('duplicate');p.set(k,v);}
 if(p.get('openid.ns')!==NS||p.get('openid.mode')!=='id_res'||p.get('openid.op_endpoint')!==PROVIDER||p.get('openid.return_to')!==callback)throw Error('provider');
 const identity=p.get('openid.claimed_id')??'';const m=/^https?:\/\/steamcommunity\.com\/openid\/id\/(7656\d{13})$/.exec(identity);
 if(!m||p.get('openid.identity')!==identity)throw Error('identity');
 const signed=new Set((p.get('openid.signed')??'').split(','));for(const k of ['op_endpoint','claimed_id','identity','return_to','response_nonce','assoc_handle'])if(!signed.has(k))throw Error('unsigned');
 const nonce=p.get('openid.response_nonce')??'',date=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/.exec(nonce)?.[0];if(!date||!Number.isFinite(Date.parse(date))||Math.abs(now-Date.parse(date))>300000||nonce.length>255||!p.get('openid.sig')||!p.get('openid.assoc_handle'))throw Error('nonce');
 const verify=new URLSearchParams();for(const [k,v] of p)if(k.startsWith('openid.'))verify.set(k,v);verify.set('openid.mode','check_authentication');
 return {steamId:m[1],nonce,verify};
}
export async function verifyAssertion(params,callback,now,fetcher=fetch){const a=assertion(params,callback,now);let r;try{r=await fetcher(PROVIDER,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:a.verify.toString(),redirect:'manual',signal:AbortSignal.timeout(12000)});}catch{throw Error('steam-unreachable');}const text=await r.text();if(!r.ok)throw Error('steam-http-'+r.status);if(text.length>4096||!/^is_valid:true\r?$/m.test(text))throw Error('invalid');return a;}

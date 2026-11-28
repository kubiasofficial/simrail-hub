/** Public and TEST credentials/data must never share an account backend. */
export const PUBLIC_ACCOUNT_ENDPOINT='https://simrail-hub-accounts.suslik-kuba.workers.dev';
export function accountEndpoint(channel:'test'|'stable',fixtures:boolean,testEndpoint:unknown=null):string|null {
 if(fixtures)return null;
 if(channel==='stable')return PUBLIC_ACCOUNT_ENDPOINT;
 if(typeof testEndpoint!=='string')return null;
 try{const u=new URL(testEndpoint);return u.origin===testEndpoint&&(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname))?testEndpoint:null;}catch{return null;}
}

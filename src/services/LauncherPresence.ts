import {randomUUID} from 'node:crypto';

const HEARTBEAT_MS=60_000;
const FAILURE_RETRY_MS=120_000;
const FRESH_MS=75_000;
const ENDPOINT='https://simrail-hub-presence.suslik-kuba.workers.dev/v1/presence';

export class LauncherPresence {
  private readonly sessionId=randomUUID();
  private enabled=false;
  private timer:ReturnType<typeof setTimeout>|null=null;
  private request:AbortController|null=null;
  private snapshot:{count:number;expiresAt:number}|null=null;

  constructor(private readonly fetcher:typeof fetch,private readonly endpoint=ENDPOINT){}

  count():number|null {
    return this.snapshot&&this.snapshot.expiresAt>Date.now()?this.snapshot.count:null;
  }

  setEnabled(enabled:boolean):void {
    if(this.enabled===enabled)return;
    this.enabled=enabled;
    if(enabled){void this.heartbeat();return;}
    if(this.timer)clearTimeout(this.timer);
    this.timer=null;
    this.request?.abort();
    this.request=null;
    this.snapshot=null;
  }

  private async heartbeat():Promise<void> {
    const request=new AbortController();
    this.request=request;
    let interval=FAILURE_RETRY_MS;
    try{
      const response=await this.fetcher(this.endpoint,{
        method:'POST',
        redirect:'error',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({sessionId:this.sessionId}),
        signal:AbortSignal.any([request.signal,AbortSignal.timeout(8000)])
      });
      if(!response.ok)throw Error('Presence unavailable');
      const body=await response.json() as {count?:unknown};
      const count=body?.count;
      if(typeof count!=='number'||!Number.isSafeInteger(count)||count<1)throw Error('Invalid launcher count');
      if(this.request!==request)return;
      this.snapshot={count,expiresAt:Date.now()+FRESH_MS};
      interval=HEARTBEAT_MS;
    }catch{
      if(this.request===request)this.snapshot=null;
    }finally{
      if(this.request===request){
        this.request=null;
        this.timer=setTimeout(()=>void this.heartbeat(),interval);
      }
    }
  }
}

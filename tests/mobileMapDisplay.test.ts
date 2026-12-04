import {it,expect} from 'vitest';import {resolve} from 'node:path';
import {MobileServer,MOBILE_REVISION} from '../src/services/MobileServer';import {DemoSim} from '../src/services/demoSim';
it('shares a bounded cached fleet only with paired phones; preserves real age and the selected server',async()=>{
 const snap=new DemoSim(0).snapshot(0);let now=200000,feeds=0,stationCalls=0;const trains=Array.from({length:200},(_,i)=>({...snap.train,id:String(i),number:String(16000+i),name:'TLK',serverCode:'cz1'}));
 const tracking={getDetail:async()=>({ok:true,data:{...snap,serverSod:snap.nowSod,fetchedAt:now-9000,notes:[]}}),getTrains:async(code:string)=>{expect(code).toBe('cz1');feeds++;await new Promise(r=>setTimeout(r,10));return {ok:true,data:{serverCode:code,fetchedAt:now-9000,trains,skipped:0}};},getStations:async()=>{stationCalls++;return snap.stations;}};
 const service=new MobileServer(tracking as never,resolve('public'),(()=>({wifi:[{address:'192.168.1.2',family:'IPv4',internal:false}]})) as never,()=>now);
 try{const pair=await service.start('cz1','35104'),url=new URL(pair.urls[0]);url.hostname='127.0.0.1';expect((await fetch(url.origin+'/api/map')).status).toBe(401);expect(feeds).toBe(0);
 const root=await fetch(url),cookie=root.headers.get('set-cookie')!.split(';')[0],headers={cookie};const values=await Promise.all([fetch(url.origin+'/api/map?serverCode=de1',{headers}).then(r=>r.json()),fetch(url.origin+'/api/map',{headers}).then(r=>r.json())]);expect(feeds).toBe(1);expect(stationCalls).toBe(1);expect(values[0].trains).toHaveLength(200);expect(values[0].trains[0].mapCategory).toBe('TLK');expect(values[0].serverCode).toBe('cz1');expect(values[0].dataAgeMs).toBe(9000);
 now+=2000;const cached=await fetch(url.origin+'/api/map',{headers}).then(r=>r.json());expect(cached.dataAgeMs).toBe(11000);expect(feeds).toBe(1);
 expect((await fetch(url.origin+'/api/map',{headers:{cookie,Origin:'https://evil.example'}})).status).toBe(403);expect((await fetch(url.origin+'/api/map',{method:'POST',headers})).status).toBe(405);
 for(const asset of ['/map-markers.js','/map-markers.css','/app.js','/style.css']){const r=await fetch(url.origin+asset,{headers});expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toBe('no-store');}
 const state=await fetch(url.origin+'/api/state',{headers}).then(r=>r.json());expect(state.app.mobileRevision).toBe(MOBILE_REVISION);expect(state.presentation).toHaveProperty('signal');
 now+=13*3600000;expect((await fetch(url.origin+'/api/map',{headers})).status).toBe(401);
 }finally{service.stop();}
});

it('authenticates and coalesces selected-train details on the paired server, rejecting malformed ids and foreign origins',async()=>{
 const snap=new DemoSim(0).snapshot(0);let calls=0;const tracking={getDetail:async(code:string,number:string)=>{expect(code).toBe('cz1');calls++;await new Promise(r=>setTimeout(r,10));return {ok:true as const,data:{...snap,train:{...snap.train,number,serverCode:code},serverSod:snap.nowSod,fetchedAt:Date.now(),notes:[]}};}};
 const service=new MobileServer(tracking as never,resolve('public'),(()=>({wifi:[{address:'192.168.1.2',family:'IPv4',internal:false}]})) as never);
 try{const pair=await service.start('cz1','35104'),url=new URL(pair.urls[0]);url.hostname='127.0.0.1';const path=url.origin+'/api/map-selection?train=1935&serverCode=de1';expect((await fetch(path)).status).toBe(401);expect(calls).toBe(0);
 const root=await fetch(url),cookie=root.headers.get('set-cookie')!.split(';')[0],headers={cookie};
 const values=await Promise.all([fetch(path,{headers}).then(r=>r.json()),fetch(path,{headers}).then(r=>r.json())]);expect(calls).toBe(1);expect(values[0].number).toBe('1935');expect(values[0]).toHaveProperty('next');expect(values[0]).toHaveProperty('distanceM');expect((await fetch(url.origin+'/api/map-selection?train=../../bad',{headers})).status).toBe(400);expect((await fetch(path,{headers:{cookie,Origin:'https://other.invalid'}})).status).toBe(403);
 }finally{service.stop();}
});

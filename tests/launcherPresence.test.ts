
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { LauncherPresence } from '../src/services/LauncherPresence';
import { normalizeSettings } from '../src/services/settingsSchema';
import worker from '../presence-relay/worker.mjs';

afterEach(()=>vi.useRealTimers());

it('requires explicit opt-in and stops immediately after opt-out',async()=>{
  vi.useFakeTimers();
  const fetcher=vi.fn<typeof fetch>(async()=>Response.json({count:3}));
  const presence=new LauncherPresence(fetcher);
  expect(normalizeSettings({}).shareLauncherPresence).toBe(false);
  expect(presence.count()).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  presence.setEnabled(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(presence.count()).toBe(3);
  const bodies=fetcher.mock.calls.map(([,init])=>JSON.parse(String(init?.body)));
  expect(Object.keys(bodies[0])).toEqual(['sessionId']);
  expect(bodies[0]).toEqual(bodies[1]);
  presence.setEnabled(false);
  await vi.advanceTimersByTimeAsync(180_000);
  expect(presence.count()).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('hides a failed count and backs off before trying again',async()=>{
  vi.useFakeTimers();
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({count:7}))
    .mockResolvedValueOnce(new Response(null,{status:503}))
    .mockResolvedValueOnce(Response.json({count:5}));
  const presence=new LauncherPresence(fetcher);
  presence.setEnabled(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(presence.count()).toBe(7);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(presence.count()).toBeNull();
  await vi.advanceTimersByTimeAsync(119_999);
  expect(fetcher).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(presence.count()).toBe(5);
  presence.setEnabled(false);
});

it('ignores a response that arrives after sharing was disabled',async()=>{
  let complete!:(response:Response)=>void;
  const fetcher=vi.fn<typeof fetch>(()=>new Promise(resolve=>{complete=resolve;}));
  const presence=new LauncherPresence(fetcher);
  presence.setEnabled(true);
  presence.setEnabled(false);
  expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
  complete(Response.json({count:3}));
  await Promise.resolve();
  expect(presence.count()).toBeNull();
});

it('counts active session IDs once and removes expired rows',async()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-12T10:00:00Z'));
  const sql=new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../presence-relay/schema.sql',import.meta.url),'utf8'));
  const limiter=vi.fn().mockResolvedValue({success:true});
  const env={LIMITER:{limit:limiter},DB:{
    prepare:(statement:string)=>({bind:(...args:(string|number)[])=>({statement,args,run:()=>sql.prepare(statement).run(...args)})}),
    batch:async(statements:{statement:string;args:(string|number)[]}[])=>statements.map(
      ({statement,args})=>({results:sql.prepare(statement).all(...args)}))
  }};
  const post=(body:unknown)=>worker.fetch(new Request('https://presence.invalid/v1/presence',{
    method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(body)
  }),env);
  try{
    const first=randomUUID(),second=randomUUID();
    expect((await post({sessionId:first,nickname:'extra'})).status).toBe(400);
    expect(await (await post({sessionId:first})).json()).toEqual({count:1});
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await (await post({sessionId:first})).json()).toEqual({count:1});
    expect(await (await post({sessionId:second})).json()).toEqual({count:2});
    await vi.advanceTimersByTimeAsync(180_000);
    expect(await (await post({sessionId:second})).json()).toEqual({count:1});
    await worker.scheduled(null,env);
    expect(sql.prepare('SELECT id FROM presence_sessions').all()).toEqual([{id:second}]);
    limiter.mockResolvedValueOnce({success:false});
    expect((await post({sessionId:randomUUID()})).status).toBe(429);
  }finally{sql.close();}
});

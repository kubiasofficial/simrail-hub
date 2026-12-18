import {describe,expect,it,vi} from 'vitest';
import {RailWeatherService} from '../src/services/RailWeatherService';
import {cabWeatherAvailable,icingRisk,weatherAppearance,weatherCell,type RailWeather} from '../src/types/railWeather';

const sample:RailWeather={temperature:-2,weatherCode:66,isDay:false,measuredAt:0,stale:false};
describe('cab weather',()=>{
 it('enables both Windows builds without enabling unsupported platforms',()=>{
  expect(cabWeatherAvailable('win32')).toBe(true);
  expect(cabWeatherAvailable('linux')).toBe(false);
  expect(cabWeatherAvailable('darwin')).toBe(false);
 });
 it('flags only fresh freezing precipitation, never fog, dry frost or stale data',()=>{
  expect(icingRisk(sample)).toBe('track-and-wire');
  expect(icingRisk({...sample,weatherCode:56})).toBe('track-and-wire');
  expect(icingRisk({...sample,weatherCode:48})).toBeNull();
  expect(icingRisk({...sample,weatherCode:45,temperature:0})).toBeNull();
  expect(icingRisk({...sample,weatherCode:45,temperature:1})).toBeNull();
  expect(icingRisk({...sample,weatherCode:0})).toBeNull();
  expect(icingRisk({...sample,stale:true})).toBeNull();
  expect(weatherAppearance(0,false)).toEqual({icon:'moon',label:'Jasná noc'});
  expect(weatherAppearance(66,true)).toEqual({icon:'ice',label:'Mrznoucí déšť'});
 });
 it('uses a bounded regional cache and falls back to visibly stale data when the provider fails',async()=>{
  let now=Date.parse('2026-12-06T22:00:00Z');
  const fetcher=vi.fn(async()=>({ok:true,json:async()=>({current:{temperature_2m:-2,weather_code:66,is_day:0,time:now/1000}})}));
  const service=new RailWeatherService(fetcher,()=>now);
  expect(weatherCell(52.211,21.023)).toEqual({lat:52.2,lon:21});
  expect(await service.get(0,0)).toBeNull();
  const reading=await service.get(52.211,21.023);
  expect(reading).toMatchObject({temperature:-2,weatherCode:66,stale:false});
  expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('latitude')).toBe('52.2');
  await service.get(52.212,21.024);
  expect(await service.get(51.5,19.5)).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
  now+=61_000;
  expect(await service.get(51.5,19.5)).toMatchObject({temperature:-2});
  expect(fetcher).toHaveBeenCalledTimes(2);
  now+=10*60_000;
  fetcher.mockRejectedValueOnce(Error('offline'));
  const stale=await service.get(52.2,21);
  expect(stale).toEqual({...reading,stale:true});
  if(stale)expect(icingRisk(stale)).toBeNull();
  await service.get(52.2,21);
  expect(fetcher).toHaveBeenCalledTimes(3);
 });
 it('rejects invalid provider data and suppresses warnings for old snapshots',async()=>{
  const now=Date.parse('2026-12-06T22:00:00Z');
  const fetcher=async()=>({ok:true,json:async()=>({current:{temperature_2m:0,weather_code:66,is_day:0,time:(now-31*60_000)/1000}})});
  const w=await new RailWeatherService(fetcher,()=>now).get(52,21);
  expect(w).toMatchObject({stale:true});
  const malformed=async()=>({ok:true,json:async()=>({current:{temperature_2m:null,weather_code:66,is_day:0,time:now/1000}})});
  expect(await new RailWeatherService(malformed,()=>now).get(52,21)).toBeNull();
 });
});

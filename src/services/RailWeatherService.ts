import {weatherCell,weatherIsStale,type RailWeather} from '../types/railWeather';

const ENDPOINT='https://api.open-meteo.com/v1/forecast';
const CACHE_MS=10*60_000;
const RETRY_MS=2*60_000;

type WeatherFetch=(url:string,init:RequestInit)=>Promise<{ok:boolean;json:()=>Promise<unknown>}>;
interface CacheEntry {reading:RailWeather|null;retryAt:number}

export class RailWeatherService {
 private entries=new Map<string,CacheEntry>();
 private pending=new Map<string,Promise<RailWeather|null>>();
 private nextRequestAt=0;

 constructor(private readonly request:WeatherFetch,private readonly now=Date.now){}

 async get(lat:unknown,lon:unknown):Promise<RailWeather|null>{
  const cell=weatherCell(lat,lon);
  if(!cell)return null;
  const key=cell.lat+':'+cell.lon,now=this.now();
  const live=this.pending.get(key);
  if(live)return live;
  const cached=this.entries.get(key);
  if(cached&&now<cached.retryAt)return this.read(cached.reading);
  if(now<this.nextRequestAt)return cached?this.read(cached.reading):null;
  this.nextRequestAt=now+60_000;
  const params=new URLSearchParams({latitude:String(cell.lat),longitude:String(cell.lon),current:'temperature_2m,weather_code,is_day',temperature_unit:'celsius',timeformat:'unixtime',timezone:'GMT'});
  const request=this.refresh(key,ENDPOINT+'?'+params,cached?.reading??null).finally(()=>this.pending.delete(key));
  this.pending.set(key,request);
  return request;
 }

 private read(reading:RailWeather|null):RailWeather|null{
  return reading?{...reading,stale:weatherIsStale(reading,this.now())}:null;
 }

 private async refresh(key:string,url:string,previous:RailWeather|null):Promise<RailWeather|null>{
  let entry:CacheEntry;
  try{
   const response=await this.request(url,{signal:AbortSignal.timeout(6000),redirect:'error'});
   if(!response.ok)throw Error('Weather unavailable');
   const data=await response.json() as {current?:Record<string,unknown>}|null;
   const {temperature_2m:temperature,weather_code:weatherCode,is_day:day,time}=data?.current??{};
   if(typeof temperature!=='number'||!Number.isFinite(temperature)||temperature< -80||temperature>65||
      typeof weatherCode!=='number'||!Number.isInteger(weatherCode)||weatherCode<0||weatherCode>99||
      (day!==0&&day!==1)||typeof time!=='number'||!Number.isSafeInteger(time)||time<=0||time*1000>this.now()+5*60_000)throw Error('Invalid weather');
   entry={reading:{temperature,weatherCode,isDay:day===1,measuredAt:time*1000,stale:false},retryAt:this.now()+CACHE_MS};
  }catch{
   entry={reading:previous?{...previous,stale:true}:null,retryAt:this.now()+RETRY_MS};
  }
  this.entries.delete(key);
  this.entries.set(key,entry);
  if(this.entries.size>32)this.entries.delete(this.entries.keys().next().value!);
  return this.read(entry.reading);
 }
}

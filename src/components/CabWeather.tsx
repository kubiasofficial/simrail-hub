import {useEffect,useState} from 'react';
import {cabWeatherAvailable,weatherCell,weatherAppearance,weatherIsStale,icingRisk,type RailWeather,type WeatherIconKind} from '@/types/railWeather';

function WeatherIcon({kind}:{kind:WeatherIconKind}){
 const cloud=<path d="M7 17a4 4 0 1 1 0-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 1 1 17 17H7Z"/>;
 const icons={
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
  moon:<path d="M19.5 15.5A8 8 0 0 1 8.5 4.5a8 8 0 1 0 11 11Z"/>,
  'partly-cloudy':<><path d="M13 8a3.5 3.5 0 0 0-6-2M9 2v2M4 4l1 1M2 8h2m12-2-2 2"/><path d="M7 19a4 4 0 1 1 0-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 1 1 17 19H7Z"/></>,
  cloud,
  rain:<><path d="M7 15a4 4 0 1 1 0-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 1 1 17 15H7Z"/><path d="m8 18-1 3m6-3-1 3m6-3-1 3"/></>,
  snow:<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3m-6 16 3-3 3 3M5 5l1 4-4 1m17 9-1-4 4-1M2 14l4 1-1 4m17-9-4-1 1-4"/>,
  fog:<><path d="M3 11a4 4 0 0 1 4-4 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 20 11M3 14h18M5 18h14m-11 3h8"/></>,
  ice:<><path d="M7 14a4 4 0 1 1 0-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 1 1 17 14H7Z"/><path d="m6 17-1 3m11-3-1 3m-5-3v5m-2.2-3.8 4.4 2.5m-4.4 0 4.4-2.5"/></>,
  storm:<><path d="M7 15a4 4 0 1 1 0-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 1 1 17 15h-2"/><path d="m12 13-4 5h4l-2 4"/></>,
  unknown:<><circle cx="12" cy="12" r="8"/><path d="M9.6 9a2.5 2.5 0 1 1 3.3 2.4c-.8.3-.9.9-.9 1.6m0 3h.01"/></>,
 };
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[kind]}</svg>;
}

export function CabWeather({lat,lon,active,live}:{lat:number;lon:number;active:boolean;live:boolean}){
 const [available,setAvailable]=useState(false);
 const [result,setResult]=useState<{key:string;weather:RailWeather|null}|null>(null);
 const cell=weatherCell(lat,lon),cellLat=cell?.lat,cellLon=cell?.lon;
 const key=cell?cell.lat+':'+cell.lon:'';
 useEffect(()=>{
  let mounted=true;
  void window.simrailHub?.getAppInfo().then(info=>{if(mounted)setAvailable(cabWeatherAvailable(info.platform));}).catch(()=>undefined);
  return()=>{mounted=false;};
 },[]);
 useEffect(()=>{
  if(!available||!active||!live||cellLat===undefined||cellLon===undefined)return;
  let alive=true,busy=false;
  function keepStale(){setResult(previous=>({key,weather:previous?.key===key&&previous.weather?{...previous.weather,stale:true}:null}));}
  async function load(){
   if(busy)return;
   busy=true;
   try{
    const reply=await window.simrailHub!.call('weather:nearby',cellLat!,cellLon!);
    if(alive){
     if(reply.ok&&reply.data)setResult({key,weather:reply.data});
     else keepStale();
    }
   }catch{
    if(alive)keepStale();
   }finally{busy=false;}
  }
  void load();
  const refresh=setInterval(load,60_000);
  return()=>{alive=false;clearInterval(refresh);};
 },[available,active,live,key,cellLat,cellLon]);
 if(!available)return null;
 const reading=result?.key===key?result.weather:null;
 const weather=reading&&(!live||weatherIsStale(reading))?{...reading,stale:true}:reading;
 const visual=weather?weatherAppearance(weather.weatherCode,weather.isDay):null;
 const risk=weather?icingRisk(weather):null;
 const time=weather?new Date(weather.measuredAt).toLocaleTimeString('cs-CZ',{timeZone:'Europe/Warsaw',hour:'2-digit',minute:'2-digit'}):null;
 const temperature=weather?new Intl.NumberFormat('cs-CZ',{maximumFractionDigits:1}).format(weather.temperature)+' °C':null;
 return <section className="v2-cab-weather" aria-label="Počasí v okolí vlaku" data-stale={!!weather?.stale}>
  <span className="cab-weather-icon" data-kind={visual?.icon??'unknown'} key={visual?.icon??'unknown'}><WeatherIcon kind={visual?.icon??'unknown'}/></span>
  <div className="cab-weather-description">
   <h2>Skutečné počasí v okolí vlaku</h2>
   <div>{temperature&&<strong className="cab-weather-temperature">{temperature}</strong>}<span>{visual?.label??(live&&key&&result?.key!==key?'Načítám počasí…':'Počasí nedostupné')}</span></div>
  </div>
  {risk&&<strong className="cab-weather-risk" role="status">Možná námraza podle skutečného počasí</strong>}
  <div className="cab-weather-source">{time&&<span>{weather?.stale?'Zastaralý údaj z ':'Údaj v '}{time}</span>}<a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo ↗</a></div>
 </section>;
}

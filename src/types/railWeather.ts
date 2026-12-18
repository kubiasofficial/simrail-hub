export function cabWeatherAvailable(platform: string): boolean {
 return platform === 'win32';
}

export interface RailWeather {
 temperature:number;
 weatherCode:number;
 isDay:boolean;
 measuredAt:number;
 stale:boolean;
}
const MAX_WEATHER_AGE_MS=30*60_000;

export function weatherIsStale(weather:RailWeather,now=Date.now()):boolean{
 return weather.stale||now-weather.measuredAt>MAX_WEATHER_AGE_MS;
}

export interface WeatherCell {lat:number;lon:number}
export function weatherCell(lat:unknown,lon:unknown):WeatherCell|null{
 if(typeof lat!=='number'||typeof lon!=='number'||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<45||lat>60||lon<8||lon>31)return null;
 return {lat:Math.round(lat*10)/10,lon:Math.round(lon*10)/10};
}

export type WeatherIconKind='sun'|'moon'|'partly-cloudy'|'cloud'|'rain'|'snow'|'fog'|'ice'|'storm'|'unknown';
export function weatherAppearance(code:number,day:boolean):{icon:WeatherIconKind;label:string}{
 if(code===0)return day?{icon:'sun',label:'Jasno'}:{icon:'moon',label:'Jasná noc'};
 if(code===1||code===2)return {icon:'partly-cloudy',label:code===1?'Skoro jasno':'Polojasno'};
 if(code===3)return {icon:'cloud',label:'Zataženo'};
 if(code===45||code===48)return {icon:'fog',label:code===48?'Mrznoucí mlha':'Mlha'};
 if(code===56||code===57)return {icon:'ice',label:'Mrznoucí mrholení'};
 if(code===66||code===67)return {icon:'ice',label:'Mrznoucí déšť'};
 if([51,53,55].includes(code))return {icon:'rain',label:'Mrholení'};
 if([61,63,65,80,81,82].includes(code))return {icon:'rain',label:code>=80?'Přeháňky':'Déšť'};
 if([71,73,75,77,85,86].includes(code))return {icon:'snow',label:'Sněžení'};
 if([95,96,99].includes(code))return {icon:'storm',label:'Bouřka'};
 return {icon:'unknown',label:'Podmínky neznámé'};
}

export function icingRisk(weather:RailWeather):'track-and-wire'|null{
 if(weather.stale)return null;
 if([56,57,66,67].includes(weather.weatherCode))return 'track-and-wire';
 return null;
}

import {STATION_RECORDINGS} from './stationRecordings';
import {SERVICE_ANNOUNCEMENTS,isServiceAnnouncementId,type ServiceAnnouncementId,type ServiceRecordingStatus} from './serviceAnnouncements';
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import type {AnnKind} from './announcements';
import type {Holiday} from './seasonalAnnouncements';

export interface WelcomeRoute {
 via:string|null;
 destination:string|null;
 hospitality:'restaurant'|'minibar'|null;
}

const RATE=48000;
const norm=(s:string)=>s.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const STATIONS:Record<string,string>=Object.fromEntries(Object.entries(STATION_RECORDINGS).map(([name,file])=>[norm(name),file]));
const stationRecording=(name:string)=>{const key=norm(name);return Object.hasOwn(STATIONS,key)?STATIONS[key]:undefined;};
const PHRASES:Partial<Record<AnnKind,string>>={'next-station':'pristi_stanice',approaching:'prijizdime_do_stanice',arrived:'stanice'};
export const RECORDING_FILES=[...Object.values(PHRASES),...Object.values(STATIONS).slice(0,8)].map(s=>s+'.wav');
export interface RecordingRequest {personal?:string[];pointId?:string|null;kind:AnnKind;station:string|null;trainNumber:string|null;isFreight:boolean;service?:ServiceAnnouncementId;delayMin?:number;welcome?:WelcomeRoute;holiday?:Holiday|null}
export interface RecordingStatus {directory:string;available:boolean;missing:string[];services:ServiceRecordingStatus[]}
const welcomeEnd:Record<Holiday,string>={christmas:'vanoce_uvitani.wav','new-year':'silvestr_uvitani.wav'};
const seasonalTerminal:Record<Holiday,string>={christmas:'vanoce_konecna.wav','new-year':'silvestr_konecna.wav'};
const delayMinutes=[5,6,7,8,9,10,21,35,60];
function welcomeNames({via,destination,hospitality}:WelcomeRoute,holiday:Holiday|null|undefined):string[][] {
 const variants:string[][]=[];
 const way=stationRecording(via??''),end=stationRecording(destination??'');
 const service=hospitality==='restaurant'?'vitejte_restauracni_vuz.wav':hospitality==='minibar'?'vitejte_minibar.wav':null;
 const suffix=[...(service?[service,'vitejte_nekuracky_vlak.wav']:[]),holiday?welcomeEnd[holiday]:'vitejte_zaver.wav'];
 if(way&&end&&way!==end)variants.push(['vitejte_trasa.wav',way+'.wav','vitejte_cil.wav',end+'.wav',...suffix]);
 if(end)variants.push(['vitejte_jen_cil.wav',end+'.wav',...suffix]);
 return variants;
}
export function recordingNames(request:RecordingRequest):string[]|null {
 if(request.isFreight)return null;
 if(request.personal!==undefined){
  const clips=request.personal;
  if(!Array.isArray(clips)||!clips.length||clips.length>22||!clips.every(id=>typeof id==='string'&&
   (/^os_[a-z0-9_]{1,48}$/.test(id)||Object.values(STATIONS).includes(id))))return null;
  return clips.map(id=>id+'.wav');
 }
 if(request.service!==undefined)return isServiceAnnouncementId(request.service)?[SERVICE_ANNOUNCEMENTS[request.service].file]:null;
 if(request.kind==='delay'||request.kind==='terminal')return [SERVICE_ANNOUNCEMENTS[request.kind].file];
 // Clips are shared by station across every passenger service, regardless of train number.
 const name=request.station??'';
 const canonical=request.pointId==='1263'&&norm(name)==='grudze'?'Stare Grudze':
  request.pointId==='2310'&&norm(name)==='lublin'?'Lublin Główny':name;
 const phrase=PHRASES[request.kind],station=stationRecording(canonical);
 return phrase&&station?[phrase+'.wav',station+'.wav']:null;
}
export function encodeWav(samples:Float32Array):Uint8Array {
 const b=Buffer.alloc(44+samples.length*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVE',8);b.write('fmt ',12);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(RATE,24);b.writeUInt32LE(RATE*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(samples.length*2,40);
 for(let i=0;i<samples.length;i++)b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),44+i*2);
 return new Uint8Array(b);
}
export function decodeWav(b:Uint8Array):Float32Array {
 const v=Buffer.from(b);let fmt=false,data:Buffer|undefined;
 if(v.length<44||v.toString('ascii',0,4)!=='RIFF'||v.toString('ascii',8,12)!=='WAVE')throw Error('Nahrávka není platný WAV.');
 for(let pos=12;pos+8<=v.length;){const id=v.toString('ascii',pos,pos+4),size=v.readUInt32LE(pos+4),start=pos+8;if(start+size>v.length)throw Error('Neúplný WAV soubor.');if(id==='fmt '&&size>=16)fmt=v.readUInt16LE(start)===1&&v.readUInt16LE(start+2)===1&&v.readUInt32LE(start+4)===RATE&&v.readUInt16LE(start+14)===16;if(id==='data')data=v.subarray(start,start+size);pos=start+size+(size%2);}
 if(!fmt||!data||!data.length||data.length%2)throw Error('Nahrávky musí být WAV PCM, mono, 48 kHz, 16 bitů.');
 const samples=new Float32Array(data.length/2);for(let i=0;i<samples.length;i++)samples[i]=data.readInt16LE(i*2)/32768;
 return samples;
}
/** Match spoken-clip levels at playback, preserving original WAV files and user volume.
 * Measure active speech only; never amplify silence, and leave cues independently set. */
export function levelVoice(samples:Float32Array):Float32Array {
 let peak=0,sum=0,count=0;for(const value of samples){const amplitude=Math.abs(value);peak=Math.max(peak,amplitude);if(amplitude>.01){sum+=value*value;count++;}}
 if(count<480||peak===0)return samples;
 const gain=Math.min(.8/peak,Math.max(.5,Math.min(2.5,Math.pow(10,-21/20)/Math.sqrt(sum/count))));
 if(Math.abs(gain-1)<.01)return samples;
 return samples.map(value=>value*gain);
}

export function trimSilence(samples:Float32Array):Float32Array {
 let peak=0;for(const sample of samples)peak=Math.max(peak,Math.abs(sample));if(peak<.00001)throw Error('Nahrávka neobsahuje zvuk.');
 const threshold=Math.max(.0025,peak*.018),step=480;let first=-1,last=0;
 for(let pos=0;pos<samples.length;pos+=step){let energy=0;const count=Math.min(step,samples.length-pos);for(let i=0;i<count;i++)energy+=samples[pos+i]**2;if(Math.sqrt(energy/count)>threshold){if(first<0)first=pos;last=pos+count;}}
 if(first<0)return samples;
 return samples.slice(Math.max(0,first-3840),Math.min(samples.length,last+5760));
}
export function gongSamples():Float32Array {
 // Original three-tone bell, synthesized locally; no railway recording or external API.
 const output=new Float32Array(Math.round(RATE*1.25));
 [587.33,739.99,880].forEach((frequency,note)=>{const start=Math.round(note*.28*RATE);for(let i=0;start+i<output.length;i++){const t=i/RATE,attack=Math.min(1,t/.012),envelope=attack*Math.exp(-t*5);output[start+i]+=.24*envelope*(Math.sin(2*Math.PI*frequency*t)+.2*Math.sin(2*Math.PI*frequency*2.01*t)+.07*Math.sin(2*Math.PI*frequency*4.17*t));}});
 return output;
}
export function joinSamples(parts:Float32Array[]):Float32Array {const result=new Float32Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const part of parts){result.set(part,offset);offset+=part.length;}return result;}
export class LocalRecordings {
 constructor(private directory:string,private bundledDirectory?:string){}
 private async file(name:string):Promise<string|null>{
  for(const directory of new Set([this.directory,this.bundledDirectory].filter((p):p is string=>!!p))){
   const path=join(directory,name);
   try{if((await stat(path)).isFile())return path;}
   catch(e){if(!['ENOENT','ENOTDIR'].includes((e as NodeJS.ErrnoException).code??''))throw e;}
  }
  return null;
 }
 async status():Promise<RecordingStatus>{
  const missing:string[]=[];
  for(const name of RECORDING_FILES)if(!await this.file(name))missing.push(name);
  const services:ServiceRecordingStatus[]=[];
  for(const [id,entry] of Object.entries(SERVICE_ANNOUNCEMENTS))services.push({id:id as ServiceAnnouncementId,label:entry.label,available:!!await this.file(entry.file)});
  return {directory:this.directory,available:missing.length===0,missing,services};
 }
 async radioCue(closing=false):Promise<Uint8Array>{
  const path=await this.file('vysilacka.wav');
  if(!path)return encodeWav(radioSamples(closing));
  const info=await stat(path);if(info.size>2*1024*1024)throw Error('Zvuk vysílačky je příliš velký.');
  const samples=trimSilence(decodeWav(await readFile(path)));
  if(samples.length>48000*10)throw Error('Zvuk vysílačky je příliš dlouhý.');
  return encodeWav(samples);
 }
 async render(request:RecordingRequest,gong:boolean):Promise<Uint8Array|null>{
  const names=recordingNames(request);if(!names)return null;
  const variants:string[][]=[];
  if(request.welcome&&['welcome','christmas_welcome','new_year_welcome'].includes(request.service??'')){
   variants.push(...welcomeNames(request.welcome,request.holiday));
  }
  const estimate=request.delayMin;
  if(!request.personal&&!request.service&&request.kind==='delay'&&estimate!==undefined&&Number.isFinite(estimate)&&estimate>=5){
   const minutes=delayMinutes.find(value=>value===Math.round(estimate))
    ??(estimate>30?delayMinutes.find(value=>Math.abs(value-estimate)<=2):undefined);
   if(minutes!==undefined)variants.push(['zpozdeni_priblizne.wav','zpozdeni_'+String(minutes).padStart(2,'0')+'_min.wav','zpozdeni_zaver.wav']);
  }
  if(!request.personal&&!request.service&&request.kind==='terminal'&&request.holiday)variants.push([seasonalTerminal[request.holiday]]);
  variants.push(names);
  let files:string[]=[];
  for(const variant of variants){
   const found=await Promise.all(variant.map(name=>this.file(name)));
   if(found.every((file):file is string=>file!==null)){files=found;break;}
  }
  if(!files.length)return null;
  const audio:Float32Array[]=[];
  for(const file of files){
   const info=await stat(file);if(info.size>5*1024*1024)throw Error('Nahrávka je příliš velká.');
   audio.push(levelVoice(trimSilence(decodeWav(await readFile(file)))));
  }
  if(request.personal){
   const parts:Float32Array[]=[];
   for(const [i,sample] of audio.entries()){
    const id=request.personal[i];
    const numeric=id.startsWith('os_cislo_');
    const pause=numeric?0:id==='os_uvitani_zaver'||id==='os_pristi_zastavka'||id==='os_konecna_podekovani'?240:80;
    if(i&&pause)parts.push(new Float32Array(pause*48));
    parts.push(sample);
   }
   return encodeWav(joinSamples(parts));
  }
  return encodeWav(joinSamples([...(gong?[gongSamples(),new Float32Array(4800)]:[]),...audio.flatMap((samples,index)=>index?[new Float32Array(4800),samples]:[samples])]));
 }
}

/** Short narrow-band squelch plus a clearly audible two-tone radio acknowledgement. */
export function radioSamples(closing=false):Float32Array {
 const out=new Float32Array(Math.round(RATE*(closing?.32:.45)));let seed=271828,low=0;
 // Brief quiet noise at key-up/key-down, rather than a full-length TV hiss.
 for(let i=0;i<out.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const white=seed/2147483648-1;low+=.32*(white-low);
  const t=i/RATE,edge=closing?t>.255:t<.065;
  if(edge){const local=closing?t-.255:t;const envelope=Math.min(1,local/.008)*Math.max(0,1-local/.065);out[i]+=(white-low)*.035*envelope;}
 }
 const tones=closing?[{start:.025,length:.075,hz:1450},{start:.125,length:.075,hz:1050}]:[{start:.085,length:.095,hz:1050},{start:.215,length:.095,hz:1450}];
 for(const tone of tones)for(let n=0;n<Math.round(tone.length*RATE);n++){
  const at=Math.round(tone.start*RATE)+n;if(at>=out.length)break;
  const t=n/RATE,envelope=Math.min(1,t/.008,(tone.length-t)/.012);
  out[at]+=.24*envelope*Math.sin(2*Math.PI*tone.hz*t);
 }
 return out;
}

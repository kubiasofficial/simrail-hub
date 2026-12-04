import {it,expect} from 'vitest';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmp} from './helpers';
import {levelVoice,LocalRecordings,recordingNames,encodeWav,decodeWav,trimSilence,gongSamples} from '../src/services/localAudio';
it('shares known station clips across passenger services without restricting train numbers',()=>{
 const request={kind:'next-station' as const,station:'Kraków Główny',trainNumber:'53103',isFreight:false};
 expect(recordingNames(request)).toEqual(['pristi_stanice.wav','krakow_glowny.wav']);
 expect(recordingNames({...request,trainNumber:'35104'})).toEqual(['pristi_stanice.wav','krakow_glowny.wav']);
 expect(recordingNames({...request,trainNumber:'35104',isFreight:true})).toBeNull();
 expect(recordingNames({...request,trainNumber:'3502'})).toEqual(['pristi_stanice.wav','krakow_glowny.wav']);
 expect(recordingNames({...request,isFreight:true})).toBeNull();
 expect(recordingNames({...request,trainNumber:'5301'})).toEqual(['pristi_stanice.wav','krakow_glowny.wav']);
 expect(recordingNames({...request,trainNumber:'531030'})).toEqual(['pristi_stanice.wav','krakow_glowny.wav']);
 expect(recordingNames({...request,trainNumber:'12345'})).toEqual(['pristi_stanice.wav','krakow_glowny.wav']);
 expect(recordingNames({...request,station:'Zakopane'})).toBeNull();
 expect(recordingNames({...request,station:'../../outside'})).toBeNull();
 expect(recordingNames({...request,kind:'delay'})).toEqual(['zpozdeni.wav']);
});
it('synthesizes a bounded gong and encodes a playable PCM WAV',()=>{
 const samples=gongSamples();expect(samples.length).toBe(60000);
 expect(Math.max(...samples.slice(0,10000))).toBeGreaterThan(.1);
 expect(samples.every(x=>Math.abs(x)<1)).toBe(true);
 const decoded=decodeWav(encodeWav(samples));expect(decoded.length).toBe(samples.length);
 expect(()=>decodeWav(new Uint8Array(44))).toThrow();
});
it('trims long pauses while preserving padding around speech',()=>{
 const samples=new Float32Array(48000*3);samples.fill(.1,48000,96000);
 const trimmed=trimSilence(samples);expect(trimmed.length).toBeGreaterThan(48000);expect(trimmed.length).toBeLessThan(60000);
});
it('renders gong, phrase, pause and station as a single cancellable sound; missing files allow TTS',async()=>{
 const directory=await tmp();const service=new LocalRecordings(directory);
 const request={kind:'next-station' as const,station:'Kraków Główny',trainNumber:'53103',isFreight:false};
 expect(await service.render(request,true)).toBeNull();
 const tone=new Float32Array(4800).fill(.1);for(const name of ['pristi_stanice.wav','krakow_glowny.wav'])await writeFile(join(directory,name),encodeWav(tone));
 const plain=decodeWav((await service.render(request,false))!);const withGong=decodeWav((await service.render(request,true))!);
 expect(withGong.length-plain.length).toBe(64800);
 expect((await service.status()).missing).toHaveLength(9);
});

it('reuses Warsaw clips and selects newly supported playable stations across 45/54 without announcing freight',()=>{
 const base={kind:'approaching' as const,station:'Warszawa Centralna',isFreight:false};
 for(const trainNumber of ['4500','5401','45100','54101']){
  expect(recordingNames({...base,trainNumber})).toEqual(['prijizdime_do_stanice.wav','warszawa_centralna.wav']);
  for(const [station,file] of [['Katowice','katowice'],['Sosnowiec Główny','sosnowiec_glowny'],['Zawiercie','zawiercie'],['Łask','lask'],['Pabianice','pabianice'],['Łódź Kaliska','lodz_kaliska'],['Łódź Żabieniec','lodz_zabieniec'],['Zgierz','zgierz'],['Łowicz Główny','lowicz_glowny']])expect(recordingNames({...base,trainNumber,station})).toEqual(['prijizdime_do_stanice.wav',file+'.wav']);
  expect(recordingNames({...base,trainNumber,isFreight:true})).toBeNull();
  expect(recordingNames({...base,trainNumber,station:'Gdynia Główna'})).toBeNull();
 }
});

it('supports 16/61 four and five digit services and distinct Sosnowiec stations',()=>{
 for(const trainNumber of ['1601','6160','16105','61180'])expect(recordingNames({kind:'approaching',station:'Łódź Widzew',trainNumber,isFreight:false})).toEqual(['prijizdime_do_stanice.wav','lodz_widzew.wav']);
 expect(recordingNames({kind:'arrived',station:'Sosnowiec Południowy',trainNumber:'61170',isFreight:false})).toEqual(['stanice.wav','sosnowiec_poludniowy.wav']);
});

it('shares the five added station recordings across all passenger train numbers while preserving freight silence',()=>{
 for(const [station,file] of [['Kutno','kutno'],['Piotrk\u00f3w Trybunalski','piotrkow_trybunalski'],['Sieradz','sieradz'],['Olkusz','olkusz'],['Wolbrom','wolbrom']])for(const trainNumber of ['16105','45100','1801','23901','12345',null]){
  const request={kind:'next-station' as const,station,trainNumber,isFreight:false};
  expect(recordingNames(request)).toEqual(['pristi_stanice.wav',file+'.wav']);
  expect(recordingNames({...request,isFreight:true})).toBeNull();
 }
});

it('uses the supplied radio clip at both edges, honours local override and falls back if absent',async()=>{
 const own=await tmp(),bundled=await tmp();
 const clip=new Float32Array(12000).fill(.1);await writeFile(join(bundled,'vysilacka.wav'),encodeWav(clip));
 const service=new LocalRecordings(own,bundled);
 expect(decodeWav(await service.radioCue(false)).length).toBe(clip.length);expect(await service.radioCue(true)).toEqual(await service.radioCue(false));
 await writeFile(join(own,'vysilacka.wav'),encodeWav(new Float32Array(15000).fill(.15)));
 expect(decodeWav(await service.radioCue()).length).toBe(15000);
 expect(decodeWav(await new LocalRecordings(await tmp()).radioCue()).length).toBeGreaterThan(10000);
});

it('levels speech at playback without clipping, changing duration or amplifying silence',()=>{
 for(const amplitude of [.035,.2]){const pcm=Float32Array.from({length:48000},(_,i)=>Math.sin(i*.05)*amplitude),out=levelVoice(pcm);expect(out.length).toBe(pcm.length);expect(Math.max(...out)).toBeLessThanOrEqual(.8);const rms=Math.sqrt(out.reduce((s,n)=>s+n*n,0)/out.length);expect(rms).toBeGreaterThan(.05);expect(rms).toBeLessThan(.11);}
 const silence=new Float32Array(5000);expect(levelVoice(silence)).toBe(silence);
});

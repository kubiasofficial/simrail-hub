import {it,expect,vi} from 'vitest';
import {findStation} from '../src/services/onboard';
import {StationPositionDiagnostics} from '../src/services/stationPositionDiagnostics';
import {ConflictEvidence,TrafficMonitor,type TrafficAlert} from '../src/services/dispatcher';
import {canAnimateOnRail} from '../src/services/mapPresentation';
import {AnnouncementTrigger} from '../src/services/announcements';
import {recordingNames} from '../src/services/localAudio';
import type {TimetablePoint,Train,StationCoord} from '../src/types/trains';
const stop:TimetablePoint={name:'Milanówek',pointId:'2638',line:447,index:0,arrival:'12:00',departure:'12:01',isStop:true,stopType:'CommercialStop',km:26.005,platform:'I',track:'3',maxSpeed:null};
const coord:StationCoord={name:'Milanówek',pointId:'2638',line:447,prefix:null,lat:52,lon:20};
const own:Train={id:'a',runId:'a',serverCode:'cz1',number:'1',name:'R',type:'user',lat:52,lon:20,speedKmh:80,timetableIndex:0,startStation:null,endStation:null,signalSpeedKmh:null,distanceToSignalM:null,inBorderArea:false};
const alert:TrafficAlert={key:'slow:b',kind:'slow',text:'Potential traffic',lat:52,lon:20.01,distanceM:1000,count:1,severity:2,trainIds:['b']};
it('does not confuse Milanowek Grudow, accepts shared verified identity, rejects line conflicts and ambiguous names',()=>{
 expect(findStation(stop,[{...coord,name:'Milanówek Grudów',pointId:'other'}])).toBeNull();
 expect(findStation(stop,[{...coord,name:'Verified game point'}])).toMatchObject({pointId:'2638'});
 expect(findStation(stop,[{...coord,line:1}])).toBeNull();
 expect(findStation('Milanówek',[coord,{...coord,lon:20.01}])).toBeNull();
 expect(findStation(stop,[{...coord,pointId:'wrong'}])).toBeNull();expect(findStation({...stop,name:'Sosnowiec Główny'},[{...coord,name:'Sosnowiec Główny',pointId:'wrong'}])).toBeNull();
});
it('logs absent, invalid and ambiguous positions once with server/run identity and no guessed point',()=>{
 const log=vi.fn(),d=new StationPositionDiagnostics(log);
 for(let n=0;n<10;n++)d.check('cz1','19801','run',[stop],[],['Milanówek Grudów']);
 expect(log).toHaveBeenCalledTimes(1);expect(log.mock.calls[0][0]).toMatchObject({server:'cz1',train:'19801',pointId:'2638',line:447,reason:'absent-upstream'});
 d.check('cz1','19801','run',[stop],[],['Milanówek']);expect(log.mock.calls.at(-1)![0].reason).toBe('invalid-coordinates');
 d.check('cz1','19801','run',[stop],[coord,{...coord,lon:20.01}],['Milanówek']);expect(log.mock.calls.at(-1)![0].reason).toBe('ambiguous-or-conflicting-identity');
});
it('existing Milanowek voice fires once per distinct PH event; PT/transit and repeated snapshots remain silent',()=>{
 for(const kind of ['next-station','approaching','arrived'] as const)expect(recordingNames({kind,station:stop.name,trainNumber:'19801',isFreight:false})).toContain('milanowek.wav');
 const t=new AnnouncementTrigger();const input={runKey:'run',points:[stop],index:0,speedKmh:30,delayMin:null,distToNextStopM:800};
 const initial=t.update(input).events;expect(initial.length).toBeGreaterThan(0);expect(t.update(input).events).toEqual([]);
 for(const type of ['TechnicalStop','NoStopOver'])expect(new AnnouncementTrigger().update({...input,points:[{...stop,stopType:type}]}).events).toEqual([]);
});
it('does not voice station dwell, red-signal waiting, parallel or missing-track evidence even after repeated closing samples',()=>{
 for(const variant of [{speedKmh:0,signalSpeedKmh:0},{speedKmh:0},{speedKmh:80}]){
  const e=new ConflictEvidence(),m=new TrafficMonitor();for(let n=0;n<10;n++){const a=e.assess({...alert,distanceM:1000-n*50},{...own,...variant},100000+n*5000,100000+n*5000);expect(a.voiceEligible).toBe(false);expect(a.severity).toBe(0);expect(m.update(a,100000+n*5000,100000+n*5000,true).event).toBeNull();}
 }
});
it('requires fresh actual-track proof AND multiple advancing closing samples; stale/conflicting proof cannot authorize speech',()=>{
 const e=new ConflictEvidence();const assess=(n:number,same=true,age=0)=>e.assess({...alert,distanceM:1000-n*50},own,100000+n*5000,100000+n*5000,{source:'verified-live-occupancy',sameActualTrack:same,at:100000+n*5000-age,otherSpeedKmh:10});
 expect(assess(0).voiceEligible).toBe(false);expect(assess(1).voiceEligible).toBe(false);expect(assess(2).voiceEligible).toBe(true);expect(assess(3,false).voiceEligible).toBe(false);expect(assess(4,true,16000).voiceEligible).toBe(false);
 expect(e.assess(alert,own,100000,120000).voiceEligible).toBe(false);
});
it('does not interpolate across unknown rails, curves or ambiguous parallel geometry',()=>{
 const b={...own,lon:20.001};expect(canAnimateOnRail(own,b,[])).toBe(false);
 expect(canAnimateOnRail(own,b,[[[52,19.99],[52,20.01]]])).toBe(true);
 expect(canAnimateOnRail(own,b,[[[52,19.99],[52.0005,20.0005],[52,20.01]]])).toBe(false);
 expect(canAnimateOnRail(own,b,[[[52,19.99],[52,20.01]],[[52.000005,19.99],[52.000005,20.01]]])).toBe(false);
});

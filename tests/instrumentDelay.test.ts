import {it,expect} from 'vitest';
import {InstrumentDelayTrend,InstrumentArrivalObservation,instrumentDelayLabel} from '../src/services/instrumentDelay';

it('formats seconds and distinguishes estimates, confirmed delay, on-time and unknown',()=>{
 expect(instrumentDelayLabel(81,false)).toEqual({label:'+1 min 21 s',severity:'late'});
 expect(instrumentDelayLabel(900,false).severity).toBe('late');
 expect(instrumentDelayLabel(900,true).severity).toBe('critical');
 expect(instrumentDelayLabel(0,true)).toEqual({label:'Včas',severity:'ontime'});
 expect(instrumentDelayLabel(null,false).label).toBe('Zpoždění neznámé');
});

it('requires distinct agreeing samples and resets on stop, type, run, reversal or stale feed',()=>{
 const trend=new InstrumentDelayTrend();
 const next=(at:number,seconds:number,key='run1:A:arrival')=>trend.update({at,seconds,key});
 expect(next(1000,105)).toBeNull();
 expect(next(6000,93)).toBeNull();
 expect(next(6000,81)).toBeNull();
 expect(next(11000,81)).toBe('stahuješ 24 s');
 expect(next(16000,93)).toBeNull();
 expect(next(21000,105)).toBe('nabíráš 24 s');
 expect(next(26000,135,'run1:A:departure')).toBeNull();
 expect(next(31000,165,'run1:B:departure')).toBeNull();
 expect(next(36000,195,'run2:B:departure')).toBeNull();
 expect(next(51000,225,'run2:B:departure')).toBeNull();
 expect(trend.update(null)).toBeNull();
});

it('confirms the first standstill only after a second source update for the same stop',()=>{
 const arrival=new InstrumentArrivalObservation();
 expect(arrival.update({key:'A',at:1000,standing:true,clock:43200,seconds:900})).toBeNull();
 expect(arrival.update({key:'A',at:6000,standing:false,clock:43200,seconds:905})).toBeNull();
 expect(arrival.update({key:'A',at:11000,standing:true,clock:43200,seconds:910})).toBeNull();
 expect(arrival.update({key:'A',at:11000,standing:true,clock:43200,seconds:910})).toBeNull();
 expect(arrival.update({key:'A',at:16000,standing:true,clock:43200,seconds:915})).toBe(910);
 expect(arrival.update(null)).toBeNull();
});

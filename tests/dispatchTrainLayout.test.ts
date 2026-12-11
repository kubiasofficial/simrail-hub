import {expect,it} from 'vitest';
import {dispatchTrainOffsets} from '../src/services/dispatchTrainLayout';

it('keeps visually overlapping trains at their reported positions if their centres can still be clicked',()=>{
 const points=[{id:'a',x:0,y:0},{id:'b',x:15,y:0}];
 expect(dispatchTrainOffsets(points,1).size).toBe(0);
});

it('shifts only the train whose click target is blocked and leaves room for its connector',()=>{
 const points=[{id:'a',x:0,y:0},{id:'b',x:0,y:0},{id:'c',x:37,y:0}];
 const offsets=dispatchTrainOffsets(points,1);
 expect([...offsets.keys()]).toEqual(['b']);
 const {dx,dy}=offsets.get('b')!;
 expect(Math.hypot(dx,dy)).toBeGreaterThanOrEqual(20);
 expect(Math.hypot(dx,dy)).toBeLessThan(23);
 expect(Math.hypot(dx-37,dy)).toBeGreaterThanOrEqual(20);
 expect(dispatchTrainOffsets([...points].reverse(),1)).toEqual(offsets);
});

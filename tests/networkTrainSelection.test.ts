import {expect,it} from 'vitest';
import {NetworkTrainSelection} from '../src/services/networkTrainSelection';
import {dispatchTrainOffsets} from '../src/services/dispatchTrainLayout';

it('keeps a spatially separated set as snapshots reorder and trains move a few pixels',()=>{
 const selection=new NetworkTrainSelection();
 const points=[{id:'a',x:0,y:0},{id:'b',x:24,y:0},{id:'c',x:70,y:0},{id:'d',x:91,y:0}];
 expect([...selection.select(points,7)]).toEqual(['a','c']);
 const moved=[...points].reverse().map(point=>({...point,x:point.x+(point.id==='c'?-6:2)}));
 expect([...selection.select(moved,7)]).toEqual(['a','c']);
 expect([...selection.select([...moved.filter(point=>point.id!=='a'),{id:'e',x:0,y:0}],7)]).toEqual(['c','e']);
});

it('keeps the existing overview representatives when zoom reveals additional trains',()=>{
 const selection=new NetworkTrainSelection();
 const points=[{id:'a',x:0,y:0},{id:'b',x:24,y:0},{id:'c',x:70,y:0},{id:'d',x:91,y:0}];
 expect([...selection.select(points,7)]).toEqual(['a','c']);
 expect([...selection.select(points.map(point=>({...point,x:point.x*2})),8)]).toEqual(['a','c','b','d']);
});

it('keeps the protected marker at its data position when a nearby train needs moving',()=>{
 const offsets=dispatchTrainOffsets([{id:'100',x:0,y:0},{id:'500',x:0,y:0,priority:2}],1);
 expect(offsets.has('500')).toBe(false);
 expect(offsets.get('100')).toBeDefined();
});

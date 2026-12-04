import {it,expect} from 'vitest';
import {layoutMapLabels} from '../src/services/mapLabelLayout';
it('keeps geographic inputs intact, limits callouts and prefers the selected train',()=>{
 const points=Array.from({length:200},(_,i)=>({id:String(i),x:300,y:300,selected:i===150})),before=structuredClone(points),layout=layoutMapLabels(points);
 expect(points).toEqual(before);expect(layout.get('150')).toEqual({dx:0,dy:0,crowded:false});for(const p of layout.values())expect(Math.hypot(p.dx,p.dy)).toBeLessThanOrEqual(89);expect([...layout.values()].some(p=>p.crowded)).toBe(true);
});
it('keeps layout deterministic across API ordering and leaves isolated trains in place',()=>{
 const points=[{id:'c',x:100,y:100},{id:'a',x:100,y:100},{id:'b',x:100,y:100},{id:'isolated',x:700,y:700}];expect(layoutMapLabels(points)).toEqual(layoutMapLabels([...points].reverse()));expect(layoutMapLabels(points).get('isolated')).toEqual({dx:0,dy:0,crowded:false});
});

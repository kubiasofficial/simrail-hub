import {it,expect,vi} from 'vitest';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {TrainRouteService} from '../src/services/TrainRouteService';
import {tmp} from './helpers';
import type {RailNetwork} from '../src/types/route';

it('separates optional minimap-only anchors from the normal route cache',async()=>{
 const folder=await tmp(),file=join(folder,'rail.json');const network:RailNetwork={version:1,source:{name:'test',url:'',license:'ODbL-1.0',licenseUrl:'',osmTimestamp:'2026-12-23'},nodes:[[50,19],[50,19.02]],edges:[[0,1,[[50,19],[50,19.01],[50,19.02]]]]};await writeFile(file,JSON.stringify(network));
 const p=(name:string,index:number)=>({name,index,line:1,stopType:'CommercialStop',pointId:String(index),km:index});
 const tracking={getDetail:vi.fn(async()=>({ok:true,data:{train:{number:'1',runId:'run'},timetable:{points:[p('A',0),p('B',1)]},stations:[{name:'A',lat:50,lon:19}],notes:[]}}))};
 const service=new TrainRouteService(tracking as never,file);const ordinary=await service.get('cz1','1');expect(ordinary.sections).toHaveLength(0);
 const hud=await service.get('cz1','1',point=>point.name==='B'?{lat:50,lon:19.02}:null);expect(hud.sections).toHaveLength(1);expect(await service.get('cz1','1')).toBe(ordinary);
});

import {it,expect} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JourneyPanel} from '../src/components/JourneyPanel';
import {DemoSim} from '../src/services/demoSim';
import {computeOnboard,DelayTracker,type OnboardModel} from '../src/services/onboard';
it('shows a strong critical alert only for observed delay, and labels the next stop and estimate clearly',()=>{
 const snapshot=new DemoSim(25).snapshot(0),model=computeOnboard({...snapshot,tracker:new DelayTracker(),connection:'demo'});
 const view=(kind:'estimate'|'observed')=>renderToStaticMarkup(createElement(JourneyPanel,{model:{...model,delayMin:25,delayKind:kind},train:snapshot.train,updatedAt:null}));
 const estimate=view('estimate'),observed=view('observed');
 expect(estimate).toContain('data-severity="unknown"');expect(estimate).toContain('Zatím neurčeno');expect(estimate).toContain('čekám na průjezd');expect(estimate).not.toContain('data-severity="critical"');
 expect(observed).toContain('data-severity="critical"');expect(observed).toContain('aria-label="+25:00"');expect(observed).toContain('Výrazné zpoždění');
 expect(observed).toContain('next-station');expect(observed).toContain('Sosnowiec Główny');
});

it('keeps the TEST workspace based on passenger stops and separates unknown and stale states',()=>{
 const snapshot=new DemoSim(8).snapshot(0),base=computeOnboard({...snapshot,tracker:new DelayTracker(),connection:'demo'});
 const model:OnboardModel={...base,phase:'moving',current:null,previous:'Předchozí PH',next:'Další PH',rows:[{index:0,name:'Předchozí PH',passengerStop:true,isStop:true,arrival:'12:00',departure:'12:01',estimated:null,status:'passed' as const,standing:false},{index:1,name:'Technický bod',passengerStop:false,isStop:false,arrival:'12:04',departure:'12:04',estimated:null,status:'target' as const,standing:false},{index:2,name:'Další PH',passengerStop:true,isStop:true,arrival:'12:10',departure:'12:11',estimated:null,status:'upcoming' as const,standing:false}],delayKind:null,delayMin:null};
 const view=(m:OnboardModel)=>renderToStaticMarkup(createElement(JourneyPanel,{layout:'workspace',model:m,train:snapshot.train,updatedAt:null}));
 const moving=view(model);expect(moving).toContain('workspace-route-motion');expect(moving).not.toContain('Technický bod');expect(moving).toContain('Další PH');expect(moving).toContain('Zatím neurčeno');expect(moving).toContain('12:10');
 const stale=view({...model,connection:'stale'});expect(stale).toContain('ZASTARALÉ ÚDAJE');expect(stale).not.toContain('workspace-route-motion');
 const standing=view({...model,phase:'standing',current:'Další PH',rows:model.rows.map(r=>r.name==='Další PH'?{...r,standing:true}:r)});expect(standing).toContain('data-motion="station"');expect(standing).toContain('Časy aktuální stanice');expect(standing).not.toContain('workspace-route-motion');
});

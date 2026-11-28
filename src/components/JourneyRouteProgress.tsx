import type {OnboardModel} from '@/services/onboard';
/** A timetable diagram, not a geographic position or a made-up rail connection. */
export function JourneyRouteProgress({model,moving}:{model:OnboardModel;moving:boolean}){
 const stops=model.rows.filter(row=>row.passengerStop),focus=stops.findIndex(row=>row.name===(model.current??model.next)&&row.status!=='passed');
 const start=Math.max(0,Math.min(stops.length-5,Math.max(0,focus-1))),visible=stops.slice(start,start+5);
 if(!visible.length)return <div className="workspace-route-empty">Průběh trasy zobrazíme po načtení jízdního řádu.</div>;
 return <ol className="workspace-route" aria-label="Přehled zastávek podle jízdního řádu">{visible.map((row,index)=><li key={row.index} data-state={row.standing?'current':row.status==='passed'?'passed':row.name===model.next?'next':'upcoming'} aria-current={row.standing?'step':undefined}><span className="workspace-route-node" aria-hidden="true"/>{moving&&index>0&&row.name===model.next&&<span className="workspace-route-motion" aria-hidden="true"><i>›</i><i>›</i><i>›</i></span>}<span title={row.name}>{row.name}</span></li>)}</ol>;
}

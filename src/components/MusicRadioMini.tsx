import {Pause,Play,Radio,Volume2,VolumeX} from 'lucide-react';
import {useMusicRadio} from '@/stores/musicRadio';
import {useSettings} from '@/stores/settings';
export function MusicRadioMini(){
 const {wanted,status,toggle,show}=useMusicRadio(),preferences=useSettings(s=>s.settings.radio),update=useSettings(s=>s.update),station=preferences.stations.find(s=>s.id===preferences.selectedId)??preferences.stations[0];
 const playing=wanted&&status!=='error';
 return <section className="workspace-radio" aria-label="Rychlé ovládání rádia"><button className="workspace-radio-play" onClick={toggle} aria-label={playing?'Pozastavit rádio':'Přehrát rádio'}>{playing?<Pause size={17}/>:<Play size={17}/>}</button><button className="workspace-radio-station" onClick={show} aria-haspopup="dialog"><strong>{station?.name??'Rádio'}</strong><span>{status==='playing'?'Živé vysílání':status==='loading'||status==='buffering'?'Připojuji…':status==='error'?'Spojení přerušeno':'Vybrat stanici'}<Radio size={11}/></span></button><button className="workspace-mute" onClick={()=>void update({radio:{muted:!preferences.muted}})} aria-label={preferences.muted?'Zapnout zvuk rádia':'Ztlumit rádio'} aria-pressed={preferences.muted}>{preferences.muted?<VolumeX size={16}/>:<Volume2 size={16}/>}</button><input aria-label="Hlasitost rádia v palubním počítači" type="range" min="0" max="1" step="0.01" value={preferences.volume} onChange={e=>void update({radio:{volume:Number(e.target.value)}})}/></section>;
}

import {Pause,Play,ExternalLink} from 'lucide-react';
import {useMusicRadio} from '@/stores/musicRadio';
import {useSettings} from '@/stores/settings';
import {useAudioFocus} from '@/stores/audioFocus';
import {isRadioPreset} from '@/services/radioPreferences';

export function CabRadio({detach,more,presetsOnly=false}:{detach?:()=>void;more?:()=>void;presetsOnly?:boolean}){
 const radio=useMusicRadio(),prefs=useSettings(s=>s.settings.radio),update=useSettings(s=>s.update),focused=useAudioFocus(s=>s.count>0);
 const stations=presetsOnly?prefs.stations.filter(station=>isRadioPreset(station.id)):prefs.stations;
 const playing=radio.wanted&&radio.status!=='error';
 return <div className="v2-cab-radio">
  <div className="v2-cab-radio-stations">{stations.map(station=>
   <button key={station.id} aria-pressed={station.id===prefs.selectedId} onClick={()=>void radio.select(station.id)}>{station.name}</button>)}</div>
  <p role="status">{radio.status==='playing'?'Přehrává se':radio.status==='loading'||radio.status==='buffering'?'Připojuji…':radio.status==='error'?radio.error:'Pozastaveno'}</p>
  <button className="v2-radio-play" aria-label={playing?'Pozastavit rádio':'Přehrát rádio'} onClick={radio.toggle}>{playing?<Pause/>:<Play/>}</button>
  <label>Hlasitost <output>{Math.round(prefs.volume*100)} %</output><input aria-label="Hlasitost rádia" type="range" min="0" max="1" step=".01" value={prefs.volume} onChange={event=>void update({radio:{volume:Number(event.target.value)}})}/></label>
  {focused&&playing&&<p role="status">Rádio je při hlášení ztišené.</p>}
  {(more||detach)&&<footer>{more&&<button onClick={more}>Další nastavení</button>}{detach&&<button onClick={detach} aria-label="Rádio do samostatného okna"><ExternalLink size={15}/></button>}</footer>}
 </div>;
}

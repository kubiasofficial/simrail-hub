import {it,expect} from 'vitest';
import raw from '../src/data/sneak-peek.json';
import {validateSneakPeek,previewRelease} from '../src/services/sneakPeek';
import {normalizeSettings,applyPatch} from '../src/services/settingsSchema';
import {DEFAULT_SETTINGS} from '../src/types/settings';
const fixture = {version:1,routes:[{
 id:'example',name:'Example route',steamAppId:5548340,
 officialUrl:'https://store.steampowered.com/app/5548340/',
 releaseMonth:'2026-12',geometry:[[51,22],[51.1,22.1]],stations:[]
}]};
it('does not advertise a released corridor as an upcoming route',()=>{
 expect(validateSneakPeek(raw).routes).toEqual([]);
});
it('rejects invalid data, duplicate IDs, invalid coordinates and unrelated store links',()=>{
 expect(()=>validateSneakPeek({version:2,routes:[]})).toThrow();const invalid=()=>structuredClone(fixture);
 let v=invalid();v.routes.push(v.routes[0]);expect(()=>validateSneakPeek(v)).toThrow();
 v=invalid();v.routes[0].geometry[0][0]=91;expect(()=>validateSneakPeek(v)).toThrow();
 v=invalid();v.routes[0].officialUrl='https://example.com/app/5548340/';expect(()=>validateSneakPeek(v)).toThrow();
 v=invalid();v.routes[0].officialUrl='https://store.steampowered.com/app/1234/';expect(()=>validateSneakPeek(v)).toThrow();
 v=invalid();v.routes[0].releaseMonth='2026-99';expect(()=>validateSneakPeek(v)).toThrow();
});
it('keeps sneak peek off for old settings and persists only an explicit boolean preference',()=>{
 expect(normalizeSettings({map:{basemap:'light'}}).map.sneakPeek).toBe(false);expect(normalizeSettings({map:{sneakPeek:'true'}}).map.sneakPeek).toBe(false);const enabled=applyPatch(DEFAULT_SETTINGS,{map:{sneakPeek:true}});expect(enabled.map.sneakPeek).toBe(true);expect(enabled.dispatcher).toEqual(DEFAULT_SETTINGS.dispatcher);expect(enabled.map.basemap).toBe(DEFAULT_SETTINGS.map.basemap);expect(normalizeSettings(enabled).map.sneakPeek).toBe(true);
});
it('labels an elapsed planned release as needing verification instead of marking the route playable',()=>{const r=validateSneakPeek(fixture).routes[0];expect(previewRelease(r,new Date('2026-11-26T12:00:00Z'))).toBe('prosinec 2026');expect(previewRelease(r,new Date('2027-01-01T12:00:00Z'))).toContain('ověřit');});

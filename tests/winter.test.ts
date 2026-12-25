import {it,expect} from 'vitest';
import {winter,isChristmasPhase,isNewYearPhase,seasonalIcon} from '../src/services/winter';
import {normalizeSettings,applyPatch} from '../src/services/settingsSchema';

it.each([
 ['2026-11-30T22:59:59Z',null],['2026-11-30T23:00:00Z','advent'],
 ['2026-12-23T22:59:59Z','advent'],['2026-12-23T23:00:00Z','christmas'],
 ['2026-12-26T22:59:59Z','christmas'],['2026-12-26T23:00:00Z','december'],
 ['2026-12-30T23:00:00Z','eve'],['2026-12-31T23:00:00Z','newYear'],
 ['2027-01-01T23:00:00Z','winter'],['2027-01-02T22:59:59Z','winter'],
 ['2027-01-02T23:00:00Z',null],['2027-07-14T20:00:00Z',null]
])('applies the Prague calendar at %s',(at,phase)=>{
 expect(winter(Date.parse(at))?.phase??null).toBe(phase);
});
it('counts to the right local midnight',()=>{
 for(const stamp of ['2026-12-23T22:59:59Z','2026-12-31T22:59:59Z']){
   const now=Date.parse(stamp);
   expect(winter(now)?.target).toBe(now+1000);
 }
});
it('keeps seasonal audio independent from visuals and migrates old profiles',()=>{
 const old=normalizeSettings({announcements:{seasonal:false}});
 expect(old.winter).toEqual({enabled:true,trains:true,snow:true});
 const changed=applyPatch(old,{winter:{snow:false}});
 expect(changed.winter).toEqual({enabled:true,trains:true,snow:false});
 expect(changed.announcements.seasonal).toBe(false);
 expect(normalizeSettings({winter:{enabled:'no'}}).winter.enabled).toBe(true);
});

it('changes the Christmas presentation at Prague midnight on Dec 27 and restores normal in January',()=>{
 expect(isChristmasPhase(winter(Date.parse('2026-12-26T22:59:59Z')))).toBe(true);
 expect(isNewYearPhase(winter(Date.parse('2026-12-26T23:00:00Z')))).toBe(true);
 expect(isChristmasPhase(winter(Date.parse('2026-12-26T23:00:00Z')))).toBe(false);
 expect(winter(Date.parse('2026-12-27T12:00:00Z'))?.targetYear).toBe(2027);
 expect(winter(Date.parse('2026-12-31T23:00:00Z'))?.targetYear).toBe(2027);
 expect(isNewYearPhase(winter(Date.parse('2027-01-02T22:59:59Z')))).toBe(true);
 expect(isNewYearPhase(winter(Date.parse('2027-01-02T23:00:00Z')))).toBe(false);
 expect(winter(Date.parse('2029-12-27T12:00:00Z'))?.targetYear).toBe(2030);
});
it('permits a single brief animation window at actual local midnight, not during the whole day',()=>{
 expect(winter(Date.parse('2026-12-31T22:59:59Z'))?.celebrate).toBe(false);
 expect(winter(Date.parse('2026-12-31T23:00:00Z'))?.celebrate).toBe(true);
 expect(winter(Date.parse('2026-12-31T23:00:11Z'))?.celebrate).toBe(true);
 expect(winter(Date.parse('2026-12-31T23:00:12Z'))?.celebrate).toBe(false);
 expect(winter(Date.parse('2027-01-01T10:00:00Z'))?.celebrate).toBe(false);
});
it('switches the Windows runtime icon with Prague seasonal boundaries and the preference',()=>{
 for(const [stamp,icon] of [
   ['2026-12-26T22:59:59Z','icon-christmas.png'],
   ['2026-12-26T23:00:00Z','icon-new-year.png'],
   ['2026-12-31T23:00:00Z','icon-new-year.png'],
   ['2027-01-02T22:59:59Z','icon-new-year.png'],
   ['2027-01-02T23:00:00Z','icon.png']
 ]){
   expect(seasonalIcon(true,Date.parse(stamp))).toBe(icon);
   expect(seasonalIcon(false,Date.parse(stamp))).toBe('icon.png');
 }
});

import {describe,it,expect} from 'vitest';
import {pinnedCab,canAnnounceDrive,mapCabAction,sameServer} from '../src/services/mapCabGuard';
const current={mode:'live' as const,server:'cz1',train:'4421'};
const drive={server:'cz1',number:'4421',runId:'run-4421'};
describe('Map browsing must never interrupt an active cab journey',()=>{
 it('pins real active drive over any other server, train or demo',()=>{
  expect(pinnedCab(current,{server:'en1',train:null},drive)).toEqual(current);
  expect(pinnedCab(current,{mode:'demo',train:'1100'},drive)).toEqual(current);
 });
 it('allows normal deliberate selection after ending the drive',()=>{
  expect(pinnedCab(current,{server:'en1',train:'1100'},null)).toEqual({mode:'live',server:'en1',train:'1100'});
 });
 it('opens the current cab instead of another train during a drive',()=>{
  expect(mapCabAction(current,{mode:'live',server:'en1',train:'1100'},drive)).toBe('own');
 });
 it('requires explicit confirmation to switch monitored train without active driving',()=>{
  expect(mapCabAction(current,{mode:'live',server:'en1',train:'1100'},null)).toBe('confirm');
  expect(mapCabAction(current,{mode:'live',server:'CZ1',train:'4421'},null)).toBe('open');
 });
 it('accepts only matching actual server, number and run for active announcements',()=>{
  expect(canAnnounceDrive(drive,'live',{serverCode:'CZ1',number:'4421',runId:'run-4421'})).toBe(true);
  expect(canAnnounceDrive(drive,'live',{serverCode:'en1',number:'4421',runId:'run-4421'})).toBe(false);
  expect(canAnnounceDrive(drive,'live',{serverCode:'cz1',number:'4421',runId:'new-run'})).toBe(false);
  expect(canAnnounceDrive(drive,'demo',{serverCode:'cz1',number:'4421',runId:'run-4421'})).toBe(false);
  expect(canAnnounceDrive(drive,'live',null)).toBe(false);
 });
});

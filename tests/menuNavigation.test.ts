import {beforeEach,expect,it,vi} from 'vitest';
import {menuItems} from '../src/pages/menuItems';
import type {StationCoord} from '../src/types/trains';
import type {MapReturnView} from '../src/stores/navigation';

vi.stubGlobal('location',{hash:''});
const {useNavigation}=await import('../src/stores/navigation');
const state=()=>useNavigation.getState();
const station:StationCoord={name:'Katowice',prefix:null,lat:50.26,lon:19.02};
const view:MapReturnView={server:'cz1',center:[50.26,19.02],zoom:10,expanded:true,demo:false};

beforeEach(()=>{useNavigation.setState({page:'home',menuOrigin:null,guideCode:null,dispatchContext:null,mapReturn:null,mapServer:null,mapFocus:null});});

it('offers the nine destinations in the approved order, with distinct accessible labels',()=>{
  expect(menuItems.map(x=>x.id)).toEqual(['home','servers','map','dashboard','dispatch','history','categories','dlc','mods']);
  expect(new Set(menuItems.map(x=>x.label)).size).toBe(9);
  for(const item of menuItems){
    state().setPage('menu');
    expect(state().page).toBe('menu');
    state().setPage(item.id);
    expect(state().page).toBe(item.id);
    expect(state().menuOrigin).toBeNull();
  }
});

it('can return to current dispatch and keeps its station and map return data',()=>{
  state().openStation(station,view);
  state().setPage('menu');
  state().setPage('menu');
  expect(state().menuOrigin).toBe('dispatch');
  state().setPage('dispatch');
  expect(state().dispatchContext).toEqual({station,server:'cz1'});
  expect(state().mapReturn).toEqual(view);
  state().setPage('menu');
  state().setPage('map');
  expect(state().dispatchContext).toBeNull();
  expect(state().mapReturn).toEqual(view);
});

it('keeps existing guide focus when opening and returning from Menu',()=>{
  state().openGuide('EIP');
  state().setPage('menu');
  state().setPage('categories');
  expect(state().guideCode).toBe('EIP');
  state().setPage('menu');
  state().setPage('history');
  expect(state().guideCode).toBeNull();
});

it('preserves selected map server and focused train through Menu',()=>{
  state().openMap('cz1','123');
  state().setPage('menu');
  state().setPage('map');
  expect(state()).toMatchObject({page:'map',mapServer:'cz1',mapFocus:'123',menuOrigin:null});
});

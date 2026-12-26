import { create } from 'zustand';
import type {StationCoord} from '@/types/trains';

export interface MapReturnView {
 server:string;center:[number,number];zoom:number;expanded:boolean;demo:boolean;
}

export type PageId = 'home' | 'servers' | 'map' | 'dashboard' | 'dispatch' | 'mods' | 'settings' | 'history' | 'dlc' | 'categories' | 'career' | 'menu' | 'admin';

interface NavState {
  page: PageId;
  menuOrigin:PageId|null;
  guideCode:string|null;
  dispatchContext:{station:StationCoord;server:string}|null;
  mapReturn:MapReturnView|null;
  mapServer:string|null;
  setMapServer:(server:string)=>void;
  mapFocus:string|null;
  clearMapFocus:()=>void;
  openMap:(server:string,train?:string)=>void;
  openStation:(station:StationCoord,view:MapReturnView)=>void;
  backFromDispatch:()=>void;
  openGuide:(code:string)=>void;
  setPage: (p: PageId) => void;
}

const initial = (): PageId => {
  const m = /page=(\w+)/.exec(location.hash);
  const ids: PageId[] = ['home', 'servers', 'map', 'dashboard', 'dispatch', 'mods', 'settings', 'history', 'dlc', 'categories'];
  return (ids as string[]).includes(m?.[1] ?? '') ? (m![1] as PageId) : 'home';
};

export const useNavigation = create<NavState>((set) => ({
  page: initial(),
  menuOrigin:null,
  guideCode:null,
  dispatchContext:null,
  mapReturn:null,
  mapServer:null,
  setMapServer:mapServer=>set({mapServer}),
  mapFocus:null,
  clearMapFocus:()=>set({mapFocus:null}),
  openMap:(mapServer,train)=>set({page:"map",mapServer,mapFocus:train??null,guideCode:null,dispatchContext:null,mapReturn:null}),
  openStation:(station,view)=>set({page:'dispatch',guideCode:null,dispatchContext:{station,server:view.server},mapReturn:view}),
  backFromDispatch:()=>set({page:'map',dispatchContext:null}),
  openGuide:guideCode=>set({page:'categories',guideCode}),
  setPage: (page) => set(state=>{
    // Menu is an intermediate view, not a new train or dispatch context.
    if(page==='menu')return state.page==='menu'?{}:{page,menuOrigin:state.page};
    if(state.page==='menu'&&state.menuOrigin===page)return {page,menuOrigin:null};
    const from=state.page==='menu'?state.menuOrigin:state.page;
    return {page,menuOrigin:null,guideCode:null,dispatchContext:null,mapReturn:page==='map'&&from==='dispatch'?state.mapReturn:null};
  })
}));

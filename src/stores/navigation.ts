import { create } from 'zustand';

export type PageId = 'home' | 'servers' | 'map' | 'dashboard' | 'mods' | 'settings' | 'history' | 'dlc' | 'categories';

interface NavState {
  page: PageId;
  guideCode:string|null;
  openGuide:(code:string)=>void;
  setPage: (p: PageId) => void;
}

const initial = (): PageId => {
  const m = /page=(\w+)/.exec(location.hash);
  const ids: PageId[] = ['home', 'servers', 'map', 'dashboard', 'mods', 'settings', 'history', 'dlc', 'categories'];
  return (ids as string[]).includes(m?.[1] ?? '') ? (m![1] as PageId) : 'home';
};

export const useNavigation = create<NavState>((set) => ({
  page: initial(),
  guideCode:null,
  openGuide:guideCode=>set({page:'categories',guideCode}),
  setPage: (page) => set({page,guideCode:null})
}));

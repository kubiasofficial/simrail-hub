import {describe,expect,it,vi} from 'vitest';
import {HOME_PHOTOS,pickHomePhoto} from '../src/services/homeBackground.js';
describe('home background selection',()=>{
 it('excludes the previous photo for every position',()=>{
  for(const previous of HOME_PHOTOS)
   for(const random of [0,.34,.67,.999,1])
    expect(pickHomePhoto(previous,random)).not.toBe(previous);
 });
 it('maps all four initial slots',()=>expect([0,.26,.51,.76].map(n=>pickHomePhoto(null,n))).toEqual([...HOME_PHOTOS]));
 it('keeps the first render choice when Home is reopened and saves it only once',async()=>{
  vi.resetModules();
  const {homePhoto}=await import('../src/services/homeBackground.js');
  const storage={getItem:vi.fn(()=> 'woodland'),setItem:vi.fn()};
  const first=homePhoto(storage);
  expect(first).not.toBe('woodland');
  expect(homePhoto(storage)).toBe(first);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
 });
 it('works when renderer storage is unavailable',async()=>{
  vi.resetModules();
  const {homePhoto}=await import('../src/services/homeBackground.js');
  const denied=()=>{throw new Error('denied');};
  expect(HOME_PHOTOS).toContain(homePhoto({getItem:denied,setItem:denied}));
 });
});

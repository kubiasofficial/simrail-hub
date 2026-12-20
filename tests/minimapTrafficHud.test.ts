import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {describe,expect,it} from 'vitest';
import {minimapFrame} from '../src/main/MinimapFeed.js';
import type {Train} from '../src/types/trains.js';
const train=(n:string,lon=22,type:Train['type']='bot',other:Partial<Train>={}):Train=>({id:n,number:n,runId:null,serverCode:'cz11',lat:51,lon,type,name:null,startStation:null,endStation:null,speedKmh:40,timetableIndex:null,distanceToSignalM:null,inBorderArea:null,...other});
describe('minimap traffic HUD',()=>{
 it('passes the numbers, only confirmed player names, and only approved avatars',()=>{
  const own=train('1'), bot=train('12125',22.001,'bot',{steamDisplayName:'not a player'});
  const user=train('22362',22.004,'user',{steamDisplayName:'Eidík',avatarUrl:'https://avatars.cloudflare.steamstatic.com/avatar.jpg'});
  const stranger=train('22464',22.005,'user',{avatarUrl:'https://invalid.example/photo.png'});
  const frame=minimapFrame(own,[own,bot,user,stranger,train('out',22.01,'bot',{serverCode:'cz1'}),train('far',23)],[],null,[],10000,0);
  expect(frame.trains.map(({number,type,nickname,avatar})=>[number,type,nickname,avatar])).toEqual([['12125','bot',null,null],['22362','user','Eidík',user.avatarUrl],['22464','user',null,null]]);
 });
 it('keeps at most five nearest neighbors',()=>{
  const own=train('1');
  expect(minimapFrame(own,Array.from({length:7},(_,i)=>train(String(9-i),22.002*(1)+i*.001)),[],null,[],10000,0).trains.map(x=>x.number)).toEqual(['9','8','7','6','5']);
 });
 it('renders the next stop before traffic labels and keeps both numbers',()=>{
  class Node {
   attrs:Record<string,string>={};
   dataset:Record<string,string>={};
   children:Node[]=[];
   hidden=true;
   textContent='';
   constructor(readonly tag:string){}
   get id(){return this.attrs.id;}
   setAttribute(k:string,v:string){this.attrs[k]=v;}
   getAttribute(k:string){return this.attrs[k]??null;}
   removeAttribute(k:string){delete this.attrs[k];}
   append(n:Node){this.children.push(n);}
   remove(){}
   addEventListener(){}
  }
  const svg=new Node('svg');
  const document={querySelector:(tag:string)=>tag==='svg'?svg:new Node(tag),createElementNS:(_:string,tag:string)=>new Node(tag),createElement:()=>({getContext:()=>({measureText:(value:string)=>({width:value.length*6})})})};
  const source=readFileSync('src/main/MinimapWindow.ts','utf8');
  const inline=source.match(/<script nonce="minimap">([\s\S]*?)<\/script>/)?.[1];
  expect(inline).toBeTruthy();
  const window={} as {renderMinimap:(f:unknown)=>void};
  runInNewContext(inline!,{window,document,clearTimeout(){},setTimeout(){return 1;}});
  window.renderMinimap({position:[51,22],expiresAt:Date.now()+15000,passed:'',ahead:'',next:'Dęblin',
   own:{x:124,y:83,direction:120},stations:[{id:'next',x:85,y:110,text:'Dęblin',next:true},
    {id:'pass',x:110,y:43,text:'Baby',next:false}],
   trains:[{id:'b',x:46,y:48,number:'12125',type:'bot',direction:45},{id:'u',x:150,y:128,number:'22362',type:'user',nickname:'Eidík',direction:280}]});
  const all=(n:Node):Node[]=>[n,...n.children.flatMap(all)];
  const labels=all(svg).filter(x=>x.tag==='text').map(x=>x.textContent);
  expect(labels[0]).toBe('Dęblin');
  expect(labels).toContain('Baby');
  expect(labels).toContain('12125');
  expect(labels).toContain('22362 · Eidík');
  window.renderMinimap({position:[51,22],expiresAt:Date.now()+15000,passed:'',ahead:'',next:'Baby',
   own:{x:124,y:83,direction:120},stations:[{id:'p',x:124,y:83,text:'Piotrków Trybunalski',next:false}],trains:[]});
  const after=all(svg).filter(x=>x.tag==='text').map(x=>x.textContent);
  expect(after).toContain('Příští · Baby');
  expect(after).toContain('Piotrków Trybunalski');
 });
});

import {useEffect,useState} from 'react';
import L from 'leaflet';
import type {RailNetwork} from '../types/route';
interface CompactRails {points:Float64Array;ranges:Uint32Array;bounds:Float64Array}
let cached:Promise<CompactRails>|null=null;
function load():Promise<CompactRails>{
 return cached??=fetch(new URL('data/rail-network.json',document.baseURI)).then(r=>{if(!r.ok)throw Error('Kolejová síť není dostupná.');return r.json() as Promise<RailNetwork>;}).then(data=>{
  if(data.version!==1||!Array.isArray(data.edges))throw Error('Neplatná kolejová síť.');
  const total=data.edges.reduce((n,e)=>n+e[2].length,0),points=new Float64Array(total*2),ranges=new Uint32Array(data.edges.length*2),bounds=new Float64Array(data.edges.length*4);let offset=0;
  data.edges.forEach((edge,i)=>{const coordinates=edge[2];ranges[i*2]=offset;ranges[i*2+1]=coordinates.length;let minLat=Infinity,minLon=Infinity,maxLat=-Infinity,maxLon=-Infinity;
   for(const [lat,lon] of coordinates){minLat=Math.min(minLat,lat);minLon=Math.min(minLon,lon);maxLat=Math.max(maxLat,lat);maxLon=Math.max(maxLon,lon);const sin=Math.sin(Math.max(-85.05112878,Math.min(85.05112878,lat))*Math.PI/180);points[offset*2]=(lon+180)/360*256;points[offset*2+1]=(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*256;offset++;}
   bounds.set([minLat,minLon,maxLat,maxLon],i*4);
  });return {points,ranges,bounds};
 }).catch(e=>{cached=null;throw e;});
}
/** Single noninteractive canvas in a Leaflet pane; draw only actual OSM edge points. */
export function useRailNetwork(map:L.Map|null,enabled:boolean,active:boolean){
 const [error,setError]=useState('');
 useEffect(()=>{
  if(!map||!enabled||!active)return;let alive=true,data:CompactRails|null=null;
  if(!map.getPane('local-rail-network')){const pane=map.createPane('local-rail-network');pane.style.zIndex='340';pane.style.pointerEvents='none';}
  const canvas=L.DomUtil.create('canvas','local-rail-canvas',map.getPane('local-rail-network'));canvas.setAttribute('aria-hidden','true');canvas.style.position='absolute';canvas.style.pointerEvents='none';
  const draw=()=>{
   if(!alive||!data)return;const size=map.getSize(),pad=80,width=size.x+pad*2,height=size.y+pad*2,ratio=Math.min(2,devicePixelRatio||1);
   L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([-pad,-pad]));if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);canvas.style.width=width+'px';canvas.style.height=height+'px';}
   const ctx=canvas.getContext('2d');if(!ctx)return;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);const zoom=map.getZoom();if(zoom<8)return;
   const box=map.getBounds().pad(.25),south=box.getSouth(),west=box.getWest(),north=box.getNorth(),east=box.getEast(),origin=map.getPixelBounds().min!,scale=2**zoom,{points,ranges,bounds}=data;
   ctx.strokeStyle='#a8b2b8';ctx.globalAlpha=zoom>=11?.42:.3;ctx.lineWidth=zoom>=12?1.3:1;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
   for(let i=0;i<ranges.length/2;i++){
    const b=i*4;if(bounds[b]>north||bounds[b+2]<south||bounds[b+1]>east||bounds[b+3]<west)continue;
    const start=ranges[i*2],end=start+ranges[i*2+1];if(start===end)continue;
    ctx.moveTo(points[start*2]*scale-origin.x+pad,points[start*2+1]*scale-origin.y+pad);for(let j=start+1;j<end;j++)ctx.lineTo(points[j*2]*scale-origin.x+pad,points[j*2+1]*scale-origin.y+pad);
   }ctx.stroke();ctx.globalAlpha=1;
  };
  setError('');void load().then(value=>{if(alive){data=value;draw();}}).catch(()=>{if(alive)setError('Místní kolejová síť není dostupná.');});map.on('moveend zoomend resize',draw);
  return()=>{alive=false;map.off('moveend zoomend resize',draw);canvas.remove();data=null;};
 },[map,enabled,active]);return error;
}

import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('public/vendor',{recursive:true});
for(const name of ['leaflet.js','leaflet.css'])await copyFile(`node_modules/leaflet/dist/${name}`,`public/vendor/${name}`);

import {build} from 'esbuild';
await build({stdin:{contents:"import {MapMarkers} from './src/components/map/MapMarkers';window.SimRailMapMarkers=MapMarkers;",resolveDir:process.cwd()},bundle:true,format:'iife',minify:true,target:'es2022',outfile:'public/vendor/map-markers.js',tsconfig:'tsconfig.json',plugins:[{name:'shared-leaflet',setup(b){b.onResolve({filter:/^leaflet$/},()=>({path:'leaflet',namespace:'window-leaflet'}));b.onLoad({filter:/.*/,namespace:'window-leaflet'},()=>({contents:'export default window.L;',loader:'js'}));}}]});
await copyFile('src/styles/sharedMapMarkers.css','public/vendor/map-markers.css');

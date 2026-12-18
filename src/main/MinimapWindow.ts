import {readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {app,BrowserWindow,screen} from 'electron';

const WIDTH=248,HEIGHT=166,INSET=16;
type Position={x:number;y:number};

const documentHtml=`<!doctype html><html lang="cs"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Minimapa SimRail Hub TEST</title><style>
*{box-sizing:border-box}body{margin:0;color:#e5f6ef;font:13px "Segoe UI",sans-serif}
main{height:100vh;border:1px solid #6ca89b90;border-radius:10px;overflow:hidden;background:#142522ee;display:grid;grid-template-rows:34px 1fr}
header{display:flex;align-items:center;padding:0 12px;border-bottom:1px solid #89cdb038;color:#9be2c0;font-weight:650;-webkit-app-region:drag}
p{margin:0;align-self:center;text-align:center;color:#cadbd5;padding:0 16px}
</style><main><header>Minimapa · TEST</header><p>Zkouška samostatného okna</p></main></html>`;

export class MinimapWindow {
 private window:BrowserWindow|null=null;
 private moving=false;

 private get file(){return join(app.getPath('userData'),'minimap-position.json');}

 state(){return this.window?this.moving?'moving':'locked':'closed';}

 async pin(){
  if(this.window){this.lock();return;}
  const win=new BrowserWindow({...this.position(this.read()),width:WIDTH,height:HEIGHT,show:false,frame:false,
   transparent:true,focusable:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,hasShadow:false,
   webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  this.window=win;
  win.once('closed',()=>{if(this.window===win){this.window=null;this.moving=false;}});
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true,'pop-up-menu');
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.on('moved',()=>{if(this.moving&&this.window===win)this.save(this.snap(win));});
  try{
   await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(documentHtml));
   if(this.window===win)win.showInactive();
  }catch(error){
   if(this.window===win)this.close();
   throw error;
  }
 }

 move(){
  const win=this.window;if(!win)return;
  this.moving=true;
  win.setFocusable(true);
  win.setIgnoreMouseEvents(false);
  win.showInactive();
 }

 lock(){
  const win=this.window;if(!win)return;
  if(this.moving)this.save(this.snap(win));
  this.moving=false;
  win.setIgnoreMouseEvents(true);
  win.setFocusable(false);
  if(win.isFocused())win.blur();
  win.showInactive();
 }

 close(){this.window?.destroy();}

 private read():Position|null{
  try {
   const value=JSON.parse(readFileSync(this.file,'utf8')) as Partial<Position>;
   return typeof value?.x==='number'&&Number.isSafeInteger(value.x)
    &&typeof value.y==='number'&&Number.isSafeInteger(value.y)?{x:value.x,y:value.y}:null;
  }catch{return null;}
 }

 private save(position:Position){
  try{
   const temp=this.file+'.tmp';
   writeFileSync(temp,JSON.stringify(position),'utf8');
   renameSync(temp,this.file);
  }catch(error){console.warn('Minimap position could not be saved:',error instanceof Error?error.message:error);}
 }

 private snap(win:BrowserWindow){
  const before=win.getBounds(),after=this.position(before);
  if(before.x!==after.x||before.y!==after.y)win.setPosition(after.x,after.y);
  return after;
 }

 private position(saved:Position|null):Position{
  const area=(saved?screen.getDisplayNearestPoint({x:saved.x+WIDTH/2,y:saved.y+HEIGHT/2})
   :screen.getPrimaryDisplay()).workArea;
  if(!saved)return {x:area.x+INSET,y:area.y+INSET};
  const center=area.x+area.width/2;
  const leftEdge=area.x+INSET,rightEdge=area.x+area.width-WIDTH-INSET;
  const clearance=Math.max(230,area.width*.19);
  const x=saved.x+WIDTH/2<center
   ? Math.max(leftEdge,Math.min(saved.x,center-clearance-WIDTH))
   : Math.min(rightEdge,Math.max(saved.x,center+clearance));
  return {x:Math.round(x),y:Math.max(area.y+INSET,Math.min(saved.y,area.y+area.height-HEIGHT-INSET))};
 }
}

// Small, fixed-size sprites. Only repaint a train when the consist changes.
export function paint(canvas:HTMLCanvasElement, kind:'tree'|'lights'|0|1|2) {
 const g=canvas.getContext('2d')!
 const W=canvas.width, pi=Math.PI
 g.clearRect(0,0,W,canvas.height)
 let seed=1234;function r(){return(seed=seed*16807%2147483647)/2147483647}
function dot(x:number,y:number,a:number,f:string){g.beginPath();g.arc(x,y,a,0,2*pi);g.fillStyle=f;g.fill()}
function box(x:number,y:number,w:number,h:number,f:string|CanvasGradient,k=0){g.fillStyle=f;g.beginPath();g.roundRect(x,y,w,h,k);g.fill()}
function line(x:number,y:number,a:number,b:number,f:string,w:number){g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.strokeStyle=f;g.lineWidth=w;g.stroke()}
function light(x:number,y:number,f:string,a:number){g.shadowColor=f;g.shadowBlur=13;dot(x,y,a*1.35,f);dot(x,y,a,'#fff6d5');g.shadowBlur=0}
function label(t:string,x:number,y:number,size:number,color:string,font='Segoe UI'){g.fillStyle=color;g.textAlign='center';g.font='600 '+size+'px '+font;g.fillText(t,x,y)}

 if(kind==='lights'){
 const colors=['#ffc25c','#ff7160','#ffce71','#59d39d','#ffd185']
for(let j=0;j<5;j++){
 const pos=(u:number)=>2+31*4*u*(1-u),x=(u:number)=>W*(j+u)/5
 for(let i=0;i<100;i++)line(x(i/100),pos(i/100),x((i+1)/100),pos((i+1)/100),'#101a1b',2.4)
 for(let i=0;i<9;i++){let u=(i+.5)/9,y=pos(u);box(x(u)-2.5,y,5,8,'#19282a',1);g.save();g.translate(x(u),y+11);g.scale(1,1.55);light(0,0,colors[(i+j*9)%5],3);g.restore()}
}

 return
 }
 if(kind==='tree'){
 g.save();g.translate(150,315);g.lineCap='round'
const drift=g.createLinearGradient(0,-6,0,20);drift.addColorStop(0,'#c7dce9');drift.addColorStop(.4,'#7591aa');drift.addColorStop(1,'#21364900');g.fillStyle=drift;g.beginPath();g.moveTo(-145,16);g.quadraticCurveTo(-75,-13,-10,-4);g.quadraticCurveTo(93,-13,145,14);g.lineTo(145,20);g.lineTo(-145,20);g.fill();box(-10,-50,20,50,'#482e22')
for(let i=0;i<33;i++){
 let h=248-i*6.6,b=9+i*2.85
 for(let k=0;k<16;k++){
 let x=(r()*2-1)*b,y=-h+Math.abs(x)*.28+9*r()
 const f=['#12352d','#1b5142','#21634e','#0f4033','#2e7055'][Math.floor(r()*5)]
 line(0,-h-18,x,y,f,5)
 for(let n=0;n<16;n++){let t=r(),u=t*x,v=-h-18+t*(y+h+18);line(u,v,u+Math.sign(x)*r()*9,v+r()*10,f,1.6)}
 if(r()<.18)line(x,y-4,x*.84,y-7,'#c9e6e5aa',3)
 }}
for(let i=0;i<7;i++){let w=18+i*12;for(let j=0;j<=4+i*2;j++){let t=j/(4+i*2);light(w*(2*t-1),-230+i*34+14*Math.sin(t*pi), '#ffb444',1.8)}}
for(let i=0;i<24;i++){let t=r();let x=(r()*2-1)*(15+73*t),y=-216+t*183;dot(x,y,5,i%3?'#ae2b2e':'#df9827');dot(x-1,y-2,1.4,'#ffdea4')}
g.beginPath();for(let i=0;i<10;i++){let a=i*pi/5-pi/2,b=i%2?7:17;g.lineTo(b*Math.cos(a),-276+b*Math.sin(a))}g.fillStyle='#ffe397';g.shadowBlur=20;g.shadowColor='orange';g.fill();g.shadowBlur=0
for(let [x,y,w,f] of [[-80,-32,45,'#9b2932'],[-44,-21,34,'#c79039'],[24,-40,48,'#a93431'],[64,-24,32,'#267452']] as const){box(x,y,w,-y,f,2);box(x-2,y,w+4,6,f,2);box(x+w*.4,y,6,-y,'#ffe2a1');for(let s of [-1,1]){g.beginPath();g.ellipse(x+w*.45+s*5,y-3,6,3,s*.6,0,2*pi);g.strokeStyle='#ffda8a';g.lineWidth=2;g.stroke()}}
g.restore()

 return
 }
 g.save()
 g.translate(12,60)
 const metal=g.createLinearGradient(0,-37,0,0)
 ;['#8fa6b6','#f8fbff','#dce6ee','#a7bcca','#445465'].forEach((v,i)=>metal.addColorStop(i/4,v))
 function path(d:string,f:string|CanvasGradient){g.fillStyle=f;g.fill(new Path2D(d))}
 if(!kind)for(let i=0;i<4;i++){
 g.save();g.translate(i*180,0)
 if(i===0){g.translate(180,0);g.scale(-1,1)}
 let end=i===0||i===3
 for(let b of [22,end?129:154]){
 box(b-14,-9,28,8,'#172330',2)
 for(let a of [b-8,b+8]){dot(a,-1,5,'#101620');dot(a,-1,3,'#637485');dot(a,-1,1.7,'#182639')}}
 box(40,-5,75,5,'#233348',2)
 box(2,-32,7,24,'#243545',1)
 box(24,-39,65,4,'#748493',2)
 if(end)path('M4 -4V-33Q4 -37 10 -37H111Q129 -37 142 -29L173 -13Q182 -8 173 -5L146 -3Z',metal)
 else box(3,-37,174,33,metal,4)
 box(4,-32,end?113:172,13,'#153e67',2)
 box(4,-18,end?113:172,2,'#2985c4')
 box(4,-10,end?124:172,5,'#13507f',1)
 for(let j=0;j<(end?7:10);j++){
 let a=25+13*j
 box(a,-30,10,9,'#081e35',2)
 box(a+1,-29,8,7,(j+i)%4?'#ffe1a3':'#91b3c1',1)
 box(a+1,-24,8,2,'#36415277')}
 box(10,-33,10,28,'#58778c',2);box(11,-32,8,26,'#d7e4ea',1);box(12,-30,6,10,'#183955',1)
 if(end){
 path('M112 -32H136Q155 -23 165 -17Q149 -18 139 -20L112 -19Z','#0a355d')
 path('M132 -32Q144 -29 163 -18L149 -20Z','#071721')
 path('M115 -18Q130 -19 142 -17L169 -12Q140 -16 115 -16Z','#2985c4')
 path('M115 -10L175 -6L144 -3H115Z','#13507f')
 box(121,-29,9,7,'#79a2b7',1)
 light(168,-12,i?'#ffe4a3':'#ff3434',1.8)
 if(i){let beam=g.createLinearGradient(168,0,260,0);beam.addColorStop(0,'#ffecac70');beam.addColorStop(1,'#ffecac00');path('M169 -13L260 -22V1L169 -11Z',beam)}
 }
 g.restore()
 }
 else {
 const freight=kind===2
 function bogie(x:number,n=2){
  box(x-11,-9,22+(n-2)*9,8,'#111923',2)
  for(let i=0;i<n;i++){let a=x-6+i*(n===2?12:10);dot(a,-1,5,'#10151d');dot(a,-1,3.6,'#526373');dot(a,-1,1.8,'#1c2933')}
 }
 for(let i=0;i<(freight?5:3);i++){
 g.save();g.translate(i*(freight?124:180),0)
 const w=freight?124:180
 box(0,-10,w+4,4,'#58616c');box(4,-11,w-8,6,'#222e39')
 bogie(20);bogie(w-20)
 if(freight){
 const tone=['#8c4231','#385b70','#91513d','#516364','#934334'][i]
 box(4,-33,116,24,tone,2)
 for(let j=0;j<12;j++){box(6+j*10,-32,2,21,'#120b1166');box(8+j*10,-32,1,21,'#ffffff40')}
 box(4,-34,116,2,'#acb8bb');box(4,-13,116,2,'#262733')
 box(12,-21,10,5,'#c7c0a9');box(82,-17,13,2,'#eee1c4')
 for(let j=0;j<4;j++)box(107,-29+j*5,9,1,'#e0cba9')
 }else{
 box(3,-36,174,31,metal,4);box(3,-31,174,14,'#214978')
 box(3,-15,174,2,'#3972a4');box(4,-10,172,3,'#334965')
 for(let k=0;k<10;k++){let a=23+k*14;box(a,-30,11,11,'#172335',2);box(a+1,-29,9,9,(i+k)%5?'#ffe0a2':'#9db4be',1);box(a+1,-23,9,3,'#34465b66')}
 for(let a of [8,162]){box(a,-32,10,25,'#365a82',1);box(a+2,-29,6,9,'#ffc779',1)}
 box(63,-6,57,5,'#344452')
 }
 if(!i)light(4,-15,'#ff4328',1.8)
 g.restore()
 }
 g.save();g.translate(freight?620:540,0)
 bogie(24,freight?3:2);bogie(128,freight?3:2)
 box(45,-8,64,7,'#1d2934')
 const dark=freight?'#174a70':'#145345',pale=freight?'#3b87a0':'#b0cf87'
 box(3,-40,152,34,dark,5);box(3,-33,152,14,pale);box(3,-17,152,2,freight?'#85ca46':'#e5e6ae')
 box(3,-9,154,4,'#a73729');box(10,-42,136,4,'#8b9aaa',2)
 for(let a of [7,134]){
 box(a,-35,14,13,'#152c38',2);box(a+1,-34,11,10,'#628692',1)
 box(a+1,-34,10,2,'#bacfce')}
 for(let a of [24,119]){box(a,-36,12,26,dark,1);box(a+2,-33,8,10,'#203541');box(a+2,-17,4,1,'#f3d9a8')}
 for(let a of [40,96])for(let j=0;j<6;j++)box(a,-34+j*2,18,1,'#12303c')
 box(59,-32,36,13,dark,1);label(freight?'ET22':'EU07',77,-22,10,'#f8f6df')
 for(let a of [24,106]){line(a,-42,a+24,-48,'#d26043',2);line(a+24,-48,a+6,-54,'#dd7652',2);line(a-3,-54,a+18,-54,'#bac9cc',1.5)}
 light(154,-17,'#ffeabd',2.3);light(151,-35,'#ffd392',1.5)
 let beam=g.createLinearGradient(155,0,234,0);beam.addColorStop(0,'#ffedb869');beam.addColorStop(1,'#ffedb800');path('M155 -18L235 -26V1L155 -15Z',beam)
 g.restore()
 }
 g.restore();
}

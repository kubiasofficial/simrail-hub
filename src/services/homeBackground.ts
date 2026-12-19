const LAST='simrail:home-background:last-v1';
export const HOME_PHOTOS=['woodland','evening','platform','station'] as const;
export type HomePhoto=(typeof HOME_PHOTOS)[number];
export function pickHomePhoto(last:string|null,random=Math.random()):HomePhoto {
 const previous=HOME_PHOTOS.findIndex(photo=>photo===last);
 const choices=(previous>=0?HOME_PHOTOS.filter(photo=>photo!==last):HOME_PHOTOS);
 return choices[Math.min(choices.length-1,Math.max(0,Math.floor(random*choices.length)))]??HOME_PHOTOS[0];
}
let sessionPhoto:HomePhoto|undefined;
/** One background per launcher renderer, even across Home navigation or React remounts. */
export function homePhoto(storage:Pick<Storage,'getItem'|'setItem'>|null):HomePhoto {
 if(sessionPhoto)return sessionPhoto;
 let previous:string|null=null;
 try{previous=storage?.getItem(LAST)??null;}catch{}
 sessionPhoto=pickHomePhoto(previous);
 try{storage?.setItem(LAST,sessionPhoto);}catch{}
 return sessionPhoto;
}

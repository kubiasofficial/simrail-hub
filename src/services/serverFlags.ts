import type {ServerInfo} from '../types/servers';
export function serverFlag(server:Pick<ServerInfo,'code'|'name'>, numberedCodeOnly=false):string|null{
 const match=server.code.toLowerCase().match(/^(cz|de|pl|fr|en|es|it|nl|sk|hu|pt)(\d)?/);
 const prefix=match&&(!numberedCodeOnly||match[2])?match[1]:null;
 if(prefix)return './assets/flags/'+(prefix==='en'?'gb':prefix)+'.png';
 if(numberedCodeOnly)return null;
 if(/polski/i.test(server.name))return './assets/flags/pl.png';
 if(/česky|czech/i.test(server.name))return './assets/flags/cz.png';
 return null;
}

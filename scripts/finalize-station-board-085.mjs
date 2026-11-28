import {access,copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';import {createReadStream} from 'node:fs';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=process.cwd(),parent=resolve(root,'..'),dir=resolve('.deployment/station-board-085'),out=join(parent,'TEST-tabule-0.8.5');
if(!root.toLowerCase().endsWith('simrail-hub-source')||!parent.toLowerCase().endsWith('simrail-hub'))throw Error('Wrong workspace');
const get=async name=>JSON.parse(await readFile(join(dir,name),'utf8'));const ui=await get('ui-verification.json'),pkg=await get('package-verification.json'),portable=await get('portable-verification.json'),regression=JSON.parse(await readFile('.deployment/map-journey-085/ui-verification.json','utf8'));
if(!ui.completed||ui.errors.length||!pkg.completed||pkg.errors.length||!portable.completed||portable.errors.length||!regression.completed||regression.errors.length||pkg.info.buildId!==portable.info.buildId)throw Error('Verification incomplete');
const sha=async f=>{const h=createHash('sha256');for await(const b of createReadStream(f))h.update(b);return h.digest('hex');};const exe=join(dir,'package/SimRail-Hub-TEST.exe');if(await sha(exe)!==portable.sha256)throw Error('Unverified executable');
await mkdir(out,{recursive:true});const backup=join(parent,'.zalohy','test-station-board-085-'+Date.now());await mkdir(backup,{recursive:true});for(const name of ['SimRail Hub TEST.exe','TEST-co-je-nove.txt']){try{await access(join(parent,name));}catch{continue;}await copyFile(join(parent,name),join(backup,name));}
let target=join(parent,'SimRail Hub TEST.exe');try{await copyFile(exe,target);}catch(e){if(!['EBUSY','EACCES','EPERM'].includes(e.code))throw e;target=join(parent,'SimRail Hub TEST 0.8.5 tabule.exe');await copyFile(exe,target);}if(await sha(target)!==portable.sha256)throw Error('Delivery hash mismatch');
const files=['tabule-stanice.png','tabule-cele-okno.png','tabule-uzke-okno.png','tabule-vypadek-api.png','ui-verification.json','package-verification.json','portable-verification.json'];if(pkg.liveScreenshot)files.push('tabule-zive-skierniewice.png');for(const f of files)await copyFile(join(dir,f),join(out,f));await copyFile('.deployment/map-journey-085/ui-verification.json',join(out,'predchozi-funkce-overeni.json'));
const md=`# Nádražní tabule — TEST SimRail Hub 0.8.5 BETA

Nová nádražní tabule je pouze v TEST launcheru. Veřejná verze, GitHub, Discord ani číslo verze se neměnily.

Spusť: ${target}

## Použití

Klikni na stanici ve velké nebo palubní mapě. Otevře se modrá informační tabule s příjezdy a odjezdy, fotografií stanice a časem serveru. Tlačítko Celé okno zvětší tabuli; Escape nebo křížek ji zavře. V úzkém okně lze přepínat Příjezdy/Odje zdy (také šipkami na klávesnici).

Kliknutí na řádek nabídne zobrazení vlaku na mapě nebo otevření palubního počítače. Tyto akce jsou dostupné pro vlaky přítomné v živých datech. V samostatném palubním okně je navigace na velkou mapu vypnutá. Pokud by filtr vybraný vlak skrýval, otevření na mapě filtr zruší.

## Data a chování

- Příjezdy a odjezdy se řadí nezávisle podle vlastního plánovaného času, maximálně osm spojů v každém směru.
- Zobrazují se komerční zastávky PH; technické průjezdy se nevydávají za zastavení pro cestující.
- Číslo spoje respektuje číslo uvedené v daném bodě jízdního řádu. Ošetřené jsou také výchozí a konečné stanice.
- Nástupiště a kolej jsou oddělené skutečné položky API. Římská nástupiště zůstávají zachována, číselné koleje se správně načítají.
- Chybějící nástupiště nebo skutečné zpoždění je označeno —. Veřejné API nedává této tabuli globální pozorovaná zpoždění, proto je neodvozujeme z plánu a aktuálního času.
- Údaje se obnovují po 15 sekundách, jízdní řády využívají původní sdílenou mezipaměť. Zavření nebo minimalizace přeruší práci tabule, ostatní funkce launcheru zůstávají zachované.
- Při výpadku spojení se zachovají poslední řádky, zřetelně se označí stará data a hodiny se přestanou posouvat. Neznámý čas serveru se nenahrazuje časem počítače.
- Hlavní popisky využívají jazyky launcheru; některé doplňkové texty mají mimo češtinu anglickou zálohu. Názvy stanic a čísla vlaků se nepřekládají.

## Ověření

- TypeScript a sestavení: bez chyb.
- Automatické testy: **298 prošlo v 45 souborech**.
- Ověřeny oba sloupce, normální/celé/úzké okno, klávesnice, zavření, překlad, zachování názvů stanic, výpadek API a chybějící hodiny.
- Ověřeno otevření ze velké i palubní mapy a návaznost na vybraný vlak.
- Znovu prošly předchozí kontroly map, jízda/stanice, rádio, samostatné okno, mobilní párování, minimalizace a uložení nastavení po restartu.
- Zabalený TEST: ${pkg.matchedFiles} aplikačních souborů souhlasí se sestavením; ${pkg.recordings} WAV zůstává bitově shodných. Hlášení z vlastní nahrávky se sestaví.
- Živá tabule Skierniewice: ${pkg.stationBoard.arrivals} příjezdů / ${pkg.stationBoard.departures} odjezdů. Nástupiště a koleje ověřeny přímo v odpovědi API.
- Skutečný přenosný EXE byl spuštěn v odděleném TEST profilu, verze 0.8.5, veřejné automatické aktualizace jsou vypnuté.

## Náhledy

${pkg.liveScreenshot?'[Skutečná živá tabule Skierniewice](tabule-zive-skierniewice.png)\n\n':''}[Tabule — kontrolovaná ukázková data](tabule-stanice.png)

[Celé okno](tabule-cele-okno.png) · [Úzké zobrazení](tabule-uzke-okno.png) · [Výpadek API](tabule-vypadek-api.png)

Ukázkové screenshoty jsou výslovně označené; žádné ilustrační zpoždění není vydáváno za skutečnou hodnotu.

## Soubor

Build: ${portable.info.buildId}

SHA-256: ${portable.sha256}

Záloha původního TEST launcheru a poznámek: ${backup}
`;
await writeFile(join(out,'PREHLED.md'),md.replace('Odje zdy','Odjezdy'));const record={at:new Date().toISOString(),target,out,backup,version:'0.8.5',channel:'test',sha256:portable.sha256,published:false};await writeFile(join(dir,'delivery.json'),JSON.stringify(record,null,2));await writeFile(join(out,'delivery.json'),JSON.stringify(record,null,2));let notes='';try{notes=await readFile(join(parent,'TEST-co-je-nove.txt'),'utf8');}catch{}await writeFile(join(parent,'TEST-co-je-nove.txt'),notes+'\n\nNÁDRAŽNÍ TABULE — TEST 0.8.5\nKlikni na stanici ve velké nebo palubní mapě.\nSpusť: '+target+'\nNáhledy a přehled: '+join(out,'PREHLED.md')+'\nNic nebylo publikováno.\n');console.log(JSON.stringify(record,null,2));

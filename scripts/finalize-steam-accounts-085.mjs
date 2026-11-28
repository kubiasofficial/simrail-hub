import {access,copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';import {createReadStream} from 'node:fs';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=process.cwd(),parent=resolve(root,'..'),dir=resolve('.deployment/steam-accounts-085'),out=join(parent,'TEST-Steam-0.8.5');if(!root.toLowerCase().endsWith('simrail-hub-source')||!parent.toLowerCase().endsWith('simrail-hub'))throw Error('Wrong project');
const read=async path=>JSON.parse(await readFile(path,'utf8'));const ui=await read(join(dir,'ui-verification.json')),pkg=await read(join(dir,'package-verification.json')),portable=await read(join(dir,'portable-verification.json')),maps=await read('.deployment/map-journey-085/ui-verification.json'),board=await read('.deployment/station-board-085/ui-verification.json'),reused=await read(join(dir,'reused-profile-check.json'));
for(const report of [ui,pkg,portable,maps,board])if(!report.completed||report.errors.length)throw Error('Verification incomplete');if(!reused.ok||pkg.info.buildId!==portable.info.buildId||pkg.info.version!=='0.8.5'||pkg.info.channel!=='test'||!pkg.accountFeaturePresent||pkg.accountConnected||pkg.accountEnabled)throw Error('Wrong package or activation state');
const sha=async path=>{const h=createHash('sha256');for await(const b of createReadStream(path))h.update(b);return h.digest('hex');};const exe=join(dir,'package/SimRail-Hub-TEST.exe');if(await sha(exe)!==portable.sha256)throw Error('Unverified executable');
await mkdir(out,{recursive:true});const backup=join(parent,'.zalohy','test-steam-085-'+Date.now());await mkdir(backup,{recursive:true});for(const name of ['SimRail Hub TEST.exe','TEST-co-je-nove.txt']){try{await access(join(parent,name));}catch{continue;}await copyFile(join(parent,name),join(backup,name));}
let target=join(parent,'SimRail Hub TEST.exe');const expected='b474bb64332740fdacb4968927f8bc0edbcb2f384165b8da77ebbcd6460bb030';try{const previous=await sha(target);if(previous!==expected)target=join(parent,'SimRail Hub TEST Steam.exe');}catch{/* no prior canonical build */}try{await copyFile(exe,target);}catch(e){if(!['EBUSY','EACCES','EPERM'].includes(e.code))throw e;target=join(parent,'SimRail Hub TEST Steam.exe');await copyFile(exe,target);}if(await sha(target)!==portable.sha256)throw Error('Copy verification failed');
for(const file of ['steam-pred-aktivaci.png','steam-profil.png','steam-zebricek.png','ui-verification.json','package-verification.json','portable-verification.json','reused-profile-check.json'])await copyFile(join(dir,file),join(out,file));await copyFile('.deployment/map-journey-085/ui-verification.json',join(out,'mapy-a-palubni-pc-overeni.json'));await copyFile('.deployment/station-board-085/ui-verification.json',join(out,'nadratni-tabule-overeni.json'));
const md=`# Steam profil a statistiky — TEST 0.8.5 BETA

## Co spustit

${target}

Profil najdeš v **Historie a oblíbené → Profil strojvedoucího**. Současné mapy, tabule a palubní počítač zůstávají součástí tohoto TEST sestavení.

## Stav: připraveno místně, služba čeká na schválení

**Skutečné přihlášení Steamem ještě není aktivní.** Nový Cloudflare Worker ani nová databáze nebyly nasazeny. Tlačítko v běžícím TEST launcheru proto ukazuje čekání na aktivaci. Respektuji pokyn nic nepublikovat bez dalšího schválení.

K aktivaci připraveného řešení je potřeba jednorázově schválit samostatnou TEST službu Cloudflare + D1. Nasazení zařídí asistent; uživatelé nebudou kopírovat tokeny. Není potřeba zapínat Firebase web ani placený tarif. Veřejná verze ani společný Discord se tímto místním sestavením neměnily.

## Co je implementované

- Oficiální Steam OpenID v externím prohlížeči, automatické načtení potvrzení, šifrované uložení relace Windows safeStorage, odhlášení a obnova po restartu.
- Profil: ověřený SteamID, dostupný veřejný nick/avatar, serverem potvrzený čas a orientační vzdálenost, posledních 50 záznamů napříč PC po aktivaci služby.
- Dobrovolný žebříček podle potvrzeného času za posledních 7/30 UTC kalendářních dní nebo celkem. Výchozí profil je neveřejný; zveřejnění je výslovné a lze ho ihned vypnout.
- Převzetí vlaku v TEST spouští kandidátní záznam. Backend sám ověřuje SteamID řidiče v oficiálním SimRail API. Čas ani kilometry se nepřebírají z údajů zadaných klientem.
- Změna řidiče/spoje, výpadky a dlouhé mezery se nezapočítávají. Jedna aktivní evidence na účet; ukončení rozpracovaného záznamu je dostupné i z druhého počítače.
- Žádná hesla Steamu, přístupové klíče ani tokeny se nezobrazují v rendereru. Relace je vázaná na zařízení a konkrétní službu.
- Bezplatné aplikační limity místo automatického placeného navýšení. Detaily a nasazení: account-relay/README.md ve zdrojovém projektu.

## Ověření

- TypeScript: prošel.
- Kompletní regresní sada: **321 testů / 46 souborů, vše prošlo**.
- 23 testů nových účtů včetně podvrženého poskytovatele, podpisu, návratové URL, opakování callbacku, expirace, tajného pollingu, vazby na zařízení/službu, soukromí, změny řidiče, výpadků, skoků polohy a souběžných duplicitních heartbeatů.
- Nativní Electron → IPC → místní HTTP Worker → SQLite: ${Object.keys(ui.checks).length} kontrol, přihlášení, profil, statistiky, souhlas se žebříčkem, skrytí, odhlášení, safeStorage. **Steam a vlastnictví vlaku v této automatické zkoušce jsou řízené simulace**, ne přihlášení skutečného člověka. Náhledy steam-profil.png a steam-zebricek.png používají testovací data.
- Běžný balíček: přihlašování správně vypnuté do aktivace; izolovaná TEST identita a aktualizace; ${pkg.matchedFiles} zabalených souborů přesně odpovídá finálnímu buildu; všech ${pkg.recordings} WAV beze změny.
- Zabalené EXE: živé API ${pkg.liveApi.trains} vlaků, jízdní řád a tabule Skierniewice ${pkg.stationBoard.arrivals}+${pkg.stationBoard.departures}, přehrání nahrávky a odezva při minimalizaci.
- Obě mapy, jízdní/staniční režim, odjezd, zpoždění, výpadek API, snížené animace, rádio, QR, samostatné okno a persistence nastavení prošly. Tabule prošla na obou mapách včetně úzkého okna, klávesnice a výpadku API.
- Jeden první regresní běh v opakovaně používaném QA profilu čekal na mapovou značku a skončil časovým limitem. Celý běh v čistém profilu následně prošel; samostatná kontrola stejného původního profilu zobrazila ${reused.stations} stanice a ${reused.trains} vlaků. Do mapové implementace se v této úpravě nezasahovalo.
- Cloudflare sestavení: wrangler 4.168.0 deploy --dry-run prošel (20.74 KiB / gzip 6.71 KiB), nic nebylo nasazeno.
- Žádná testovací zpráva nebyla odeslána na Discord.

## Omezení a další krok

Po schválené aktivaci ještě ověříme skutečné přihlášení v prohlížeči (včetně Steam Guard, pokud ho Steam vyžádá), skutečně řízený vlak, restart a druhý počítač. Lokální simulace tyto živé kontroly nenahrazuje. Zatím nebyly naměřeny skutečné účtovací limity/CPU ve vzdáleném Cloudflare runtime.

Vzdálenost je součet přímých vzdáleností mezi ověřenými vzorky, nikoli přesná kilometráž kolejí. Vzorkování po minutě neprokazuje nepřerušené řízení mezi vzorky. Historii před přihlášením ze Steamu nedostaneme. Dokončení celé trasy, dochvilnost, odznaky a import starších jízd nejsou předstírané hotové statistiky; vyžadují další spolehlivé podklady. Původní Discordová evidence zůstává samostatná a účet Steamu v ní automaticky neoznačujeme za ověřený. Nové popisky profilu jsou zatím česky.

Sestavení zůstává nepodepsané stejně jako předchozí TEST. Vite hlásí velký hlavní balík, což je stávající technické omezení.

Build: ${pkg.info.buildId}
SHA-256: ${portable.sha256}
Velikost: ${portable.bytes} B
Záloha předchozího TEST: ${backup}
`;
await writeFile(join(out,'PREHLED.md'),md);const notes=join(parent,'TEST-co-je-nove.txt');let old='';try{old=await readFile(notes,'utf8');}catch{}await writeFile(notes,old+'\n\nSTEAM PROFIL — TEST 0.8.5\nProfil a ověřované statistiky jsou připravené v Historii a oblíbených. Skutečné přihlášení čeká na schválenou aktivaci oddělené TEST služby. Žádný veřejný update nebyl vydán.\nPodrobnosti: '+out+'\n');const delivery={at:new Date().toISOString(),target,backup,report:join(out,'PREHLED.md'),sha256:portable.sha256,buildId:pkg.info.buildId,published:false,steamServiceDeployed:false};await writeFile(join(dir,'delivery.json'),JSON.stringify(delivery,null,2));console.log(JSON.stringify(delivery,null,2));

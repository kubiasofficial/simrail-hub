import {access,copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';import {createReadStream} from 'node:fs';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=process.cwd(),parent=resolve(root,'..'),dir=resolve('.deployment/steam-profile-085'),out=join(parent,'TEST-profil-0.8.5');if(!root.toLowerCase().endsWith('simrail-hub-source')||!parent.toLowerCase().endsWith('simrail-hub'))throw Error('Wrong workspace');
const read=async file=>JSON.parse(await readFile(file,'utf8'));const ui=await read(join(dir,'ui-verification.json')),pkg=await read(join(dir,'package-verification.json')),portable=await read(join(dir,'portable-verification.json')),regression=await read('.deployment/map-journey-085/ui-verification.json'),auth=await read('.deployment/steam-accounts-085/ui-verification.json'),live=await read(join(dir,'live-entry-verification.json'));
for(const r of [ui,pkg,portable,regression,auth])if(!r.completed||r.errors.length)throw Error('Verification incomplete');if(!live.completed||!pkg.accountEnabled||pkg.info.channel!=='test'||pkg.info.version!=='0.8.5'||pkg.info.buildId!==portable.info.buildId)throw Error('Wrong package');const sha=async file=>{const h=createHash('sha256');for await(const b of createReadStream(file))h.update(b);return h.digest('hex');};const exe=join(dir,'package-final/SimRail-Hub-TEST.exe');if(await sha(exe)!==portable.sha256)throw Error('Unverified archive');
await mkdir(out,{recursive:true});const backup=join(parent,'.zalohy','test-profile-085-'+Date.now());await mkdir(backup,{recursive:true});for(const f of ['SimRail Hub TEST.exe','TEST-co-je-nove.txt']){try{await access(join(parent,f));}catch{continue;}await copyFile(join(parent,f),join(backup,f));}
let target=join(parent,'SimRail Hub TEST.exe');try{if(await sha(target)!=='f9b87dc6f895860aa622bbd8253c6f2b9eff3c424f1bfc7600bed78bcd00fb36')target=join(parent,'SimRail Hub TEST profil.exe');}catch{}try{await copyFile(exe,target);}catch(e){if(!['EBUSY','EACCES','EPERM'].includes(e.code))throw e;target=join(parent,'SimRail Hub TEST profil.exe');await copyFile(exe,target);}if(await sha(target)!==portable.sha256)throw Error('Delivery hash mismatch');
for(const f of ['profil-prihlaseni.png','profil-menu.png','rizeni-overeno.png','rizeni-vypadek.png','souhrn-evidence.png','ui-verification.json','package-verification.json','portable-verification.json','live-entry-verification.json'])await copyFile(join(dir,f),join(out,f));await copyFile('.deployment/map-journey-085/ui-verification.json',join(out,'mapy-a-palubni-overeni.json'));await copyFile('.deployment/steam-accounts-085/ui-verification.json',join(out,'prihlaseni-end-to-end-overeni.json'));
const report=`# Steam profil a evidence řízení — TEST 0.8.5 BETA

Spusť: ${target}
Pokud běží předchozí TEST launcher, nejprve ho zavři a potom spusť toto sestavení. Uložené přihlášení zůstává ve stejném šifrovaném TEST profilu; nemaže se a není potřeba znovu zadávat token. Veřejné vydání ani číslo verze se neměnily. Původní TEST EXE je zálohované v ${backup}.

## Provedené úpravy

1. Vpravo v hlavičce je avatar nebo zástupná ikona, Steam nick a stav. Kliknutím otevřeš přehled účtu, statistiky nebo se odhlásíš. Není nutné přecházet na historii jen kvůli kontrole přihlášení.
2. Stav účtu se sdílí mezi hlavičkou, profilem a palubním počítačem. Jedno společné lokální načítání nahrazuje samostatné smyčky jednotlivých komponent. Tokeny zůstávají v hlavním procesu.
3. Palubní počítač rozlišuje: pouze sledování / čekání na API / čerstvě serverem ověřené řízení / výpadek / změnu řidiče nebo spoje. Zelený stav vyžaduje potvrzení stejného záznamu a nejvýše 90 sekund staré údaje. Při změně konkrétního spoje se nepřenese na stejné číslo jiného vlaku. Sledování samo o sobě se nepočítá.
4. Po dokončení přihlášení v prohlížeči vyskočí krátké potvrzení se jménem. Chyba ověření ukončí čekání a umožní nové přihlášení. Odhlášení se projeví ve všech těchto částech. Stará odpověď načítání nepřepíše novější stav účtu.
5. V Historii a oblíbených otevřeš u ověřované evidence „Souhrn záznamu“: vlak, server, trasa, začátek a konec evidence, potvrzená doba a orientační vzdálenost. Přerušené záznamy a změna řidiče jsou označené zvlášť. Není to automatický důkaz dokončení celé trasy.
6. Ze samostatného palubního okna funguje tlačítko Steam profil v dialogu, bez nefunkčního přesměrování na skrytou záložku.

## Bezplatné limity

Profil se běžně obnovuje nejvýše po minutě; změna evidence ho může zneplatnit dříve. Opakované ruční obnovení má minimální odstup 15 sekund. Žebříčky mají minutovou cache, která se ruší při změně veřejné viditelnosti a ukončení evidence.

TEST backend vrací u aplikačních kvót čas dalšího pokusu a Retry-After. Hlavní proces další síťové pokusy do tohoto okamžiku pozastaví; v profilu je vidět, kdy to půjde znovu. Zachované jsou dřívější denní a účtové/IP limity. Žádný placený tarif, automatické navyšování ani nová placená služba se nezapínaly. Účet zůstává podle potvrzení uživatele na Workers Free.

## Ověření

- TypeScript: prošel. Celá sada: **331 testů / 47 souborů**, vše prošlo.
- Nové testy ověřují čerstvost a vazbu ověření, změnu řidiče, výpadek, cache žebříčku, okamžité zneplatnění viditelnosti a skutečné zastavení síťových pokusů při kvótě.
- Nativní UI: ${Object.keys(ui.checks).length} kontrol, bez chyb rendereru. Sdílené přihlášení a odhlášení, potvrzení návratu ze Steamu, dialog a klávesnice, zelený/pozastavený stav, samostatné okno, souhrn přerušené evidence a čas obnovy Free kvóty.
- Celý tok Electron → IPC → místní server → SQLite znovu prošel, včetně šifrování, profilu, statistik, viditelnosti žebříčku a odhlášení. Poskytovatel Steamu a řidič v těchto automatických testech jsou řízené simulace.
- Kontrola map a palubního počítače: jízda, stanice, odjezd, zpoždění, výpadek, respektování omezených animací, rádio, QR, samostatné okno, polling po minimalizaci a nastavení po restartu — prošlo.
- Finální balíček: ${pkg.matchedFiles} souborů odpovídá aktuálnímu buildu, všech ${pkg.recordings} WAV je beze změny. Živé API: ${pkg.liveApi.trains} vlaků, jízdní řád, tabule Skierniewice ${pkg.stationBoard.arrivals}+${pkg.stationBoard.departures}. Přenosné EXE potvrzuje TEST identitu i odezvu při minimalizaci.
- Aktualizovaný vzdálený TEST endpoint prošel kontrolou dostupnosti, oficiální Steam URL, tajného pollingu a odmítnutí neověřených požadavků. Nebyla odeslána žádná zpráva na Discord.
- Snímky v této složce jsou z reálného rozhraní s výslovně označenými řízenými testovacími údaji, nikoli údaje hráče.

## Omezení

Po tomto sestavení zatím neproběhla dlouhá fyzická jízda hráče ani kontrola na druhém počítači. Automatická simulace ji nenahrazuje. Přihlášení Steamu už uživatel potvrdil jako fungující v předchozí TEST verzi. Automatické testy nepoužily jeho uloženou relaci. Zelený stav potvrzuje pozorovaného řidiče, nikoli souvislé řízení mezi vzorky. Vzdálenost je orientační; název celé trasy neprokazuje místo fyzického převzetí.

Pokud evidence začala ještě před přihlášením přes Steam a nevznikl serverový záznam, je potřeba ji ukončit a znovu potvrdit převzetí. Nové popisky jsou zatím česky. Hlavní balík Vite zůstává velký a EXE je nepodepsané jako předchozí TEST.

Build: ${pkg.info.buildId}
SHA-256: ${portable.sha256}
Velikost: ${portable.bytes} B
TEST Worker: 52fce187-64e7-4bfb-9224-076ed8cf7426
`;await writeFile(join(out,'PREHLED.md'),report);let notes='';const noteFile=join(parent,'TEST-co-je-nove.txt');try{notes=await readFile(noteFile,'utf8');}catch{}await writeFile(noteFile,notes+'\n\nSTEAM PROFIL A STAV ŘÍZENÍ — TEST 0.8.5\nNový profil v hlavičce, potvrzení přihlášení, viditelné serverové ověření řízení, souhrny evidence a ochrana Free kvót. Spusť: '+target+'\nPřehled: '+out+'\n');const delivery={at:new Date().toISOString(),target,backup,report:join(out,'PREHLED.md'),sha256:portable.sha256,bytes:portable.bytes,buildId:pkg.info.buildId,testWorkerVersion:'52fce187-64e7-4bfb-9224-076ed8cf7426',publicLauncherPublished:false,paidPlanChanged:false};await writeFile(join(dir,'delivery.json'),JSON.stringify(delivery,null,2));console.log(JSON.stringify(delivery,null,2));

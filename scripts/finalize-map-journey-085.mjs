import {mkdir,copyFile,readFile,writeFile,access} from 'node:fs/promises';import {createReadStream} from 'node:fs';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=process.cwd(),parent=resolve(root,'..'),work=join(root,'.deployment/map-journey-085'),delivery=join(parent,'TEST-overeni-0.8.5');
if(!root.toLowerCase().endsWith('simrail-hub-source')||!parent.toLowerCase().endsWith('simrail-hub'))throw Error('Unexpected workspace');
const read=async name=>JSON.parse(await readFile(join(work,name),'utf8')),ui=await read('ui-verification.json'),pkg=await read('package-verification.json'),portable=await read('portable-verification.json'),server=await read('server-verification.json'),markers=await read('marker-regressions.json'),before=await read('performance-before.json'),after=await read('performance-after.json'),perf=await read('electron-performance.json');
if(!server.completed||server.errors.length||!ui.completed||ui.errors.length||!pkg.completed||pkg.errors.length||!portable.completed||portable.errors.length||pkg.info.buildId!==portable.info.buildId)throw Error('Final verification incomplete');
const sha=async path=>{const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);return h.digest('hex');};
const source=join(work,'package-final/SimRail-Hub-TEST.exe');if(await sha(source)!==portable.sha256)throw Error('Unverified executable');
await mkdir(delivery,{recursive:true});const backup=join(parent,'.zalohy','test-map-085-'+Date.now());await mkdir(backup,{recursive:true});const backed=[];
for(const name of ['SimRail Hub TEST.exe','TEST-co-je-nove.txt']){const file=join(parent,name);try{await access(file);}catch{continue;}await copyFile(file,join(backup,name));backed.push({file:name,sha256:await sha(file)});}
let target=join(parent,'SimRail Hub TEST.exe');try{await copyFile(source,target);}catch(e){if(!['EBUSY','EACCES','EPERM'].includes(e.code))throw e;target=join(parent,'SimRail Hub TEST 0.8.5 mapy.exe');await copyFile(source,target);}
if(await sha(target)!==portable.sha256)throw Error('Delivered file hash mismatch');
for(const name of ['mapa-ziva.png','mapa-palubni.png','palubni-pocitac-jizda.png','palubni-pocitac-stanice.png','palubni-pocitac-vypadek-api.png','performance-before.json','performance-after.json','electron-performance.json','ui-verification.json','marker-regressions.json','server-verification.json','package-verification.json','portable-verification.json'])await copyFile(join(work,name),join(delivery,name));
const fmt=n=>n.toLocaleString('cs-CZ',{maximumFractionDigits:2}),b=perf.samples.before,a=perf.samples.after;
const report=`# TEST SimRail Hub 0.8.5 BETA — mapy a palubní počítač

Připraveno pouze pro TEST. Veřejná verze, GitHub vydání ani Discord nebyly aktualizovány. Číslo verze zůstává 0.8.5; TEST má vlastní profil a neinstaluje veřejné aktualizace.

Spuštění: ${target}

Původní TEST soubor a poznámky jsou zálohovány v: ${backup}

## Provedené změny

- Společné kompaktní SVG značky pro velkou i palubní mapu. Barevné číslo nad vlakem; barvy kategorií EC/EIC/EIP/IC/TLK/R/nákladní zůstávají zachované.
- Hráč, AI a neznámé řízení mají odlišné označení. Steam avatary zůstávají zachovány. Směrová šipka se ukazuje jen při důvěryhodně naměřeném pohybu.
- Výpravny mají vlastní SVG budovu. Obsazená, volná a neznámá výpravna se rozlišují podle skutečných dat. Náhradní souřadnice samy nepotvrzují volnou výpravnu.
- Názvy stanic se zobrazují podle přiblížení a jednoduché kolizní ochrany. Vybraný vlak má decentní modrý rámeček.
- Existující značky a jejich SVG se při aktualizaci zachovávají. Pohyb interpoluje pouze mezi potvrzenými souřadnicemi; žádná predikce budoucí polohy. Neplatný skok, změna jízdy, zastavení nebo stará data pohyb přeruší.
- Při více než 150 mapových objektech se náročná část interpolace omezuje přibližně na 30 snímků/s. Mimo viditelný pohled a při neaktivní mapě se animace zastaví; polling, hlášení a mobil pokračují.
- V nastavení mapy lze clustering úplně vypnout a zvolit malé/střední/velké značky. Velikost, vrstvy, filtry a clustering se ukládají do vlastního profilu i po úplném restartu.
- Skutečná místní geometrie kolejí má jemnou šedou kresbu. Kompaktní souřadnice jsou sdílené; každá aktivní mapa používá jednu kreslicí plochu. Nevznikají smyšlené spojnice stanic. Samostatná vrstva připravovaných tratí je zachována.
- Rychlost a vzdušná vzdálenost k další zastávce jsou pod fotografií vlaku, vedle schematického ukazatele dalšího návěstidla. Změna číslic rychlosti má jemnou animaci.
- Za jízdy zůstává předchozí/aktuální/následující zastávka s jemnými pohybovými šipkami. Potvrzený pobyt přepne panel na velký název aktuální stanice a její vlastní příjezd/odjezd; rámeček je zelený. Po odjezdu se přehled plynule obnoví bez změny výšky panelu.
- Zpoždění se zobrazuje jako naměřené minuty a sekundy: neznámé šedé, předstih zelený, načas světle modré, kladné do 15:00 žluté, nad 15:00 červené s pomalým jemným pulzem. Sekundy nejsou umělý odpočet. Odhady časů využívají stejné naměřené sekundy.
- Při výpadku API se jasně označí zastaralé údaje a zastaví pohyb. Opraveno také obnovení normálních barev po dlouhé neaktivitě.

## Screenshoty skutečné TEST aplikace

Snímky mají viditelný štítek UKÁZKOVÁ DATA. Jde o kontrolované scénáře stejného kódu, který je v zabaleném souboru, nikoli návrhy obrázků nebo důkaz skutečně odjeté jízdy.

- [Velká živá mapa](mapa-ziva.png)
- [Mapa v palubním počítači](mapa-palubni.png)
- [Palubní počítač za jízdy](palubni-pocitac-jizda.png)
- [Potvrzený pobyt ve stanici](palubni-pocitac-stanice.png)
- [Výpadek API](palubni-pocitac-vypadek-api.png)

## Výsledky testů

- TypeScript: bez chyb. Produkční sestavení: úspěšné.
- Vitest: **286 testů v 44 souborech prošlo**.
- ${markers.passed.length} přímých regresních kontrol mapy prošlo: 200 vlaků + 100 stanic, interpolace, zachování DOM, automatické zastarání, obnovení po neaktivitě, clustering zapnut/vypnut, vrstvy, posun mimo pohled/zpět, změna identity jízdy a vyčištění.
- V aplikaci ověřeno přepnutí jízda/stanice/odjezd, správné časy aktuální stanice, reduced motion, polling na pozadí, přerušení API, rádio a ovládání hlasitosti, samostatné okno, místní mobilní párování a otevření jízdního řádu.
- Ověřeno přepnutí CZ1 → EN1 → CZ1: stará vybraná jízda a její trasa se nezachovají na jiném serveru.
- Skrytá trasa zůstane skrytá i po obnovení okna. Nastavení skutečně přežilo ukončení a nové spuštění procesu.
- Zabalená aplikace: ${pkg.matchedFiles} aplikačních souborů bitově odpovídá poslednímu sestavení. Všech ${pkg.recordings} WAV je shodných se zdroji a hlášení z vlastní nahrávky se správně sestaví.
- Živé API ze zabaleného TEST launcheru: ${pkg.liveApi.trains} vlaků; kontrolní vlak ${pkg.liveTimetable.number}: ${pkg.liveTimetable.rows} bodů jízdního řádu, ${pkg.liveTimetable.stations} stanic.
- Přenosný EXE byl skutečně spuštěn v odděleném profilu. Potvrzen kanál TEST, verze 0.8.5, vypnuté veřejné aktualizace a odpovídající stav minimalizace Windows.

## Měření před úpravami a po nich

Původní kód: místní oddělená kopie větve main, základ abd9fea. Stejný počítač, 200 vlaků a 100 stanic. Krátký kontrolovaný test, nikoli dlouhodobá jízda ve hře.

| Metrika | Před | Po |
| --- | ---: | ---: |
| Průměr synchronizace značek | ${fmt(before.syncMeanMs)} ms | ${fmt(after.syncMeanMs)} ms |
| 95. percentil synchronizace | ${fmt(before.syncP95Ms)} ms | ${fmt(after.syncP95Ms)} ms |
| 95. percentil intervalu obrazových snímků | ${fmt(before.frameP95Ms)} ms | ${fmt(after.frameP95Ms)} ms |
| Zachované původní SVG těla vlaků po 40 aktualizacích | ${before.retainedTrainBodies}/200 | ${after.retainedTrainBodies}/200 |
| Průměr CPU celé aplikace podle Electronu | ${fmt(b.meanCpuPercent)} % | ${fmt(a.meanCpuPercent)} % |
| Průměr součtu working set celé aplikace | ${fmt(b.meanWorkingSetMiB)} MiB | ${fmt(a.meanWorkingSetMiB)} MiB |
| Working set po minimalizaci | ${fmt(b.minimized.workingSetMiB)} MiB | ${fmt(a.minimized.workingSetMiB)} MiB |
| Načtení dat během 10 s na pozadí | ${b.minimized.polls} | ${a.minimized.polls} |

Samotné aktualizace značek jsou v tomto scénáři rychlejší o přibližně ${fmt((1-after.syncMeanMs/before.syncMeanMs)*100)} %. **Celá aplikace má při animované mapě vyšší průměr CPU a RAM**, protože navíc vykresluje plynulý pohyb a místní kolejovou síť. Není tedy prokázáno plošné snížení spotřeby prostředků.

Metodika: izolovaný renderer má 1280×800, 40 zrychlených aktualizací po 50 ms, stejné vstupy pro oba kódy a žádné mapové dlaždice. Test celé aplikace má 1600×1050, zoom 12, 30 s měření se šesti vzorky a 10 s na pozadí; vzdálené dlaždice byly blokovány v obou sestaveních, místní kolejová vrstva je v nové zapnutá. CPU je součet hodnot percentCPUUsage procesů podle Electronu; RAM je součet workingSet, který může započíst sdílené stránky vícekrát. Krátké hodnoty ovlivňuje GC, GPU a offscreen vykreslování. Surová měření jsou v přiložených JSON.

## Omezení a zbývající ověření

- Veřejné API neposkytuje přesnou kombinaci světel návěstidla. Červené Stůj se ukazuje jen z platného identifikovaného návěstidla s potvrzenou nulovou rychlostí a vzdáleností. Ostatní světla zůstávají neutrální; dostupný limit se uvádí textem. Oranžovou nebo zelenou si aplikace nevymýšlí.
- Zpoždění je odhad z pozorovaného průjezdu a serverového času, nikoli oficiální skutečný příjezd. Do prvního potvrzeného průjezdu zůstává neznámé; zobrazení sekund neznamená přesnost na sekundu při pětisekundovém pollingu.
- Místní kolejový soubor pokrývá jen dostupné OSM území; mimo něj zůstává původní mapový podklad/detailní kolejová vrstva. Přesnou kolej vybranou hrou bez přímé telemetrie potvrdit neumíme.
- V extrémně hustém pohledu může zbýt překryv vybraných popisků; clustering lze podle potřeby zapnout nebo vypnout.
- Neproběhla fyzická dlouhá jízda v SimRailu, test na skutečném telefonu ani dlouhodobé měření po desítkách minut. Mobilní HTTP párování, datový tok a stavy jízdy byly ověřeny automaticky.

## Identita souboru

Verze: ${portable.info.version}, kanál: ${portable.info.channel}

Build: ${portable.info.buildId}

SHA-256: ${portable.sha256}

Nic nebylo publikováno ani odesláno na Discord.
`;
await writeFile(join(delivery,'PREHLED-A-TESTY.md'),report);await writeFile(join(work,'PREHLED-A-TESTY.md'),report);
const delivered={at:new Date().toISOString(),target,delivery,backup,backedUp:backed,sha256:portable.sha256,version:'0.8.5',channel:'test',published:false};await writeFile(join(work,'delivery.json'),JSON.stringify(delivered,null,2));await writeFile(join(delivery,'delivery.json'),JSON.stringify(delivered,null,2));
await writeFile(join(parent,'TEST-co-je-nove.txt'),`SimRail Hub TEST 0.8.5 BETA\n\nSpusť: ${target}\n\nNové SVG značky obou map, ukládání vrstev/filtrů/clusteringu, plynulý pohyb, nový stav stanice a zpoždění, rychlost a návěstidlo pod fotkou.\n\nPřehled, screenshoty a skutečná měření: ${join(delivery,'PREHLED-A-TESTY.md')}\n\nVeřejný launcher nebyl změněn. TEST má vlastní profil; nic nebylo publikováno.\n`);console.log(JSON.stringify(delivered,null,2));

# Ověření veřejného vydání 0.8.6

- Typová kontrola a produkční build prošly.
- 334 / 334 automatických testů v 48 souborech; souběžnost omezena na 4 workery, aby převod všech zvuků nekolidoval s časovým limitem při 48 souběžných procesech.
- Regrese obou map, zachování nastavení po restartu, animace za jízdy / ve stanici / při výpadku, mobilní párování, samostatné okno a rádio: splněno.
- Nádražní tabule: 16 řádků, ovládání klávesnicí, úzké okno, překlad, výběr vlaku, výpadek a zavírání: splněno.
- Steam UI: 13 kontrol včetně sdíleného stavu přihlášení, dialogu a focusu, nedostupných dat, změny řidiče, limitů, odhlášení a samostatného okna.
- Nativní Steam integrační test: Electron safeStorage → místní HTTP Worker/D1 adaptér → simulovaný Steam a SimRail → profil/čas/žebříček/odhlášení. Žádná zpráva na Discord; simulované identity nejsou důkazem nového reálného veřejného přihlášení.
- Veřejný účetní endpoint: health, oficiální URL Steamu, soukromé čekání, odmítnutí podvrženého callbacku/pollingu a neověřeného řízení. Nepřepnuli jsme placený tarif.
- Skutečný veřejný balíček: stabilní kanál 0.8.6, 162 souborů shodných s buildem, 174 nezměněných WAV; živé API načetlo 174 vlaků a jízdní řád. Skierniewice: 8 příjezdů + 8 odjezdů.

## Dřívější měření mapových změn v TEST

Scénář 200 vlaků a 100 stanic: průměr rendereru 10,7375 → 3,9375 ms; p95 17,4 → 6,5 ms. Frame p95 50,1 → 16,9 ms. Jde o předchozí měření konkrétních mapových změn, ne nové měření celé veřejné verze.

Celý Electron během aktivního provozu spotřeboval více CPU/RAM kvůli interpolaci a kolejové vrstvě (CPU 1,2786 → 2,0613 %, RAM 622,65 → 748,28 MiB); při minimalizaci RAM 595,85 → 578,24 MiB. Netvrdíme plošné snížení všech prostředků.

## Praktická omezení

Veřejné Steam přihlášení má jinou databázi než TEST a vyžaduje nové přihlášení. Předchozí skutečné přihlášení uživatel ověřil v TESTu; zde ověřujeme stejný protokol a oddělení nové veřejné služby, ne obsluhu jeho účtu.

Statistiky nedokazují dokončení celé trasy, vzdálenost mezi vzorky je orientační. Další údaje z MQTT, traťová rychlost a radiový kanál nejsou implementované. Neověřené návěstní údaje nenahrazují hru. Kontrola mobilu používá skutečný HTTP server a cookie párování; není to fyzická jízda a dlouhý test na telefonu.

Finální portable EXE bylo skutečně spuštěno s novým profilem. Ověřeno sestavení hlášení všech 156 stanic, všech 174 vestavěných WAV, veřejná evidence převzetí, rádio, tři varšavské stanice, aktuální QR displej, novinky vydání a SHA-512 instalátoru v aktualizačním manifestu. Soukromé webhooky ani podpisové klíče nejsou součástí balíčku nebo commitu.

Veřejné vydání v0.8.6 bylo zveřejněno na GitHubu po ověření všech šesti příloh. Tag ukazuje na aac2b2b442563459f20a8626e4ba6f07d0c8db51. Aktualizační manifest je dostupný a shodný s ověřeným balíčkem. Nový veřejný Worker kontaktoval oficiální Steam a odmítl syntetické přihlášení jako neplatné; při prvním pokusu vrátil Steam HTTP 403, opakovaná kontrola potvrdila očekávané is_valid:false. Žádná skutečná identita se touto kontrolou nepřihlašovala.

Aktualizace ze skutečné veřejné 0.8.5 do 0.8.6 byla ověřena: stav ready, 197 262 825 bajtů, SHA-256 shodné s vydaným instalátorem. Použit izolovaný uživatelský profil i cache; instalace nebyla spuštěna a autoInstallOnAppQuit zůstalo vypnuté. Podrobnosti: update085-to086.json.

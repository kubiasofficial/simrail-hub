# SimRail Hub 0.8.6 BETA · Tvoje jízda. Tvůj profil.

## Přehlednější mapy
- Kompaktní SVG značky vlaků, číslo nad ikonou a barva podle kategorie. Výpravny mají vlastní odlišné ikony; obsazení a hráč/AI se řídí dostupnými daty.
- Plynulý pohyb mezi potvrzenými polohami bez znovuvytváření značek. Při zastaralých datech se pohyb zastaví; polohu nevymýšlíme.
- Velikost značek, vypnutí clusteringu, filtry a vrstvy se pamatují po restartu. Změny platí i pro malou mapu v palubním počítači.
- Jemná vrstva skutečných kolejí a samostatné připravované úseky zůstávají zachované. Nevznikají fiktivní spojnice.

## Živá nádražní tabule
Kliknutím na stanici na kterékoli mapě otevřeš přehled příjezdů a odjezdů. Tabule rozlišuje směry, dostupné nástupiště/kolej a známé zpoždění. Neznámé údaje ponechá prázdné. Funguje také na úzkém okně a přes celou obrazovku.

## Palubní počítač
- Výraznější přehled předchozí, aktuální a následující stanice. Potvrzený pobyt zvýrazní aktuální stanici zeleně; po odjezdu se vrátí přehled jízdy s jemnými šipkami.
- Plánovaný příjezd a odjezd vedle stanice, rychlost a dostupné provozní údaje u karty vlaku.
- Potvrzené zpoždění s přesností na sekundy, barevným rozlišením a jemným pulzem nad 15 minut. Neznámé zpoždění zůstává neutrální; nevydává se za nulu.
- Výpadek API jasně označí zastaralé údaje. Volba omezeného pohybu systému se respektuje.

## Přihlášení přes Steam
- Tlačítko profilu v horní liště. Přihlášení otevře oficiální Steam v prohlížeči; žádné kopírování kódů ani předávání hesla launcheru.
- Nick, avatar, souhrn a historie serverem ověřovaných záznamů řízení. Samotné sledování vlaku se nezapočítává.
- Evidence začne po „Převzít vlak“, pouze pokud oficiální API potvrdí přihlášeného uživatele jako řidiče. Výpadky a změny řidiče nepřidávají neověřený čas.
- Komunitní žebříček je dobrovolný a ve výchozím stavu je profil soukromý. Vzdálenost je orientační mezi vzorky; nejde o potvrzení dokončení celé trasy.
- TEST i veřejná verze mají samostatné účty/databáze a místní nastavení. Ve veřejné verzi se přihlas znovu; testovací statistiky se nepřenášejí.
- Bez přihlášení nadále fungují mapa, rádio, mobilní displej i hlášení.

## Aktualizace a zachované funkce
V nainstalovaném launcheru zvol **Vyhledat aktualizace**, počkej na stažení a potvrď **Restartovat a aktualizovat**. Portable verze vyžaduje nové EXE. Nastavení a místní historie se zachovávají.

Vestavěných 174 WAV, automatická hlášení, dispečer, rádio, směny, Discord evidence i QR mobilní displej zůstávají dostupné. Omluva za zpoždění nadále až od 5 potvrzených minut a opakování nejdříve po 15 minutách.

## Omezení
Nepřidáváme MQTT, aktuální traťovou rychlost ani radiový kanál. Dostupné údaje o následujícím návěstidle nejsou zárukou úplného návěstního znaku; rozhoduje hra. Steam statistiky závisí na oficiálním API a bezplatných limitech služby. Jejich vyčerpání dočasně pozastaví účetní funkce, nikoli přepnutím na placený tarif.

Snímek EP08-001: SimRail Wiki. Skutečný herní snímek, bez generované lokomotivy.

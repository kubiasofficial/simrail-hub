# SimRail Hub 0.8.7 BETA · Tvoje nová přístrojová deska

## Nový palubní displej
- Přehledný tmavý displej s matným rámečkem, kruhovou fotografií soupravy a velkým názvem zastávky.
- Předchozí a aktuální stanice, následující zastávka, plánovaný či dostupný odhad příjezdu/odjezdu, aktuální rychlost, potvrzené zpoždění a dostupné údaje následujícího návěstidla na jednom místě.
- Jemné animace při jízdě a změně číslic. Potvrzený pobyt zvýrazní aktuální stanici zeleným akcentem; po odjezdu se vrátí příští zastávka. Nad 15 minut potvrzeného zpoždění pomalu pulzuje pouze červený akcent údaje.
- Světlý motiv je v nabídce **Další → Motiv displeje**. Zvolený motiv zůstává uložený.

## Ovládání podle potřeby
- Levé menu lze zatáhnout na ikony a znovu rozbalit tlačítkem nahoře. Volba se pamatuje.
- Velká tlačítka **Hlášení, Mapa, Rádio, Převzít vlak, Jízdní řád a Další** pod displejem.
- Hlasitost hlášení a gongu nastavíš přímo v panelu Hlášení. Automatické i ruční hlasové zprávy zůstávají dostupné.
- Výběr čísla vlaku, server, filtry a oblíbené otevře kliknutí na kruhovou fotografii nebo **Změnit vlak**.
- V nabídce Další jsou QR telefon, dispečer, technické údaje, samostatný palubní počítač, přestat sledovat a DEMO.

## Samostatná okna mapy a rádia
Malá šipka v rohu tlačítka **Mapa** nebo **Rádio** otevře vlastní okno, které si můžeš přesunout na druhý monitor. Opětovné otevření využije existující okno.

Samostatné rádio ovládá jeden přehrávač v hlavním launcheru: přehrávání, stanici, hlasitost, ztlumení i chování při hlášení. Informace o aktuální skladbě používají stejná metadata. Zvuk se nezdvojuje a zavření ovládacího okna ho nevypne. Hlavní launcher musí zůstat spuštěný; minimalizace běh nepřeruší.

## Zachované funkce
Vestavěných 174 WAV, hlášení na všech odpovídajících osobních spojích podle zastávek PH, dispečer, Steam profily, dobrovolný žebříček, QR mobilní displej, směny, oblíbené i Discord evidence pokračují. Nákladní vlaky nehlásí cestujícím. Omluva za zpoždění zůstává až od 5 potvrzených minut, opakování nejdříve po 15 minutách.

Účty a data TESTu zůstávají oddělené od veřejné verze. Aktualizace z veřejné 0.8.6 zachová místní nastavení i její Steam přihlášení; testovací údaje se nepřenášejí.

## Jak aktualizovat
V nainstalovaném launcheru zvol **Vyhledat aktualizace**, počkej na stažení a potvrď **Restartovat a aktualizovat**. Portable verze potřebuje nové EXE z tohoto vydání.

## Dostupnost údajů
Neznámé zpoždění se nevydává za nulu. Při výpadku API se údaje označí jako zastaralé a pohybové animace zastaví. Neznámý návěstní znak zůstává neutrální; červená Stůj se ukáže jen při dostupném potvrzení. Limit poskytnutý API není aktuální traťová rychlost. Rozhodující jsou informace a návěstidla ve hře.

Potvrzení pobytu a automatické hlášení přiblížení/příjezdu vyžadují použitelné údaje o poloze stanice. Dříve nahlášené chybějící souřadnice Milanówku tato změna vzhledu nedoplňuje. MQTT ani radiový kanál nepřidáváme. Žádná placená služba ani veřejný web se nezapíná.

Snímek EN76-006: SimRail Wiki; skutečný snímek ze hry. Rozhraní a rámeček tvoří CSS a SVG.

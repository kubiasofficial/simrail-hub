# Ověření 0.8.7 před vydáním

- Kontrola TypeScriptu a produkční build prošly; 340 testů v 49 souborech prošlo.
- 46 kontrol nativního rozhraní: tmavý/světlý displej, potvrzený pobyt, odjezd, neznámá návěst vs. potvrzená Stůj, přerušení API, minimalizovaný běh, uložené nastavení, velikosti 1920/1600/1280/1024, hlasitosti, QR, jízdní řád, filtry, oblíbené a samostatná okna.
- Zabalené veřejné EXE používá stable kanál, samostatný ověřovací profil, veřejnou službu účtů a instalovaný aktualizátor. Nový displej se aktivuje bez přihlášení na Steam.
- Živé API a jízdní řád načteny; tabule Skierniewice má příjezdy i odjezdy. Neznámé zpoždění ostatních vlaků zůstává neznámé.
- Samostatné rádio ovládá hlavní přehrávač a jeho hlasitost. Druhé okno nemá audio element a nemůže podvrhnout stav hlavního přehrávače.
- 174 zabalených WAV se shoduje se schválenými zdroji. Žádná nová nahrávka ani placená služba.
- Kontrola React efektů: nové listenery mají cleanup, podmíněné efekty obsahují závislosti a nemění pořadí hooků. Menu má aria popisky a stav rozbalení; uložené nastavení a reduced-motion ověřuje UI scénář. Mapa se připojuje na vyžádání.

## Meze ověření

Nativní UI scénáře používají označená ukázková data. Zvuk rádia je v testech ovládání simulovaný, aby test automaticky nepouštěl vysílání. Živé čtení dat a sestavení nahrávek jsou ověřené v balíčku zvlášť. Neděláme nový dlouhodobý jízdní test ani se nepřihlašujeme za uživatele do Steamu. Chybějící souřadnice Milanówku se tímto vizuálním vydáním neopravují.

Produkční build upozorňuje na JavaScript balík nad 500 kB; nejde o chybu sestavení. EXE zůstávají bez placeného podpisového certifikátu. Žádné Discord oznámení nebylo při ověřování odesláno.

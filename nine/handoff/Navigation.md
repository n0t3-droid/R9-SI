# Offline-Navigation

Im Repository-Stamm mit Chrome und Playwright ausführen.

    node nine/navigation-test.cjs

Optional als erstes Argument das Verzeichnis mit beiden entpackten HTML-Dateien angeben. Ohne Argument wird play geprüft. Jeder Weg öffnet einen eigenen leeren Browserkontext mit blockiertem Netzwerk. Die Prüfung wartet auf die Ziel-URL und das Spiel- bzw. Studioobjekt.

Drei Wege bestanden am 17.12.2026 mit der lokalen Vorschau ohne Seitenfehler.

- Spiel → Bauen → R9-SI-Studio.html?mp=off#bauen
- Spiel → Erschaffen → Mehr → Foto → R9-SI-Studio.html?mp=off#erschaffen/photo
- Studio → Spielen → R9-SI.html?mp=off

Der frühere Test wartete bei Erschaffen auf eine direkte Navigation. src/main/wizard_game.js öffnet an dieser Stelle zuerst den Assistenten. Erst die Fotokachel in Mehr wechselt ins Studio. Auch die Startdauer schwankte im Test und überschritt einmal 30 Sekunden. Das neue Skript erlaubt 120 Sekunden bis zum Klick. Spielcode und ältere Reiseprüfung blieben unverändert. Die Navigation mit einer bereits vorhandenen Welt war nicht Teil dieses Tests.

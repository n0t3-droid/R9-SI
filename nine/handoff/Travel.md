# Travel · Übergabe an Claude

## Testaufbau

- Test im Repository mit `node nine/lab/travel/travel.cjs` starten. Ein optionales Argument gibt den entpackten Release-Ordner relativ zum Arbeitsverzeichnis an. Standard ist `~/Downloads/R9-SI-v0.75.0/R9-SI-v0.75.0`. Playwright kommt aus der Codex-Laufzeit oder dem Modulordner in `PLAYWRIGHT_DIR`.
- Die SHA-256-Prüfung beider HTML-Dateien bindet den Lauf an die unveränderten Downloads. Die Fassungen unter `play/` haben andere Hashes. Chrome läuft headless, offline, mit SwiftShader und einem flüchtigen Browserkontext. Die Dateien werden direkt über `file:` und `?mp=off` geladen. Kein Server oder Benutzerprofil ist nötig.
- Kontrollierte Einrichtung über `r9si.played=1`, deutsche Sprache, niedrige Grafik, stummen Ton sowie `VR.game.applyPreset`, `applySettings` und `createWorld`. Die friedliche Kreativwelt „Reiseprobe“ hat Seed 912, aktivierte Reisen und freie Reiseziele. Der automatische Erststart und das Freischalten im Überlebensmodus bleiben ungetestet.
- Ab dem Einstieg verwendet der Test Tasten und sichtbare Schaltflächen. Die Leertaste fordert das Überspringen der restlichen Animation an. Es gibt keine Aufrufe von Reise-, Teleport- oder Speicherfunktionen durch den Test. Beobachtungen kommen aus Spielzustand, `VR.Journey.stats()`, `VR.Travel.last`, `VR.Portal.last` und der Lesefunktion `store.listWorlds()`.
- Die Speicherprobe schließt die Spielseite und öffnet eine neue im selben isolierten Browserkontext. Ein Browser- oder Rechnerneustart ist damit nicht abgedeckt.
- Der erste Testversuch suchte „Reisen“ direkt unter „Pause“. Die Schaltfläche liegt unter „Mehr“. Das Skript bildet diesen Menüschritt jetzt ab.

## Dateien

- [Playwright-Skript](../lab/travel/travel.cjs) und [Messdaten mit Klickfolge und Prüfsummen](../lab/travel/report.json)
- Laufende Statusanzeige in `nine/live/Travel.json`. Ein neuer Test überschreibt Messdaten und gleichnamige Bilder. Exit 0 bedeutet alle Prüfungen bestanden, 1 abgeschlossener Lauf mit Link- oder Konsolenfehlern, 2 abgebrochene oder fehlgeschlagene Testschritte.

## Beobachtungen im Spiel

1. [Startbildschirm](../lab/travel/01-Start.png) und [Herzwelt](../lab/travel/02-Herzwelt.png) erschienen im Offlinebetrieb. In Chrome 158.0.8127.109 bestätigte der Renderer SwiftShader.
2. Escape → Mehr → Reisen → [Ringstation](../lab/travel/03-Ringstation-Auswahl.png) startete die [Himmelsleiter](../lab/travel/03-Ringstation-Reise.png). Der Spielzustand wechselte von `overworld` nach `stn.ring` mit geladenem Gelände. Auf dem [Stationsdeck](../lab/travel/03-Ringstation-Ankunft.png) überlagert bei 960 × 720 der Bauhand-Hinweis teilweise den Ankunftstext. Die Bedienung blieb möglich.
3. Über dasselbe Menü führte die [Auswahl der Driftinseln](../lab/travel/04-Driftinseln-Auswahl.png) auf die [Lichtbrücke](../lab/travel/04-Driftinseln-Reise.png). Die Zustandsmessung und der Screenshot erfolgen nacheinander. Animationen können dabei einige Frames weiterlaufen.

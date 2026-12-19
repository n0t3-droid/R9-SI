# R9-SI · 9show Preview 03

Diese Vorschau basiert auf Spiel v0.75.0 (bed59f1). Der Wissensindex stammt aus Brain v0.77.0. Die Versionsnummer des Gehirns bezeichnet keine Spielversion.

## Beobachten und spielen

Unter Windows mit Node.js und Chrome oder Edge startet 9show-LIVE.cmd die lokale Werkstatt. Der Server lauscht auf 127.0.0.1:9349. Blender wird bei vorhandener portabler Installation unter %LOCALAPPDATA%\Programs\R9-Tools\blender-5.2.5-windows-x64 geöffnet. Die Quelldatei ist nine/art/Village.blend. Spiel und Studio haben separate Browserprofile. Andere Profile, Ports und Offline-Dateien können andere Spielstände zeigen.

F8 schaltet den Arbeitsverlauf um. F9 öffnet den Katalog. 6.151 IDs aus 37 Klassen sind durchsuchbar. Bäume öffnet 22 drehbare Generatorvorschauen. Ziehen oder Pfeiltasten drehen das Modell. Die Krone lässt sich bei der Eiche ausblenden. Die Positionen stammen aus einem vereinfachten Testgelände, Standardblöcke nutzen Spieltexturen, Spezialformen Ersatzfarben. Die Dorfstudie und die statische Blender-Geometrie sind separate Vorschauen. Der Export ersetzt keine Häuser in gespeicherten Welten.

## Zusammenarbeit

Pro Aufgabe schreibt ein Agent nine/live/Name.json mit den Feldern name, state (active, done oder blocked) und detail. Erst bei einem neuen Dateistand wird ein Ereignis gesendet. Nach fünf Minuten ohne Meldung gilt aktive Arbeit als unbestätigt. Das Protokoll erfasst gezielte Meldungen, keine Bildschirmübertragung. Pro Aufgabe in nine/handoff eine Markdown-Datei mit Pfaden, Testbefehlen, Ergebnis und Grenzen ergänzen. Lokale Protokolle und Browserprofile bleiben aus dem Git-Bundle.

## Änderungen ohne Neustart

Nach Installation der neuen Spielversion lädt der lokale Server die Werkstattmodule. Die HTML-Dateien im Spiel-ZIP funktionieren separat offline. Der laufende Spielkern wird bei einem neuen Build nicht automatisch ausgetauscht.

Im Projektstamm nine/candidate.json bearbeiten und anschließend ausführen.

    node nine/updates-test.cjs nine/candidate.json

Die Prüfung veröffentlicht die Werte gemeinsam über nine/settings.json. Nur den Kandidaten bearbeiten. Direkte Schreibzugriffe auf settings.json umgehen die Tests. Die Browserprüfung verwirft ungültige Werte. Die Faktoren light (0.85–1.15), clouds (0.5–1.5), ai (0.75–1.5) und steering (0.8–1.2) skalieren Sonnenlicht, dynamische Wolkendrift, neue Dorfpausen und Fahrzeuglenkung. 1 entspricht dem Grundwert. Während der Fahrt wartet eine Lenkänderung auf den Ausstieg.

NineUpdates.rollback('ai') setzt nur das letzte KI-Tuning zurück und sperrt diesen Wert für die Sitzung. Der Spielstand wird dabei nicht zurückgeladen. Automatische Fehlerzuordnung ist auf direkt aus ai.js und physics.js gemeldete Fehler begrenzt. Für andere Fehler den betroffenen Faktor gezielt zurücknehmen und den Kandidaten korrigieren. Keine universelle Rücknahme von Spielcode oder gespeicherten Folgen. Änderungen mit ungeklärter Zustandsmigration zurückhalten.

## Reproduzieren

    node nine/trees.cjs
    node nine/tree-build.cjs
    node build.js
    node nine/pack.js --release
    node nine/catalog-test.js
    node nine/cli-test.js
    node nine/tree-test.cjs
    node nine/check.cjs
    node nine/live-test.cjs
    node nine/release.cjs

Die Browsertests benötigen den lokalen Server, Chrome und Playwright (PLAYWRIGHT_DIR). Der Live-Test erwartet die mitgelieferten Vorschauwerte. Der Paketgenerator erwartet den unveränderten Basis-Commit als HEAD und freie Ausgabedateinamen. Das GitHub-Paket enthält einen separaten Uploader für preview/9show-03. Nicht mit dem alten Sammel-Uploader vermischen.


## Vorschau 03

Im Studio unter Bäume die Eiche auswählen. Oak.blend öffnet die drehbare Insel. Bauteil und VOX exportieren das vollständige Modell. Alle 44 Exporte wurden wieder eingelesen. Unter Notiz lassen sich Änderungen je Asset vormerken. Die Arbeitsliste kann als JSON zwischen Profilen übertragen und mit node nine/cli.js review DATEI.json für Claude ausgewertet werden.

Der neue Server prüft candidate.json automatisch. Der Browser erhält die zuletzt geprüften Werte. Ein bereits laufender älterer Server verwendet bis zu seinem nächsten Start den manuellen Prüfweg.

Der Spielstandtest bestätigte sechs Mauerblöcke und sieben Inventarsteine nach KI-Rücknahme und regulärem Speichern. Der historische Mesh-Test meldet weiterhin abweichende Hashes. nine/mesh-test.cjs erklärt beide durch Texturindizes und die Sortierung der Mini-Voxel. Technische Details stehen in den übrigen Übergabedateien.

## Vorschau 03

Oak.blend öffnet die Eicheninsel. Bauteil und VOX exportieren das Modell. Standardblöcke nutzen Spieltexturen. Arbeitsnotizen können als JSON exportiert werden. Der neue Server prüft candidate.json automatisch. Sechs Mauerblöcke und sieben Inventarsteine blieben im Rücknahmetest erhalten.

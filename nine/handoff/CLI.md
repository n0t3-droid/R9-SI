# 9show CLI · Übergabe an Claude

## Einstieg

Alle Befehle lesen lokale Dateien mit Node.js. Die CLI braucht keine zusätzlichen Pakete. Unter Windows ruft `9show.cmd` das Skript neben dem Starter auf und gibt dessen Exitcode weiter. Auf anderen Systemen funktioniert der direkte Node-Aufruf. Die internen Datenpfade beginnen bei `nine/cli.js`. Eigene Dateinamen für `--manifest` und `--revision` beziehen sich auf das aktuelle Arbeitsverzeichnis.

```powershell
.\9show.cmd --help
node nine/cli.js list --kind block --search Eiche --limit 5
node nine/cli.js inspect b:0
node nine/cli.js preview h:11
node nine/cli.js compare --revision nine/catalog.json
node nine/cli.js compare i:banana --revision nine/catalog.json
node nine/cli.js validate
node nine/cli.js benchmark history
```

Jeder Aufruf schreibt ein JSON-Objekt auf stdout. Erfolg liefert `ok: true` und Exitcode 0. Bei Fehlern gilt `ok: false` und Exitcode 1. `--json` ist optional. Eingaben müssen UTF-8 sein, ein BOM ist erlaubt. Die CLI schreibt selbst keine Snapshots, ändert keine Spielstände und startet weder Server noch Browser.

## Befehle und Daten

- `list` liefert die vollständigen Asset-Datensätze. `total` zählt Treffer vor der Seitenauswahl, `count` die ausgegebenen Zeilen. `--kind` vergleicht exakt. `--search` sucht ohne Unterscheidung der Großschreibung in ID, Anzeigenamen, Schlüssel, Klasse, Quelle und Beschreibung. `--offset` und `--limit` akzeptieren ganze Zahlen ab 0.
- `inspect` liefert `asset`, `url` und `brain`. Die Themen in `brain.topics` beziehen sich auf die Quelldatei. Ein leeres Array bedeutet, dass dafür keine Zuordnung in `nine/brain/index.json` vorliegt.
- `preview` prüft die ID und liefert die URL für `node nine/server.js` auf Port 9349. Der Link für `b:0` lautet `http://127.0.0.1:9349/studio.html?assets&id=b%3A0`. Das Panel liest die ID per URLSearchParams. Bei Textur-IDs bleibt das Prozentzeichen nach dem Dekodieren erhalten. Die CLI prüft weder die Erreichbarkeit noch die grafische Darstellung.
- `compare` liest als früheren Stand eine Kopie von `nine/catalog.json` oder die vollständige Ausgabe von `list`. Unter PowerShell kann man vor einer Änderung `Copy-Item nine/catalog.json vorher.json` verwenden. Der Aufruf `node nine/cli.js compare --revision vorher.json` liefert hinzugefügte und entfernte IDs, geänderte Felder je ID und die Zahl unveränderter Assets. Die Zuordnung erfolgt nach ID, unabhängig von Reihenfolge und JSON-Schlüsselreihenfolge. Mit einer einzelnen ID gibt es auch `before` und `after`. Dann ist eine frühere Ausgabe von `inspect` derselben ID zulässig. Der Vergleich betrifft Asset-Metadaten. Quelltext, Gehirn, Bilder, Meshes und die Abdeckungsstatistik werden nicht verglichen.
- `validate` prüft Katalogversion, Pflichtfelder, eindeutige IDs, Verweise, zulässige Quellpfade unter src/main oder src/shared, Dateiexistenz und die Zählungen und Lücken in `coverage`. Zusätzlich prüft es Namen, Farbwerte, Koordinaten, Matrizen und Dreiecksindizes in `nine/art/manifest.json`. `--manifest DATEI` ersetzt nur den Asset-Katalog. Fehlende Asset-Dateien stehen in `missingSources` und führen zu einem Fehler. Bekannte Fehlstellen aus dem separaten Gehirn-Index stehen in `brain.missing` und `warnings`. Quellen ohne Themenbeleg stehen in `brain.unlinkedSources`. Für den Abgleich gegen die echten Spielregister bleibt `node nine/catalog-test.js` zuständig.
- `benchmark` und `benchmark history` lesen die JSON-Dateien aus `nine/lab/bench` nach Startzeit absteigend. Die Ausgabe enthält Dateinamen, Messkonfiguration, Spiel-Hash und die Kennzahlen jeder Messreihe. Die langen Einzelbild-Arrays bleiben in der Originaldatei. Ein fehlender Abschlusszeitpunkt erscheint als `finished: null`. Fehlerhafte Dateien ergeben Warnungen, ausschließlich fehlerhafte Dateien führen zu Exitcode 1. Die CLI führt keine neue Messung durch.

## Prüfung unter Windows mit Node.js 24.19.0

| Test | Ergebnis |
| --- | --- |
| `node nine/cli-test.js` | Bestanden, einschließlich Windows-Starter aus dem Unterordner, JSON-Fehlerausgaben, Filter, URL-Kodierung, eingegebene Revisionen, simulierte Änderungen und ungültige Daten im Speicher |
| `node nine/catalog-test.js` | Bestanden mit 6.151 Assets, 37 Klassen und 99 Quelldateien |
| `node nine/brain/test.js` | Bestanden |

Im geprüften Stand fehlen keine Asset-Quellen. Der Gehirn-Index nennt drei fehlende Pfade. 47 der 99 Katalogquellen haben keine explizite Themenzuordnung. Der Katalog dokumentiert zehn offene Bereiche. Das Blender-Manifest enthält 150 Meshes mit 23.638 Dreiecken. Die zwölf Messreihen aus `v075-reference.json` wurden feldweise mit der CLI-Ausgabe abgeglichen. Der Test verwendet diese Datei als Referenz. Änderungen am Benchmarkformat bitte mit den Tests abgleichen.

Zuständig sind `nine/cli.js`, `nine/cli-test.js` und `9show.cmd`. Der Übergabestatus liegt in `nine/live/CLI.json`. Keine Änderung an Build, Spiel oder anderen Modulen.

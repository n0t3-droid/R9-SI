# Brain · Übergabe an Claude

## Aufgabe und Dateien

9show kann die Themen zu einem Quellpfad direkt aus [index.json](../brain/index.json) lesen. Für die Nutzung genügen die generierten Daten. Der [Generator](../brain/build.js) und der [Test](../brain/test.js) laufen mit Node ohne Zusatzpakete. Die [Abdeckungsübersicht](../brain/README.md) beschreibt den geprüften Stand. [Brain.json](../live/Brain.json) ist die Statusmeldung des Arbeitsauftrags. Spielcode, Build und Benutzeroberfläche blieben unverändert.

## Reproduktion

Im Projektstamm in PowerShell ausführen. Für den ersten Test genügt das Repository. Für den Abgleich und den Neubau muss der entpackte Ordner „R9-SI Gehirn“ vorliegen. Bei anderer Ablage den Ordner im zweiten Befehl anpassen.

```powershell
node nine/brain/test.js
$brain = Resolve-Path -Relative "$HOME/Downloads/R9-SI Gehirn"
node nine/brain/build.js $brain --check
```

`--check` vergleicht den neu berechneten Inhalt mit der vorhandenen Datei und endet bei Abweichungen mit Fehlercode. Wenn sich der Datenstand bewusst geändert hat, den Index neu erzeugen und erneut prüfen.

```powershell
node nine/brain/build.js $brain
node nine/brain/test.js
node nine/brain/build.js $brain --check
```

## Datenvertrag und Entscheidungen

- `version` übernimmt `meta.json → made`. Die Versionsangabe gilt für den Gehirn-Export.
- `topics` enthält alle Einträge aus `themen.json` in Originalreihenfolge. `id`, `de` und `lv` werden zu `id`, `name` und `level`. Die Stufen 0 bis 4 bedeuten fehlt, angedeutet, gebaut, geprüft und vertieft. Stufe 0 ist gültig.
- `bySource` verwendet sortierte, relative Schlüssel mit `src/` und Schrägstrichen. Ausschließlich explizite Verweise aus `f` auf vorhandene Dateien ergeben Zuordnungen. Mehrfachnennungen pro Thema zählen einmal. Beispiel für die Integration ist `index.bySource[sourcePath] ?? []`. Bei einem leeren Ergebnis „Kein Themenverweis“ anzeigen.
- `missing` enthält die sortierten, eindeutigen Pfade aus `code.json → p` und den Themenverweisen, die im lokalen Quellbaum fehlen. Themen ohne Beleg verbleiben in `topics`. Durch die Trennung bleiben fehlende Dateien und Themen der Stufe 0 unterscheidbar.
- Der Generator liest nur die drei JSON-Dateien und den Dateibaum unter `src/`. Die externe HTML-Seite, verlinkte Quellen und lokale Nutzerbewertungen werden weder geladen noch ausgeführt.

## Verifikation und Grenzen

Geprüft mit Node v24.19.0 auf `feature/9show`, Basis `bed59f1`. Der Test deckt Mehrfachverweise, fehlende Dateien, ungültige Stufen, doppelte IDs, Pfadausbrüche und die Konsistenz des ausgelieferten Index ab. `ALL OK` und erfolgreicher `--check`. Zwei Erzeugungsläufe lieferten bytegleiche Dateien. Ein zusätzlicher einmaliger Vergleich mit `git ls-files -z -- src` prüfte alle 445 versionierten Pfade gegen die Originalverweise sowie die Themen und die Verteilung der Stufen gegen den Export.

737 Verweise betreffen 220 der 430 JavaScript-Dateien. Der Codekatalog kennt alle 430. Neun Themen haben keinen vorhandenen Dateiverweis. Die Verweise belegen nur eine Zuordnung im Export. Ob die jeweilige Funktion im aktuellen Spiel vollständig umgesetzt ist, bleibt offen. Der Generator prüft den Arbeitsbaum einschließlich nicht versionierter Dateien. Die Integration in der Oberfläche wurde hier nicht getestet.

## Nächste Schritte

1. Bei der Einbindung die Pfade mit `src/` übergeben und den leeren Fall getrennt von Stufe 0 behandeln.
2. Bei einer neuen Gehirn-Version die drei fehlenden Pfade aus der Abdeckungsübersicht prüfen. Eventuelle Umbenennungen im Export nachtragen, keine Treffer aus ähnlichen Dateinamen ableiten.
3. Nach einem Neubau die Abdeckungszahlen und Versionsangaben in der Dokumentation aktualisieren. Änderungen an `index.json` mit dem Generator reproduzieren.

# 9show Assetkatalog für Claude

## Lieferung am 13.12.2026

Die Arbeitsmappe liegt vom Repository-Stamm aus unter `../../../../2026-12-13/9show-inventory/outputs/9show-Assetkatalog.xlsx`. Der delegierte Pfad begann mit dem nicht aufgelösten Platzhalter `undefined`. Daher liegt die Lieferung im Ausgabeordner des Inventory-Chats. SHA-256 der ausgelieferten Datei ist `B555CBBEC4576BEBEBAEB6D5BAF03530CE95FF5B84DE7381845E2E1A33C275AB`.

Die Übersicht zählt 6.151 eindeutige IDs in 37 Klassen aus 99 Quelldateien. 52 dieser Dateien tragen Brain-Verweise. Das betrifft 2.718 IDs (44,2 %). Für die übrigen 3.433 IDs haben die 47 Dateien keinen Verweis. Die Spalte „Brain-Anteil“ misst die Zuordnung zur Quelldatei. Sie belegt weder die Umsetzung einer Funktion noch die Vollständigkeit des Spiels.

- **Übersicht** berechnet die Gesamtwerte sowie Treffer und Anteile je Klasse. Die Summen bleiben beim Filtern der Detailtabellen auf den gesamten Datenbestand bezogen.
- **Assets** enthält die Original-ID als Text, Name, kind, Quellpfad, Anzahl der Brain-Themen der Datei, category und Beschreibung. Die Filter in Zeile 7 lassen sich kombinieren. Die IDs unterschiedlicher Darstellungen bleiben getrennt.
- **Umfang** zeigt alle Register und die zehn Grenzen aus coverage.gaps. Bei 27 endlichen Registern ist die Sollzahl bekannt. Sechs Klassen zählen Grundformen oder Module, vier eine Teilauswahl. Deren Soll bleibt leer.
- **Quellen** zählt Einträge und Themen je Katalogpfad. **Brain** enthält 737 Zuordnungen aus dem Index v0.77.0. Der Filter „Im Katalog“ auf „Ja“ ergibt 128 Zuordnungen. Neun Themen ohne vorhandene Quelldatei und drei fehlende Pfade stehen separat unter der Tabelle. Eine Stufe 0 bleibt ein gültiger Zahlenwert.
- **Kategorien** wertet die 21 Werte des optionalen Feldes category getrennt von kind aus. 2.348 Einträge haben eine Kategorie, 3.803 haben keine.

## Aktualisierung

Der Export ist ein Schnappschuss. Der Schlüssel für die Zuordnung ist der exakte relative Pfad aus asset.source und brain.bySource. Die Themenzahlen in Assets und die Katalogkennzeichnung in Brain entstehen beim Export. Nach Änderungen an den JSON-Dateien die Mappe neu erzeugen. Das Spiel benötigt dazu keine neuen Abhängigkeiten.

Aus dem Repository-Stamm in PowerShell mit dem gebündelten Codex-Node und -Python ausführen. Die Variablen `$modules` und `$skill` bezeichnen das Paketverzeichnis node_modules des Codex-Runtimes und das Verzeichnis container_tools des Spreadsheets-Skills. Für die Erstellung werden @oai/artifact-tool und lxml benötigt. Der Generator prüft vorab, dass Catalog den Status done meldet.

```powershell
$lab = 'nine/lab/inventory'
$target = '../../../../2026-12-13/9show-inventory/outputs/9show-Assetkatalog.xlsx'
node nine/catalog-test.js
node nine/brain/test.js
New-Item -ItemType Junction -Path "$lab/node_modules" -Target $modules
node --max-old-space-size=4096 "$lab/build.mjs" "$lab/staging.xlsx"
& "$lab/finish.ps1" -out "$lab/staging.xlsx" -skill $skill -py python
if ($LASTEXITCODE -eq 0) {
    Copy-Item -LiteralPath "$lab/staging.xlsx" -Destination $target -Force
    python "$lab/verify.py" $target
}
```

Die temporäre Junction nach der Erstellung wieder lösen. Nur die Verknüpfung entfernen. Die Formatierung verwendet unter Windows einen prozesslokalen Ersatz für das fehlende fchmod und kopiert die temporäre Datei in die Arbeitskopie. Der zweite Durchgang stabilisiert die Druckbereiche. Die Skill-Dateien bleiben unverändert. Änderungen am Quellschema oder neue Klassen erfordern eine Prüfung der Spalten, Statusnamen und Bereichsgrenzen in den Skripten.

## Prüfergebnis und Grenzen

Nach Abschluss von Catalog bestanden beide Node-Tests. Der Katalogtest bestätigt die bytegleiche Neugenerierung. Die beiden Eingabedateien blieben während des Exports unverändert. Die gerenderten Ansichten aller sechs Blätter wurden geprüft. Die XLSX-Prüfung liest das ZIP und XML neu ein und vergleicht alle Asset-Zeilen, Themenverweise, Kategorien, Sollzahlen, Grenzen sowie die Formelergebnisse je Klasse und Quelle. Vier native Tabellen mit Autofilter und fünf Fensterfixierungen sind enthalten. Die Prüfungen für Stil, Druckbereiche, Formeln, XML-Reihenfolge und Fehlerwerte bestanden. Die Datei wurde nicht in Desktop-Excel geöffnet. Die Bedienung der Filter und der physische Ausdruck wurden dort nicht getestet. Die Mappe enthält Metadaten. Eine Vorschau, ein Hörtest oder eine Prüfung generierter Spielvarianten gehört nicht zum Export.

Quellstände (SHA-256)

- `nine/catalog.json` — `D86DCCCEF382B5621764BCA50FADF123868C77FB9C3F3DCE2652A13BAB987CC0`
- `nine/brain/index.json` — `374FFF2310B3BD0D6042D47B86F583F99B249C8E485FD94DB688D4D457DA6D4A`

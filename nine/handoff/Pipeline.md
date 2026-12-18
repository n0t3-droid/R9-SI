# VOX-Pipeline für „Abend am Mühlenbach“ · Übergabe an Claude

**Für den ersten Import empfehle ich [Village-medium.vox](../pipeline/Village-medium.vox).** In R9 Studio unter Werkbank → Dateien → Öffnen die Datei wählen oder in die Werkbank ziehen. Die Werkbank nimmt das Modell zum Einfügen in die Hand. Die Wahl der Welt und des Einfügeorts bleibt beim Nutzer.

## Ergebnisse für Bild 1

| Datei | R9 Breite × Höhe × Tiefe | Belegte Zellen | VOX-Farben | R9-Blockzustände im Test | Bytes | Ansicht |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| [Village-low.vox](../pipeline/Village-low.vox) | 64 × 32 × 47 | 22.069 | 16 | 16 | 89.372 | [Low](../pipeline/Studio-low.png) |
| [Village-medium.vox](../pipeline/Village-medium.vox) | 128 × 64 × 94 | 130.356 | 32 | 31 | 522.520 | [Medium](../pipeline/Studio-medium.png) |
| [Village-high.vox](../pipeline/Village-high.vox) | 208 × 103 × 152 | 411.682 | 64 | 47 | 1.647.824 | [High](../pipeline/Studio-high.png) |

* **Low** eignet sich für einen ersten Platzierungstest. Die Hausform und der Bach bleiben erkennbar. Dachziegel und Fensterstreben verschmelzen, der Weg wird deutlich gelber.
* **Medium** trennt Dachziegel, Blumen und Busfenster sichtbar. Die mittlere Variante benötigt etwa ein Drittel der belegten Zellen von High.
* **High** zeigt besonders die Schornsteinlagen, Baumkronen und feinen Fensterrahmen. Dünne Linien können je nach Rasterlage zusammenfallen, etwa die Trennstege am Bus. 3.256.448 Rasterzellen einschließlich Leerraum liegen unter dem Werkbank-Limit von 4.000.000. Die Einfügezeit in einer Welt wurde nicht gemessen.

## Lokaler Neubau und Test

Aus dem Stamm von R9-SI mit Node.js, geprüft mit v24.19.0. Keine Installation oder Netzwerkverbindung erforderlich. Die Pfade in den Skripten beziehen sich auf das jeweilige Skriptverzeichnis.

```powershell
node nine/pipeline/build.js
node nine/pipeline/test.js
node nine/pipeline/test.js --preview
```

Der erste Befehl erzeugt bzw. ersetzt drei VOX-Dateien und [report.json](../pipeline/report.json) inklusive SHA-256 der Quelle und aller VOX-Dateien. Der zweite prüft die gespeicherten Dateien ohne Schreibzugriff. Der dritte wiederholt die Tests und erzeugt oder ersetzt zusätzlich die drei PNGs mit [preview.js](../pipeline/preview.js). Diese Option verwendet Node ab 22.2 mit integriertem zlib.crc32. Die Bilder stammen aus VR.IsoPic mit gemittelten R9-Blockfarben und gedrehter Ansicht. Sie zeigen den Import ohne die Beleuchtung und Texturdetails einer gerenderten Spielwelt.

## Technische Entscheidungen

1. [build.js](../pipeline/build.js) liest [manifest.json](../art/manifest.json) Version 1 mit 150 Meshes, 23.638 Dreiecken und 88 Ausgangsfarben. Die Weltmatrix wird einmal in Spaltenreihenfolge angewandt. Die R9-Achsen sind X, Z, −Y bezogen auf Blender. Eine gemeinsame Skalierung erhält die Proportionen. Die längste Kante und die maximale Farbzahl stehen in `levels`.
2. Der Test auf trennende Achsen prüft Dreiecke gegen Einheitswürfel. So bleiben auch sehr schmale Dreiecke sichtbar. Das Raster enthält Oberflächen einschließlich innen liegender Bauteile. Geschlossene Körper werden nicht massiv gefüllt. Bei Überlappungen gewinnt der spätere Mesh-Eintrag. Leere Zellen haben beim Import den Zustand KEEP und lassen vorhandene Weltblöcke stehen.
3. Die häufigste Farbe startet die Palette. Weitere Originalfarben werden nach Abstand im OKLab-Farbraum und logarithmisch gewichteter Häufigkeit ausgewählt. Bei Gleichstand entscheidet die numerische RGB-Reihenfolge. Die Umrechnung stammt aus `src/studio/colors.js`. Der bestehende Schreiber `VR.Schem.writeVox` in `src/shared/schem.js` erzeugt pro Datei ein Modell im Format VOX 150 mit Z nach oben. Der Import ordnet die Farben verfügbaren R9-Blöcken zu. Verschiedene RGB-Werte können denselben Block ergeben.
4. Übernommen werden die Dreiecke und sRGB-Farben von Bild 1. Animation, Lichtquellen, Transparenz, Emission und Spielverhalten sind nicht enthalten. Wasser und Laternen sind farbige Blöcke. Nach einem neuen Blender-Export zuerst den Neubau ausführen, anschließend Tests und Ansichten aktualisieren.

## Prüfstand

[test.js](../pipeline/test.js) lief mit und ohne `--preview` erfolgreich. Geprüft wurden unter anderem Matrixrotation und Verschiebung, Orientierung, flache und sehr kleine Dreiecke, Überlagerungen, Schwarz, fehlerhafte Indizes, degenerierte Geometrie sowie die Größen- und Palettengrenzen. Der Neubau aller drei Dateien war bytegleich. Der originale `VR.Schem.read` hat jede Datei eingelesen. Mit rückverfolgbaren Farbnummern stimmten alle Rasterzellen einschließlich KEEP überein. Im zweiten Durchlauf blieben mit `VR.BlockColors.nearest(..., 'all')` und den Texturmittelwerten aus `test/tex_avg.js` sämtliche belegten Zellen erhalten. Alle drei Kontrollbilder wurden visuell geprüft.

Die Prüfung erfolgte lokal in Node ohne Browser, ohne Platzierung in einem Spielstand und ohne Änderungen an der Werkbank. Für eine spätere Einbindung ins Panel enthält `report.json` die Dateinamen unter `levels[].file`. Server, Panel und CLI liegen außerhalb dieser Übergabe. Der Arbeitsstatus steht in `nine/live/Pipeline.json`.

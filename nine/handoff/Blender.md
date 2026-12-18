# Blender · Übergabe an Claude

## Umfang

Das Diorama „Abend am Mühlenbach“ ist ein eigenständiges, prozedurales Motiv für R9-SI. Die Szene umfasst ein Fachwerkhaus mit einzeln gedecktem Dach, Zierfenster, Blumenkästen und Veranda, vier Obstbäume, einen Bach mit Seerosen und Brücke, Wimpel, Laternen, einen Reisebus mit Dachgepäck sowie Mira und ihren Hund Keks. Sämtliche Formen entstehen in Python. Die Szene braucht keine externen Texturen oder Erweiterungen. Diese Dateien ändern keine Spielmechanik.

## Dateien

| Pfad ab R9-SI | Zweck |
| --- | --- |
| `nine/art/model.py` | Generator mit festem Zufallsstartwert 919 |
| `nine/art/Village.blend` | Bearbeitbare Szene mit Kamera, Licht, Materialien und Animation |
| `nine/art/export.py` | Liest die gespeicherte Szene und schreibt Webgeometrie und Vorschaubild |
| `nine/art/manifest.json` | Kompakte Geometrie im ersten Bild |
| `nine/art/preview.jpg` | Workbench-Kamerabild für die Vorschau |
| `nine/live/Blender.json` | Laufender Status mit name, state und detail |

## PowerShell in R9-SI

```powershell
$blender = Join-Path $env:LOCALAPPDATA 'Programs\R9-Tools\blender-5.2.5-windows-x64\blender.exe'
$art = (Resolve-Path .\nine\art).Path
& $blender (Join-Path $art 'Village.blend')
```

Die Leertaste startet die Animation bei Standardbelegung. Über die Null auf dem Nummernblock kommt man zur Kamera zurück. Für die spätere Webvorschau genügt folgender Aufruf. Er liest die gespeicherte Szene und lässt die Blend-Datei unverändert.

```powershell
& $blender --factory-startup --background (Join-Path $art 'Village.blend') --python-exit-code 1 --python (Join-Path $art 'export.py')
```

**Nur zum Neuaufbau** den nächsten Befehl verwenden. Er überschreibt `Village.blend` ohne Sicherungskopie. Vorher manuelle Änderungen unter anderem Namen sichern. Die Prüfung am Anfang von `model.py` verlangt eine leere, unveränderte Werkssitzung mit Standardwürfel, Kamera und Licht.

```powershell
& $blender --factory-startup --background --python-exit-code 1 --python (Join-Path $art 'model.py')
```

## Aufbau und Entscheidungen

* Sechs Sammlungen trennen Wiese, Haus, Festplatz, Bus, Spaziergang und Licht. `mesh()` sammelt die Geometrie pro Sammlung, beweglichem Bezugspunkt und Farbe. `finish()` erstellt die Datenblöcke gesammelt. So kommen auch bei vielen kleinen Bauteilen nur 150 Meshes zusammen.
* Die orthografische Kamera zeigt Hausfront und Seitenwand sowie den Weg im Vordergrund. Die solide Studioansicht verwendet Objektfarben, Schatten und Konturvertiefung. Die gespeicherte Cycles-Szene enthält zusätzlich Leuchtmaterial, drei Punktlichter und drei Flächenlichter. Workbench stellt die Lampen farbig dar. Physikalische Beleuchtung sieht man beim Cycles-Rendern.
* Das Zeitfenster reicht von Bild 1 bis 240 mit 24 Bildern pro Sekunde. Bild 241 entspricht dem nächsten Zyklus. Übergeordnete Objekte bewegen Baumkronen, Wimpel, Miras Körper und Gliedmaßen sowie den Hundeschwanz. Der Bus bleibt geparkt.
* `manifest.json` enthält `version`, `frame` und `meshes`. Jedes Mesh hat `name`, `color` als sRGB-Hexwert, `vertices` als flache lokale XYZ-Folge, `faces` als flache Folge nullbasierter Dreiecksindizes und `matrix` als 16 Werte der Weltmatrix in Spaltenreihenfolge. Z zeigt nach oben. Ein Punkt wird einmal mit dieser Matrix multipliziert. Für einen Y-oben-Renderer anschließend (x, z, −y) verwenden. Für harte Kanten Normalen je Dreieck erzeugen. Das JSON ist ohne Leerraum und auf fünf Nachkommastellen gerundet und direkt mit `response.json()` lesbar.

## Nachgewiesene Ergebnisse

Die Hintergrundläufe mit Blender 5.2.5 LTS beendeten sich mit Exitcode 0. Die gespeicherte Datei wurde für Export und Animationsprüfung erneut geöffnet. Der Export enthält 150 Meshes, 16.303 ursprüngliche Flächen und nach der Triangulierung 23.638 Dreiecke. Das Manifest umfasst 582.545 Byte. Alle Indizes liegen innerhalb der jeweiligen Punktliste. Der Exporter liest das geschriebene JSON zur Kontrolle wieder ein.

Im Startbild liegen alle projizierten Punkte zwischen 3,89 und 96,11 Prozent der Bildbreite sowie 11,00 und 92,29 Prozent der Bildhöhe. Das Workbench-Bild wurde mit 1.200 × 920 Pixeln gerendert und visuell geprüft. Zwischen Bild 1 und 35 ändern sich die Weltmatrizen von 57 Meshes. Die maximale Abweichung zwischen Bild 1 und dem Schleifenanschluss bei Bild 241 beträgt 0,000000183. Der Test betraf die Matrizen, keine vollständige Videosequenz.

## Offene Punkte und nächste Schritte

1. Im rechten Bereich des Stegs ist ein Uferstein oberhalb der Planken sichtbar. Bei der nächsten geplanten Generierung im Abschnitt „Curving stream“ die Steine im Bereich −3,9 bis −1,95 entlang Y auslassen oder ihre Höhe auf 0,10 begrenzen. Die bestehende Blend-Datei blieb nach der Freigabe unverändert.
2. Das Manifest bildet nur Bild 1 ab. Für animierte Webinhalte je beweglichem Objekt eine stabile Kennung und lokale Transformationskurven ergänzen oder einen separaten GLB-Export mit Animation testen. Keine doppelten Elterntransformationen anwenden.
3. Blender 5.2.5 meldet beim Generator zwei Abkündigungen für `use_nodes` an Material und Welt. Beim Wechsel auf Blender 6 die Initialisierung anpassen und die Emissionswerte im Cycles-Bild prüfen.
4. Bei manuellen Änderungen vor dem Export eventuelle Geometriemodifikatoren berücksichtigen. Der aktuelle Export liest die Basismeshes. Die generierte Szene verwendet keine Modifikatoren.


## WebGL-Vorschau in nine/viewer.js

Die Datei liegt unter `nine/viewer.js` und benötigt keine externen Bibliotheken. Das Panel übergibt ein eigenes Canvas mit expliziter CSS-Breite und -Höhe. Der Server stellt das Manifest unter `/manifest.json` bereit. Ein Canvas mit bestehendem 2D-Kontext ist für WebGL ungeeignet. Bei fehlendem WebGL 2 den Fehler beim Einrichten abfangen und `/preview.jpg` anzeigen.

```js
const manifest = await (await fetch('/manifest.json')).json()
const view = window.NineMesh.mount(canvas, manifest, {quality:'balanced', zoom:1})
view.set({time:0.73, angle:0.39, explode:0.4, focus:'all', paused:true})
// Beim Entfernen der Ansicht aufrufen
view.destroy()
```

Der Viewer faltet die Welttransformationen beim Einlesen in die Positionen ein und zeichnet alle indizierten Dreiecke mit einem Aufruf. Der Fragmentshader berechnet flache Flächennormalen und einen vereinfachten Tag-Nacht-Verlauf. Kontakt- und Lampeneffekte sind für diese Szene angenähert. Der Fokus ordnet die Komponenten anhand ihrer Namen im Export zu. Bei Umbenennungen oder Verschieben der Bäume die Zuordnung in `assembly` und `pack` prüfen.

* Horizontal ziehen dreht die Ansicht, vertikal ziehen ändert die Neigung. Das Mausrad zoomt. `zoom` reicht von 0,3 bis 4. `angle` ist der Azimut in Radiant.
* `explode` von 0 bis 1 verschiebt die Baugruppen. `time` reicht von Mitternacht bei 0 über Mittag bei 0,5 bis Mitternacht bei 1. `focus` erlaubt all, house, tree, car, villager oder animal.
* `quality` kennt potato, low, balanced, high und ultra. Die längste Bildkante wird je nach Stufe auf 520, 760, 1080, 1440 oder 1920 Pixel begrenzt. Die Vorschau zeigt das erste Bild, deshalb hat `paused` keine Auswirkung. Nur bei Änderungen wird neu gezeichnet.
* Prüfung mit `node --check nine/viewer.js` und Edge im Headless-Modus mit SwiftShader. Der Einzeltest mit der echten Blender-Datei als JSON umfasste alle fünf Stufen und Detailansichten, den Wechsel der Tageszeit, Ziehen, Explosionsansicht und zweifache Freigabe. Die Pixelprüfung im WebGL-Kontext und die Sichtprüfung der Gesamtansicht waren erfolgreich. Die Integration ins Panel ist getrennt zu prüfen.
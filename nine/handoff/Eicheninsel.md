# Eicheninsel 75026

nine/art/Oak.blend und nine/art/oak.py bilden die 198 Zellen aus tree:oak mit unveränderten Quellkoordinaten als Eigenschaft R9 xyz ab. Blender verwendet (x, -z, y+0.5). Die ersten zwei Sammlungen enthalten 64 Holzblöcke und 134 Blattblöcke. Wurzeln, Rinde, Wiese, Erde und Licht sind separate Ergänzungen für die Präsentation. Dies ist ein eigenständiges Modell, kein Austausch der Spielwelt. Die Materialien sind für Cycles gestaltet.

Im Projektstamm mit Node.js und Blender 5.2.5 neu erzeugen. Das Skript überschreibt Oak.blend und ../9show-Oak.jpg. Nur als frische Hintergrundsitzung ausführen.

    blender -b --factory-startup -t 3 --python-exit-code 1 -P nine/art/oak.py

Getestet mit 3 CPU-Threads und 10 Samples. Die Skriptprüfung bestätigt 198 eindeutige Positionen. Die fertige JPEG-Aufnahme mit 920 × 920 Pixeln wurde auf Farbe und Bildausschnitt geprüft. Blender 5.2.5 meldet für use_nodes eine künftige Änderung in Version 6.

# Mesh-Prüfung zu 9show 03

Der alte Test node test/mesh_same.js bleibt unverändert rot (classic a30b13a964, seamless 69d28e2768). Der Stand 6e86b442 aus der lokalen Git-Historie bestand mit 63b161cd64 und 640eed2b68. Die Vertexzahlen blieben bei 180580 und 160872.

Zwei beabsichtigte Änderungen erklären den Unterschied. 0c784169 registriert asphalt_line. Dadurch verschieben sich im bisherigen QA-Vergleich je Stil 3300 Texturwörter. b313cee8 gruppiert die Mini-Voxel-Quads nach Himmelslicht für die Innenraumdarstellung. Das ändert die Reihenfolge der Daten im Hash.

Mit node nine/mesh-test.cjs im Repository-Stamm beide Effekte prüfen. Nur im ersten Testprozess werden road_blocks und die beiden partSky-Aufrufe im Speicher ausgelassen. Beide historischen Hashes stimmen dann exakt. Im zweiten Prozess läuft die aktuelle Registrierung. Der Test vergleicht pro Abschnitt vor und nach partSky jedes Wort der Quads mit der unabhängig berechneten stabilen Reihenfolge und kontrolliert die Trennposition sowie die unveränderten anderen Datenströme und Sichtmasken. 96 Abschnitte bestanden, acht gemischte Datenströme. Keine Referenz ersetzt und keine Spielgeometrie geändert.

Grenze der Prüfung ist die historische Szenenauswahl. Der Test prüft keine neue Straße im Bild. Er hängt von der Schreibweise des Hooks im Mesher und dem Szenenaufbau im Alttest ab.

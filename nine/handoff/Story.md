# Übergabe an Claude · Story

## Zweck

Prüfe in der lokalen Originalfassung R9-SI v0.75.0, ob eine konkrete Geste die Erinnerung einer Person verändert, wie der Kauf eines Autos abgewickelt wird und ob im friedlichen Abenteuer ein Fortschritt sichtbar wird. Der Versuch läuft getrennt von der bearbeiteten Fassung. Die Ergebnisse begründen keine Aussage über spätere Änderungen an Dorfdarstellung, Spielgefühl oder Balance.

## Reproduktion unter Windows

Aus dem Ordner R9-SI der Auslieferung in PowerShell starten. Benötigt werden Node.js, Google Chrome und Playwright. Falls das lokale Codex-Paket fehlt, PLAYWRIGHT_DIR als Umgebungsvariable auf den Ordner des npm-Pakets playwright setzen.

~~~powershell
node --check .\nine\lab\story\story.cjs
node .\nine\lab\story\story.cjs "$env:USERPROFILE\Downloads\R9-SI-v0.75.0\R9-SI-v0.75.0\R9-SI.html"
Get-Content .\nine\lab\story\messung.json -Raw -Encoding utf8 | ConvertFrom-Json
~~~

Bei einer Wiederholung zuerst die vorhandenen Nachweise in einem eigenen Ordner sichern. Gleichnamige Dateien werden überschrieben. Das Skript wartet bei laufender Leistungsmessung, um das Ergebnis der anderen Messung nicht zu beeinflussen. Es schreibt eine laufende Vorschau nach `nine/lab/story/latest.png` und den Status nach `nine/live/Story.json`.

## Testaufbau und Aussagekraft

- Eigenes temporäres Chrome-Profil in Playwright. Deutsch, 900 × 750 Pixel, offline, Multiplayer deaktiviert. Kein Zugriff auf bestehende Spielstände. Der SHA-256-Wert identifiziert den tatsächlich geöffneten Quellstand.
- Die Spiel-API erzeugt eine friedliche Überlebenswelt mit Startausrüstung und Seed 912. Diese Wahl erlaubt einen Kauf mit Kosten. Im Kreativmodus gibt es kostenlose Fahrzeuge.
- Für den kurzen Ablauf dienen Teleports, gezielte Kamerapositionen und bei Bedarf direkte UI-Aufrufe. `messung.json` protokolliert die tatsächlich verwendeten Hilfen unter `actions`. Die Felder `samples` und `persistence` enthalten Messwerte. Die feste Weltvorgabe garantiert keine identischen Bewegungen der Figuren.
- Der Test kombiniert die HTML-Oberfläche mit der 3D-Szene. Dafür erfasst Playwright das ganze Browserfenster. Eine reine Canvas-Aufnahme würde die Dialoge und das Wanderbuch auslassen. Regions- und Personenwerte getrennt prüfen. Das Inventar muss ein Brot weniger enthalten.
- Nur das Spiel darf Erfahrung verleihen. Bereitgestelltes Guthaben ist ein Eingriff für den Kaufversuch. Es sagt nichts darüber aus, wie lange man für diese Summe spielen müsste.

## Fundstellen in der unveränderten HTML-Datei

| Bereich | Zeilen |
| --- | --- |
| Erstkontakt, Familie, Ruf | 112066–112117, 112143–112164 |
| Entnahme und Reaktion | 112294–112335 |
| Persönliche Beziehung, Speicherung und Wanderbuch | 56760–56766, 173905–173956, 174042–174070 |
| Friedlicher Weg und Belohnungen | 135220–135276, 135595–135612 |
| Preis, Verkaufsdialog, Fahrzeugplatzierung | 176603–176621, 176751–176812 |
| Einsteigen und Fahrzeugzustand | 97158–97193 |

## Ergebnisse und offene Punkte

Siehe [Spielprobe und Bilder](../lab/story/Story.md), [Rohdaten](../lab/story/messung.json) und [Erstlauf](../lab/story/Erstlauf/messung.json). Chrome 158.0.8127.109, Original-SHA-256 `58531604ced771f30b42c83225a98352af75ecd4b0140c4c1847ef5bb4a180ba`. Der zweite Lauf endete mit Exitcode 0 ohne protokollierte Konsolen- oder Seitenfehler.

1. Im Erstlauf mit Ruben blieben Gabe und Bekanntschaft sichtbar. Beim anschließenden Wechsel zum Abenteuer verschwand das Texteingabefeld. Das ist zunächst ein Fehler im Testablauf. Im zweiten Lauf wurde „Abenteuer, sanft“ bereits vor der Dorfankunft aktiviert. Beim ersten Dialog mit Hanne half `openTalk`. Das Protokoll des zweiten Laufs bezeichnet diesen einen Aufruf irrtümlich als `onUse`. Der Kontakt zur Übergabe gelang per Rechtsklick. Das Kaufgespräch öffnete der Test ebenfalls über `openTalk`.
2. Im Tagebuch stehen Palmenhafen und Nova Haven zugleich. Namen in Begrüßung und Chronik mit dem Eintrag in `SG.html` ab Z. 174049 abgleichen. Vermutlich wird der interne Name ohne Umwandlung angezeigt. Für eine Korrektur zuerst die Anzeige in beiden Sprachen nachstellen.
3. Der Wechsel im persönlichen Eintrag, Hannes konkrete Erinnerung an Brot und der Anstieg des Dorfwerts von 1 auf 4 sind in derselben Sitzung belegt. `persistence.people` im Protokoll ist nicht auswertbar. Der erste Leser erwartete `pl.g`, die Datei enthält das Array `pl` mit der Geschenkezahl an Position 1 (Z. 56878, 56901). Der nachträglich korrigierte Leser nutzt `VR.Seelen.load` und wurde mit `node --check` geprüft. Als Nächstes in einem neuen Testlauf den Spielstand zusätzlich neu laden und denselben Eintrag erneut aufrufen.
4. Preis 166 bei 8 % Rabatt, Rechnung 300 − 166 = 134, ein Auto, 120 EP gespeichert. Nur das Testguthaben wurde gesetzt. Keine EP oder Rufwerte wurden direkt verändert. Das Protokoll zu `persistence.me` enthält die EP insgesamt. Die 60/90 in der Anzeige beziehen sich auf die laufende Stufe.
5. Die beiden Fahrzeugpositionen in den Messpunkten 14 und 15 ergeben 1,403 Blöcke Luftlinie. Der Wagen stand zum zweiten Messzeitpunkt bereits wieder. Für die nächste Prüfung eine gerade freie Straße wählen, den Einstieg per Rechtsklick wiederholen und mehrere Positionen während der Fahrt protokollieren. Beim Aussteigen mit V erschien zugleich der Zauberblick. Insbesondere die Eingabeverarbeitung im selben Frame kontrollieren. Die vorliegende Probe belegt weder einen generellen Tastenkonflikt noch flüssiges Fahren über längere Strecken.

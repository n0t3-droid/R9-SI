# R9-SI · WebGL 2 bei 1280 × 720

Gemessen am 2026-12-13 (UTC) mit R9-SI.html. [Messdaten und Einzelzeiten](../lab/bench/v075-reference.json)

## Median der drei Durchgänge

| Stufe | Szene | Spiel-FPS | Frames/s nach Uhr | rAF p50 (ms) | rAF p95 (ms) | p95 nach Uhr (ms) |
|---|---|---:|---:|---:|---:|---:|
| potato | Stand | 32,64 | 33,19 | 20,70 | 79,10 | 77,80 |
| potato | Flug | 34,02 | 32,53 | 20,90 | 79,30 | 82,70 |
| low | Stand | 23,23 | 25,15 | 25,00 | 116,50 | 113,00 |
| low | Flug | 21,18 | 20,30 | 33,40 | 104,10 | 111,60 |

Die Spiel-FPS ergeben sich aus den geänderten Anzeigewerten von VR.game.fps. Frames/s nach Uhr zählen Spielschleifen pro Sekunde anhand von performance.now(). Die rAF-Zeiten messen die Abstände der Zeitstempel von requestAnimationFrame. p50 bezeichnet den Median, p95 die Grenze, die 95 % der Abstände einhalten. Bei Bildzeiten sind kleinere Werte besser.

## Einzelmessungen

| Stufe | Lauf | Szene | Blöcke | Intervalle | Spiel-FPS | Frames/s nach Uhr | rAF p50 (ms) | rAF p95 (ms) | p95 nach Uhr (ms) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| potato | 1 | Stand | 0,00 | 286 | 58,07 | 47,58 | 8,40 | 41,60 | 50,30 |
| potato | 1 | Flug | 47,73 | 275 | 39,99 | 45,66 | 16,70 | 58,50 | 69,00 |
| low | 1 | Stand | 0,00 | 147 | 25,37 | 25,15 | 25,00 | 104,20 | 105,10 |
| low | 1 | Flug | 48,06 | 122 | 21,18 | 20,30 | 33,40 | 104,10 | 111,60 |
| low | 2 | Stand | 0,00 | 86 | 11,93 | 14,33 | 54,20 | 158,00 | 161,50 |
| low | 2 | Flug | 47,94 | 96 | 14,22 | 15,97 | 54,20 | 141,50 | 141,00 |
| potato | 2 | Stand | 0,00 | 201 | 32,64 | 33,19 | 20,80 | 79,10 | 77,80 |
| potato | 2 | Flug | 47,77 | 196 | 34,02 | 32,53 | 20,90 | 83,30 | 83,30 |
| potato | 3 | Stand | 0,00 | 187 | 30,68 | 31,16 | 20,70 | 87,50 | 85,00 |
| potato | 3 | Flug | 47,77 | 188 | 31,38 | 31,15 | 20,90 | 79,30 | 82,70 |
| low | 3 | Stand | 0,00 | 153 | 23,23 | 25,23 | 25,00 | 116,50 | 113,00 |
| low | 3 | Flug | 48,04 | 163 | 29,75 | 27,05 | 24,90 | 95,70 | 92,60 |

## Versuchsaufbau

- win32 10.0.26300, AMD Ryzen 7 5700G with Radeon Graphics, 16 logische Kerne
- Chrome 158.0.8127.109 ohne sichtbares Fenster, WebGL 2.0 (OpenGL ES 3.0 Chromium)
- ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)
- Node.js v24.19.0, Playwright 1.62.1, isoliertes Offline-Profil
- SHA-256 der Spiel-HTML: `58531604ced771f30b42c83225a98352af75ecd4b0140c4c1847ef5bb4a180ba`
- Kreativwelt mit Seed 75026, vgen 26. Start bei (0.5, 98, 4.5). Vier Sekunden Aufwärmen je Durchgang, dann je sechs Sekunden still und mit direkter Positionssteuerung entlang der negativen Z-Achse. Zielstrecke 48 Blöcke.
- Reihenfolge potato → low → low → potato → potato → low. Die interne Auflösung und der WebGL-Ausgabepuffer blieben bei 1280 × 720. Dynamische Auflösung war aus. Die Standardwerte der beiden Grafikstufen können abweichen.
- Registrierte JavaScript- oder Konsolenfehler (höchstens zehn): 0.

## Grenzen

Andere Fenster waren bei der Referenzmessung geöffnet. Hintergrundlast, der gemeinsame Welt- und Grafikcache, laufende Simulation und Wetter können die Ergebnisse beeinflussen. Die Stichprobe enthält weder einen Kaltstart noch einen Langzeittest. Die Figur wurde für den Kameraflug direkt positioniert. Eingabeverzögerungen und Fahrzeugphysik wurden dabei nicht geprüft.

Chrome läuft ohne sichtbares Fenster. rAF und Spielschleifen messen die Taktung des Browsers. Am Bildschirm tatsächlich präsentierte Bilder und reine GPU-Zeiten lassen sich daraus nicht ableiten. Vergleiche gelten für diese Szene und diesen Rechner.

Wiederholung mit `node benchmark.cjs "Pfad/zur/R9-SI.html" neuer-lauf`. Voraussetzung sind Chrome, Node.js und ein auflösbares Playwright-Paket. Ohne Namen verwendet das Skript einen Zeitstempel.


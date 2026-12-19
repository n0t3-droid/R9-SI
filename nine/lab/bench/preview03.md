# R9-SI · WebGL 2 bei 1280 × 720

Gemessen am 2026-12-17 (UTC) mit R9-SI.html. [Messdaten und Einzelzeiten](preview03.json)

## Median der drei Durchgänge

| Stufe | Szene | Spiel-FPS | Frames/s nach Uhr | rAF p50 (ms) | rAF p95 (ms) | p95 nach Uhr (ms) |
|---|---|---:|---:|---:|---:|---:|
| potato | Stand | 99,98 | 103,32 | 12,40 | 16,60 | 14,50 |
| potato | Flug | 113,05 | 108,82 | 8,40 | 16,70 | 16,30 |
| low | Stand | 106,44 | 105,32 | 4,30 | 20,80 | 20,00 |
| low | Flug | 102,00 | 102,89 | 4,30 | 24,90 | 20,30 |

Die Spiel-FPS ergeben sich aus den geänderten Anzeigewerten von VR.game.fps. Frames/s nach Uhr zählen Spielschleifen pro Sekunde anhand von performance.now(). Die rAF-Zeiten messen die Abstände der Zeitstempel von requestAnimationFrame. p50 bezeichnet den Median, p95 die Grenze, die 95 % der Abstände einhalten. Bei Bildzeiten sind kleinere Werte besser.

## Einzelmessungen

| Stufe | Lauf | Szene | Blöcke | Intervalle | Spiel-FPS | Frames/s nach Uhr | rAF p50 (ms) | rAF p95 (ms) | p95 nach Uhr (ms) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| potato | 1 | Stand | 0,00 | 484 | 75,46 | 80,36 | 12,60 | 21,00 | 22,80 |
| potato | 1 | Flug | 48,06 | 224 | 29,70 | 37,30 | 8,40 | 41,70 | 41,50 |
| low | 1 | Stand | 0,00 | 331 | 61,48 | 56,34 | 12,70 | 29,20 | 31,70 |
| low | 1 | Flug | 48,07 | 582 | 102,00 | 97,03 | 4,30 | 24,90 | 20,70 |
| low | 2 | Stand | 0,00 | 633 | 109,13 | 105,52 | 4,30 | 20,80 | 20,00 |
| low | 2 | Flug | 48,01 | 618 | 98,00 | 102,89 | 4,30 | 20,80 | 20,10 |
| potato | 2 | Stand | 0,00 | 621 | 99,98 | 103,32 | 12,40 | 16,60 | 14,50 |
| potato | 2 | Flug | 48,03 | 653 | 114,13 | 108,82 | 8,40 | 16,70 | 16,30 |
| potato | 3 | Stand | 0,00 | 638 | 104,25 | 106,35 | 12,40 | 12,60 | 13,90 |
| potato | 3 | Flug | 48,06 | 694 | 113,05 | 115,64 | 8,30 | 16,70 | 15,50 |
| low | 3 | Stand | 0,00 | 632 | 106,44 | 105,32 | 4,30 | 20,80 | 19,70 |
| low | 3 | Flug | 47,97 | 629 | 107,98 | 104,70 | 4,30 | 24,90 | 20,30 |

## Versuchsaufbau

- win32 10.0.26300, AMD Ryzen 7 5700G with Radeon Graphics, 16 logische Kerne
- Chrome 158.0.8127.109 ohne sichtbares Fenster, WebGL 2.0 (OpenGL ES 3.0 Chromium)
- ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)
- Node.js v24.19.0, Playwright 1.62.1, isoliertes Offline-Profil
- SHA-256 der Spiel-HTML: `4acdc074c8ca51649e0ead90143b0601951b152cc59a8d1c6d788fee6155c348`
- Kreativwelt mit Seed 75026, vgen 26. Start bei (0.5, 98, 4.5). Vier Sekunden Aufwärmen je Durchgang, dann je sechs Sekunden still und mit direkter Positionssteuerung entlang der negativen Z-Achse. Zielstrecke 48 Blöcke.
- Reihenfolge potato → low → low → potato → potato → low. Die interne Auflösung und der WebGL-Ausgabepuffer blieben bei 1280 × 720. Dynamische Auflösung war aus. Die Standardwerte der beiden Grafikstufen können abweichen.
- Registrierte JavaScript- oder Konsolenfehler (höchstens zehn): 0.

## Grenzen

Andere Fenster waren bei der Referenzmessung geöffnet. Hintergrundlast, der gemeinsame Welt- und Grafikcache, laufende Simulation und Wetter können die Ergebnisse beeinflussen. Die Stichprobe enthält weder einen Kaltstart noch einen Langzeittest. Die Figur wurde für den Kameraflug direkt positioniert. Eingabeverzögerungen und Fahrzeugphysik wurden dabei nicht geprüft.

Chrome läuft ohne sichtbares Fenster. rAF und Spielschleifen messen die Taktung des Browsers. Am Bildschirm tatsächlich präsentierte Bilder und reine GPU-Zeiten lassen sich daraus nicht ableiten. Vergleiche gelten für diese Szene und diesen Rechner.

Wiederholung mit `node benchmark.cjs "Pfad/zur/R9-SI.html" neuer-lauf`. Voraussetzung sind Chrome, Node.js und ein auflösbares Playwright-Paket. Ohne Namen verwendet das Skript einen Zeitstempel.

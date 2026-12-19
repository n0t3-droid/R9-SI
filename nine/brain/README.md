# Gehirn-Index für 9show

Der Offline-Index [index.json](index.json) verbindet Themen aus dem Gehirn **v0.77.0** mit tatsächlich vorhandenen Quellpfaden. Zugriff über `index.bySource['src/main/autos.js'] ?? []`. Die Stufe stammt aus dem Gehirn und sagt nichts über den aktuellen Testlauf aus.

| Abgleich mit dem Repository bed59f1 | Ergebnis |
| --- | ---: |
| Themen mit mindestens einem vorhandenen Verweis | 163 von 172 |
| Vorhandene Themenverweise | 737 von 738 |
| JavaScript-Dateien mit Themenverweis | 220 von 430 (51,2 %) |
| Vorhandene Pfade aus dem Codekatalog | 441 von 444 |

Für 210 JavaScript-Dateien fehlen explizite Themenverweise. Bei Fahrzeugdynamik bleibt `src/main/autos.js` zugeordnet. `src/main/fahrphysik.js` fehlt. Zwei weitere fehlende Pfade stehen nur im Codekatalog, `src/main/ortstafeln.js` und `src/shared/boden.js`.

Prüfung im Projektstamm mit `node nine/brain/test.js`. [Übergabe und Neubau](../handoff/Brain.md).

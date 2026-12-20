# 9show · Übergabe Katalog an Claude

## Umfang und Dateien

Der Katalog beschreibt Spielobjekte für Suche, Navigation und Verknüpfungen. Er enthält keine Meshes, Audiodateien oder Vorschauen. Das Spiel und seine gespeicherten IDs bleiben unverändert.

- `nine/catalog.js` ist der CommonJS-Generator. Die Funktionen `buildCatalog()` und `serialize(result)` lassen sich auch direkt aufrufen. Nur der CLI-Aufruf schreibt die JSON-Datei.
- `nine/catalog.json` ist die generierte UTF-8-Ausgabe. Änderungen immer im Generator oder in den vorgesehenen Spielregistern vornehmen.
- `nine/catalog-test.js` vergleicht den Katalog mit den echten Spielregistern und einer frischen Generierung.
- `nine/live/Catalog.json` meldet den Arbeitsstand. Die Generierung verändert den Status nicht.

## Reproduktion

Im Repository-Stamm mit Node.js ausführen. Getestet mit Node 24.19.0 unter Windows. Keine Installation oder Browserfenster erforderlich. Für den Test die Variable R9_SKIP leer lassen, damit der unabhängige Testlader alle Spielmodule lädt.

```sh
node nine/catalog.js
node nine/catalog-test.js
node -e "const c=require('./nine/catalog.json'); console.table(c.coverage.byKind); console.table(c.coverage.gaps)"
```

Der zweite Befehl prüft die vorhandene Ausgabe ohne sie neu zu schreiben. Der Generator verwendet Pfade relativ zu seiner Datei. Die Ausgabe enthält keine Zeitstempel oder lokalen Dateipfade.

## Vertrag und Entscheidungen

Version 1 liefert `{version, assets, coverage}`. Jedes Asset besitzt `id`, `name`, `kind`, `source`, `description` und `key`. Die optionale Liste `refs` enthält weitere Katalog-IDs. Quellen sind relativ zum Repository. Bei später Registrierung bezeichnet die Quelle das registrierende Modul, etwa blocks4.js, oder den Ort der zugrunde liegenden Tabelle. Deutsche Anzeigenamen für Blöcke und Modelle stammen aus NamesDE. Für andere Daten bleiben teils englische Originalnamen oder lesbare Schlüssel erhalten.

| ID | Zuordnung |
| --- | --- |
| `b:0` | `VR.R.types[0]` ist oak_log. Die Zahl ist die Typ-ID. Zum Platzieren wäre defaultState relevant. |
| `m:vm_sofa_charcoal` | Schlüssel in VR.VM.MODELS. Die Blockdarstellung besitzt eine eigene ID und ist über refs verknüpft. |
| `h:11` | Index in VR.VillageGen.plan2.CATALOGUE, Villa Nova. Grundstück, Skins und Bauplan sind verknüpft. |
| `i:banana` | Gegenstand aus VR.ITEMS, mit Texturverweis. |
| `tex:log%3Aoak` | encodeURIComponent des Atlasnamens. Der Originalname steht in key. |
| `vox:jy_cabin` | Eigenständiges Voxelmodell. registration unterscheidet runtime und source. |

IDs immer als vollständige Zeichenfolgen verarbeiten. Schlüssel können weitere Doppelpunkte enthalten. Für die Suche eine Map aus assets nach id aufbauen. Vor dem Rendern den jeweiligen kind prüfen.

Der Generator führt test/load_shared.js mit einem eigenen Loader aus. Die Spielmodule teilen sich einen isolierten Node-vm-Kontext ohne DOM und Timer. Die Reihenfolge nach items enthält zusätzlich pets, wildbond und groceries wie in build.js. Das deckt auch die 80 Ladenartikel ab. Die Main-Module stehen in registries() in Abhängigkeitsreihenfolge. Object.getOwnPropertyNames erfasst auch die im Spielcodex ausgeblendeten Gegner. In drei browsergebundenen Modulen liest der Generator Modellnamen und begrenzte Schleifen direkt aus dem Quelltext.

## Ergebnis und Grenzen

Der Test gab `6151 assets, 37 classes, 99 source files. ALL OK` aus. Enthalten sind unter anderem 2.365 Blocktypen, 411 VM-Modelle, 12 Hauspläne, 268 Items, 1.963 Atlasnamen, 21 Figurenclips, 253 weitere Voxelmodelle und 41 Effektmethoden. Die 99 Dateien sind unterschiedliche source-Werte. Die Eintragszahl zählt die verschiedenen Darstellungen eines Gegenstands separat.

Geprüft sind die Eindeutigkeit aller IDs, die Pflichtfelder, die Existenz der Quelldateien, alle refs, die Klassenstatistik, der vollständige ID-Abgleich für Blöcke, VM-Modelle, Häuser, Items, Texturen und Clips sowie die bytegleiche Neugenerierung. Ein Fehler im ersten Durchlauf betraf die Biome. VR.BIOME enthält Indizes, daher liest der Generator die Datensätze über VR.biomeByKey.

coverage.byKind enthält die Zählwerte. coverage.classes beschreibt pro Klasse count, scope, status und expected. registry bezieht sich ausschließlich auf das genannte endliche Register. family und partial haben keinen bekannten Gesamtumfang und daher expected = null. coverage.gaps enthält zehn konkrete Hinweise. Aus Seeds erzeugte Kombinationen, eigene Studio-Entwürfe, dynamische Figuren, lokale Welten, Shader-Varianten und eingebettete Effekte bleiben teilweise offen. Die 39 statisch erkannten Browser-Modelle aus journey.js, tales.js und seasons_fest.js sind nicht im Browser verifiziert. Es gab keinen Render- oder Hörtest.

## Nächste Schritte

1. Bei Änderungen an build.js die Modulreihenfolge in registries() abgleichen. Neue Klassen über group() mit überprüfbarem Umfang und bei Bedarf einer Lücke registrieren.
2. Nach Änderungen an den drei Browser-Modulen deren Schleifen und Namen mit dem Abschnitt browser in buildCatalog() vergleichen. Ein späterer Browser-Test kann die Namen gegen VR.VOXMODELS abgleichen.
3. Bei neuen Typen ergänzende ID-Prüfungen in catalog-test.js aufnehmen, beide Node-Befehle ausführen und die Unterschiede in catalog.json prüfen. Für neue IDs dauerhafte Spielschlüssel bevorzugen.

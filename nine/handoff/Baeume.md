# Vegetationsvorschau

Mit node nine/trees.cjs im Projektstamm zwei Läufe mit Seed 75026 vergleichen. Alle 22 Generatoren lieferten reproduzierbare, nichtleere Listen. Die Eiche hat 198 Zellen, die große Eiche 648.

Der Export ruft die Originalfunktionen aus core.js, flora.js und gen_common.js mit t18 auf. Jede Art startet mit eigenem identischem Zufallsstrom und freiem Raum über ebener Erde. Der vereinfachte Schreiber bildet Blocknamen und für die Platzierung relevante Materialgruppen ab. Er lässt unterirdische Teile weg. Die Ausgabe enthält keine Blockausrichtung, Texturen oder Biome. Der Verlauf eines bereits erzeugten Chunks kann durch frühere Zufallsziehungen und Nachbarblöcke abweichen.

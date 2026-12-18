# Pausen beim Spaziergang

Nach dem Laden von `nine/ai.js` setzt `NineAI.apply(1.25)` die Dauer neuer Ruhepausen auf 125 Prozent. Zulässig sind endliche Zahlen von 0,75 bis 1,5. Der Standard ist 1. Bei ungültigen Werten bleibt die Einstellung unverändert und die Funktion liefert false. `NineAI.rollback()` stellt die unmittelbar vorherige Einstellung einmalig wieder her.

In `src/main/villages.js` übernimmt jede neue Rast den dann gültigen Faktor. Eine begonnene Pause endet mit ihrem bisherigen Faktor, auch bei einer Rücknahme. Laufende Wege, Inventar und gespeicherte Erinnerungen werden durch die Einstellung nicht überschrieben. Das Modul ändert ausschließlich die Rastdauer und speichert selbst nichts.

`node nine/ai-test.cjs` prüft die Originalbedingung in einer isolierten JavaScript-Umgebung, einschließlich ermüdeter Erwachsener, ungültiger Werte und Rücknahme. Der Test bestand. Für den Sichttest dieselbe Figur bei mehreren Halten beobachten. Die Grunddauer variiert mit Müdigkeit und Zufall. Browser- und Langzeittests sind separat nötig.

# Spielstand nach KI-Rücknahme

Mit laufendem 9show-Server auf Port 9349 aus dem Repository-Stamm ausführen.

    node nine/save-test.cjs

Chrome und Playwright sind erforderlich. PLAYWRIGHT_DIR kann auf das Playwright-Modul zeigen. Der Test öffnet einen isolierten, nicht persistenten Browserkontext und prüft vor der Welterzeugung, dass keine Welt vorhanden ist.

Bestanden am 17.12.2026 mit Seed 912, Überleben, friedlich und Grafikstufe potato. Das Spiel hat IndexedDB verwendet. Der Test änderte den Rastfaktor von 0,95 auf 1,23. Danach setzte er über die Welt-API sechs Steinblöcke in zwei Reihen bei x −1 bis 1, y 84 bis 85, z 6 und fügte sieben Steine ins Inventar hinzu. Ein synthetisches Fehlerereignis mit dem Dateinamen /ai.js löste den echten Rücknahmehandler aus. Die Rastdauer kehrte auf 0,95 zurück, der Lenkfaktor blieb gleich.

Nach saveMeta und saveAll wechselte die Seite auf about:blank. Eine neu geladene Spielinstanz mit leerem Arbeitsspeicher öffnete die gespeicherte Welt aus IndexedDB. Ergebnis 6 von 6 Steinblöcken und 7 von 7 Inventarsteinen, keine unerwarteten Seitenfehler. Der Browserkontext wurde geschlossen.

Der Test deckt die Zuordnung eines benannten Skriptfehlers und das Laden nach regulärem Speichern ab. Er simuliert weder einen Browserabsturz noch einen Stromausfall. Er verwendet direkte Spiel-APIs statt Mausaktionen und prüft keine Migration beliebiger Spielversionen.

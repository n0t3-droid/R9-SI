# Versionierte Downloads unter Windows

Im Quellprojekt mit PowerShell 7.4 oder neuer, Git und GitHub CLI ausführen.

    pwsh -NoProfile -File nine/sync.ps1

Das Skript wählt den jüngsten erfolgreichen Vorschau-Push mit automatischem Offline-Paket. Mit -RunId lässt sich ein bestimmter Lauf prüfen. Mit -Destination ein anderes Stammverzeichnis wählen. Die automatische Auswahl setzt Zugriff auf die Workflow-Läufe über gh voraus.

Erst nach Prüfung von Tag, Commit, Prüfsummen, Archivinhalt, entpackten Dateien und Quellcode wird der Einstieg R9-SI aktuell.lnk im Zielordner aktualisiert. Der Standardpfad ist Downloads/R9-SI. Vorhandene Builds werden geprüft, abweichende Dateien blockieren eine Aktualisierung. Bei einem Konflikt mit lokalen Änderungen ein separates Testziel verwenden.

    pwsh -NoProfile -File nine/sync.ps1 -RunId 50534281117 -Destination .tmp_tests/Downloads

Die zweite Ausführung am selben Ziel meldet Existing True. Den zurückgegebenen Pfad mit dem Ziel der Verknüpfung vergleichen.

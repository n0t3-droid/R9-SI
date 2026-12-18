# Vorschau v0.75.1-9show.3

Aus dem Projektordner mit Node.js, Git und Windows tar nacheinander ausführen.

    node build.js
    node nine/pack.js --release
    node nine/release.cjs

Der letzte Befehl erzeugt R9-SI-v0.75.1-9show.3.zip und GitHub-v0.75.1-9show.3.zip im übergeordneten Ordner. Als Argument ist ein eigener Zielordner möglich. Vorhandene ZIPs bleiben geschützt. Ein temporärer Git-Index und ein separates Repository übernehmen die bekannten Projektdateien und Änderungen an bereits verfolgten src-Dateien. Neue src-Dateien explizit in die Dateiliste aufnehmen. Logs und Profile bleiben lokal. START.md wird mitgeliefert. Quellcode-v0.75.1-9show.3.zip enthält den vollständigen Git-Stand der Vorschau.

Der lokale Test mit temporärem Ausgabeordner prüfte beide ZIP-Inhaltslisten sowie die Bundle-Prüfung, den Import und die Commit-ID. Es gab keinen Netzwerk-Upload. Der Nutzer entpackt das GitHub-Archiv separat und startet VORSCHAU.cmd. Erst nach Bestätigung prüft das Skript die GitHub-Basis bed59f1 und die Vorschau-ID und lädt ausschließlich preview/9show-03 hoch. Das temporäre Git-Repository bleibt unter TEMP. Keine Tags oder Änderungen an main. Für eine andere Basis oder weitere Version die Konstanten und den Zielzweig anpassen.

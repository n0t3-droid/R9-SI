# Spielbericht zu R9-SI v0.75.0

Der sechsseitige Spielbericht liegt als `R9-SI-Spielbericht.pdf` neben dem Projektordner. Die Prüfung umfasst die Ausgangsversion. Aussagen über die Wirkung späterer Änderungen erfordern einen Vergleichslauf.

## Nachweise

- Die ersten vier Seiten verwenden 10 der 100 Aufnahmen aus `work/shots`. Nummern und gerundete Zeiten stammen aus `work/data/timeline.jsonl`. Die erste freie Sicht auf die Türme bei 00:45 ist ein Aufnahmezeitpunkt, keine Messung der Ladezeit.
- Seite 5 verwendet Bilder 05 und 09 aus dem [Dorfversuch](../lab/story/Story.md). Die kurze Fahrt umfasst 1,4 Blöcke. Für den Kauf wurden 300 Taler bereitgestellt. Ein vollständiger Neustart mit anschließendem Gespräch steht aus.
- Seite 6 trennt die [Referenzmessung](../lab/bench/v075-reference.md) vom [Kompatibilitätstest](../lab/qa/report.md). Die drei WebGL-Warnungen beim Flug und der abweichende Mesh-Vergleich sind getrennte Befunde.

## Nächster Vergleichslauf

1. Im Wald mit B und 2 einen Park setzen. Prüfen, ob ein Abstandshinweis während des Baus erscheint und eindeutig zugeordnet ist.
2. Im Inventar nach „Laterne“ suchen, Escape drücken und W testen. Für jeden Schritt Fokus, Suchtext und sichtbares Menü protokollieren.
3. Begrüßung und Wanderbuch auf denselben Ortsnamen prüfen. Nach einem Neustart kontrollieren, ob das Geschenk weiter vermerkt ist. Auf freier Strecke testen, ob V beim Aussteigen zugleich den Zauberblick öffnet.
4. Vor einer Änderung der Sollwerte den Mesh-Vergleich mit einem bekannten erfolgreichen Stand wiederholen.

## Dokumentprüfung

ReportLab erzeugte die PDF-Datei. Alle sechs Seiten wurden mit Poppler gerendert und visuell kontrolliert. pypdf bestätigte Seitenzahl und extrahierbare Texte. Die Quelldateien des Spiels blieben bei dieser Auswertung unverändert.

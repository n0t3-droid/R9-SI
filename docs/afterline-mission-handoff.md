# Wrong Signal – erster Kurierauftrag

Die bestehende Nova-Haven-Welt nutzt zwei Haltepunkte auf den Straßen in gen_city.js. Nach Maras Funkspruch steigt der Spieler mit E ein. Das Funkgerät nennt Himmelsrichtung und Entfernung zu Ivos Abholpunkt am Crescent (0.5, −64) und danach zur Avenue (2, −99). Zum Umschlag innerhalb von sieben Blöcken auf höchstens zwei Blöcke pro Sekunde abbremsen. Die Zifferntasten 1–3 entscheiden am Ziel über den Empfänger. Die bestehende Weltspeicherung sichert Stufe, Entscheidung und Fahrzeug.

Test: node test/afterline_mission.js. Geprüft sind Einsteigen, zu schnelle Ankunft, Abholung, Fortsetzen im neu erzeugten Controller und Abschluss für das Viertel. node test/citycars_unit.js prüft die Fahrzeugsteuerung. Funk und gespeicherter Ausgang bilden diesen ersten Prototyp. Sichtbare Kontakte, Verfolgung und die Anbindung der Entscheidung an den Straßenbahnverkehr stehen aus.

Der aktive Haltepunkt erscheint als beschriftete Raute im Spielbild. Die Projektion folgt der Kamera und blendet hinter der Kamera, in Menüs und nach Abschluss aus. Gastwelten erzeugen keinen Missionscontroller.

Chrome-Spielprobe: Startknopf angeklickt, an der Plaza erschienen (0.5, 81, -52.5), mit E eingestiegen und mit W bis z=-101.15 gefahren. Beide Haltebereiche waren auf der Straße erreichbar.

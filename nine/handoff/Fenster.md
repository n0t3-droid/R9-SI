# Fenster auf einem Bildschirm

9show-LIVE.cmd startet den lokalen Server nur bei fehlender Antwort. Separate Browserprofile für Spiel und Studio sowie die Projektdatei Village.blend kennzeichnen die zugehörigen Fenster. Erneuter Aufruf stellt sie wieder her. Das Skript misst die nutzbare Fläche des Hauptmonitors ohne Taskleiste und prüft nach dem Verschieben die tatsächlichen Fensterrechtecke. Mindestgrößen der Apps können auf kleinen Monitoren das Raster verhindern. Bei Abweichungen erscheint eine Warnung.

Test mit vorhandenen Fenstern und laufendem Server auf Port 9349. Gemessene Rechtecke in Pixeln (x, y, Breite, Höhe) waren Spiel 0,0,1152,1032, Studio 1152,0,768,516 und Blender 1152,516,768,516. Kein Überlappen. Kaltstart mit neuer Anordnung noch nicht geprüft.

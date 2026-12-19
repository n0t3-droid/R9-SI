# Lenkung im Livebetrieb

nine/physics.js als Browser-Skript laden. NinePhysics.apply(1.1) erhöht die Lenkwirkung um zehn Prozent. Nur endliche Zahlen von 0,8 bis 1,2 sind gültig. Rückgaben sind applied, deferred und rejected. Während der Fahrt bleibt der letzte gültige Wunsch in .pending, bis VR.Autos.release oder destroy den Wechsel zulässt. .value zeigt die aktive Einstellung. rollback() verwirft einen wartenden Wechsel oder setzt die letzte Änderung zurück, bei laufender Fahrt ebenfalls erst nach dem Ausstieg.

node nine/physics-test.cjs prüft die echte Autos.step-Funktion auf simuliertem Boden, Wertebereich, Ausstieg, Rücknahme und unveränderte Test-Metadaten. Keine Prüfung der persistenten Welt nach Neuladen. Nur der Lenkfaktor wird umgeschaltet. Keine Rückabwicklung gefahrener Strecken oder anderer Weltänderungen. Die Erkennung später Fehler und der Aufruf von rollback liegen beim Integrator.

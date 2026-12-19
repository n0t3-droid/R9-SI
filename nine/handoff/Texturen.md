# Vegetation mit Spieltexturen

nine/tree-view.js verwendet die Texturen aus VR.game.icons oder die Albedo aus __studioCore.texInfo() und die Tönung der Standardzustände von VR.Icons.face. Die Seiten folgen der Würfelprojektion. Pro Modell werden nur sichtbare Seiten gerendert. Ein lokaler Cache merkt sich das Material je Blockname und Seite. Nach spätestens einer Minute endet das Warten auf Texturen. Bei einem späten Start lässt sich der Baum erneut wählen. Während der Wartezeit und bei Spezialformen wie Voxelobjekten bleiben symbolische Farben sichtbar.

Die Vorschau verwendet die Blocknamen aus dem Generator, keine individuellen Rotationen, Biomtönung oder Schattensimulation. Die Grundfarbe füllt Löcher der Blätter. Dadurch bleibt die Krone dicht, auch wenn verdeckte Innenflächen ausgelassen werden.

Test im Projektstamm mit node nine/texture-test.cjs und Chrome. Das Skript lädt beide gebauten Offline-Seiten direkt aus play. In Studio und Spiel erschienen für tree:oak jeweils 190 sichtbare texturierte Flächen. Auch nach dem Ausblenden der Krone blieben texturierte Flächen erhalten. Screenshots unter ../Texturen-R9-SI-Studio.png und ../Texturen-R9-SI.png. Die generierte Fassung in panel.js entsteht über node nine/tree-build.cjs.

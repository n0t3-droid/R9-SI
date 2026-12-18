# Village · Übergabe an Claude

## Umfang und Stand

[Renderer](../village.js) und [Status](../live/Village.json) gehören zum Village-Auftrag. Diese Datei enthält die Übergabe. Die Vorschau läuft eigenständig und offline mit Canvas 2D. Alle Formen und Animationen entstehen im Skript. Es gibt keine Asset-Dateien, Netzaufrufe, zusätzlichen Laufzeitpakete oder Änderungen an der Spielwelt. Die Einbindung in Studio und Spiel liegt beim Hauptchat.

## Integration

Im Host die Datei als klassisches Skript laden. Beispiel für eine HTML-Seite unter `nine/`

```html
<canvas id="village" style="display:block;width:100%;height:420px;touch-action:pan-y"></canvas>
<script src="./village.js"></script>
<script>
  const view = window.NineVillage.mount(document.querySelector('#village'), {
    time: .43, quality: 'balanced', focus: 'all', paused: false
  });
  // Beispiele für Ereignisse im Host
  // view.set({ time: 0, focus: 'house', angle: .53, zoom: 1 });
  // view.set({ explode: true, paused: true });
  // view.destroy();
</script>
```

Eine Instanz pro Canvas vorsehen. Der Renderer besitzt den 2D-Kontext und setzt die Puffergröße nach der CSS-Größe. Für das Spiel ein separates Canvas neben dem WebGL-Canvas verwenden. Bei verborgenen Tabs des Studios über `set({paused:true})` pausieren. Vor Entfernen oder erneutem Mounten `destroy()` aufrufen. Das letzte Bild bleibt sichtbar. Wiederholtes Zerstören und spätere Aufrufe von `set` sind wirkungslos.

| Option | Standard | Verhalten |
|---|---|---|
| time | 0.43 | Normierter Tageszeitpunkt. 0 und 1 Mitternacht, 0.25 und 0.75 Dämmerung, 0.5 Mittag. Der Host steuert die Tageszeit. |
| quality | balanced | potato, low, balanced, high, ultra. Maximale lange Rasterkante in Pixeln 520, 760, 1080, 1440, 1920. Angestrebte Obergrenzen in Bildern pro Sekunde 12, 20, 30, 40, 60. |
| paused | false | Stoppt die Animationsuhr. Steuerung und Größenanpassung bleiben aktiv. |
| explode | false | Boolescher Wert oder Zahl von 0 bis 1. Spreizt Teile um den lokalen Ursprung jedes Modells. |
| angle | 0.53 | Kamerawinkel in Radiant. Horizontal ziehen dreht direkt auf dem Canvas. |
| zoom | 1 | Faktor von 0.3 bis 4. Große Werte erlauben gezielten Anschnitt. |
| focus | all | all zeigt das Dorf. house, tree, villager, car und animal zeigen je ein Modell auf einem Sockel. |

`set` akzeptiert Teiländerungen und zeichnet synchron neu. Nur geänderte Felder übergeben, da ein erneut gesendeter Winkel eine vorherige manuelle Drehung überschreibt.

## Aufbau und Entscheidungen

- `box` projiziert Quader mit Y nach oben. `face` zeichnet die sichtbaren Flächen zeilenweise in ein wiederverwendetes Pixelarray. Der Float32-Tiefenpuffer löst Verdeckungen auch bei Vierteldrehungen auf. Das Farbformat setzt eine Little-Endian-Plattform voraus.
- `sky`, `paint` und die Lichtschleife in `render` steuern Verlauf, Sterne, Berge, Mond oder Sonne und Leuchten. Ein lokaler Startwert hält die Landschaft stabil. Lichtschein und Bodenschatten sind stilisierte Näherungen. Auf potato entfallen unter anderem Lichtschein, Sterne und Rauch.
- `land` enthält Insel und Straße. `model` setzt Ursprung, Einzelansicht und Explosionsfaktor. `cottage`, `appleTree`, `car`, `villager` und `dog` enthalten die einzelnen Bauteile. Das Auto pendelt auf der Straße und fährt auch rückwärts. Die Einzelansicht hält das Fahrzeug mittig. Bewegungen sind Vorschauanimationen ohne Physik oder KI.
- `tick` nutzt requestAnimationFrame und begrenzt große Zeitsprünge. `resize` reagiert über ResizeObserver. Die Ausgabe verwendet CSS-Pixel, bei reduzierter Auflösung wird die Szene pixelgenau hochskaliert. Das verhindert Größenrückkopplung bei hoher Pixeldichte. Der Renderer zeichnet die Szene auf der CPU neu. Die Bildraten sind Ziele, keine gemessenen Garantien.

## Reproduktion und Ergebnisse

Im Repository-Stamm mit Node und PowerShell ausführen. Für den Browsertest werden Playwright und dessen Headless Chromium benötigt. Die lokale Codex-Installation wird, falls vorhanden, über einen relativen Pfad verwendet. Andernfalls muss Node `playwright` auflösen können. Der Test läuft ohne Fenster und schreibt keine Dateien.

```powershell
node --check nine/village.js
if (Test-Path "$HOME/.agents/skills/playwright/node_modules/playwright") {
  $env:PW = Resolve-Path -Relative "$HOME/.agents/skills/playwright/node_modules/playwright"
}
@'
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PW || 'playwright');
(async () => {
  const b = await chromium.launch({ headless: true });
  try {
    const p = await b.newPage({ deviceScaleFactor: 2 });
    const errors = [];
    p.on('pageerror', e => errors.push(String(e)));
    await p.setContent('<canvas style="width:800px;height:480px"></canvas>');
    await p.addScriptTag({ path: 'nine/village.js' });
    const ok = await p.evaluate(async () => {
      const c = document.querySelector('canvas');
      const v = NineVillage.mount(c, { paused: true });
      const snap = () => c.toDataURL();
      const wait = () => new Promise(resolve => setTimeout(resolve, 220));
      const day = snap();
      await wait();
      if (day !== snap()) return 'pause';
      v.set({ time: 0 });
      if (day === snap()) return 'night';
      for (const quality of ['potato','low','balanced','high','ultra']) {
        const pictures = new Set();
        for (const focus of ['all','house','car','tree','animal','villager']) {
          v.set({ quality, focus, angle: -0.5, explode: true, zoom: 0.9 });
          pictures.add(snap());
        }
        if (pictures.size !== 6) return quality;
      }
      v.set({ paused: false, focus: 'all', explode: false });
      const before = snap();
      await wait();
      if (snap() === before) return 'animation';
      v.destroy();
      v.destroy();
      const last = snap();
      v.set({ time: 0.5 });
      await wait();
      return last === snap() ? 'OK' : 'destroy';
    });
    assert.equal(ok, 'OK');
    assert.deepEqual(errors, []);
    console.log('Village OK');
  } finally { await b.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
'@ | node
```

Am 13.12.2026 bestanden die Syntaxprüfung und dieser Test mit Ausgabe `Village OK`. Alle fünf Stufen lieferten jeweils sechs verschiedene Fokusbilder. Der Test prüft außerdem Pause, Tageswechsel, Animation, Abbau und Browserfehler. In separaten Headless-Durchläufen wurden Tages- und Nachtbilder sowie die sechs Ansichten, Explosionsdarstellung und mehrere Winkel visuell geprüft. Pointer-Drag, Zoom, Resize, intrinsische Größe bei Pixeldichte 2 und alle fünf Stufen bei 1280 × 720 wurden geprüft. Der zuerst angeschnittene Hundesockel ist nach der Korrektur vollständig sichtbar. Keine Seitenfehler in diesen Durchläufen.

## Nächste Schritte

1. Im fertigen Studio und Spiel den tatsächlichen Script-Pfad und die CSS-Größe kontrollieren. Die eigenständige Testseite deckt das Layout und die Lebensdauer der Host-Panels nicht ab.
2. Beim Wechsel der Panels die Pause und beim Schließen den Abbau prüfen. Der Host sollte keine zweite Drehgeste für dasselbe Canvas registrieren.
3. Falls das CPU-Budget knapp ist, zuerst Bildzeiten auf dem Zielgerät messen. Für eine spätere Optimierung können Landschaft und Haus bei unveränderter Ansicht mit ihrem Tiefenpuffer zwischengespeichert werden. Rauch und Lichtschein müssen dabei beweglich bleiben.

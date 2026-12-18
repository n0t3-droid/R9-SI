# QA-Übergabe für Claude

## Auftrag und Stand

Sieben bestehende Node-Kompatibilitätstests für R9-SI im Branch `feature/9show` ausführen und Abweichungen untersuchen. Stand vom 13.12.2026 bei `bed59f1`, Windows, Node.js v24.19.0. **Die Prüfung ist abgeschlossen. Sechs Tests bestanden, der Mesh-Vergleich bleibt offen.**

- [nine/lab/qa/report.md](../lab/qa/report.md) enthält die Einzelzeiten, Exitcodes, Hashes und den Kontrollvergleich.
- [nine/live/QA.json](../live/QA.json) zeigt den Arbeitsstatus. `done` bedeutet, dass der Bericht vorliegt.
- `nine/handoff/QA.md` ist diese Übergabe.

Es wurden keine Quellen, Tests, Snapshots oder Sollwerte verändert. Kein Build, Browserlauf, Commit oder Push. Die Diagnose verwendete nur temporäre Node-Prozesse.

## Reproduktion

Aus dem Repository-Stamm in PowerShell mit unverändertem Checkout und ohne gesetztes `R9_SKIP` starten. Jeder Test läuft in einem eigenen Prozess. Die Schleife fährt trotz eines Fehlers fort.

```powershell
git rev-parse HEAD
git status --short -- src test
node --version
foreach ($name in 'id_snapshot','lang','gen_same','mesh_same','light_same','roads','wohnen') {
    node "test/$name.js"
    Write-Output "$name Exit $LASTEXITCODE"
}
```

`id_snapshot`, `lang`, `gen_same`, `light_same`, `roads` und `wohnen` lieferten Exit 0. `mesh_same` lieferte wiederholt Exit 1 mit `a30b13a964` (classic) und `69d28e2768` (seamless). Bei `wohnen` blieb ein japanisches Beispiel trotz bestandener Quote falsch klassifiziert.

Der folgende Kontrolllauf lässt nur im Kindprozess die Registrierung von `road_blocks` aus. Die normale Umgebung bleibt unverändert.

```powershell
node -e "const r=require('node:child_process').spawnSync(process.execPath,['test/mesh_same.js'],{env:{...process.env,R9_SKIP:'road_blocks'},stdio:'inherit'});process.exit(r.status ?? 1)"
```

## Befund und nächste Schritte

1. `test/load_shared.js` lädt `src/shared/road_blocks.js` vor `blocks4`. Der Block registriert die Textur `asphalt_line`. Auch ohne ihn scheitern beide Vergleiche. Der reguläre Lauf lädt keine Module aus `nine/`. Die Abweichung ist bereits mit dem unveränderten Bestand reproduzierbar.
2. Für den Detailvergleich in zwei getrennten Node-Prozessen nach dem Laden von `test/load_shared.js` die Rückgaben von `VR.meshSection` im Speicher kopieren. Pro Stil und Abschnitt `opaque`, `cutout`, `trans`, `vx`, `vxFar` und `vis` vergleichen. Laut `src/shared/mesher.js` enthält jedes achte Wort ab Index 3 die Texturschicht in den unteren 12 Bits. Der Vergleich mit und ohne Straßenblock isoliert 3.300 geänderte Texturindizes pro Stil.
3. Der lokale Git-Klon ist flach. Als Nächstes einen nachweislich grünen Stand mit den Sollwerten aus `test/mesh_same.js` beschaffen. Dessen Datenströme und Texturzuordnung mit dem aktuellen Stand pro Abschnitt vergleichen. Erst nach Klärung der beabsichtigten Änderungen über neue Sollwerte entscheiden. Ein blindes Aktualisieren würde die ungeklärte Abweichung verdecken.
4. Nach einer Korrektur alle sieben Tests wiederholen. Die neue 9show-Integration benötigt eine separate Prüfung, da dieser Lauf nur die bestehenden Node-Tests abdeckt.

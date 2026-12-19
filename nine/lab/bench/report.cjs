'use strict';
const fs = require('node:fs');
const path = require('node:path');
function report(file) {
  const d=JSON.parse(fs.readFileSync(file,'utf8'));
  if (!file.endsWith('.json') || !d.finished || d.runs.length!==12) throw Error('Vollständige JSON-Messung mit 12 Reihen erforderlich');
  const fmt=n=>n.toFixed(2).replace('.',',');
  const group=(p,m)=>d.runs.filter(r=>r.preset===p&&r.moving===m);
  const median=(rows,key)=>fmt(rows.map(r=>r[key]).sort((a,b)=>a-b)[1]);
  const phase=m=>m?'Flug':'Stand';
  const lines=[
    '# R9-SI · WebGL 2 bei 1280 × 720',
    '',
    'Gemessen am '+d.started.slice(0,10)+' (UTC) mit '+d.game+'. [Messdaten und Einzelzeiten]('+path.basename(file)+')',
    '',
    '## Median der drei Durchgänge',
    '',
    '| Stufe | Szene | Spiel-FPS | Frames/s nach Uhr | rAF p50 (ms) | rAF p95 (ms) | p95 nach Uhr (ms) |',
    '|---|---|---:|---:|---:|---:|---:|'
  ];
  for (const p of ['potato','low']) for (const m of [false,true]) {
    const rows=group(p,m);
    if(rows.length!==3)throw Error('Fehlende Teilmessung');
    lines.push('| '+[p,phase(m),...['gameFps','gameHz','p50','p95','wallP95'].map(k=>median(rows,k))].join(' | ')+' |');
  }
  lines.push('',
    'Die Spiel-FPS ergeben sich aus den geänderten Anzeigewerten von VR.game.fps. Frames/s nach Uhr zählen Spielschleifen pro Sekunde anhand von performance.now(). Die rAF-Zeiten messen die Abstände der Zeitstempel von requestAnimationFrame. p50 bezeichnet den Median, p95 die Grenze, die 95 % der Abstände einhalten. Bei Bildzeiten sind kleinere Werte besser.',
    '',
    '## Einzelmessungen',
    '',
    '| Stufe | Lauf | Szene | Blöcke | Intervalle | Spiel-FPS | Frames/s nach Uhr | rAF p50 (ms) | rAF p95 (ms) | p95 nach Uhr (ms) |',
    '|---|---:|---|---:|---:|---:|---:|---:|---:|---:|');
  for(const r of d.runs) lines.push('| '+[r.preset,r.run,phase(r.moving),fmt(r.distance),r.n,...[r.gameFps,r.gameHz,r.p50,r.p95,r.wallP95].map(fmt)].join(' | ')+' |');
  lines.push('','## Versuchsaufbau','',
    '- '+d.platform+', '+d.cpu.trim()+', '+d.logicalCores+' logische Kerne',
    '- Chrome '+d.chrome+' ohne sichtbares Fenster, '+d.webgl,
    '- '+d.gpu,
    '- Node.js '+d.node+', Playwright '+d.playwright+', isoliertes Offline-Profil',
    '- SHA-256 der Spiel-HTML: `'+d.sha256+'`',
    '- Kreativwelt mit Seed '+d.seed+', vgen '+d.vgen+'. Start bei ('+d.config.start.join(', ')+'). Vier Sekunden Aufwärmen je Durchgang, dann je sechs Sekunden still und mit direkter Positionssteuerung entlang der negativen Z-Achse. Zielstrecke 48 Blöcke.',
    '- Reihenfolge '+d.config.order.join(' → ')+'. Die interne Auflösung und der WebGL-Ausgabepuffer blieben bei 1280 × 720. Dynamische Auflösung war aus. Die Standardwerte der beiden Grafikstufen können abweichen.',
    '- Registrierte JavaScript- oder Konsolenfehler (höchstens zehn): '+d.errors.length+'.',
    '','## Grenzen','',
    'Andere Fenster waren bei der Referenzmessung geöffnet. Hintergrundlast, der gemeinsame Welt- und Grafikcache, laufende Simulation und Wetter können die Ergebnisse beeinflussen. Die Stichprobe enthält weder einen Kaltstart noch einen Langzeittest. Die Figur wurde für den Kameraflug direkt positioniert. Eingabeverzögerungen und Fahrzeugphysik wurden dabei nicht geprüft.',
    '',
    'Chrome läuft ohne sichtbares Fenster. rAF und Spielschleifen messen die Taktung des Browsers. Am Bildschirm tatsächlich präsentierte Bilder und reine GPU-Zeiten lassen sich daraus nicht ableiten. Vergleiche gelten für diese Szene und diesen Rechner.',
    '','Wiederholung mit `node benchmark.cjs "Pfad/zur/R9-SI.html" neuer-lauf`. Voraussetzung sind Chrome, Node.js und ein auflösbares Playwright-Paket. Ohne Namen verwendet das Skript einen Zeitstempel.','');
  fs.writeFileSync(file.slice(0,-5)+'.md',lines.join('\n'));
}
module.exports=report;
if(require.main===module)report(process.argv[2]);

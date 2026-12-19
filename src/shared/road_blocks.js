// ============================================================================
// v0.75 · the blocks of the country roads (gen_roads.js), our own:
//   asphalt_line       Fahrbahnmarkierung: asphalt with white road paint on top (the edge lines, the dashed centre line).
//                      Smooth ground like asphalt itself (o.smooth): in Nahtlos a road's one-block steps are drawn and
//                      driven as ramps, the paint with them
// Registered LATE — one VR.BL.late push after every older pack (v-flora's clover is the block before them): build.js
// puts this file right before blocks4 after flora_blocks (CONTRIBUTING.md rule 1, test/id_snapshot.js).
// Textures: src/main/tex_roads.js.
// ============================================================================
(function (VR) {
  'use strict';
  if (!VR.BL || (VR.R && VR.R.T)) return;
  VR.BL.late = VR.BL.late || [];
  VR.BL.late.push(function () {
    const R = VR.R, T = R.tex, def = VR.BL.def || R.def, G = VR.BL.G || {};
    if (!def || R.byName.asphalt_line || !R.byName.clover) return;
    const stone = { cat: 'build', group: G.STRUCT || G.STONE, sound: 'stone', tool: 'pick', needTool: true, tier: 1, hard: 1.5, blast: 6 };
    const line = { top: T('asphalt_line'), bottom: T('asphalt'), side: T('asphalt') };
    def('asphalt_line', Object.assign({ display: 'Asphalt · Road Marking', tex: line, wiki: 'Asphalt', smooth: true }, stone));
  });
})(VR);

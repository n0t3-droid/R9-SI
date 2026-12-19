'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { convert, build } = require('./build');
const read = file => fs.readFileSync(path.join(__dirname, file));

// Load the same block colour table the Studio tests use, without a browser.
global.window = global.self = global;
const VR = require('../../test/load_shared');
const tex = require('../../test/tex_avg');
window.__studioCore = { texInfo: () => tex.texInfo };
require('../../src/studio/colors');
require('../../src/shared/schem');
delete window.__studioCore;
const { Schem, BlockColors } = VR;
assert(BlockColors.ready());
const { KEEP } = Schem;

function fixtures() {
  const mesh = {
    vertices: [0,0,0, 4,0,0, 0,2,0], faces: [0,1,2], color: '#000000',
    matrix: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
  };
  const scene = (...meshes) => ({ version: 1, frame: 1, meshes });
  const quality = { edge: 8, colors: 2 };
  const flat = convert(scene(mesh),quality);
  const { sx, sy, sz, blocks } = flat.grid;
  assert.deepEqual([sx,sy,sz],[8,1,4]);
  assert.equal(blocks[0],1);
  assert.equal(blocks[7],KEEP); // Outside the triangle, inside its bounds.
  assert.equal(blocks[31],1); // Blender -Y faces +Z in the Studio.
  assert.deepEqual(flat.palette[1],[0,0,0]);
  const top = { ...mesh, color: '#ff00ff',
    matrix: [0,.5,0,0, -1,0,0,0, 0,0,1,0, 4,0,2,1] };
  const { grid, palette } = convert(scene(mesh,top),quality);
  assert.deepEqual([grid.sx,grid.sy,grid.sz],[8,4,4]);
  assert.equal(grid.blocks[3*32],KEEP);
  assert.deepEqual(palette[grid.blocks[3*32+7]],[255,0,255]);
  const overlap = convert(scene(mesh,{ ...mesh, color: '#ff00ff' }),quality);
  assert.equal(overlap.voxels,flat.voxels);
  assert.deepEqual(overlap.palette[1],[255,0,255]);
  const tiny = { ...mesh, vertices: [0,0,0, .001,0,0, 0,.001,0], color: '#ffaa00' };
  const accent = convert(scene(mesh,tiny),quality);
  assert.deepEqual(accent.palette[accent.grid.blocks[24]],[255,170,0]);
  assert.throws(() => convert(scene({ ...mesh, faces: [0,1,3] }),quality), /Invalid mesh/);
  assert.throws(() => convert(scene({ ...mesh, vertices: [0,0,0,1,1,1,2,2,2] }),quality), /non-degenerate/);
  assert.throws(() => convert(scene(mesh),{ ...quality, edge: 257 }), /VOX edge/);
  assert.throws(() => convert(scene(mesh),{ ...quality, colors: 256 }), /Palette/);
  assert.throws(() => convert(scene({ ...mesh,vertices: [0,0,0,1,0,0,0,1,1] }),
    { edge: 160, colors: 1 }), /Studio grid limit/);
}

async function main() {
  fixtures();
  const source = read('../art/manifest.json'), scene = JSON.parse(source);
  const { files, report } = build(source);
  assert.deepEqual(report,JSON.parse(read('report.json')));
  assert.equal(files.length,3);
  let previous = 0;
  for (const { info, bytes } of files) {
    const disk = read(info.file);
    assert(disk.equals(bytes),info.file + ' differs from rebuild');
    assert.equal(disk.toString('ascii',0,4),'VOX ');
    assert.equal(disk.readUInt32LE(4),150);
    assert.equal(disk.readUInt32LE(16),disk.length-20);
    assert.deepEqual([32,36,40].map(offset => disk.readUInt32LE(offset)),[info.sx,info.sz,info.sy]);
    assert.equal(disk.readUInt32LE(56),info.voxels);
    assert(info.voxels > previous && info.sx*info.sy*info.sz <= 4_000_000);
    previous = info.voxels;
    const { grid, palette } = convert(scene,info);
    const keys = palette.map(c => c && c.join(','));
    assert.equal(keys.length-1,info.colors);
    // Compare every cell and RGB value, including untouched KEEP cells.
    const decoded = await Schem.read(info.file,disk,(...rgb) => {
      const index = keys.indexOf(rgb.join(','));
      assert(index > 0);
      return index;
    });
    assert.equal(decoded.format,'vox');
    assert.deepEqual([decoded.sx,decoded.sy,decoded.sz],[grid.sx,grid.sy,grid.sz]);
    assert.deepEqual(decoded.blocks,grid.blocks);
    // Repeat through the Werkbank's actual nearest-block callback.
    const imported = await Schem.read(info.file,disk,(r,g,b) => BlockColors.nearest(r,g,b,'all'));
    const states = new Set();
    let occupied = 0;
    for (const s of imported.blocks) if (s !== KEEP) {
      assert(s > 0 && VR.R.types[VR.R.T.type[s]]);
      states.add(s);
      occupied++;
    }
    assert.equal(occupied,info.voxels);
    assert(states.size > 1);
    console.log(info.file, occupied, 'voxels,', info.paletteSize, 'RGB colors,', states.size, 'R9 states');
    if (process.argv.includes('--preview')) require('./preview')(imported,info.name,VR);
  }
  console.log('PASS geometry, limits, deterministic rebuild, R9 VOX round trip and Studio block mapping');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

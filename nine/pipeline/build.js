'use strict';
// node nine/pipeline/build.js — Blender manifest v1 → one MagicaVoxel model per quality.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const local = name => path.join(__dirname, name);
const levels = [
  { name: 'low', edge: 64, colors: 16 },
  { name: 'medium', edge: 128, colors: 32 },
  { name: 'high', edge: 208, colors: 64 }
];

// Reuse the Studio's VOX writer and perceptual colour conversion without loading a world.
const VR = { R: {} };
const context = vm.createContext({ VR, TextDecoder, TextEncoder, window: { __studioCore: {} } });
for (const file of ['shared/schem.js', 'studio/colors.js']) {
  vm.runInContext(fs.readFileSync(local('../../src/' + file), 'utf8'), context, { filename: file });
}

function prepare(manifest, edge) {
  if (manifest?.version !== 1 || !Array.isArray(manifest.meshes) || !manifest.meshes.length)
    throw Error('Expected Blender manifest v1 with meshes');
  if (!Number.isInteger(edge) || edge < 1 || edge > 256) throw Error('VOX edge must be 1..256');
  const lo = [Infinity, Infinity, Infinity], hi = lo.map(x => -x);
  const meshes = manifest.meshes.map(({ vertices: v, faces, matrix: m, color }, id) => {
    const valid = a => Array.isArray(a) && a.length && a.every(Number.isFinite);
    if (!valid(v) || v.length % 3 || !valid(m) || m.length !== 16 ||
        m[3] || m[7] || m[11] || m[15] !== 1 || !/^#[\da-f]{6}$/i.test(color) ||
        !Array.isArray(faces) || !faces.length || faces.length % 3 ||
        !faces.every(i => Number.isInteger(i) && i >= 0 && i < v.length / 3))
      throw Error('Invalid mesh ' + id);
    const points = [];
    for (let i = 0; i < v.length; i += 3) {
      // The exporter stores column-major world matrices. Studio axes are X, Z, -Y.
      const axis = j => v[i]*m[j] + v[i+1]*m[j+4] + v[i+2]*m[j+8] + m[j+12];
      points.push([axis(0), axis(2), -axis(1)]);
    }
    for (const index of faces) for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j], points[index][j]);
      hi[j] = Math.max(hi[j], points[index][j]);
    }
    return { points, faces, rgb: parseInt(color.slice(1), 16) };
  });
  const spans = hi.map((x, i) => x - lo[i]);
  const scale = edge / Math.max(...spans);
  if (!Number.isFinite(scale) || scale <= 0) throw Error('Invalid world bounds');
  const dims = spans.map(x => Math.max(1, Math.ceil(x * scale - 1e-9)));
  if (dims[0] * dims[1] * dims[2] > 4_000_000) throw Error('Exceeds Studio grid limit');
  for (const { points } of meshes) for (const p of points)
    for (let j = 0; j < 3; j++) p[j] = (p[j] - lo[j]) * scale;
  return { meshes, dims };
}

const diff = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

// Separating axis test for a triangle and a unit cube. The bounding range covers
// the three grid axes. Project once per triangle for the ten remaining axes.
function raster(a, b, c, dims, cells, value) {
  const ab = diff(b,a), bc = diff(c,b), ca = diff(a,c);
  const n = cross(ab,bc);
  if (!dot(n,n)) return;
  const planes = [];
  function project(axis) {
    const [x,y,z] = axis;
    const r = (Math.abs(x)+Math.abs(y)+Math.abs(z)) * 0.5;
    if (!r) return;
    const u = dot(a,axis), v = dot(b,axis), w = dot(c,axis);
    planes.push([x,y,z,Math.min(u,v,w)-r-1e-9,Math.max(u,v,w)+r+1e-9]);
  }
  project(n);
  for (const [x,y,z] of [ab,bc,ca]) {
    project([0,z,-y]); project([-z,0,x]); project([y,-x,0]);
  }
  // An exact grid boundary belongs to its upper cell, except at the outer edge.
  const cell = (v,j) => Math.min(dims[j]-1, Math.max(0, Math.floor(v)));
  const min = a.map((v,j) => cell(Math.min(v,b[j],c[j]),j));
  const max = a.map((v,j) => cell(Math.max(v,b[j],c[j]),j));
  for (let y=min[1]; y<=max[1]; y++) for (let z=min[2]; z<=max[2]; z++) {
    next: for (let x=min[0]; x<=max[0]; x++) {
      const i = (y*dims[2]+z)*dims[0]+x;
      if (cells[i] === value) continue;
      for (const p of planes) {
        const d = p[0]*(x+.5) + p[1]*(y+.5) + p[2]*(z+.5);
        if (d < p[3] || d > p[4]) continue next;
      }
      cells[i] = value;
    }
  }
}

function reducePalette(hist, limit) {
  // Start with the dominant colour, then prefer distant hues while retaining
  // small accents. Numeric order breaks ties. Representatives are original RGBs.
  const entries = [...hist].sort(([a],[b]) => a-b).map(([key,count]) => {
    const rgb = [key >> 16, (key >> 8) & 255, key & 255];
    return { key, rgb, lab: VR.BlockColors.toLab(...rgb), count, distance: Infinity, score: count };
  });
  const palette = [null]; // index zero is reserved
  while (palette.length <= Math.min(limit,entries.length)) {
    const best = entries.reduce((a,b) => b.score > a.score ? b : a);
    palette.push(best.rgb);
    for (const e of entries) {
      const [l,a,b] = diff(e.lab,best.lab);
      const d = .7*l*l + a*a + b*b;
      if (d < e.distance) {
        e.distance = d;
        e.index = palette.length-1;
        e.score = d * Math.log2(1+e.count);
      }
    }
  }
  return { palette, indices: new Map(entries.map(e => [e.key,e.index])) };
}

function convert(manifest, { edge, colors }) {
  if (!Number.isInteger(colors) || colors < 1 || colors > 255) throw Error('Palette must be 1..255');
  const { meshes, dims } = prepare(manifest, edge);
  const [sx,sy,sz] = dims;
  const cells = new Uint32Array(sx*sy*sz);
  for (const { points, faces, rgb } of meshes) {
    for (let i=0; i<faces.length; i+=3)
      raster(points[faces[i]], points[faces[i+1]], points[faces[i+2]], dims, cells, rgb+1);
  }
  const hist = new Map();
  let voxels = 0;
  for (const v of cells) if (v) {
    hist.set(v-1, (hist.get(v-1) || 0)+1);
    voxels++;
  }
  if (!voxels) throw Error('No non-degenerate triangles');
  const { palette, indices } = reducePalette(hist,colors);
  const blocks = new Uint16Array(cells.length).fill(VR.Schem.KEEP);
  for (let i=0; i<cells.length; i++) if (cells[i]) blocks[i] = indices.get(cells[i]-1);
  const grid = { sx, sy, sz, blocks };
  const bytes = Buffer.from(VR.Schem.writeVox(grid, i => palette[i]));
  return { grid, palette, bytes, voxels, sourceColors: hist.size };
}

const hash = b => createHash('sha256').update(b).digest('hex');
function build(source) {
  const scene = JSON.parse(source);
  const files = levels.map(level => {
    const { grid, palette, bytes, voxels, sourceColors } = convert(scene,level);
    const file = 'Village-' + level.name + '.vox';
    const { sx, sy, sz } = grid;
    return { bytes, info: { file, ...level, sx, sy, sz, voxels, sourceColors,
      paletteSize: palette.length-1, bytes: bytes.length, sha256: hash(bytes) } };
  });
  const report = { manifestSha256: hash(source), frame: scene.frame, meshes: scene.meshes.length,
    triangles: scene.meshes.reduce((n,m) => n + m.faces.length/3,0), levels: files.map(f => f.info) };
  return { files, report };
}

if (require.main === module) {
  const { files, report } = build(fs.readFileSync(local('../art/manifest.json')));
  for (const { info, bytes } of files) fs.writeFileSync(local(info.file), bytes);
  fs.writeFileSync(local('report.json'), JSON.stringify(report,null,2)+'\n');
  console.table(report.levels.map(({file,sx,sy,sz,voxels,paletteSize,bytes}) =>
    ({file,sx,sy,sz,voxels,paletteSize,bytes})));
}

module.exports = { convert, build, levels };

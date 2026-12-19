'use strict';
// Optional visual check from the imported R9 states. Node 22.2+ provides crc32.
const fs = require('node:fs');
const path = require('node:path');
const { deflateSync, crc32 } = require('node:zlib');
require('../../src/shared/isopic');

function uint(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(tag, data) {
  const body = Buffer.concat([Buffer.from(tag), data]);
  return Buffer.concat([uint(data.length), body, uint(crc32(body))]);
}

function png({ w, h, data }) {
  const rows = Buffer.alloc(h*(1+w*4));
  for (let y=0; y<h; y++) rows.set(data.subarray(y*w*4,(y+1)*w*4),1+y*(1+w*4));
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(w),uint(h),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(rows)),
    chunk('IEND',Buffer.alloc(0))
  ]);
}

module.exports = function preview({ sx, sy, sz, blocks }, name, VR) {
  // Rotate just the camera view to see the house front from +X, +Z.
  const view = { sx: sz, sy, sz: sx, blocks: new Uint16Array(blocks.length) };
  for (let y=0; y<sy; y++) for (let z=0; z<sz; z++) for (let x=0; x<sx; x++)
    view.blocks[(y*sx+sx-1-x)*sz+z] = blocks[(y*sz+z)*sx+x];
  const img = VR.IsoPic.render(view, 900, 720, VR.BlockColors.colorOf, { pad: 12, noEdges: true });
  fs.writeFileSync(path.join(__dirname, 'Studio-'+name+'.png'),png(img));
};

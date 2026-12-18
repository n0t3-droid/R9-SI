// 9show | A small, self-contained orthographic voxel stage.
(function (root) {
  'use strict';
  const tiers = ['potato', 'low', 'balanced', 'high', 'ultra'];
  const sizes = { all: 0, house: 9, tree: 8, car: 5.4, villager: 3.65, animal: 3.05 };
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const tau = Math.PI * 2;
  const { sin, cos, abs, floor, ceil } = Math;

  function mount(canvas, options) {
    const output = canvas.getContext('2d');
    const stage = canvas.ownerDocument.createElement('canvas');
    let ctx = output;
    const layer = canvas.ownerDocument.createElement('canvas');
    const ink = layer.getContext('2d');
    let width, height, image, pixels, depth, unit, mid, lift;
    let angle = .53, time = .43, zoom = 1, focus = 'all', tier = 2;
    let paused = false, exploded = 0, clock = 0, dead = false;
    let sun, dusk, sn, cs, seed, originX, originZ, base, spread;
    const pitch = .465, up = Math.sqrt(1 - pitch * pitch);
    const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const lights = [];

    // Shaded faces use packed RGBA so even the low tier needs no GPU context.
    function paint(rgb, light, emission) {
      const k = light * (.39 + .61 * sun) + emission * (1 - sun);
      const r = Math.min(255, (rgb >> 16) * k + (dusk * 28 + 3) * light);
      const g = Math.min(255, (rgb >> 8 & 255) * k + (1 - sun) * 11);
      const b = Math.min(255, (rgb & 255) * k + (1 - sun) * 39 - dusk * 9);
      return (255 << 24) | (b << 16) | (g << 8) | r;
    }

    // Scan a parallelogram from its highest corner. Both edges point down.
    function face(x, y, d, lx, ly, ld, rx, ry, rd, rgb) {
      const end = Math.min(height, ceil(y + ly + ry));
      const first = Math.max(0, ceil(y));
      if (first >= end) return;
      const area = rx * ly - lx * ry;
      if (area < .001) return;
      const dx = (rd * ly - ld * ry) / area;
      const dy = (ld * rx - rd * lx) / area;
      for (let row = first; row < end; row++) {
        const v = row - y;
        const left = x + (v < ly ? v / ly * lx : lx + (v - ly) / ry * rx);
        const right = x + (v < ry ? v / ry * rx : rx + (v - ry) / ly * lx);
        const start = Math.max(0, ceil(left)), stop = Math.min(width, ceil(right));
        let z = d + (start - x) * dx + v * dy;
        const last = row * width + stop;
        for (let i = row * width + start; i < last; i++, z += dx) {
          if (z >= depth[i]) {
            depth[i] = z;
            pixels[i] = rgb;
          }
        }
      }
    }

    // World Y is up. A cuboid is specified by its footprint centre and bottom.
    function box(x, y, z, w, h, l, color, glow = 0) {
      x = x * spread + originX;
      z = z * spread + originZ;
      y = y * spread + base + h;
      const a = (x * sn + z * cs) * unit;
      const cx = mid + (x * cs - z * sn) * unit;
      const cy = lift + a * pitch - y * up * unit;
      const dz = a * up + y * pitch * unit;
      const flip = sn * cs < 0;
      const left = (flip ? w : l) * unit, right = (flip ? l : w) * unit;
      const s = abs(flip ? cs : sn), c = abs(flip ? sn : cs);
      const lx = -left * s, rx = right * c;
      const ly = left * c * pitch, ry = right * s * pitch;
      const ld = left * c * up, rd = right * s * up;
      const x0 = cx - (lx + rx) / 2, y0 = cy - (ly + ry) / 2, d0 = dz - (ld + rd) / 2;
      const vh = h * unit * up, vd = -h * unit * pitch;
      if (x0 + rx < 0 || x0 + lx > width || y0 > height || y0 + ly + ry + vh < 0) return;
      face(x0, y0, d0, lx, ly, ld, rx, ry, rd, paint(color, 1.08, glow));
      face(x0 + lx, y0 + ly, d0 + ld, 0, vh, vd, rx, ry, rd, paint(color, .81 + .16*s, glow));
      face(x0 + rx, y0 + ry, d0 + rd, lx, ly, ld, 0, vh, vd, paint(color, .81 - .16*c, glow));
      if (glow && tier && sun < .96) {
        const n = lights.length;
        lights[n] = cx;
        lights[n + 1] = cy + vh / 2;
        lights[n + 2] = glow * unit * Math.max(.69, w, h, l);
        lights[n + 3] = dz;
      }
    }

    function sky() {
      const blend = (night, day, sunset) => {
        const channel = shift => floor(((night >> shift & 255) * (1 - sun) +
          (day >> shift & 255) * sun) * (1 - dusk) + (sunset >> shift & 255) * dusk);
        return 'rgb(' + channel(16) + ',' + channel(8) + ',' + channel(0) + ')';
      };
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, blend(0x0b163a, 0x4ca9cd, 0x665a99));
      gradient.addColorStop(.55, blend(0x365782, 0xc3ebdd, 0xffb889));
      gradient.addColorStop(1, blend(0x111f43, 0x5ca7a7, 0x695685));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      seed = 329;
      if (tier && sun < .92) {
        ctx.fillStyle = '#fff9e0';
        for (let i = 0; i < 95; i++) {
          const size = (i % 7 ? 1 : 2) * Math.max(1, width / 950);
          ctx.globalAlpha = (1 - sun) * (.63 + .32 * sin(clock * 2 + i));
          ctx.fillRect(rand() * width, rand() * height * .54, size, size);
        }
        ctx.globalAlpha = 1;
      }
      const radius = Math.min(width, height) * .064;
      const sx = width * .8, sy = height * (.15 + dusk * .12);
      const halo = ctx.createRadialGradient(sx, sy, radius, sx, sy, radius * 4);
      halo.addColorStop(0, '#fff0bd66');
      halo.addColorStop(1, '#fff0bd00');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = sun > .4 ? '#fff4bd' : '#dbebff';
      for (let i = -5; i <= 5; i++) {
        const span = Math.round(Math.sqrt(30 - i * i)) * radius / 5;
        ctx.fillRect(sx - span, sy + (i - .5) * radius / 5, 2 * span, ceil(radius / 5) + 1);
      }
      seed = 309;
      ctx.fillStyle = blend(0x314772, 0xd7f0eb, 0xf3c2b5);
      for (let i = 0; i < 8; i++) {
        const x = ((rand() + clock * .004) % 1.3 - .15) * width;
        const y = (.09 + rand() * .28) * height;
        const r = (.35 + rand() * .6) * radius;
        ctx.fillRect(x, y, r * 3.6, r * .34);
        ctx.fillRect(x + r, y - .37 * r, 1.5 * r, r * .48);
      }
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = [blend(0x273c68,0x9bd3d6,0xc39092), blend(0x20345a,0x81bfc5,0x9c798b),
          blend(0x172b50,0x68afb5,0x826b83)][i];
        const step = Math.max(2, floor(height / 66));
        for (let x = 0; x < width; x += step) {
          const k = x / width * 19 + i * 5 + angle * .28;
          const y = floor(height * (.47 + i * .12 + .07 * sin(k) + .026 * cos(3 * k) + .019 * rand()) / step) * step;
          ctx.fillRect(x, y, step, height - y);
        }
      }
    }

    const timber = 0x7f4736, oak = 0xbd7341, cream = 0xffe6ad, glass = 0x79c4d5;
    const dark = 0x35304a, grass = 0x98c953;
    function windowPane() {
      return sun < .55 ? 0xffac37 : glass;
    }
    function flower(x, z, color) {
      box(x, 0, z, .065, .31, .065, 0x47974e);
      box(x, .29, z, .21, .17, .2, color);
      box(x, .45, z, .09, .04, .09, cream);
    }
    function land() {
      seed = 120;
      for (let i = -9; i <= 9; i++) {
        const half = abs(i) === 9 ? 5 : abs(i) === 8 ? 6 : 7;
        const h = 1.24 + rand() * .52;
        box(i,-h,0,1,h-.6,half*2, i%3 ? 0x86543e : 0x774339);
        box(i,-.61,0,1,.43,half*2,0xbc804b);
        box(i,-.22,0,1,.22,half*2, grass);
        if (tier > 0) {
          for (let j = 0; j < 5; j++) {
            box(i + rand() * .6 - .3,0,(rand() * 2 - 1) * (half-.4),.35+rand()*.32,.006,.42,
              j % 2 ? 0x8cbe4c : 0xacd559);
          }
          box(i,-h-.16,half-.61,.78,.54,1.3, i%2 ? 0x73605b : 0x8e6e60);
        }
      }
      // Path, slate road and painted centre marks.
      for (let j = 0; j < 5; j++) box(-3.4,.01,.15+j*.51,1.78,.03,.48,j%2 ? 0xe9bc81 : 0xffd69a);
      box(0,.01,3.72,19,.025,2.52,0xcac0a6);
      box(0,.035,3.72,19,.015,2.22,0x697483);
      for (let i = -9; i <= 9; i += 2) box(i,.05,3.72,.87,.01,.086,cream);
      for (let i = -8; i <= 8; i++) {
        if (abs(i) < 8) {
          box(i,0,-5.7,.25,1.24,.24,oak);
          box(i,1.23,-5.7,.29,.12,.29,cream);
        }
        if (i > -8 && i < 8) {
          if (tier) flower(i + .26,5.48+rand()*.94,[0xff5872,0xffd34d,0xffefda][(i+9)%3]);
          if (tier > 1) {
            box(i-.23,0,5.88,.18,.25,.12,0x529e43);
            box(i-.04,0,5.97,.16,.41,.13,0x67ab44);
          }
        }
      }
      box(0,.32,-5.7,14,.18,.16,oak);
      box(0,.87,-5.7,14,.18,.16,oak);
      for (const side of [-1,1]) {
        const x = side*7.7;
        box(x,0,2,.48,.45,.48,dark);
        box(x,.4,2,.16,2.08,.16,timber);
        box(x,2.38,2,.62,.12,.62,dark);
        box(x,2.5,2,.44,.6,.44,0xffc15e,1.17);
        box(x,3.1,2,.7,.13,.7,dark);
        box(x,3.23,2,.38,.17,.38,0x474059);
        for (let j=0;j<5;j++) {
          box(side*(7.9-rand()*.55),0,-4+j*.79,.94,.46+rand()*.47,.88,j%2?0x4ea34c:0x6dad40);
        }
      }
      box(-3.22,.013,-2,6.83,.009,5.12,0x719f46);
      box(4.65,.014,-1.34,4.6,.01,3.63,0x74a345);
    }

    function cottage() {
      box(0,0,0,5.92,.52,4.65,0xa18b77);
      box(0,.52,0,5.65,3.02,4.38,cream);
      for (const side of [-1,1]) {
        box(0,.48,side*2.22,5.88,.21,.18,timber);
        box(0,3.19,side*2.22,5.88,.25,.18,timber);
        for (const x of [-2.74,-.82,.82,2.74]) box(x,.48,side*2.22,.2,2.91,.24,timber);
        box(side*2.83,1.31,0,.07,1.34,1.58,windowPane(),.88);
        for (const z of [-.88,0,.88]) box(side*2.88,1.21,z,.17,1.55,.14,oak);
        for (const y of [1.14,1.92,2.68]) box(side*2.9,y,0,.17,.13,1.96,timber);
        const x = side*1.78;
        box(x,1.33,2.21,1.18,1.25,.1,windowPane(),.94);
        for (const dx of [-.63,0,.63]) box(x+dx,1.22,2.31,.1,1.46,.13,timber);
        for (const y of [1.25,1.91,2.56]) box(x,y,2.31,1.4,.11,.15,timber);
        box(x,1.02,2.49,1.54,.32,.5,oak);
        for (let j=-2;j<=2;j++) {
          box(x+j*.28,1.34,2.51,.27,.15,.3,0x458243);
          box(x+j*.28,1.48,2.51,.21,.13,.22,j%2 ? 0xee5360 : 0xffbc2c);
        }
      }
      box(0,.36,2.25,1.2,2.27,.15,0x327978);
      box(0,1.64,2.34,.66,.66,.05,windowPane(),.78);
      box(.39,1.24,2.38,.14,.15,.13,0xffb335);
      box(0,2.74,2.39,1.68,.22,.52,oak);
      box(0,2.97,2.36,.32,.24,.25,0xffbb39,1);
      box(0,0,2.6,1.82,.19,.95,0xb49071);
      box(0,.19,2.47,1.57,.2,.65,0xd7b28c);
      // Stepped gables with projecting tiled eaves.
      for (let i=0;i<8;i++) {
        const x = 3.14 - i*.42;
        const y = 3.37 + i*.323;
        box(0,y-.06,0,x*2,.4,4.36,cream);
        for (const side of [-1,1]) {
          box(side*x,y-.15,0,.48,.4,5.33,0x8c3832);
          box(side*x,y+.23,0,.49,.19,5.39,0xda5033);
          if (tier > 0) for (let j=-2;j<=2;j++) {
            box(side*x,y+.419,j*.99,.47,.02,.94,(j+i)%3 ? 0xe45b35 : 0xfa7940);
          }
        }
      }
      box(0,5.99,0,.63,.24,5.57,0xff8850);
      box(0,3.48,2.21,1.39,1.42,.19,timber);
      box(0,3.65,2.32,1.09,1.09,.1,windowPane(),.93);
      box(0,3.65,2.39,.11,1.09,.1,oak);
      box(0,4.13,2.39,1.09,.11,.1,oak);
      box(0,3.44,2.39,1.75,.15,.4,oak);
      box(1.59,4,-1.16,.85,2.21,.85,0xb6654b);
      box(1.59,6.13,-1.16,1.09,.27,1.09,0x894637);
      box(1.59,6.4,-1.16,.66,.025,.66,dark);
      if (tier && !exploded) for (let i=0;i<4;i++) {
        const t = (clock*.46 + i/4) % 1;
        const w = .38*(1-t)+.11;
        box(1.59+t*t*1.2,6.48+t*1.84,-1.16,w,w,w,0xe1e7db);
      }
    }

    function appleTree() {
      const wind = sin(clock*1.65)*.17;
      box(0,0,0,1.03,.44,1.03,timber);
      box(0,0,0,.74,3.94,.76,0x965237);
      for (const side of [-1,1]) {
        box(side*.73,1.78,0,.86,.54,.56,timber);
        box(side*1.05,2.2,0,.44,1.22,.47,oak);
      }
      for (let i=0;i<3;i++) {
        const w = 3.38-i*.75;
        const x = wind*(i+1)*.7;
        const y = 2.85+i*1.02;
        box(x,y,0,w,.98,w+1.04,[0x37844a,0x55ab43,0x8acb42][i]);
        box(x,y,0,w+1.44,1.06,w,[0x439b40,0x7ab837,0x9aca37][i]);
        if (tier && i<2) for (const side of [-1,1]) {
          box(x+side*1.37,y+.48,side*1.27,1.26,.98,1.34,i?0x92c83a:0x66ad32);
          box(x+side*.9,y+.21,w/2+.56,.34,.36,.33,0xf54536);
          box(x+side*(w/2+.75),y+.34,.47,.35,.36,.33,0xff5634);
        }
      }
      box(wind*2.2,5.79,0,1.81,.44,1.68,0xb1d944);
    }

    function car() {
      const body = 0xff8131, trim = 0xffe6b7;
      const bob = .025*sin(clock*7);
      box(0,.27,0,3.8,.24,1.58,dark);
      box(0,.48+bob,0,3.93,.62,1.72,body);
      box(-.23,1.09+bob,0,2.52,.72,1.56,0x346380);
      box(-.23,1.8+bob,0,2.67,.17,1.71,trim);
      for (const side of [-1,1]) {
        box(-.24,1.08+bob,side*.8,.14,.74,.08,body);
        box(-.39,.94+bob,side*.87,.3,.06,.06,dark);
        box(side*1.98,.46+bob,0,.15,.18,1.84,trim);
        box(1.98,.75+bob,side*.55,.08,.25,.38,0xffdd85,1.3);
        box(-1.98,.75+bob,side*.56,.08,.24,.28,0xff4034,.36);
        for (const end of [-1,1]) {
          const x = end*1.23;
          box(-.23+x,1.08+bob,side*.76,.14,.77,.14,trim);
          box(x,.09,side*.82,.79,.6,.36,0x252337);
          box(x,0,side*.82,.55,.78,.36,0x252337);
          box(x,.2,side*1.01,.38,.38,.06,0xb7d4cb);
          const roll = focus==='car' ? clock*4 : originX/.39;
          box(x+.115*cos(roll),.34-.115*sin(roll),side*1.06,.1,.1,.05,dark);
        }
      }
      box(1.98,.72+bob,0,.07,.22,.52,dark);
    }

    function villager() {
      const skin = 0xffbd82, hair = 0x713a2a;
      const step = sin(clock*3.1), bounce = .055*abs(step);
      for (const side of [-1,1]) {
        const stride = side*step*.16, y = Math.max(0,stride*.6);
        box(side*.2,y,stride,.32,.78,.4,0x335273);
        box(side*.2,y,stride+.055,.36,.2,.52,timber);
        box(side*.52,.93+bounce,-stride,.27,.54,.42,0x208b80);
        box(side*.52,.71+bounce,-stride,.25,.27,.36,skin);
      }
      box(0,.69+bounce,0,.81,.88,.53,0x22b69e);
      box(0,1.39+bounce,0,.87,.21,.65,0xff593a);
      box(-.21,1.14+bounce,.31,.22,.3,.09,0xde3831);
      const y = 1.59+bounce;
      box(0,y,0,1.04,.94,.88,skin);
      box(0,y+.19,-.32,1.12,.84,.42,hair);
      box(0,y+.75,0,1.11,.22,.95,hair);
      box(-.32,y+.63,.46,.39,.2,.09,hair);
      for (const side of [-1,1]) {
        box(side*.23,y+.35,.45,.115,clock%4>3.83?.035:.18,.04,dark);
        box(side*.37,y+.22,.45,.15,.085,.03,0xef875c);
      }
      box(0,y+.15,.45,.18,.045,.045,hair);
      box(0,y+.93,0,1.46,.13,1.21,0xffb337);
      box(0,y+1.06,0,1.06,.29,.88,0xffcc56);
      box(0,y+1.06,0,1.08,.1,.91,0x8e482c);
    }

    function dog() {
      const coat = 0xd9823e, nod = .055*sin(clock*2.6);
      box(0,.43,0,.82,.63,1.34,coat);
      box(0,.58,.52,.85,.58,.2,0xd13631);
      for (const side of [-1,1]) {
        for (const end of [-1,1]) {
          box(side*.27,0,end*.46,.24,.55,.27,coat);
          box(side*.27,0,end*.46+.04,.26,.16,.32,cream);
        }
        box(side*.33,1.42+nod,.64,.26,.43,.27,timber);
        box(side*.23,1.18+nod,1.07,.12,.15,.08,dark);
      }
      box(0,.87+nod,.65,.95,.75,.81,coat);
      box(0,.89+nod,1.11,.52,.3,.24,cream);
      box(0,1.09+nod,1.25,.24,.13,.1,dark);
      box(0,.82+nod,1.19,.17,.13,.08,0xff6d71);
      const wag = sin(7*clock)*.25;
      box(wag*.5,.82,-.7,.25,.38,.28,coat);
      box(wag,1.12,-.78,.24,.27,.27,cream);
    }

    function model(name, draw, x, z, y, w, l) {
      const solo = focus !== 'all';
      if (solo && focus !== name) return;
      originX = solo ? 0 : x;
      originZ = solo ? 0 : z;
      base = solo ? 0 : y;
      if (solo) {
        box(0,-.29,0,w*1.14,.24,l*1.14,0x86543e);
        box(0,-.09,0,w*1.15,.09,l*1.15,name==='car'?0x697483:grass);
      }
      box(0,0,0,w*.9,.014,l*.9,name==='car'?0x41495c:0x66933d);
      spread = 1 + exploded*.45;
      draw();
      spread = 1;
    }

    function render() {
      if (dead || !width || !height) return;
      sun = clamp(.5 - cos(tau*time)*1.6,0,1);
      dusk = 4*sun*(1-sun);
      sn = sin(angle);
      cs = cos(angle);
      mid = width*.5;
      const size = sizes[focus];
      const factor = 1+exploded*.42;
      unit = zoom * (size ? Math.min(width/(size*1.22),height/(size*1.09))/factor :
        Math.min(width/24.2,height/(17.3+exploded*2)));
      lift = height*.5 + unit*(size ? size*(focus==='animal' ? .19 : focus==='car' ? .21 : .28)*factor : 1.45+exploded);
      sky();
      pixels.fill(0);
      depth.fill(-Infinity);
      lights.length = 0;
      originX = originZ = base = 0;
      spread = 1;
      if (!size) land();
      model('house',cottage,-3.45,-2.36,.025,6.6,5.48);
      model('tree',appleTree,4.24,-1.85,.026,4.69,4.52);
      model('car',car,5.65*sin(clock*.4-.46),3.72,.061,4.04,2.09);
      model('villager',villager,.82,1.18+sin(clock*1.55)*.36,.02,1.58,1.18);
      model('animal',dog,4.92,1.28,.02,1.5,2.29);
      ink.putImageData(image,0,0);
      ctx.drawImage(layer,0,0);
      ctx.globalCompositeOperation = 'lighter';
      for (let i=0;i<lights.length;i+=4) {
        const x=lights[i], y=lights[i+1], r=lights[i+2]*1.68;
        if (x<0 || y<0 || x>=width || y>=height || depth[floor(y)*width+floor(x)]>lights[i+3]+r*.54) continue;
        const glow=ctx.createRadialGradient(x,y,0,x,y,r);
        glow.addColorStop(0,'rgba(255,141,36,'+(.49*(1-sun))+')');
        glow.addColorStop(1,'rgba(255,109,20,0)');
        ctx.fillStyle=glow;
        ctx.fillRect(x-r,y-r,r*2,r*2);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (ctx !== output) {
        output.imageSmoothingEnabled = false;
        output.drawImage(stage,0,0,canvas.width,canvas.height);
      }
    }

    const doc = canvas.ownerDocument;
    let frame = 0, last = 0, timer = 0, dragFrame = 0;
    const interval = () => 1000/[12,20,30,40,60][tier];
    function cancel() {
      if(timer) root.clearTimeout(timer);
      root.cancelAnimationFrame(frame);
      root.cancelAnimationFrame(dragFrame);
      timer = frame = dragFrame = last = 0;
    }
    function queue() {
      timer = 0;
      if (!dead && !paused && !doc.hidden && !frame) frame = root.requestAnimationFrame(tick);
    }
    function visibility() {
      cancel();
      if (!doc.hidden) { resize(); queue(); }
    }
    function tick(now) {
      frame = 0;
      if (dead || paused || doc.hidden) return;
      if (now-last >= interval()-.6) {
        if (last) clock += Math.min(.12,(now-last)/1000);
        last = now;
        render();
      }
      // Sleep between low-tier frames, allowing one refresh for RAF alignment.
      const delay = tier<2 && root.performance ? last+interval()-root.performance.now()-16 : 0;
      if (delay>0 && root.setTimeout) timer=root.setTimeout(queue,delay);
      else queue();
    }
    function resize() {
      if (dead || doc.hidden) return;
      const w = canvas.clientWidth || canvas.width || 300;
      const h = canvas.clientHeight || canvas.height || 150;
      // Keep intrinsic-size canvases stable when devicePixelRatio or detail changes.
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const scale = Math.min(1, [520,760,1080,1440,1920][tier]/Math.max(w,h));
      const nextW = Math.max(1,Math.round(w*scale)), nextH = Math.max(1,Math.round(h*scale));
      ctx = scale < 1 ? stage.getContext('2d') : output;
      if (width!==nextW || height!==nextH) {
        width = layer.width = stage.width = nextW;
        height = layer.height = stage.height = nextH;
        image = ink.createImageData(width,height);
        pixels = new Uint32Array(image.data.buffer);
        depth = new Float32Array(pixels.length);
      }
      render();
    }

    function set(opts = {}) {
      if (dead) return;
      if (Number.isFinite(opts.angle)) angle = opts.angle;
      if (Number.isFinite(opts.time)) time = clamp(opts.time,0,1);
      if (Number.isFinite(opts.zoom)) zoom = clamp(opts.zoom,.3,4);
      if (opts.explode != null) exploded = clamp(Number(opts.explode)||0,0,1);
      if (tiers.includes(opts.quality)) tier = tiers.indexOf(opts.quality);
      if (Object.prototype.hasOwnProperty.call(sizes,opts.focus)) focus = opts.focus;
      if (opts.paused != null) paused = !!opts.paused;
      if (paused || doc.hidden) cancel();
      else if (!timer) queue();
      resize();
    }

    let drag = null;
    function start(e) {
      if (e.button!==0 || drag) return;
      drag = {id:e.pointerId,x:e.clientX,angle};
      canvas.setPointerCapture(e.pointerId);
    }
    function move(e) {
      if (!drag || drag.id!==e.pointerId) return;
      angle = drag.angle - (e.clientX-drag.x)*.012;
      if (!dragFrame && !doc.hidden) dragFrame=root.requestAnimationFrame(()=>{
        dragFrame=0;
        if(!dead&&!doc.hidden)render();
      });
    }
    function stop(e) {
      if (drag && drag.id===e.pointerId) drag = null;
    }
    const observer = root.ResizeObserver ? new root.ResizeObserver(resize) : null;
    if (observer) observer.observe(canvas);
    else root.addEventListener('resize',resize);
    canvas.addEventListener('pointerdown',start);
    canvas.addEventListener('pointermove',move);
    canvas.addEventListener('lostpointercapture',stop);
    doc.addEventListener?.('visibilitychange',visibility);
    set(options);
    function destroy() {
      if (dead) return;
      dead = true;
      cancel();
      doc.removeEventListener?.('visibilitychange',visibility);
      if (observer) observer.disconnect();
      else root.removeEventListener('resize',resize);
      canvas.removeEventListener('pointerdown',start);
      canvas.removeEventListener('pointermove',move);
      canvas.removeEventListener('lostpointercapture',stop);
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      image = pixels = depth = drag = null;
      stage.width = layer.width = layer.height = 0;
    }
    return {set,destroy};
  }
  root.NineVillage = {mount};
})(window);

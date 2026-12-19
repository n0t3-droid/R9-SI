// ============================================================================
// Hi-res villager rig — 1 voxel = 1/32 block (twice the detail of creatures).
// Rounded heads with expressive faces (glinting eyes, brows, button nose,
// ears, cheeks, freckles), volumetric hair styles, role outfits with seams,
// buttons, pockets and aprons, hands with thumbs, shoes with soles, baked
// tools, blink lids + talking mouth parts, and an automatic half-res LOD.
// ============================================================================
(function (VR) {
  'use strict';
  const V = VR.Folk;
  if (!V) return;
  const H3 = (x, y, z, s) => VR.M.hash3(x, y, z, s) / 4294967296;
  const c255 = (v) => v < 0 ? 0 : v > 255 ? 255 : v | 0;
  const mul = (c, k) => (c255(((c >> 16) & 255) * k) << 16) | (c255(((c >> 8) & 255) * k) << 8) | c255((c & 255) * k);
  const mix = (a, b, t) => (c255(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t) << 16) | (c255(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t) << 8) | c255((a & 255) * (1 - t) + (b & 255) * t);
  const fab = (c, amt, seed) => (x, y, z) => mul(c, 1 + (H3(x, y, z, seed) - 0.5) * amt);
  const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  // part with pivot-relative coordinates
  function mk(x0, x1, y0, y1, z0, z1) {
    const g = new VR.VoxGrid(x1 - x0 + 1, y1 - y0 + 1, z1 - z0 + 1, -x0, -y0, -z0);
    const P = {
      g,
      set(x, y, z, c, e) { if (typeof c === 'function') c = c(x, y, z); if (c === null || c === undefined) return; g.set(x - x0, y - y0, z - z0, c, e); },
      del(x, y, z) { const X = x - x0, Y = y - y0, Z = z - z0; if (g.in(X, Y, Z)) g.c[g.i(X, Y, Z)] = 0; },
      has(x, y, z) { return !!g.get(x - x0, y - y0, z - z0); },
      box(ax, ay, az, bx, by, bz, c, e) { for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) P.set(x, y, z, c, e); },
      // rounded box: the 4 vertical edges are chamfered, optionally the top / bottom rims too
      rbox(ax, ay, az, bx, by, bz, c, o) {
        o = o || {};
        for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
          const ex = x === ax || x === bx, ez = z === az || z === bz;
          if (ex && ez) continue;
          if (o.top && y === by && (ex || ez)) continue;
          if (o.bottom && y === ay && (ex || ez)) continue;
          P.set(x, y, z, c, o.e);
        }
      },
      paint(x, y, z, c, e) { if (P.has(x, y, z)) P.set(x, y, z, c, e); },
      ell(cx, cy, cz, rx, ry, rz, c, keep) {
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
          if (d > 1) continue;
          if (keep && !keep(x, y, z)) continue;
          P.set(x, y, z, c);
        }
      },
    };
    return P;
  }

  const LIP = 0xB04C58, LASH = 0x2A1D1C, WHITE = 0xFFFFFF;

  // the trailer heroes' build (role 'hero': the blue and orange suits, the player's hero) — chunky, as the trailer draws
  // them (t1_21, t1_22); the villagers are built by buildPerson below (t-folk: real proportions)
  function build(L) {
    const kid = L.age === 'child', elder = L.age === 'elder';
    const role = V.ROLES[L.role] || V.ROLES.farmer;
    const sd = strHash(V.lookKey(L));
    const rnd = (k) => H3(sd & 0xffff, k, sd >>> 16, 4242);
    const skin = L.skin, hc = L.hair, shoes = L.shoes;
    let shirt = L.shirt, pants = L.pants;
    // (the Weißstadt's robes and coats replace a trade's work clothes, but aprons, sashes, the healer's cross and armour stay over them)
    const acc = kid ? (L.kidAcc === 'overalls' ? 'overalls' : null) : L.garb ? (/^(apron|apron2|sash|cross|armor)$/.test(role.acc || '') ? role.acc : null) : V.accOf(L, role);   // (a-adventure: L.acc / L.kidAcc — Folk.vary's choice)
    if (acc === 'overalls') pants = 0x3A5A9A;
    // proportions (model units = 1/32 block)
    // the trailer heroes are chunkier: shorter legs, broader shoulders, the same torso (two blocks tall in all)
    const hero = L.role === 'hero';
    const legH = kid ? 13 : elder ? 22 : hero ? 22 : 24, bodyH = kid ? 13 : hero ? 19 : 18, armLen = kid ? 13 : hero ? 18 : 19, handH = kid ? 4 : 5;
    const bw = kid ? 6 : hero ? 8 : 7, bz0 = kid ? -3 : -4, bz1 = kid ? 2 : 3;
    const legW = kid ? 2 : 3, legX = kid ? 3 : 4, armX = bw + 3;
    const HT = kid || hero ? 14 : 13;   // head y ∈ [0, HT] (the heroes' heads are a little bigger)
    const eyeY = kid ? 5 : 5;
    const top = bodyH - 1;

    // ============================== head
    const head = mk(-13, 13, -14, 27, -13, 12);
    const skinF = (x, y, z) => mul(skin, (y < 2 ? 0.92 : y < 4 ? 0.97 : 1) * (1 + (H3(x, y, z, 5) - 0.5) * 0.025));
    head.rbox(-7, 0, -6, 7, HT, 6, skinF, { top: true, bottom: true });
    for (const sx of [-1, 1]) { head.del(sx * 7, 1, -5); head.del(sx * 6, 0, -6); head.del(sx * 7, 0, -4); head.del(sx * 7, 1, 5); }
    const F = (x, y, c, e) => head.set(x, y, -6, c, e);
    // eyes: dark iris/pupil with a glint, lash line above
    for (const s of [-1, 1]) {
      const mid = s * 4, inner = s * 3, outer = s * 5;
      // white | iris with a glint | pupil — readable on every skin tone
      F(outer, eyeY + 1, 0xF6F4F0); F(outer, eyeY, 0xE6E2DC);
      F(mid, eyeY + 1, mul(L.eye, 0.32)); F(inner, eyeY + 1, mul(L.eye, 0.25));
      F(mid, eyeY, L.eye); F(inner, eyeY, mul(L.eye, 0.7));
      F(outer, eyeY + 2, LASH); F(mid, eyeY + 2, LASH); F(inner, eyeY + 2, LASH);
      if (!kid && (rnd(1) < 0.5 || L.lashes)) head.set(s * 6, eyeY + 2, -6, LASH);
      // brows
      const bc = elder ? mix(hc, 0xffffff, 0.2) : mul(hc, 0.72);
      F(outer, eyeY + 4, bc); F(mid, eyeY + 4, bc); F(inner, eyeY + (elder ? 3 : 4), bc);
      // ears
      head.box(s * 8, eyeY - 1, -1, s * 8, eyeY + 1, 1, mul(skin, 0.97));
      head.set(s * 8, eyeY, -1, mul(skin, 0.84));
      // cheeks
      if (kid || L.freckles || rnd(2) < 0.35) F(s * 5, eyeY - 2, mix(skin, 0xFF7E86, kid ? 0.42 : 0.28));
      if (L.freckles) { F(s * 4, eyeY - 1, mul(skin, 0.8)); F(s * 3, eyeY - 2, mul(skin, 0.82)); F(s * 6, eyeY - 1, mul(skin, 0.84)); }
    }
    // button nose (protrudes one voxel) and a smile
    // (one small voxel with a soft highlight — no dark underside, which read as a moustache)
    head.set(0, eyeY - 1, -7, mul(skin, 1.03));
    const my = eyeY - 3;
    F(-1, my, LIP); F(0, my, mul(LIP, 0.92)); F(1, my, LIP);
    // smile corners: soft rosy, not dark
    const corner = mix(skin, LIP, 0.4);
    if (elder) { F(-2, my, corner); F(2, my, corner); }
    else { F(-2, my + 1, corner); F(2, my + 1, corner); }
    // ---- hair
    const hcF = (x, y, z) => mul(hc, 0.88 + H3(x, y >> 1, z, 91) * 0.16 + (y > HT ? 0.05 : 0));
    // a helmeted suit (the trailer's two) has no hair: the helmet's shell takes the head's top and back
    const helm = !!L.helm && !kid;
    const bald = helm || L.hs === 'bald';
    if (!bald) {
      // scalp: top rows, back of the head, upper sides
      for (let y = 0; y <= HT; y++) for (let z = -6; z <= 6; z++) for (let x = -7; x <= 7; x++) {
        if (!head.has(x, y, z)) continue;
        if (y >= HT - 1 || (z >= 2 && y >= eyeY + 1) || (Math.abs(x) === 7 && y >= eyeY + 4 && z >= -4)) head.set(x, y, z, hcF);
      }
      // outer shell for volume
      for (let z = -6; z <= 6; z++) for (let x = -7; x <= 7; x++) if (!((Math.abs(x) === 7) && (Math.abs(z) === 6))) head.set(x, HT + 1, z, hcF);
      for (const s of [-1, 1]) for (let y = eyeY + 3; y <= HT; y++) for (let z = -5; z <= 6; z++) head.set(s * 8, y, z, hcF);
      for (let y = 3; y <= HT; y++) for (let x = -7; x <= 7; x++) head.set(x, y, 7, hcF);
      // fringe with a ragged edge
      for (let x = -7; x <= 7; x++) { head.set(x, HT, -7, hcF); if (H3(x, 1, 3, sd & 255) < 0.55 || Math.abs(x) >= 6) head.set(x, HT - 1, -7, hcF); if (Math.abs(x) >= 6 && H3(x, 2, 3, sd & 255) < 0.6) head.set(x, HT - 2, -7, hcF); }
    } else if (!helm) {
      for (const s of [-1, 1]) for (let y = eyeY; y <= eyeY + 4; y++) for (let z = -3; z <= 6; z++) head.set(s * 8, y, z, hcF);
      for (let y = eyeY - 1; y <= eyeY + 5; y++) for (let x = -7; x <= 7; x++) head.set(x, y, 7, hcF);
    }
    const hsty = helm ? '' : L.hs;
    if (hsty === 'long') {
      for (let y = -10; y <= HT; y++) for (let x = -7; x <= 7; x++) { if (y < -6 && H3(x, y, 1, 7) < 0.3) continue; head.set(x, y, 7, hcF); if (y < HT - 1) head.set(x, y, 8, hcF); }
      for (const s of [-1, 1]) for (let y = -6; y <= HT; y++) for (let z = -3; z <= 7; z++) { if (y < -3 && H3(z, y, s, 8) < 0.35) continue; head.set(s * 8, y, z, hcF); }
    } else if (hsty === 'bob') {
      for (let y = 1; y <= HT; y++) for (let x = -8; x <= 8; x++) head.set(x, y, 7, hcF);
      for (const s of [-1, 1]) { for (let y = 1; y <= HT; y++) for (let z = -5; z <= 7; z++) head.set(s * 8, y, z, hcF); for (let y = 1; y <= 3; y++) for (let z = -4; z <= 6; z++) head.set(s * 9, y, z, hcF); }
    } else if (hsty === 'bun') {
      head.ell(0, HT + 3.5, 3, 3.2, 2.8, 3.2, hcF);
      for (let x = -3; x <= 3; x++) head.set(x, HT + 1, 5, mul(hc, 0.7));
    } else if (hsty === 'pony') {
      const tie = [0xE84A6A, 0x4AA0E8, 0xF0C040, 0x7AD07A][(sd >> 3) & 3];
      for (let x = -1; x <= 1; x++) { head.set(x, HT - 3, 8, tie); head.set(x, HT - 3, 9, tie); }
      for (let y = -6; y <= HT - 4; y++) { const w = y < -2 ? 0 : 1; for (let x = -w; x <= w; x++) { head.set(x, y, 8, hcF); head.set(x, y, 9, hcF); } }
    } else if (hsty === 'curly') {
      for (let y = eyeY + 1; y <= HT + 2; y++) for (let z = -7; z <= 8; z++) for (let x = -9; x <= 9; x++) {
        if (head.has(x, y, z)) continue;
        if (z < -5 && y < HT) continue;
        let nb = 0; for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (head.has(x + dx, y + dy, z + dz)) nb++;
        if (nb >= 1 && H3(x, y, z, 31) < 0.45 && !(y < HT - 1 && z <= -6)) head.set(x, y, z, hcF);
      }
    } else if (hsty === 'spiky') {
      for (let k = 0; k < 9; k++) { const x = -6 + Math.floor(H3(k, 1, 2, sd) * 13), z = -5 + Math.floor(H3(k, 3, 4, sd) * 11), h = 1 + Math.floor(H3(k, 5, 6, sd) * 3); for (let y = 1; y <= h; y++) { head.set(x, HT + 1 + y, z, hcF); if (y < h) { head.set(x + 1, HT + 1 + y, z, hcF); head.set(x, HT + 1 + y, z + 1, hcF); } } }
    } else if (hsty === 'braids') {
      for (const s of [-1, 1]) {
        for (let y = -8; y <= eyeY + 2; y++) { const c = ((y & 3) < 2) ? hc : mul(hc, 0.75); head.set(s * 9, y, 1, c); head.set(s * 9, y, 2, c); if ((y & 3) === 0) head.set(s * 10, y, 1, mul(hc, 0.85)); }
        head.set(s * 9, -9, 1, 0xE84A6A); head.set(s * 9, -9, 2, 0xE84A6A);
      }
    } else if (hsty === 'afro') {
      head.ell(0, HT - 2, 1.5, 10.5, 9, 9.5, hcF, (x, y, z) => !(z <= -5 && y < HT - 1 && Math.abs(x) <= 7) && !(y < eyeY - 1));
    }
    // the trailer's helmet (the frames: a cap over the top and the back, the face and the eyes below it, as in t1_16 and
    // t1_21): a shell in the suit's armour colour down to the brow, a thin cyan visor line along the brow (emissive) and
    // a crest in the accent colour (the blue hero's is orange, the orange hero's blue)
    if (helm) {
      const shell = (x, y, z) => mul(shirt, 0.9 + H3(x, y, z, 33) * 0.12);
      for (let y = 0; y <= HT + 1; y++) for (let z = -6; z <= 6; z++) for (let x = -7; x <= 7; x++) {
        if (!head.has(x, y, z)) continue;
        if (y >= eyeY + 4 || (z >= 1 && y >= eyeY - 1)) head.set(x, y, z, shell);
      }
      for (let z = -5; z <= 5; z++) for (let x = -6; x <= 6; x++) if (!(Math.abs(x) >= 6 && Math.abs(z) >= 5)) head.set(x, HT + 1, z, shell);
      for (let z = -5; z <= 4; z++) for (let x = -1; x <= 1; x++) head.set(x, HT + 2, z, L.suit2 || 0xFF7A1A);
      for (let x = -6; x <= 6; x++) head.set(x, eyeY + 3, -6, 0x3AF0FF, 1);
    }
    // beard & moustache
    if (L.beard && !kid) {
      for (let y = 0; y <= 1; y++) for (let x = -5; x <= 5; x++) F(x, y, hcF(x, y, -6));
      for (const s of [-1, 1]) for (let y = 0; y <= eyeY; y++) { F(s * 6, y, hcF(s, y, 0)); head.paint(s * 7, y, -5, hcF(s, y, 1)); }
      for (let x = -2; x <= 2; x++) F(x, my + 1, mul(hc, 0.9));
      for (let x = -3; x <= 3; x++) { head.set(x, 0, -7, hcF(x, 0, -7)); if (Math.abs(x) <= 2) head.set(x, 1, -7, hcF(x, 1, -7)); }
      F(-1, my, LIP); F(0, my, mul(LIP, 0.9)); F(1, my, LIP);
    }
    // glasses (scholars, some elders)
    if (role.glasses || (elder && rnd(3) < 0.45)) {
      const fr = elder ? 0x8A7A5A : 0x2E2E36;
      for (const s of [-1, 1]) {
        const cx = s * 4;
        for (let x = cx - 2; x <= cx + 2; x++) { head.set(x, eyeY - 1, -7, fr); head.set(x, eyeY + 3, -7, fr); }
        for (let y = eyeY - 1; y <= eyeY + 3; y++) { head.set(cx - 2, y, -7, fr); head.set(cx + 2, y, -7, fr); }
        for (let z = -6; z <= -2; z++) head.set(s * 8, eyeY + 2, z, fr);
      }
      head.set(0, eyeY + 2, -7, fr); head.set(-1, eyeY + 2, -7, fr); head.set(1, eyeY + 2, -7, fr);
    }
    // ---- hats
    const hat = kid ? L.kidHat : L.hat !== undefined ? L.hat : (elder ? (L.elderHat || role.hat) : role.hat);   // (a-adventure: L.hat — Folk.vary's choice)
    const H1 = HT + (bald ? 1 : 2);
    const disc = (y, r, c, hole) => { for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) { const d = x * x + (z - 0.5) * (z - 0.5); if (d > r * r + 0.5) continue; if (hole && d < hole * hole) continue; head.set(x, y, z, typeof c === 'function' ? c(x, y, z) : c); } };
    if (hat === 'straw') {
      const straw = (x, y, z) => mul(0xE6C466, 0.9 + (((x + z) & 1) ? 0.1 : 0) + H3(x, y, z, 12) * 0.06);
      disc(H1, 11, straw);
      for (let y = H1 + 1; y <= H1 + 4; y++) disc(y, 7, straw);
      for (let y = H1 + 1; y <= H1 + 1; y++) disc(y, 7, 0xB04A36, 6);
    } else if (hat === 'chef') {
      for (let y = HT - 1; y <= H1 + 1; y++) disc(y, 8, 0xFFFFFF, 7);
      head.ell(0, H1 + 5, 0.5, 9, 5.5, 8.5, (x, y, z) => mul(0xF8F8F4, 0.93 + H3(x, y, z, 14) * 0.1), (x, y) => y >= H1 + 1);
    } else if (hat === 'hard') {
      head.ell(0, HT - 1, 0.5, 9, 7.5, 8.5, (x, y, z) => (x === 0 || x === 1) && y > HT + 2 ? 0xF8C84A : mul(0xF0A020, 0.94 + H3(x, y, z, 15) * 0.1), (x, y, z) => y >= HT - 1 && !(z <= -6 && y < HT + 1));
      for (let x = -8; x <= 8; x++) for (let z = -11; z <= -7; z++) head.set(x, HT - 1, z, 0xE89418);
    } else if (hat === 'top') {
      disc(H1, 10, 0x1A1A22);
      for (let y = H1 + 1; y <= H1 + 10; y++) disc(y, 6, y <= H1 + 2 ? 0x8A2A3A : mul(0x22222A, 0.95 + H3(0, y, 0, 3) * 0.1));
    } else if (hat === 'visor') {
      head.ell(0, HT - 3, 0.5, 9, 9, 8.5, (x, y, z) => mul(0x3A4A3A, 0.92 + H3(x, y, z, 16) * 0.12), (x, y, z) => y >= eyeY - 1 && !(z <= -5 && y < HT - 2 && Math.abs(x) < 8));
      for (let x = -7; x <= 7; x++) for (let y = eyeY; y <= eyeY + 2; y++) head.set(x, y, -8, y === eyeY + 1 ? 0x3AF0FF : 0x1C2A2C, y === eyeY + 1 ? 1 : 0);
    } else if (hat === 'goggles') {
      for (let z = -6; z <= 7; z++) for (const s of [-1, 1]) head.set(s * 8, HT - 3, z, 0x5A3A2A);
      for (let x = -7; x <= 7; x++) head.set(x, HT - 3, 8, 0x5A3A2A);
      for (const s of [-1, 1]) for (let y = HT - 4; y <= HT - 1; y++) for (let x = s * 2; x !== s * 7; x += s) { const edge = y === HT - 4 || y === HT - 1 || x === s * 2 || x === s * 6; head.set(x, y, -7, edge ? 0xB07A3A : 0x8AD8FF, edge ? 0 : 1); }
    } else if (hat === 'cap') {
      for (let y = HT - 1; y <= H1 + 2; y++) disc(y, 7, 0xF6F6F2);
      for (let x = -1; x <= 1; x++) head.set(x, HT + 1, -8, 0xE04040); head.set(0, HT + 2, -8, 0xE04040); head.set(0, HT, -8, 0xE04040);
    } else if (hat === 'sun') {
      const sc = 0xF2E4C4;
      for (let z = -12; z <= 12; z++) for (let x = -12; x <= 12; x++) { const d = Math.hypot(x, z - 0.5); if (d > 12.3) continue; head.set(x, d > 9 ? H1 - 1 : H1, z, mul(sc, 0.95 + H3(x, 0, z, 17) * 0.08)); }
      for (let y = H1 + 1; y <= H1 + 3; y++) disc(y, 7, y === H1 + 1 ? 0x7AB05A : sc);
      head.set(6, H1 + 2, -4, 0xE84A6A); head.set(7, H1 + 2, -4, 0xE84A6A); head.set(6, H1 + 3, -4, 0xF6D23A); head.set(7, H1 + 1, -3, 0x6AA04A);
    } else if (hat === 'beanie') {
      const bc = [0xE84A4A, 0x4A8AE8, 0xF0C040, 0x6AC06A, 0xC070E0][(sd >> 5) % 5];
      head.ell(0, HT - 1, 0.5, 8.5, 5.5, 8, (x, y) => (y & 1) ? bc : mul(bc, 0.82), (x, y, z) => y >= HT - 1 && !(z <= -6 && y < HT + 1));
      head.ell(0, HT + 5.5, 0.5, 2, 2, 2, 0xFFFFFF);
    } else if (hat === 'kidcap') {
      const bc = [0xE84A4A, 0x4A8AE8, 0x40C0C0, 0xF08A30][(sd >> 7) & 3];
      for (let y = HT; y <= H1 + 1; y++) disc(y, 7, bc);
      for (let x = -4; x <= 4; x++) for (let z = 7; z <= 10; z++) head.set(x, HT, z, mul(bc, 0.8));
    } else if (hat === 'bow') {
      const bc = [0xF06A9A, 0xE84A4A, 0x9A6AF0][(sd >> 9) % 3];
      for (let x = 2; x <= 7; x++) for (let y = HT; y <= HT + 2; y++) if (!(x === 4 && y !== HT + 1)) head.set(x, y + (x === 4 ? 0 : 0), -4, x === 4 ? mul(bc, 0.8) : bc);
    } else if (hat === 'flat') {
      for (let y = HT; y <= HT + 2; y++) disc(y, 8, mul(0x6A5A4A, 0.95 + (y & 1) * 0.08));
      for (let x = -6; x <= 6; x++) for (let z = -10; z <= -7; z++) head.set(x, HT, z, 0x5A4A3A);
    }

    // blink lids & talking mouth (drawn only while blinking / speaking)
    const lids = mk(-8, 8, eyeY - 1, eyeY + 3, -9, -6);
    for (const s of [-1, 1]) { const mid = s * 4, inner = s * 3; for (const x of [mid, inner]) { lids.set(x, eyeY + 1, -7, mul(skin, 0.93)); lids.set(x, eyeY, -7, LASH); } }
    const mouth = mk(-3, 3, my - 2, my + 1, -9, -6);
    for (let x = -1; x <= 1; x++) { mouth.set(x, my, -7, 0x5A1E26); mouth.set(x, my - 1, -7, x === 0 ? 0xD86A7A : 0x5A1E26); }
    mouth.set(0, my + 1, -7, 0xF4F4F0);

    // ============================== body
    const body = mk(-12, 12, L.garb === 'robe' && !kid ? -22 : -17, bodyH + 3, -8, 7);   // (a Weißstadt robe reaches lower: its grid does)
    const shF = fab(shirt, 0.07, 11);
    body.rbox(-bw, 0, bz0, bw, top, bz1, shF, { top: true });
    for (let y = 0; y <= 1; y++) for (let z = bz0; z <= bz1; z++) for (let x = -bw; x <= bw; x++) body.paint(x, y, z, fab(pants, 0.05, 12)(x, y, z));
    // neck
    body.box(-2, top + 1, -2, 2, top + 2, 1, mul(skin, 0.9));
    // shoulder slope
    for (const s of [-1, 1]) for (let z = bz0; z <= bz1; z++) body.del(s * bw, top, z);
    if (!kid) {
      // belt + buckle
      for (let z = bz0; z <= bz1; z++) for (let x = -bw; x <= bw; x++) body.paint(x, 2, z, 0x4A3222);
      body.box(-1, 2, bz0 - 1, 1, 2, bz0 - 1, 0xD8B24A); body.set(0, 2, bz0 - 1, 0x8A6A2A);
      // collar / neckline
      const coll = mul(shirt, 1.12);
      for (let x = -3; x <= 3; x++) body.set(x, top, bz0, Math.abs(x) <= 1 ? mul(skin, 0.95) : coll);
      body.set(0, top - 1, bz0, mul(skin, 0.92));
      body.set(-2, top - 1, bz0 - 1, coll); body.set(2, top - 1, bz0 - 1, coll);
    } else {
      for (let x = -2; x <= 2; x++) body.set(x, top, bz0, Math.abs(x) <= 1 ? mul(skin, 0.95) : mul(shirt, 1.12));
    }
    const front = (x, y, c, e) => body.set(x, y, bz0 - 1, c, e);
    const back = (x, y, c, e) => body.set(x, y, bz1 + 1, c, e);
    const skirt = (y0, flare, col) => { for (let y = y0; y <= -1; y++) { const f = 1 + Math.round((-y) * flare); for (let z = bz0 - f; z <= bz1 + f; z++) for (let x = -bw - f; x <= bw + f; x++) { const ex = x === -bw - f || x === bw + f, ez = z === bz0 - f || z === bz1 + f; if (!(ex || ez)) continue; if (ex && ez) continue; body.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col); } } for (let z = bz0; z <= bz1; z++) for (let x = -bw; x <= bw; x++) body.set(x, -1, z, typeof col === 'function' ? col(x, -1, z) : col); };
    switch (acc) {
      case 'overalls': {
        const den = fab(0x3A5A9A, 0.08, 13);
        for (let y = 2; y <= top - 6; y++) for (let x = -4; x <= 4; x++) front(x, y, den(x, y, 0));
        for (const s of [-1, 1]) for (let y = top - 5; y <= top; y++) { front(s * 4, y, den(s, y, 1)); front(s * 3, y, den(s, y, 2)); back(s * 4, y, den(s, y, 3)); }
        front(-4, top - 6, 0xE0C060); front(4, top - 6, 0xE0C060);
        for (let x = -2; x <= 2; x++) front(x, 5, mul(0x3A5A9A, 0.8));
        break;
      }
      case 'apron': case 'apron2': case 'leather': {
        const ac = acc === 'apron' ? 0xFFFFFF : acc === 'apron2' ? 0x7AB05A : 0x6A4028;
        const aF = fab(ac, acc === 'leather' ? 0.14 : 0.05, 14);
        for (let y = -8; y <= top - 5; y++) for (let x = -5; x <= 5; x++) { if (y < -6 && Math.abs(x) === 5) continue; front(x, y, aF(x, y, 0)); }
        for (const s of [-1, 1]) for (let y = top - 4; y <= top; y++) front(s * 3, y, aF(s, y, 1));
        for (let x = -2; x <= 2; x++) front(x, -3, mul(ac, 0.88));
        if (acc === 'leather') for (const [x, y] of [[-4, 6], [4, 6], [-4, -4], [4, -4]]) front(x, y, 0xC8A050);
        if (acc === 'apron2') { front(-3, -2, 0xE84A6A); front(-2, -1, 0xF6D23A); }
        if (acc === 'apron') { for (let x = -3; x <= 3; x++) body.set(x, top + 1, bz0 - 1, 0xE84A4A); }
        break;
      }
      case 'robe': {
        const rF = fab(shirt, 0.07, 15);
        skirt(-15, 0.07, rF);
        for (let y = -15; y <= top - 1; y++) front(0, y, 0xE0C060);
        for (let x = -bw; x <= bw; x++) body.paint(x, 2, bz0, 0xE0C060);
        break;
      }
      case 'sash': {
        const vest = mul(shirt, 0.72);
        for (let y = 3; y <= top - 1; y++) for (let x = -bw; x <= bw; x++) if (Math.abs(x) >= 3) front(x, y, vest);
        for (let y = 0; y <= top; y++) { const x = Math.round(-bw + (y / top) * (2 * bw)); front(x, y, 0xE0B040); front(x + 1, y, 0xD0A030); }
        front(-4, top - 5, 0xF6D23A); front(-4, top - 6, 0xE8A020); front(-5, top - 6, 0xF6D23A); front(-3, top - 6, 0xF6D23A); front(-4, top - 7, 0xF6D23A);
        break;
      }
      case 'cross': {
        skirt(-9, 0.04, 0xF6F6F2);
        for (let y = 3; y <= top - 1; y++) for (let x = -bw; x <= bw; x++) if (Math.abs(x) >= 2) front(x, y, 0xF6F6F2);
        front(-4, top - 4, 0xE04040); front(-4, top - 5, 0xE04040); front(-4, top - 6, 0xE04040); front(-5, top - 5, 0xE04040); front(-3, top - 5, 0xE04040);
        break;
      }
      case 'armor': {
        const pl = (x, y, z) => mul(0x5E6E5E, 0.9 + H3(x, y, z, 18) * 0.16);
        for (let y = 4; y <= top - 1; y++) for (let x = -5; x <= 5; x++) front(x, y, pl(x, y, 0));
        for (let x = -5; x <= 5; x++) front(x, 9, 0x3AF0FF, 1);
        for (let y = 4; y <= top - 1; y++) for (let x = -5; x <= 5; x++) back(x, y, pl(x, y, 1));
        break;
      }
      case 'suit': {
        // trailer armour: chest & back plates, accent shoulders and side stripes, a glowing core, utility belt
        const P1 = shirt, P2 = L.suit2 || 0xFF7A1A, P3 = L.suit3 || 0xF4F6FA, D = 0x2A2E38;
        const plate = fab(P1, 0.05, 31), white = fab(P3, 0.03, 34);
        // the chest: a white panel down the middle (the glowing core sits in it), accent shoulders, armour around
        // (the white panel is the trailer suits' only: suit3 is set for them; the other suits keep the centre line)
        for (let y = 5; y <= top - 1; y++) for (let x = -5; x <= 5; x++) { front(x, y, (Math.abs(x) >= 4 && y >= top - 3) ? P2 : (L.suit3 && Math.abs(x) <= 2 && y >= 5 && y <= 12) ? white(x, y, 0) : (x === 0 && y < 9) ? mul(P1, 0.82) : plate(x, y, 0)); back(x, y, (y === top - 2) ? P2 : plate(x, y, 1)); }
        for (let y = 3; y <= top - 1; y++) for (let z = bz0; z <= bz1; z++) for (const sx of [-bw, bw]) body.paint(sx, y, z, (z === 0 || z === -1) ? P2 : ((y & 3) === 0 ? mul(P1, 0.84) : P1));
        // the glowing chest plate of the frames: a bright cyan-white panel (emissive) in an accent frame, out on the chest
        for (let y = 8; y <= 12; y++) for (let x = -3; x <= 3; x++) {
          const edge = Math.abs(x) === 3 || y === 8 || y === 12;
          body.set(x, y, bz0 - 2, edge ? P2 : (y === 10 && x === 0) ? 0xFFFFFF : 0x7FF4FF, edge ? 0 : 1);
        }
        for (let x = -4; x <= 4; x++) body.set(x, top, bz0 - 1, D);
        for (let x = -bw; x <= bw; x++) front(x, 2, D);
        for (let z = bz0; z <= bz1; z++) { body.set(-bw - 1, 2, z, D); body.set(bw + 1, 2, z, D); }
        front(-1, 2, P2); front(0, 2, 0xFFE07A, 1); front(1, 2, P2);
        for (let y = 3; y <= 4; y++) for (let x = -4; x <= 4; x++) front(x, y, (x & 1) ? mul(P1, 0.7) : mul(P1, 0.8));
        body.set(bw + 1, 1, -1, D); body.set(bw + 1, 0, -1, mul(D, 1.3)); body.set(bw + 1, 1, 0, P2); // holster
        break;
      }
      case 'flight': {
        for (let x = -bw; x <= bw; x++) { body.paint(x, 10, bz0, 0xFF7A1A); body.paint(x, 11, bz0, 0xFF7A1A); body.paint(x, 8, bz0, 0x2A7AE0); }
        for (let y = 3; y <= top - 1; y++) body.paint(0, y, bz0, mul(shirt, 0.82));
        front(-4, 13, 0x2A7AE0); front(-5, 13, 0xF6F6F2); front(-4, 14, 0xFF7A1A); front(4, 13, 0x3AF0FF, 1);
        break;
      }
      case 'belt': {
        if (L.role === 'builder') {
          const vest = (x, y, z) => mul(0xFF8A1A, 0.95 + H3(x, y, z, 19) * 0.08);
          for (let y = 3; y <= top - 1; y++) for (let x = -bw; x <= bw; x++) if (Math.abs(x) >= 2) { front(x, y, (y === 7 || y === 12) ? 0xF4F4D0 : vest(x, y, 0)); back(x, y, (y === 7 || y === 12) ? 0xF4F4D0 : vest(x, y, 1)); }
        } else for (let y = 3; y <= top - 1; y++) for (let x = -bw; x <= bw; x++) if (Math.abs(x) >= 3) front(x, y, mul(shirt, 0.75));
        for (let z = bz0 - 1; z <= bz1 + 1; z++) for (const s of [-1, 1]) body.set(s * (bw + 1), 2, z, 0x5A3A22);
        for (let x = -bw; x <= bw; x++) front(x, 2, 0x5A3A22);
        front(-5, 1, 0x7A5A3A); front(-5, 0, 0x7A5A3A); front(5, 1, 0x9AA0A8); front(5, 0, 0x6A6E76); front(6, 1, 0x9AA0A8);
        break;
      }
      case 'shawl': {
        const sc = mul(shirt, 1.3);
        for (let y = top - 4; y <= top; y++) for (let z = bz0 - 1; z <= bz1 + 1; z++) for (let x = -bw - 1; x <= bw + 1; x++) { if (!(Math.abs(x) === bw + 1 || z === bz0 - 1 || z === bz1 + 1 || y === top)) continue; if (z === bz0 - 1 && Math.abs(x) <= 2 && y < top) continue; body.set(x, y, z, ((x + y) & 1) ? sc : mul(sc, 0.88)); }
        break;
      }
      default: {
        if (kid) {
          // t-shirt emblem
          const em = L.emblem || 0;
          const ec = [0xFFFFFF, 0xF6D23A, 0xFF7E9A, 0x7AE0FF][em & 3];
          if ((em >> 2) === 0) { front(0, 7, ec); front(-1, 6, ec); front(0, 6, ec); front(1, 6, ec); front(0, 5, ec); front(-1, 8, ec); front(1, 8, ec); }
          else if ((em >> 2) === 1) { front(-1, 7, ec); front(1, 7, ec); front(-1, 6, ec); front(0, 6, ec); front(1, 6, ec); front(0, 5, ec); }
          else for (let x = -bw; x <= bw; x++) { body.paint(x, 6, bz0, ec); body.paint(x, 8, bz0, ec); }
        } else if (!acc) {
          for (const y of [5, 8, 11]) body.paint(0, y, bz0, mul(shirt, 0.72));
          for (let y = 10; y <= 12; y++) for (let x = 3; x <= 5; x++) body.paint(x, y, bz0, mul(shirt, 0.9));
        }
      }
    }
    if (L.dress) skirt(kid ? -6 : -10, 0.12, fab(L.dressCol || shirt, 0.06, 20));
    // the Weißstadt's robes and coats (villagers.js V.WEISS): a robe to the ankles or a coat to the knees in the town's
    // palette, a gold hem, a gold line down the robe's front, gold buttons and a lighter collar on a coat (the cuffs below)
    if (L.garb && !kid) {
      const gc = fab(shirt, 0.05, 41), trim = L.trim || 0xD8B048, long = L.garb === 'robe';
      const y0 = long ? -(legH - 3) : -Math.round(legH * 0.55);
      skirt(y0, long ? 0.06 : 0.04, (x, y, z) => (y === y0 ? trim : gc(x, y, z)));
      if (long) { for (let y = y0; y <= top - 1; y++) front(0, y, trim); for (let x = -bw; x <= bw; x++) body.paint(x, 2, bz0, trim); }
      else { for (let y = y0; y <= top - 1; y++) front(0, y, mul(shirt, 0.84)); for (const y of [3, 6, 9, 12]) front(1, y, trim); for (let x = -3; x <= 3; x++) body.set(x, top, bz0 - 1, mul(shirt, 1.16)); }
    }

    // ---- a-adventure (R56-07): a knitted scarf round the neck in the cold months (L.scarf: its colour), one end down the front
    if (L.scarf) {
      const sc = L.scarf, sk = (x, y) => (((x + y) & 1) ? sc : mul(sc, 0.86)), nz0 = -3, nz1 = 2;
      for (let y = top + 1; y <= top + 2; y++) for (let z = nz0; z <= nz1; z++) for (let x = -3; x <= 3; x++) if (Math.abs(x) === 3 || z === nz0 || z === nz1) body.set(x, y, z, sk(x, y));
      for (let y = top - (kid ? 3 : 5); y <= top; y++) { front(-2, y, sk(-2, y)); front(-1, y, sk(-1, y)); }
      front(-2, top - (kid ? 4 : 6), mul(sc, 1.15)); front(-1, top - (kid ? 4 : 6), mul(sc, 1.15));
    }
    // ---- a-adventure end
    // ============================== arms (pivot at the shoulder)
    const sleeveLen = armLen - handH;
    const rolled = L.role === 'smith' || L.role === 'builder' || L.role === 'farmer';
    const shortSl = kid && !L.longSleeves;
    function arm(right) {
      const a = mk(-6, 6, -44, 1, -19, 7);
      const s = right ? 1 : -1;
      const sleeveBottom = shortSl ? -Math.round(sleeveLen * 0.45) : rolled ? -Math.round(sleeveLen * 0.62) : -sleeveLen;
      a.rbox(-2, -sleeveLen, -2, 2, 0, 2, (x, y, z) => y >= sleeveBottom ? shF(x, y + 40, z) : mul(skin, 0.97), { top: true });
      if (acc === 'armor') a.rbox(-3, -4, -3, 3, 1, 3, (x, y, z) => mul(0x5E6E5E, 0.9 + H3(x, y, z, 21) * 0.16), { top: true });
      if (acc === 'suit') {
        const P2 = L.suit2 || 0xFF7A1A;
        // the shoulder pads of the frames: a chunky accent cap over the shoulder that stands out from the torso
        const P3 = L.suit3 || 0;   // the trailer suits' white panel, a small inset on the pad's outer edge
        a.rbox(-4, -6, -4, 4, 1, 4, (x, y, z) => y >= 0 ? mul(shirt, 1.08) : y === -6 ? P2 : (y === -5 && P3 && Math.abs(x) === 4 && z === 0) ? P3 : shirt, { top: true });
        for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) a.paint(x, -Math.round(sleeveLen * 0.55), z, P2);
      }
      if (acc === 'flight') for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) a.paint(x, -5, z, 0xFF7A1A);
      if (acc === 'cross' || acc === 'robe' || L.garb) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) a.paint(x, sleeveBottom, z, L.garb ? (L.trim || 0xD8B048) : acc === 'robe' ? 0xE0C060 : 0xE8E8E4);
      // cuff
      if (!rolled && !shortSl) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) a.paint(x, sleeveBottom, z, mul(shirt, 0.85));
      if (rolled) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) a.paint(x, sleeveBottom, z, mul(shirt, 1.12));
      // hand + thumb
      const handC = acc === 'suit' ? 0x2A2E38 : skin;
      if (acc === 'suit') for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) if (Math.abs(x) === 3 || Math.abs(z) === 3) a.set(x, -sleeveLen + 1, z, L.suit2 || 0xFF7A1A); // cuff
      a.rbox(-2, -armLen, -2, 2, -sleeveLen - 1, 2, (x, y, z) => mul(handC, y === -armLen ? 0.9 : 1), { bottom: true });
      a.set(-s * 2, -sleeveLen - 2, -3, mul(handC, 0.95)); a.set(-s * 2, -sleeveLen - 3, -3, mul(handC, 0.92));
      for (let x = -1; x <= 1; x++) a.set(x, -armLen + 1, -3, mul(handC, 0.86));
      const fy = -armLen + 2; // fist centre
      if (right && !kid) {
        const tool = L.tool !== undefined && L.tool !== null ? L.tool : (L.role === 'hero' ? null : role.tool);
        const wood = (x, y, z) => mul(0x8A5A3A, 0.9 + H3(x, y, z, 22) * 0.14), metal = (x, y, z) => mul(0x9AA0A8, 0.9 + H3(x, y, z, 23) * 0.14);
        if (tool === 'hammer') { for (let z = -11; z <= -3; z++) a.set(0, fy, z, wood); a.box(-1, fy - 3, -13, 1, fy + 3, -11, metal); a.set(0, fy + 3, -12, 0xC8CCD4); }
        else if (tool === 'hoe') { for (let y = fy - 16; y <= fy + 12; y++) a.set(0, y, -3, wood); for (let z = -8; z <= -3; z++) a.set(0, fy + 12, z, metal); a.box(0, fy + 10, -8, 0, fy + 11, -8, metal); }
        else if (tool === 'rifle') { a.box(-1, fy - 1, -17, 1, fy + 2, -2, (x, y, z) => mul(0x3A3E46, 0.9 + H3(x, y, z, 24) * 0.12)); for (let z = -15; z <= -4; z++) a.set(0, fy + 2, z, 0x3AF0FF, 1); a.set(0, fy + 1, -18, 0x3AF0FF, 1); a.box(0, fy - 4, -6, 0, fy - 2, -4, 0x2A2E36); }
        else if (tool === 'blaster') {
          // trailer blaster, modelled along the arm (the hero aims: arm forward → barrel forward, local −z is up)
          const gm = (x, y, z) => mul(0x3A3F4A, 0.9 + H3(x, y, z, 29) * 0.12);
          const b0 = -armLen + 3, b1 = -armLen - 11;           // breech … muzzle along −y
          a.box(-2, b1, -6, 2, b0, -3, gm);                    // body above the fist
          for (let y = b1 + 1; y <= b0 - 2; y++) { a.set(0, y, -7, 0x3AF0FF, 1); if (y & 1) { a.set(-3, y, -4, 0x3AF0FF, 1); a.set(3, y, -4, 0x3AF0FF, 1); } }
          a.box(-1, b1 - 3, -5, 1, b1 - 1, -4, 0x2A2E36); a.set(0, b1 - 4, -5, 0xBFFBFF, 1); a.set(0, b1 - 4, -4, 0x3AF0FF, 1);
          for (const x of [-2, 2]) { a.set(x, b0 - 3, -7, 0xFF7A1A); a.set(x, b0 - 4, -7, 0xFF7A1A); }
          a.box(0, b0 - 3, -2, 0, b0 - 1, -1, 0x2A2E36);       // grip into the hand
        }
        else if (tool === 'book') { a.box(-3, fy - 3, -6, 2, fy + 3, -4, (x, y, z) => z === -6 || x === -3 ? 0x3F63A8 : 0xF0EAD8); a.set(-3, fy, -7, 0xE0C060); }
        else if (tool === 'bread') { a.box(-3, fy - 6, -4, 3, fy - 2, 3, (x, y, z) => (x + y + z) & 1 ? 0xA07040 : 0x8A5A30); a.ell(-1, fy - 1, -1, 2, 1.2, 1.5, 0xD89A50); a.ell(1.5, fy - 1, 1, 1.5, 1, 1.5, 0xE8B060); }
        // the Weißstadt's shopping: a paper bag on two cord handles, or a wicker basket with bread and apples, hanging from the fist
        else if (tool === 'bag') {
          const bc = (x, y, z) => mul(0xC89A60, 0.93 + H3(x, y, z, 26) * 0.1);
          a.box(-4, fy - 14, -3, 4, fy - 4, 2, bc);
          for (let x = -4; x <= 4; x++) for (let z = -3; z <= 2; z++) a.paint(x, fy - 6, z, 0xD8B048);
          for (const x of [-2, 2]) { a.set(x, fy - 3, -1, 0x5A3F2A); a.set(x, fy - 2, -1, 0x5A3F2A); } a.set(-1, fy - 1, -1, 0x5A3F2A); a.set(0, fy - 1, -1, 0x5A3F2A); a.set(1, fy - 1, -1, 0x5A3F2A);
        }
        else if (tool === 'basket') {
          const wk = (x, y, z) => mul(0xB08850, ((x + y + z) & 1) ? 0.92 : 1.04);
          for (let y = fy - 11; y <= fy - 5; y++) for (let z = -4; z <= 3; z++) for (let x = -4; x <= 4; x++) if (y === fy - 11 || Math.abs(x) === 4 || z === -4 || z === 3) a.set(x, y, z, wk(x, y, z));
          for (let x = -4; x <= 4; x++) { const h = Math.round(4 - (x * x) / 4); a.set(x, fy - 5 + h, -1, 0x8A6A40); }
          a.ell(-1.5, fy - 5, -1, 2.2, 1.2, 1.4, 0xD89A50); a.ell(2, fy - 5.5, 1, 1.3, 1.3, 1.3, 0xD8402E); a.ell(0.5, fy - 5.5, 1.5, 1.2, 1.2, 1.2, 0x6AB04A);
        }
        else if (speciesItem((x, y, z, c, e) => a.set(x, y, z, c, e), tool, fy, -3)) { /* u-worlds3: a native's own thing */ }
        else if (tool === 'can') { a.box(-2, fy - 7, -3, 2, fy - 2, 2, (x, y, z) => mul(0x5A9AC0, 0.92 + H3(x, y, z, 25) * 0.1)); for (let k = 0; k < 5; k++) a.set(0, fy - 5 + k, -4 - k, 0x5A9AC0); a.box(-1, fy - 1, -1, 1, fy, 1, 0x3A6A8A); }
      }
      if (!right && elder && role.tool === 'cane') { for (let y = -armLen - 22; y <= fy + 1; y++) a.set(0, y, -3, mul(0x8A5A3A, 0.9 + ((y & 1) ? 0.08 : 0))); a.set(0, fy + 2, -4, 0x8A5A3A); a.set(0, fy + 2, -5, 0x8A5A3A); a.set(0, fy + 1, -5, 0x8A5A3A); }
      return a;
    }
    const armL = arm(false), armR = arm(true);

    // ============================== legs (pivot at the hip)
    function leg(right) {
      const g = mk(-5, 5, -legH - 1, 1, -7, 5);
      const shoeH = kid ? 3 : 4;
      const pF = fab(pants, 0.06, right ? 26 : 27);
      if (kid) {
        const shortsTo = -5;
        g.rbox(-legW, -legH + shoeH, -2, legW, -1, 2, (x, y, z) => y >= shortsTo ? pF(x, y, z) : y >= -legH + shoeH + 2 ? mul(skin, 0.97) : 0xF4F4F0);
        const snk = [0xE84A4A, 0x4A8AE8, 0xF0C040, 0x40C0C0, 0xF06AA0][(sd >> 11) % 5];
        g.rbox(-legW, -legH, -3, legW, -legH + shoeH - 1, 2, (x, y, z) => y === -legH ? 0xF4F4F0 : snk, { top: true });
      } else {
        g.rbox(-legW, -legH + shoeH, -3, legW, -1, 3, pF);
        for (let y = -legH + shoeH + 1; y <= -2; y++) g.paint(0, y, -3, mul(pants, 0.86)); // crease
        for (let z = -3; z <= 3; z++) for (let x = -legW; x <= legW; x++) g.paint(x, -legH + shoeH, z, mul(pants, 0.84)); // cuff
        const sole = mul(shoes, 0.6), sc = (x, y, z) => mul(shoes, 0.95 + H3(x, y, z, 28) * 0.1);
        g.rbox(-legW, -legH, -4, legW, -legH + shoeH - 1, 3, (x, y, z) => y === -legH ? sole : (z <= -3 && y === -legH + shoeH - 1 && Math.abs(x) <= 1) ? mul(shoes, 1.3) : sc(x, y, z), { top: true });
        if (acc === 'suit') {
          const P2 = L.suit2 || 0xFF7A1A, P3 = L.suit3 || 0, ky = -Math.round(legH * 0.55);
          // the trailer suits (suit3) have white knee guards; the other suits keep their accent band
          const guard = P3 ? mul(P3, 0.92) : mul(P2, 1.12), band = P3 || P2;
          g.rbox(-legW, ky - 2, -4, legW, ky + 2, -3, (x, y) => y === ky + 2 ? guard : band, {});
          for (let y = -legH + shoeH; y <= -legH + shoeH + 3; y++) for (let z = -3; z <= 3; z++) for (let x = -legW; x <= legW; x++) g.paint(x, y, z, y === -legH + shoeH + 3 ? mul(P2, 1.1) : mul(P2, 0.92)); // boot shafts
          for (let y = -3; y <= -1; y++) for (let z = -3; z <= 3; z++) g.paint(right ? legW : -legW, y, z, mul(pants, 0.75)); // hip joint
        }
      }
      return g;
    }
    const legL = leg(false), legR = leg(true);

    const hipY = legH, headY = legH + bodyH + 2, shY = legH + bodyH - 1;
    // ============================== the rig: elbows and knees
    // each limb splits into two parts; the lower one is re-based on its joint so a pose rotates it about the elbow / knee.
    // Tools and the hand go with the forearm (whatever they reach up to), the shoe with the shin.
    const elbow = -Math.round(armLen * 0.47), knee = -Math.round(legH * 0.5);
    const split = (P, pred, jointY) => {
      const g = P.g, up = new VR.VoxGrid(g.sx, g.sy, g.sz, g.ox, g.oy, g.oz), lo = new VR.VoxGrid(g.sx, g.sy, g.sz, g.ox, g.oy + jointY, g.oz);
      for (let y = 0; y < g.sy; y++) for (let z = 0; z < g.sz; z++) for (let x = 0; x < g.sx; x++) {
        const v = g.c[g.i(x, y, z)]; if (!v) continue;
        const py = y - g.oy, pz = z - g.oz;
        if (pred(py, pz)) lo.c[lo.i(x, y, z)] = v; else up.c[up.i(x, y, z)] = v;
      }
      return [up, lo];
    };
    const [armLU, foreL] = split(armL, (y, z) => y < elbow || (z <= -3 && y <= -5), elbow), [armRU, foreR] = split(armR, (y, z) => y < elbow || (z <= -3 && y <= -5), elbow);
    const [legLU, shinL] = split(legL, (y) => y < knee, knee), [legRU, shinR] = split(legR, (y) => y < knee, knee);
    return {
      unit: 32, h: kid ? 1.1 : 1.8, w: 0.3, gait: 'biped', kid, eyeY,
      parts: { body: body, head: head, arm_l: armLU, arm_r: armRU, fore_l: foreL, fore_r: foreR, leg_l: legLU, leg_r: legRU, shin_l: shinL, shin_r: shinR, lids, mouth },
      layout: { body: [0, hipY, 0], head: [0, headY, 0], lids: [0, headY, 0], mouth: [0, headY, 0], arm_l: [-armX, shY, 0], arm_r: [armX, shY, 0], leg_l: [-legX, hipY, 0], leg_r: [legX, hipY, 0] },
      // parent → [parent part, joint offset in the parent's space]; parts without an entry sit at their layout position
      rig: { head: ['body', [0, headY - hipY, 0]], lids: ['head', [0, 0, 0]], mouth: ['head', [0, 0, 0]], arm_l: ['body', [-armX, shY - hipY, 0]], arm_r: ['body', [armX, shY - hipY, 0]], fore_l: ['arm_l', [0, elbow, 0]], fore_r: ['arm_r', [0, elbow, 0]], shin_l: ['leg_l', [0, knee, 0]], shin_r: ['leg_r', [0, knee, 0]] },
      order: ['body', 'head', 'lids', 'mouth', 'arm_l', 'arm_r', 'fore_l', 'fore_r', 'leg_l', 'leg_r', 'shin_l', 'shin_r'],
    };
  }

  // ============================================================================ t-folk: the people (villagers)
  // The owner: „natürlich keine Lego-Villagers, wir wollen schon Realismus". Real proportions at 32 units a block: an
  // adult is 58 units (1.8 blocks) = 7.25 heads of 8 (a skull of 7 rows under its hair), the hip joint at half the
  // height, the knee at a quarter, shoulders 15 wide against a head 7 wide with its hair (5 the skull), the elbow at the
  // waist, the fingertips at mid-thigh; a child is 45 units (drawn × 0.82: 1.15 blocks) = 5 heads. The face is drawn at
  // the real size of a voxel (3 cm): an eye is one voxel, the brow one above it, a nose that stands out one voxel, the
  // lips, the ears. Every voxel carries a material tag (bits 26–28) so the smooth surface (src/shared/folksmooth.js)
  // keeps a crease where cloth meets skin or hair. The torso is two parts: the hips (the trousers, the belt, a coat's
  // tails, a robe, a skirt) and the body above them (the chest; the arms and the head hang from it), so the walk tilts
  // the hips one way and the shoulders the other. Left and right limbs are the same grids (one mesh for both).
  const TG = V.TAG = { skin: 1, hair: 2, cloth: 3, leather: 4, metal: 5, other: 6, eye: 7 };
  function mkT(x0, x1, y0, y1, z0, z1, tag) {
    const P = mk(x0, x1, y0, y1, z0, z1), g = P.g;
    P.tag = tag || TG.cloth;
    P.set = function (x, y, z, c, e, t) {
      if (typeof c === 'function') c = c(x, y, z);
      if (c === null || c === undefined) return;
      const X = x - x0, Y = y - y0, Z = z - z0;
      if (!g.in(X, Y, Z)) return;
      g.c[g.i(X, Y, Z)] = ((c & 0xffffff) | ((e ? 1 : 0) << 24) | (1 << 25) | ((t || P.tag) << 26)) >>> 0;
    };
    P.get = (x, y, z) => g.get(x - x0, y - y0, z - z0);
    P.tagAt = (x, y, z) => (P.get(x, y, z) >>> 26) & 7;
    // (an ellipsoid with its material: a bun is hair, a chef's hat cloth — not the part's own tag, the head's skin)
    P.ell = function (cx, cy, cz, rx, ry, rz, c, keep, t) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 > 1) continue;
        if (keep && !keep(x, y, z)) continue;
        P.set(x, y, z, c, 0, t);
      }
    };
    P.paintT = (x, y, z, c, t) => { if (P.has(x, y, z)) P.set(x, y, z, c, 0, t); };
    return P;
  }
  // the skeletons (model units): the hip joint, the knee (in the thigh's frame), the shoulder joint, the elbow (in the
  // upper arm's frame), the chin (the head's pivot), the legs' and arms' distance from the middle line, the torso's half
  // width; the head's pivot sits half a unit right on the child (its skull is 6 wide: centred on the body)
  const SKEL = V.SKEL = {
    adult: { H: 58, hip: 29, knee: -14, sh: 46, elbow: -10, head: 50, legX: 2.5, armX: 6, hw: 4, hx: 0, fore: 8, hand: 6 },
    child: { H: 45, hip: 20, knee: -10, sh: 32, elbow: -6, head: 36, legX: 1.5, armX: 5, hw: 3, hx: 0.5, fore: 5, hand: 4 },
  };
  // the torso's rows (y relative to the hip joint): [half width, front z, back z]; the corners are cut (a rounder body)
  const TORSO = {
    adult: { '-3': [3, -2, 1], '-2': [4, -3, 2], '-1': [4, -3, 2], 0: [4, -3, 2], 1: [4, -3, 2], 2: [4, -3, 2], 3: [4, -3, 2], 4: [4, -3, 2], 5: [4, -3, 2], 6: [4, -3, 2], 7: [4, -3, 2], 8: [4, -3, 2], 9: [4, -3, 3], 10: [4, -3, 3], 11: [4, -3, 3], 12: [4, -3, 3], 13: [4, -3, 3], 14: [4, -3, 3], 15: [4, -3, 2], 16: [4, -3, 2], 17: [4, -2, 2], 18: [3, -2, 1], 19: [1, -1, 1], 20: [1, -1, 1] },
    child: { '-2': [2, -2, 1], '-1': [3, -2, 2], 0: [3, -2, 2], 1: [3, -2, 2], 2: [3, -2, 2], 3: [3, -2, 2], 4: [3, -2, 2], 5: [3, -2, 2], 6: [3, -2, 2], 7: [3, -2, 2], 8: [3, -2, 2], 9: [3, -2, 2], 10: [3, -2, 2], 11: [3, -2, 2], 12: [3, -2, 1], 13: [2, -2, 1], 14: [1, -1, 1], 15: [1, -1, 0] },
  };
  // the skull's rows (y above the chin): [x left, x right, front z, back z]; the vertical corners are cut
  const SKULL = {
    adult: { xl: -2, xr: 2, top: 6, z0: -3, z1: 2, eyes: [-1, 1], rows: [[-1, 1, -3, 0], [-2, 2, -3, 1], [-2, 2, -3, 2], [-2, 2, -3, 2], [-2, 2, -3, 2], [-2, 2, -3, 2], [-2, 2, -3, 2]] },
    child: { xl: -3, xr: 2, top: 7, z0: -3, z1: 2, eyes: [-2, 1], rows: [[-2, 1, -3, 0], [-3, 2, -3, 1], [-3, 2, -3, 2], [-3, 2, -3, 2], [-3, 2, -3, 2], [-3, 2, -3, 2], [-3, 2, -3, 2], [-3, 2, -3, 2]] },
  };
  // the outfit families (step 3): every villager wears one; the trades and the Weißstadt's robes and coats choose it
  // a-adventure (R56-07): what a person wears over the shirt — Folk.vary's choice (L.acc, null: nothing) or the trade's
  V.accOf = (L, role) => (L.acc !== undefined ? L.acc : role.acc);
  V.FAMILIES = ['shirt', 'overalls', 'apron', 'smith', 'tunic', 'vest', 'coat', 'frock', 'robe', 'whitecoat', 'suit', 'armor', 'jumpsuit', 'shawl', 'dress', 'tee', 'gown', 'cape'];
  V.familyOf = function (L) {
    const kid = L.age === 'child', role = V.ROLES[L.role] || V.ROLES.farmer, acc = V.accOf(L, role) || '';
    if (kid) return L.kidAcc === 'overalls' && !L.dress ? 'overalls' : L.dress ? 'dress' : 'tee';
    if (L.garb === 'robe') return 'robe';
    if (L.garb === 'coat') return 'coat';
    if (L.garb === 'tunic' || L.garb === 'gown' || L.garb === 'cape') return L.garb;   // (t-folk: the Weißstadt's other garbs)
    switch (acc) {
      case 'overalls': return 'overalls';
      case 'apron': case 'apron2': return 'apron';
      case 'leather': return 'smith';
      case 'robe': return 'robe';
      case 'cross': return 'whitecoat';
      case 'sash': return L.role === 'mayor' ? 'frock' : 'suit';
      case 'belt': return L.role === 'builder' ? 'vest' : 'tunic';
      case 'armor': return 'armor';
      case 'flight': return 'jumpsuit';
      case 'shawl': return 'shawl';
    }
    return L.dress ? 'dress' : 'shirt';
  };

  const STRIDE = { robe: 0.28, coat: 0.32, frock: 0.34, whitecoat: 0.32, dress: 0.36, tunic: 0.45, suit: 0.5, gown: 0.28, cape: 0.45 };
  // a person's legs for the gait (folkanim.js FA.gait): the hip joint's height, the thigh and the shin (model units), the
  // draw scale, the widest swing the clothes allow — without building the model (the villagers' pose needs it each frame)
  // (t-folk2: the arms' bones for the arm solve — the upper arm to the elbow, the forearm to the wrist, the shoulder joint
  // over the hip joint —, the torso's and the legs' widths, what the hands hold — a bag, a basket or a can hangs from the
  // right, a barista's tray lies on it, an elder's cane in the left —, the clothes for sitting: a robe or a gown drapes over
  // the knees (2), a coat's or a dress's skirt lies on the thighs (1))
  const SKIRT = { robe: 2, gown: 2, coat: 1, frock: 1, whitecoat: 1, cape: 1, tunic: 1, dress: 1 };
  V.toolOf = function (L) { const role = V.ROLES[L.role] || V.ROLES.farmer; return L.age === 'child' ? null : L.tool !== undefined && L.tool !== null ? L.tool : L.role === 'hero' ? null : role.tool; };
  V.gaitFor = function (L) {
    const kid = L.age === 'child', S = kid ? SKEL.child : SKEL.adult, fam = V.familyOf(L), role = V.ROLES[L.role] || V.ROLES.farmer;
    const tool = V.toolOf(L), carry = tool === 'bag' || tool === 'basket' || tool === 'can' || tool === 'tray' || tool === 'lantern' ? tool : null;
    return VR.FolkAnim.gait({ unit: 32, scale: kid ? 0.82 : 1, hip: S.hip, thigh: -S.knee, shin: S.hip + S.knee, stride: STRIDE[fam] || 0.6, kid, stoop: L.age === 'elder' ? 0.12 : 0,
      arm: { L1: -S.elbow, L2: S.fore, x: S.armX, y: S.sh - S.hip }, hw: S.hw, legX: S.legX, wide: fam === 'robe' || fam === 'gown' ? 1 : 0,
      carry, cane: !kid && L.age === 'elder' && role.tool === 'cane', item: tool, skirt: SKIRT[fam] || 0 });
  };
  // ============================== u-worlds3 · the natives' own things in the hand (instead of the role's hoe and bag)
  // our own designs: the Wellari's shell staff, the Dunelin's lantern pole, the Glutani's ember tongs, the Regoli's crystal
  // finder, the Nivari's frost chime. set(x, y, z, c, e): y up the shaft from the fist (fy), z forward (z0 the shaft's)
  V.SPECIES_TOOL = { aqua: 'shellstaff', ocker: 'lanternpole', zinn: 'tongs', basalt: 'finder', opal: 'chime' };
  const SP_TOOLS = new Set(Object.values(V.SPECIES_TOOL));
  function speciesItem(set, t, fy, z0) {
    if (t === 'lantern') { handLantern(set, fy, z0 + 2); return true; }   // f-polish4: the lamplighter's lantern
    if (!SP_TOOLS.has(t)) return false;
    const wood = (y) => mul(0x7A5236, (y & 1) ? 0.95 : 1.03);
    if (t === 'shellstaff') {
      for (let y = fy - 13; y <= fy + 11; y++) set(0, y, z0, mul(0xD8C8A0, (y & 1) ? 0.94 : 1.02), 0);
      for (let y = fy + 12; y <= fy + 16; y++) for (let z = z0 - 2; z <= z0 + 2; z++) for (let x = -2; x <= 2; x++) {
        const d = x * x + (y - fy - 14) * (y - fy - 14) * 0.9 + (z - z0) * (z - z0); if (d > 5.2) continue;
        set(x, y, z, (x + y + z) % 3 === 0 ? 0x5ACCC8 : mix(0xF4B4A0, 0xFFF0E0, (y - fy - 12) / 5), 0);
      }
      set(0, fy + 17, z0, 0xFFF0E0, 0);
    } else if (t === 'lanternpole') {
      for (let y = fy - 12; y <= fy + 13; y++) set(0, y, z0, wood(y), 0);
      for (let z = z0 - 4; z <= z0; z++) set(0, fy + 13, z, 0x3A2A20, 0);
      set(0, fy + 12, z0 - 4, 0x3A2A20, 0);
      for (let y = fy + 7; y <= fy + 11; y++) for (let z = z0 - 5; z <= z0 - 3; z++) for (let x = -1; x <= 1; x++) {
        const edge = y === fy + 7 || y === fy + 11, core = !edge && x === 0 && z === z0 - 4;
        set(x, y, z, edge ? 0x3A2A20 : core ? 0xFFE6A0 : 0xFFB040, edge ? 0 : 1);
      }
    } else if (t === 'tongs') {
      for (let z = z0 - 10; z <= z0; z++) for (const x of [-1, 1]) set(z < z0 - 2 ? x : 0, fy, z, mul(0x50545C, (z & 1) ? 0.92 : 1.05), 0);
      for (let z = z0 - 12; z <= z0 - 10; z++) for (let y = fy - 1; y <= fy + 1; y++) set(0, y, z, y === fy && z === z0 - 11 ? 0xFFE080 : 0xFF7A2A, 1);
    } else if (t === 'finder') {
      for (let z = z0 - 6; z <= z0; z++) set(0, fy, z, 0x8A92A0, 0);
      for (let y = fy - 2; y <= fy + 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y - fy) >= 2 && Math.abs(x) + Math.abs(y - fy) <= 3) set(x, y, z0 - 7, 0xB8C0CC, 0);
      for (let z = z0 - 9; z <= z0 - 7; z++) set(0, fy, z, 0x7AD8FF, 1);
      set(0, fy + 1, z0 - 8, 0xC8F0FF, 1);
    } else {
      for (let y = fy - 4; y <= fy + 12; y++) set(0, y, z0, 0xD8E8F4, 0);
      for (let x = -3; x <= 3; x++) set(x, fy + 12, z0, 0xB8D0E4, 0);
      for (const x of [-3, 0, 3]) for (let k = 1; k <= (x ? 3 : 4); k++) set(x, fy + 12 - k, z0, k >= (x ? 3 : 4) ? 0xE8F8FF : 0x9AD4F4, k >= (x ? 3 : 4) ? 1 : 0);
    }
    return true;
  }
  // ============================== f-polish4 · the lamplighter's hand lantern (natives.js swaps it in at night)
  // our own design: a short bail from the fist, a dark iron cage with a peaked cap, the warm flame glass glowing inside;
  // it hangs straight down from the fist (folkanim.js: a carried thing). zc: the hanging middle's z
  V.LANTERN_GLOW = 0xFFC860;
  function handLantern(set, fy, zc) {
    // (run 2: 5 voxels across read as a spark at the hip — now 7 across and 9 high, some 22 × 28 cm, a hand lantern's size)
    const iron = 0x2A221C, A = (v) => Math.abs(v);
    set(0, fy - 1, zc, iron, 0); set(0, fy - 2, zc, iron, 0);
    for (let x = -1; x <= 1; x++) for (let z = zc - 1; z <= zc + 1; z++) set(x, fy - 3, z, iron, 0);
    for (let x = -2; x <= 2; x++) for (let z = zc - 2; z <= zc + 2; z++) set(x, fy - 4, z, iron, 0);
    for (let y = fy - 12; y <= fy - 5; y++) for (let z = zc - 3; z <= zc + 3; z++) for (let x = -3; x <= 3; x++) {
      const ex = A(x) === 3, ez = A(z - zc) === 3, rim = y === fy - 5 || y === fy - 12, mid = y === fy - 9;
      if (ex && ez) set(x, y, z, iron, 0);                                         // the four posts
      else if (rim) set(x, y, z, ex || ez ? iron : mul(iron, 1.25), 0);            // the cap's and the foot's plates
      else if (ex || ez) set(x, y, z, mid && (A(x) + A(z - zc)) % 2 ? iron : 0xFFB347, 1);   // the warm glass, a thin band
      else set(x, y, z, A(x) <= 1 && A(z - zc) <= 1 && y >= fy - 10 && y <= fy - 7 ? 0xFFF2C8 : V.LANTERN_GLOW, 1);   // the flame
    }
    for (let x = -2; x <= 2; x++) for (let z = zc - 2; z <= zc + 2; z++) set(x, fy - 13, z, iron, 0);
  }
  // ============================== the fine face (t-folk, Echte Menschen: the smooth path only)
  // The surface nets give a vertex the mean colour of the voxel faces round it, so a one-voxel eye or lip at 32 a block
  // (3 cm) fades into the skin of the smooth head — the eyes thin slits, the lips gone. The smooth path takes the head at
  // 64 a block: the 32-a-block head with its face wiped (the skin plain, the eye sockets filled, the nose and the glasses
  // off) taken up smoothly (a fine voxel is set where the trilinear blend of the coarse voxels round it reaches ½: the
  // corners round off, a one-voxel brim or braid stays), then the face drawn anew at 1.5 cm a voxel: the eyes three
  // voxels wide — the white, the iris, the white — under the upper lid's line, the brows, a nose standing out from the
  // bridge to its tip, two lips, a child's rosy cheeks, an elder's lines, the frames of glasses round the eyes and back to
  // the ears, a moustache over the lower lip. The lids (blinking) and the talking mouth at the same scale.
  // C: { head (the 32 head's VoxGrid), A (the skull), eyeY, skin, hair, eye, kid, elder, beard, glasses, frame, freckles,
  // lashes, bald } → { head, lids, mouth }: VoxGrids with res 2 in fine units (a fine voxel X spans the head's
  // [X/2, X/2 + ½]); head.face: the features' places in the head's units (the tests measure there)
  function fineFace(C) {
    const g = C.head, A = C.A, skin = C.skin;
    const SK = (c, t) => ((c & 0xffffff) | (1 << 25) | ((t || TG.skin) << 26)) >>> 0;
    // the coarse head wiped
    const w = new Uint32Array(g.c.length);
    for (let i = 0; i < g.c.length; i++) { const v = g.c[i]; if (!v) continue; const t = (v >>> 26) & 7; w[i] = t === TG.skin || t === TG.eye ? SK(skin) : v; }
    const wi = (x, y, z) => { const X = x + g.ox, Y = y + g.oy, Z = z + g.oz; return g.in(X, Y, Z) ? g.i(X, Y, Z) : -1; };
    const wat = (x, y, z) => { const i = wi(x, y, z); return i < 0 ? 0 : w[i]; };
    for (const ex of A.eyes) { const i = wi(ex, C.eyeY, A.z0); if (i >= 0) w[i] = SK(skin); }
    if (!C.kid) { const i = wi(0, 2, A.z0 - 1); if (i >= 0) w[i] = 0; }
    if (C.glasses) for (let z = -g.oz; z < g.sz - g.oz; z++) for (let x = -g.ox; x < g.sx - g.ox; x++) { const i = wi(x, C.eyeY, z); if (i >= 0 && w[i] && ((w[i] >>> 26) & 7) === TG.metal) w[i] = 0; }
    // its box, taken up to 64 a block (three fine voxels' margin round it: the nose's tip, the glasses' arms)
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let Y = 0; Y < g.sy; Y++) for (let Z = 0; Z < g.sz; Z++) for (let X = 0; X < g.sx; X++) if (w[g.i(X, Y, Z)]) { const x = X - g.ox, y = Y - g.oy, z = Z - g.oz; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const fx0 = 2 * x0 - 3, fy0 = 2 * y0 - 3, fz0 = 2 * z0 - 3, fx1 = 2 * x1 + 4, fy1 = 2 * y1 + 4, fz1 = 2 * z1 + 4;
    const OX = -fx0, OY = -fy0, OZ = -fz0, SX = fx1 - fx0 + 1, SY = fy1 - fy0 + 1, SZ = fz1 - fz0 + 1;
    // (u-folk2: the head a little larger than life — 8 % a grown-up's, 3 % a child's —, the warm read of a cartoon film's
    // people; the fine grids' res scales them about the head's pivot at the chin, the hat and the hair with them)
    const HS = C.kid ? 1.03 : 1.08, RES = 2 / HS;
    const grid = () => { const q = new VR.VoxGrid(SX, SY, SZ, OX, OY, OZ); q.res = RES; return q; };
    const F = grid();
    for (let Y = fy0; Y <= fy1; Y++) for (let Z = fz0; Z <= fz1; Z++) for (let X = fx0; X <= fx1; X++) {
      const x = Math.floor(X / 2), y = Math.floor(Y / 2), z = Math.floor(Z / 2), dx = X & 1 ? 1 : -1, dy = Y & 1 ? 1 : -1, dz = Z & 1 ? 1 : -1;
      let s = 0, best = 0, bw = 0;
      for (let k = 0; k < 8; k++) {
        const ax = k & 1, ay = (k >> 1) & 1, az = (k >> 2) & 1;
        const v = wat(x + (ax ? dx : 0), y + (ay ? dy : 0), z + (az ? dz : 0)); if (!v) continue;
        const wt = (ax ? 0.25 : 0.75) * (ay ? 0.25 : 0.75) * (az ? 0.25 : 0.75);
        s += wt; if (wt > bw) { bw = wt; best = v; }
      }
      if (s >= 0.5) F.c[F.i(X + OX, Y + OY, Z + OZ)] = best;
    }
    // the hollows no ray reaches (the hair's shell over the skull's rounded crown leaves tunnels): filled, so the mesh has
    // no inner surfaces (a flood from the box's border through the empty voxels; what it does not reach is inside)
    {
      const N = F.c.length, seen = new Uint8Array(N), stack = [];
      for (let b = 0; b < SY; b++) for (let c = 0; c < SZ; c++) for (let a = 0; a < SX; a++) {
        if (a > 0 && a < SX - 1 && b > 0 && b < SY - 1 && c > 0 && c < SZ - 1) continue;
        const i = F.i(a, b, c); if (!F.c[i] && !seen[i]) { seen[i] = 1; stack.push(i); }
      }
      const SXZ = SX * SZ;
      while (stack.length) {
        const i = stack.pop(), a = i % SX, c = ((i / SX) | 0) % SZ, b = (i / SXZ) | 0;
        if (a > 0) { const j = i - 1; if (!seen[j] && !F.c[j]) { seen[j] = 1; stack.push(j); } }
        if (a < SX - 1) { const j = i + 1; if (!seen[j] && !F.c[j]) { seen[j] = 1; stack.push(j); } }
        if (c > 0) { const j = i - SX; if (!seen[j] && !F.c[j]) { seen[j] = 1; stack.push(j); } }
        if (c < SZ - 1) { const j = i + SX; if (!seen[j] && !F.c[j]) { seen[j] = 1; stack.push(j); } }
        if (b > 0) { const j = i - SXZ; if (!seen[j] && !F.c[j]) { seen[j] = 1; stack.push(j); } }
        if (b < SY - 1) { const j = i + SXZ; if (!seen[j] && !F.c[j]) { seen[j] = 1; stack.push(j); } }
      }
      for (let i = 0; i < N; i++) if (!F.c[i] && !seen[i]) { const up = i + SXZ < N ? F.c[i + SXZ] : 0; F.c[i] = up || F.c[i - 1] || F.c[i + 1] || SK(skin); }
    }
    // ---- the face at 1.5 cm a voxel (fine units; the face looks toward −z; left and right mirrored about the skull's middle)
    const idx = (q, X, Y, Z) => { const a = X + OX, b = Y + OY, c = Z + OZ; return q.in(a, b, c) ? q.i(a, b, c) : -1; };
    const fget = (X, Y, Z) => { const i = idx(F, X, Y, Z); return i < 0 ? 0 : F.c[i]; };
    const fset = (q, X, Y, Z, c, t) => { const i = idx(q, X, Y, Z); if (i >= 0) q.c[i] = SK(c, t); };
    const frontZ = (X, Y) => { for (let Z = fz0; Z <= fz1; Z++) if (fget(X, Y, Z)) return Z; return null; };
    // (the face is drawn on skin only: a ranger's visor, a fringe, a beard keep theirs — `over` paints on anything)
    const skinAt = (X, Y, Z) => ((fget(X, Y, Z) >>> 26) & 7) === TG.skin;
    const paint = (X, Y, c, t, over) => { const Z = frontZ(X, Y); if (Z !== null && (over || skinAt(X, Y, Z))) fset(F, X, Y, Z, c, t); };
    const bL = A.xl + A.xr;                       // the left one of the two middle columns (the bridge, the philtrum)
    const mir = (X) => 2 * bL + 1 - X;
    const both = (X, Y, c, t, over) => { paint(X, Y, c, t, over); paint(mir(X), Y, c, t, over); };
    const Ye = 2 * C.eyeY + 1, eL = bL - 2;      // the eye row; the left iris's column (the eye: eL − 1 … eL + 1)
    const LASH = 0x2A1D1C, PINK = 0xFF7E86;
    // ---- u-worlds3 · a native's own face (friendly, cartoon-warm, our own designs) instead of a person's: no brows, no
    // nose, no lips — the Wellari's big round eyes and a small smile with gill marks, the Dunelin's amber eyes with a
    // slit pupil and the nose pad on the muzzle, the Glutani's glowing ember eyes under a rock brow, the Regoli's huge
    // glinting eyes and a little round mouth with rosy dots, the Nivari's almond ice-blue eyes with frost lashes and a
    // rose crystal on the brow. The lids close what the eyes cover; the mouth darkens before its line.
    if (C.species) {
      const sp = C.species, O = TG.other, EY = TG.eye, HR = TG.hair, fc = C.featC || 0xffffff, SKE = (c, t) => (SK(c, t) | (1 << 24)) >>> 0;
      const eyeAt2 = [], mouthAt = [];
      const put = (X, Y, c, t, em, list) => { const Z = frontZ(X, Y); if (Z === null) return; F.c[idx(F, X, Y, Z)] = em ? SKE(c, t) : SK(c, t); if (list) list.push([X, Y, Z]); };
      const pair = (X, Y, c, t, em, list) => { put(X, Y, c, t, em, list); put(mir(X), Y, c, t, em, list); };
      // an eye round (cx, cy) with radii rx, ry: col(u, v) gives the colour at the offsets (−1 … 1), the eye stays left of
      // the bridge (X ≤ eL + 1) — the right one mirrored
      const eye = (cx, cy, rx, ry, col, em) => {
        for (let Y = Math.floor(cy - ry); Y <= Math.ceil(cy + ry); Y++) for (let X = Math.floor(cx - rx); X <= Math.min(eL + 1, Math.ceil(cx + rx)); X++) {
          const u = (X - cx) / rx, v = (Y - cy) / ry; if (u * u + v * v > 1.05) continue;
          const c = col(u, v); if (c === null) continue;
          pair(X, Y, c, EY, em && em(u, v), eyeAt2);
        }
      };
      const dark = 0x0E1018, glint = 0xFFFFFF;
      let mouthY = Ye - 5;
      if (sp === 'aqua') {
        const ir = mix(C.eye, 0x0A0806, 0.45), rim = mix(C.eye, fc, 0.5);
        eye(eL - 0.5, Ye - 0.5, 2.15, 2.15, (u, v) => (u < -0.25 && v > 0.25 && u > -0.8 ? glint : u * u + v * v > 0.62 ? rim : ir));
        for (const X of [bL - 1, bL]) pair(X, Ye - 5, mul(skin, 0.5), O, 0, mouthAt);
        pair(bL - 2, Ye - 4, mul(skin, 0.6), O);
        for (const Y of [Ye - 3, Ye - 4]) pair(eL - 3, Y, mix(skin, fc, 0.55), O);
        pair(eL - 2, Ye - 4, mix(skin, fc, 0.4), O);
      } else if (sp === 'ocker') {
        const amber = mix(0xE8A030, C.eye, 0.2);
        eye(eL - 0.5, Ye, 2.1, 1.35, (u) => (Math.abs(u) < 0.3 ? dark : u < -0.6 ? mix(amber, 0xFFF0C0, 0.5) : amber));
        for (let X = eL - 2; X <= eL + 1; X++) pair(X, Ye + 2, mix(skin, 0x3A2010, 0.55), HR);
        pair(eL - 3, Ye + 2, mix(skin, 0x3A2010, 0.35), HR);
        // the nose pad on the muzzle's front, the mouth under it
        for (const Y of [Ye - 2, Ye - 3]) pair(bL, Y, 0x2A1A14, O);
        pair(bL, Ye - 5, mul(skin, 0.45), O, 0, mouthAt); pair(bL - 1, Ye - 4, mul(skin, 0.55), O);
        mouthY = Ye - 5;
      } else if (sp === 'zinn') {
        const ember = mix(fc, 0xFFFFFF, 0.3), brow = mul(skin, 0.62);
        for (let X = eL - 3; X <= eL + 1; X++) pair(X, Ye + 2, brow, O);
        eye(eL - 0.5, Ye - 0.3, 2.1, 1.35, (u, v) => (Math.abs(u) < 0.3 && Math.abs(v) < 0.5 ? 0x2A0A04 : v > 0.35 && u < 0 ? mix(ember, 0xFFFFFF, 0.6) : ember), (u, v) => !(Math.abs(u) < 0.3 && Math.abs(v) < 0.5));
        for (let X = bL - 2; X <= bL; X++) pair(X, Ye - 5, X === bL ? mix(fc, 0x401000, 0.5) : mul(skin, 0.45), O, 0, mouthAt);
        pair(bL - 3, Ye - 4, mul(skin, 0.55), O);
      } else if (sp === 'basalt') {
        const ir = mix(C.eye, 0x101828, 0.3);
        eye(eL - 0.5, Ye - 0.5, 2.7, 2.7, (u, v) => (u < -0.15 && u > -0.75 && v > 0.15 && v < 0.75 ? glint : (u > 0.25 && u < 0.7 && v < -0.3 && v > -0.75) ? mix(ir, 0xBFE6FF, 0.6) : ir), (u, v) => u < -0.15 && v > 0.15 && u > -0.75 && v < 0.75);
        pair(bL, Ye - 5, 0x3A1E24, O, 0, mouthAt); pair(bL, Ye - 6, mul(skin, 0.6), O);
        for (const X of [eL - 2, eL - 1]) pair(X, Ye - 4, mix(skin, 0xFF7E86, 0.45), O);
        mouthY = Ye - 5;
      } else {
        const ice = mix(0x9FD8FF, C.eye, 0.25), lash = 0xE8F6FF;
        eye(eL - 0.5, Ye - 0.5, 2.1, 1.1, (u) => (Math.abs(u + 0.1) < 0.25 ? mix(ice, 0x101828, 0.75) : Math.abs(u) < 0.6 ? ice : 0xF4F8FC));
        for (let X = eL - 2; X <= eL + 1; X++) pair(X, Ye + 1, lash, HR);
        pair(eL - 3, Ye + 2, lash, HR);
        for (const X of [bL]) for (const Y of [Ye + 3, Ye + 4]) pair(X, Y, 0xF4A0C8, O, 1);
        pair(bL, Ye - 5, mix(skin, 0x5A6AA0, 0.55), O, 0, mouthAt);
        for (const [X, Y] of [[eL - 2, Ye - 3], [eL - 1, Ye - 4], [eL - 3, Ye - 4]]) pair(X, Y, mix(skin, 0xFFFFFF, 0.45), O);
      }
      const lids = grid(), mouth = grid();
      for (const [X, Y, Z] of eyeAt2) fset(lids, X, Y, Z - 1, mul(skin, 0.9));
      for (const [X, Y, Z] of mouthAt) { fset(mouth, X, Y, Z - 1, 0x3A1418); fset(mouth, X, Y - 1, Z - 1, 0x3A1418); }
      // (u-folk2: a native's expressions — `joy` the mouth widened and its corners up, `wow` the mouth a round O)
      const joy = grid(), wow = grid();
      for (const [X, Y, Z] of mouthAt) { fset(joy, X, Y, Z - 1, 0x4A1820); fset(wow, X, Y, Z - 1, 0x3A1418); fset(wow, X, Y - 1, Z - 1, 0x3A1418); fset(wow, X, Y - 2, Z - 1, 0x3A1418); }
      if (mouthAt.length) { let xa = 1e9, xb = -1e9, Ym = 0, Zm = 0; for (const [X, Y, Z] of mouthAt) { if (X < xa) { xa = X; Ym = Y; Zm = Z; } if (X > xb) xb = X; } fset(joy, xa - 1, Ym + 1, Zm - 1, 0x4A1820); fset(joy, xb + 1, Ym + 1, Zm - 1, 0x4A1820); }
      const hu = (X) => (X + 0.5) / RES;
      F.face = { kind: sp, eyesX: [hu(eL), hu(mir(eL))], eyeY: (Ye + 0.5) / RES, mouthX: (bL + 1) / RES, mouthY: (mouthY + 1) / RES + 0.25, noseY: (Ye - 2) / RES + 0.25, cheekX: hu(eL), cheekY: hu(Ye - 2), scale: HS };
      return { head: F, lids, mouth, joy, wow };
    }
    // the eyes: the white, the iris, the white, in the face's plane (sunk a voxel into a socket they went dark whenever
    // the light came from behind: the socket's occlusion and its shadow — in the game the eyes read as slits); the iris dark
    // enough to read on every skin, the outer white a shade greyer (the eye's round). The lids close them from before
    const iris = mix(C.eye, 0x0A0806, 0.35), white = 0xF2EEE6, whiteO = 0xDED8CE;
    const eyeAt = [];
    // (u-folk2, the owner: „die Bewohner sehen nicht wirklich echt aus" — the eye was ONE fine row, a slit at any
    // distance: now two rows high and four wide — the outer white, a two-wide iris, the inner white — with a catch-light
    // in the iris's upper outer corner, the warm spark a cartoon-film eye lives by; the pupil a shade darker below it)
    const pupil = mix(C.eye, 0x050404, 0.62), glint = 0xFFFCF4;
    for (const Y of [Ye - 1, Ye]) for (const X0 of [eL - 2, eL - 1, eL, eL + 1]) for (const X of [X0, mir(X0)]) {
      const Z = frontZ(X, Y); if (Z === null || !skinAt(X, Y, Z)) continue;
      const c = X0 === eL - 2 ? whiteO : X0 === eL + 1 ? white : X0 === eL - 1 ? (Y === Ye ? glint : iris) : (Y === Ye ? iris : pupil);
      fset(F, X, Y, Z, c, TG.eye); eyeAt.push([X, Z - 1, Y]);
    }
    // the upper lid's line over the eye (darker with lashes, a flick at the outer corner), a shade under it
    // (the features that must stay crisp carry a tag of their own — the lid's line the eye's, the brows the hair's, the
    // lips another: the smooth surface keeps a crease where two tags meet instead of blending their colours)
    const lid = mix(skin, LASH, C.kid ? 0.5 : C.lashes ? 0.72 : 0.5);
    for (const X of [eL - 2, eL - 1, eL, eL + 1]) both(X, Ye + 1, lid, TG.eye);
    if (C.lashes && !C.kid) both(eL - 3, Ye + 1, mix(skin, LASH, 0.5), TG.eye);
    // the brows: from over the eye's inner corner outward, the hair's colour over the skin (an elder's greyer); u-folk2:
    // the brow a row above the lid (it lifts in surprise: the `wow` part)
    const browC = C.elder ? mix(skin, mix(C.hair, 0xE6E6E6, 0.45), 0.5) : C.bald ? mix(skin, 0x3A2A20, 0.45) : mix(skin, mul(C.hair, 0.72), 0.62);
    // (u-folk2: the brow two rows over the lid's line — an open, friendly face; a row nearer read as a heavy, tired lid)
    for (let X = eL - 2; X <= eL + 1; X++) both(X, Ye + 3, browC, TG.hair);
    // the nose: the bridge between the eyes stays in the face's plane (the eyes are a voxel in), below it the nose stands
    // a voxel out down to its tip; a child's is a small button. The nostrils' wings a shade beside the tip
    // (a grown-up's tip, the nose's lowest row, two voxels out: the smoothing takes some of it back)
    const noseRows = C.kid ? [Ye - 2, Ye - 3] : [Ye - 1, Ye - 2, Ye - 3];
    for (const Y of noseRows) for (const X of [bL, bL + 1]) {
      const Z = frontZ(X, Y); if (Z === null || !skinAt(X, Y, Z)) continue;
      fset(F, X, Y, Z - 1, mul(skin, 1.02));
      if (!C.kid && Y === Ye - 3) fset(F, X, Y, Z - 2, mul(skin, 1.03));
    }
    both(bL - 1, Ye - 3, mul(skin, 0.9));
    // the lips under it: the upper lip four voxels wide, darker at the corners, the lower lip fuller in the middle; an
    // elder's thinner; a moustache over the beard's lower lip
    const ty = Ye - 4, by = Ye - 5;
    // (the upper lip the skin darkened toward a deep rose, the lower one lighter toward a soft rose — it catches the light:
    // on a fair skin the rose reads, on a dark one the lower lip's lighter tone)
    const kL = C.elder ? 0.7 : C.kid ? 0.85 : 1;
    const lipU = mix(mul(skin, 0.75), 0xA84050, 0.32 * kL), lipL = mix(skin, 0xC86A78, 0.42 * kL), lipC = mix(mul(skin, 0.8), 0xA84050, 0.2 * kL);
    if (C.beard) {
      const mo = mul(C.hair, 0.95);
      both(bL - 1, ty, mo, TG.hair, true); both(bL, ty, mo, TG.hair, true);
      both(bL, by, lipL, TG.other, true);
    } else if (C.kid) { both(bL, ty, lipU, TG.other); both(bL, by, lipL, TG.other); }
    else { both(bL, ty, lipU, TG.other); both(bL - 1, ty, lipC, TG.other); both(bL, by, lipL, TG.other); }
    // u-folk2: the resting mouth smiles — its corners a row up, a shade darker; a soft blush on every cheek (warmer on a child)
    if (!C.beard) both(bL - 2, ty + 1, mix(mul(skin, 0.78), 0xA84050, 0.25 * kL), TG.other);
    for (const X of [eL - 2, eL - 1, eL]) both(X, Ye - 3, mix(skin, PINK, C.kid ? 0.3 : 0.16));
    // cheeks, freckles, an elder's lines
    if (C.kid) for (const X of [eL - 1, eL]) both(X, Ye - 3, mix(skin, PINK, 0.3));
    if (C.freckles) for (const [X, Y] of [[eL - 1, Ye - 2], [eL, Ye - 3], [eL + 1, Ye - 2]]) both(X, Y, mul(skin, 0.86));
    if (C.elder) { both(eL - 2, Ye, mul(skin, 0.9)); both(eL - 2, Ye - 1, mul(skin, 0.92)); both(bL - 2, ty, mul(skin, 0.92)); both(bL - 2, ty + 1, mul(skin, 0.94)); }
    // glasses: the frame's top over each eye and across the nose's root (the bridge), its outer sides, a fine lower rim (half
    // the frame's tone: a full dark ring read as a mask), the arms back over the ears
    if (C.glasses) {
      const fr = C.frame, low = mix(skin, fr, 0.4);
      // (u-folk2: round the eye's two rows — the frame's top over the lid's line, its lower rim under the eye)
      for (let X = eL - 3; X <= eL + 2; X++) { both(X, Ye + 2, fr, TG.metal); if (X <= eL + 1) both(X, Ye - 2, low, TG.metal); }
      both(eL - 3, Ye, fr, TG.metal); both(eL - 3, Ye - 1, fr, TG.metal); both(eL - 3, Ye + 1, fr, TG.metal);
      for (let Z = fz0; Z <= 1; Z++) for (const side of [-1, 1]) {
        // the head's side at the frame's row: the outermost voxel this deep, the arm a voxel beyond it
        let X = null;
        if (side < 0) { for (let x = fx0; x <= fx1; x++) if (fget(x, Ye + 2, Z)) { X = x - 1; break; } }
        else { for (let x = fx1; x >= fx0; x--) if (fget(x, Ye + 2, Z)) { X = x + 1; break; } }
        if (X !== null && (side < 0 ? X < eL - 1 : X > mir(eL - 1))) fset(F, X, Ye + 2, Z, fr, TG.metal);
      }
    }
    // the lids (drawn while blinking): skin in each eye's socket; the talking mouth: dark before the lips
    const lids = grid(), mouth = grid();
    for (const [X, Z, Y] of eyeAt) fset(lids, X, Y, Z, mul(skin, 0.9));
    for (const X of [bL, bL + 1]) for (const Y of [ty, by]) { const Z = frontZ(X, Y); if (Z !== null) fset(mouth, X, Y, Z - 1, 0x5A1E26); }
    // u-folk2: the expressions (folkjoy.js shows them like the lids): `joy` an open smile — the corners up, the upper
    // teeth, the dark mouth, a rosy lower lip; `wow` a round open mouth and the brows a row higher
    const joy = grid(), wow = grid();
    const on = (q, X, Y, c, t) => { const Z = frontZ(X, Y); if (Z !== null) fset(q, X, Y, Z - 1, c, t || TG.other); };
    for (let X = bL - 1; X <= bL + 2; X++) { on(joy, X, ty, X === bL - 1 || X === bL + 2 ? 0x4A1820 : 0xF6F0E6); on(joy, X, by, 0x4A1820); }
    for (const X of [bL, bL + 1]) on(joy, X, by - 1, mix(skin, 0xC86A78, 0.55));
    for (const X of [bL - 2, bL + 3]) on(joy, X, ty + 1, 0x4A1820);
    for (const X of [bL, bL + 1]) for (const Y of [ty, by, by - 1]) on(wow, X, Y, 0x3A1418);
    for (const X of [bL - 1, bL + 2]) on(wow, X, by, 0x4A1820);
    for (let X = eL - 2; X <= eL + 1; X++) { on(wow, X, Ye + 4, browC, TG.hair); on(wow, mir(X), Ye + 4, browC, TG.hair); on(wow, X, Ye + 3, skin, TG.skin); on(wow, mir(X), Ye + 3, skin, TG.skin); }
    // u-folk3: the far face (folk3.js shows it from 6 m, where the 3-cm eyes read as dots): a fine voxel before the face,
    // each eye a dark oval four wide and four high with a catch-light, a smile six wide with its corners up (not on a
    // beard) — the read of a friendly face at gameplay distance, on the head's bone like the expressions
    const faceFar = grid(), farIris = mix(C.eye, 0x0A0806, 0.55), farMouth = mix(mul(skin, 0.5), 0x7A2A36, 0.5);
    for (let Y = Ye - 2; Y <= Ye + 1; Y++) for (let X0 = eL - 2; X0 <= eL + 1; X0++) {
      const corner = (Y === Ye - 2 || Y === Ye + 1) && (X0 === eL - 2 || X0 === eL + 1); if (corner) continue;
      const c = X0 === eL - 1 && Y === Ye ? glint : farIris;
      on(faceFar, X0, Y, c, TG.other); on(faceFar, mir(X0), Y, c, TG.other);
    }
    if (!C.beard) { for (let X = bL - 1; X <= bL + 2; X++) on(faceFar, X, by, farMouth); for (const X of [bL - 2, bL + 3]) on(faceFar, X, by + 1, farMouth); }
    // where the features are (the head's units)
    const hu = (X) => (X + 0.5) / RES, hv = (Y) => Y / RES;
    F.face = { eyesX: [hu(eL - 0.5), hu(mir(eL) + 0.5)], eyeY: hv(Ye), mouthX: hv(bL + 1), mouthY: hv(by + 1) + 0.25, noseY: hv(Ye - 2) + 0.25, cheekX: hu(eL), cheekY: hu(Ye - 2), scale: HS };
    return { head: F, lids, mouth, joy, wow, faceFar };
  }
  // ============================== u-worlds2 · the natives' body plans
  // Five plans of our own on the person's rig (no new bones: the tail hangs on the hips, the plates on the upper arms,
  // the shell on the body, so every path — the voxel people, their half-resolution LOD, the smooth bodies — has them):
  //   Wellari (Aquamarin)  a wide, smooth dome head, big round eyes, no nose; a fluked swimmer's tail
  //   Dunelin (Ocker)      tall, a long neck (the head lifted 4 units), a short muzzle, russet stripes, a long tail
  //                        with a tuft
  //   Glutani (Zinnober)   stocky, a broad flat head with glowing amber seams, rock plates on the shoulders, a short
  //                        thick tail with an ember tip
  //   Regoli (Basalt)      small, a big round head with large eyes, a mineral shell on the back
  //   Nivari (Opal)        tall and slim, a long narrow crown, ice crystals down the back, a thin tail with a crystal tip
  // The patterns carry the 'other' tag (the smooth head keeps them; skin-tagged voxels are wiped to the plain skin).
  // V.SPECIES_BODY: the scale (villages.js draws with it) and the neck lift; speciesBody returns them for the rig.
  V.SPECIES_BODY = { aqua: { scale: 0.96, neck: 0 }, ocker: { scale: 1.1, neck: 4 }, zinn: { scale: 0.93, neck: 0 }, basalt: { scale: 0.8, neck: 0 }, opal: { scale: 1.07, neck: 1 } };
  function speciesBody(L, C) {
    const sp = V.SPECIES_BODY[L.species]; if (!sp) return null;
    const { head, body, hips, upper, A, skin, kid, eyeY } = C, OT = TG.other, SKT = TG.skin;
    const fc = L.featC || 0xffffff, dark = mul(skin, 0.78), lite = mix(skin, 0xffffff, 0.3);
    const P = (part, x, y, z, c, e, t) => { if (!part.has(x, y, z)) part.set(x, y, z, c, e || 0, t || SKT); };
    const S2 = (part, x, y, z, c, e, t) => part.set(x, y, z, c, e || 0, t || OT);   // (over what is there)
    const sc = kid ? 0.6 : 1, n = (v) => Math.max(1, Math.round(v * sc));
    // a tail on the hips: a path of points (y down, z back from the hip joint), its thickness, its end
    const tail = (pts, r0, r1, col, endF) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 2));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
          const f = (i + t) / (pts.length - 1), r = r0 + (r1 - r0) * f;
          for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx * dx + dy * dy + dz * dz <= r * r) hips.set(Math.round(x + dx), Math.round(y + dy), Math.round(z + dz), typeof col === 'function' ? col(f) : col, 0, SKT);
        }
      }
      if (endF) endF(pts[pts.length - 1]);
    };
    const X0 = A.xl, X1 = A.xr, Z0 = A.z0, Z1 = A.z1, top = A.top;
    if (L.species === 'aqua') {
      // a wide smooth dome: a shell at the sides and the back, the crown rounded higher
      for (let y = 1; y <= top - 1; y++) for (let z = Z0 + 1; z <= Z1; z++) { P(head, X0 - 1, y, z, skin); P(head, X1 + 1, y, z, skin); }
      for (let y = 1; y <= top - 1; y++) for (let x = X0; x <= X1; x++) P(head, x, y, Z1 + 1, skin);
      for (let z = Z0 + 1; z <= Z1; z++) for (let x = X0 + 1; x <= X1 - 1; x++) P(head, x, top + 1, z, skin);
      // big round eyes, two voxels tall, a light glint; no nose; a pale throat
      head.del(0, 2, Z0 - 1);
      for (const ex of A.eyes) { head.del(ex, eyeY + 1, Z0); S2(head, ex, eyeY + 1, Z0 + 1, mix(L.eye, 0x0a0806, 0.4)); S2(head, ex, eyeY, Z0 + 1, mix(L.eye, 0x0a0806, 0.5)); S2(head, ex, eyeY + 1, Z0, mix(L.eye, 0xffffff, 0.75), 0, OT); }
      for (let x = X0 + 1; x <= X1 - 1; x++) S2(head, x, 0, Z0 + 1, lite);
      // the fluked tail, spots on it
      if (!kid) tail([[0, -2, 3], [0, -6, 6], [0, -10, 8], [0, -14, 9]], 1.6, 1.0, (f) => mix(skin, fc, f * 0.5), (e) => {
        for (let x = -5; x <= 5; x++) { const ax = Math.abs(x); for (let dz = 0; dz <= 2; dz++) if (dz <= 2 - (ax > 3 ? 1 : 0)) hips.set(x, Math.round(e[1] - (ax > 3 ? 1 : 0)), Math.round(e[2] + dz + (ax >> 1)), mix(fc, 0xffffff, ax > 3 ? 0.3 : 0), 0, SKT); }
      });
      else tail([[0, -1, 2], [0, -4, 4], [0, -6, 5]], 1.1, 0.8, skin);
    } else if (L.species === 'ocker') {
      // the long neck (the rig lifts the head 4 units): skin from the collar up
      if (!kid) for (let y = 19; y <= 24; y++) for (let z = -2; z <= 1; z++) for (let x = -1; x <= 1; x++) if (!(Math.abs(x) === 1 && (z === -2 || z === 1))) body.set(x, y, z, y > 21 ? skin : mul(skin, 0.94), 0, SKT);
      // a short muzzle, its dark tip
      for (let x = -1; x <= 1; x++) for (let y = 0; y <= 2; y++) P(head, x, y, Z0 - 1, y === 0 && x !== 0 ? null : skin);
      S2(head, 0, 2, Z0 - 2, mul(skin, 0.45)); S2(head, 0, 1, Z0 - 2, mul(skin, 0.85));
      // russet stripes over the crown and the back of the head
      const str = mix(skin, 0x6a2a14, 0.55);
      for (let y = 3; y <= top; y += 2) for (let z = Z0 + 2; z <= Z1; z++) for (let x = X0; x <= X1; x++) if (head.has(x, y, z) && head.tagAt(x, y, z) === SKT && (x === X0 || x === X1 || z === Z1 || y === top)) head.set(x, y, z, str, 0, OT);
      // the long tail, curving back and up at its end, a dark tuft
      tail(kid ? [[0, -2, 3], [0, -6, 6], [0, -8, 8]] : [[0, -2, 3], [0, -8, 6], [0, -14, 9], [0, -17, 11], [0, -15, 12]], kid ? 1 : 1.3, 0.8, skin, (e) => hips.ell(e[0], e[1] + 1, e[2], 1.8, 2.2, 1.6, (x, y, z) => mul(str, 0.8 + H3(x, y, z, 77) * 0.2), null, SKT));
    } else if (L.species === 'zinn') {
      // a broad flat head: a shell at the sides, the crown flat
      for (let y = 0; y <= top - 1; y++) for (let z = Z0 + 1; z <= Z1; z++) { P(head, X0 - 1, y, z, dark); P(head, X1 + 1, y, z, dark); }
      // glowing amber seams (the smooth head keeps them: 'other')
      const glow = mix(fc, 0xffffff, 0.15);
      for (const [x, y, z] of [[X0 - 1, 1, Z0 + 1], [X0 - 1, 2, Z0 + 2], [X0 - 1, 3, Z0 + 2], [X1 + 1, 2, Z0 + 1], [X1 + 1, 3, Z0 + 2], [X1 + 1, 4, Z0 + 3], [-1, top - 1, Z0], [0, top - 2, Z0], [1, top - 1, Z0]]) if (head.has(x, y, z)) S2(head, x, y, z, glow, 1);
      // rock plates on the shoulders (on the upper arm, they swing with it), seams lit
      if (!kid) for (let y = 0; y <= 3; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) { const d = x * x / 9 + (y - 0.5) * (y - 0.5) / 9 + z * z / 9; if (d <= 1 && (y >= 1 || Math.abs(x) >= 2 || Math.abs(z) >= 2)) upper.set(x, y, z, (x + z + y) % 4 === 0 ? glow : mul(skin, 1.15 + H3(x, y, z, 61) * 0.2), (x + z + y) % 4 === 0 ? 1 : 0, OT); }
      // the short thick tail, an ember at its end
      tail([[0, -2, 3], [0, -5, 6], [0, -7, 8]], kid ? 1.3 : 2.0, 1.2, dark, (e) => { hips.set(0, Math.round(e[1]), Math.round(e[2]) + 1, glow, 1, OT); hips.set(0, Math.round(e[1]) - 1, Math.round(e[2]) + 1, glow, 1, OT); });
    } else if (L.species === 'basalt') {
      // the big round head: a shell all round but the face
      for (let y = 0; y <= top + 1; y++) for (let z = Z0; z <= Z1 + 1; z++) for (let x = X0 - 1; x <= X1 + 1; x++) {
        const dx = (x - C.cx) / 3.6, dy = (y - 3) / 4.4, dz = (z - C.zc - 0.5) / 3.7;
        if (dx * dx + dy * dy + dz * dz <= 1) P(head, x, y, z, skin);
      }
      // large eyes (2 × 2 each, a glint), the nose a dot
      head.del(0, 2, Z0 - 1);
      for (const ex of A.eyes) { const ox = ex < 0 ? -1 : 1; for (const [x, y] of [[ex, eyeY], [ex + ox, eyeY], [ex, eyeY + 1], [ex + ox, eyeY + 1]]) { head.del(x, y, Z0); S2(head, x, y, Z0 + 1, mix(L.eye, 0x101828, 0.3)); } S2(head, ex + ox, eyeY + 1, Z0, mix(fc, 0xffffff, 0.6), 1); }
      // the mineral shell on the back (over the garb), plates of the feature's colour
      if (!kid) for (let y = 2; y <= 18; y++) for (let z = 2; z <= 6; z++) for (let x = -5; x <= 5; x++) {
        const d = x * x / 25 + (y - 10) * (y - 10) / 81 + (z - 1) * (z - 1) / 25; if (d > 1 || d < 0.55) continue;
        if (body.has(x, y, z)) continue;
        body.set(x, y, z, (y % 5 === 0 || x === 0) ? mul(mix(skin, 0x303048, 0.5), 0.8) : mix(mix(skin, 0x606078, 0.4), fc, 0.12), 0, OT);
      }
    } else if (L.species === 'opal') {
      // a long narrow crown: two rows more, narrower
      for (let y = top + 1; y <= top + 2; y++) for (let z = Z0 + 1; z <= Z1 - (y === top + 2 ? 1 : 0); z++) for (let x = X0 + 1; x <= X1 - 1; x++) P(head, x, y, z, skin);
      // frosted cheeks
      S2(head, X0, 2, Z0 + 1, lite); S2(head, X1, 2, Z0 + 1, lite);
      // ice crystals down the back
      const ice = mix(fc, 0xffffff, 0.35);
      if (!kid) for (const y of [5, 9, 13, 17]) { const zb = 3; for (let k = 0; k <= 3 - (y === 5 ? 1 : 0); k++) { body.set(0, y + k, zb + k, ice, k >= 2 ? 1 : 0, OT); if (k < 2) { body.set(-1, y + k, zb + k, mul(ice, 0.85), 0, OT); body.set(1, y + k, zb + k, mul(ice, 0.85), 0, OT); } } }
      // the thin tail, a crystal at its tip
      tail(kid ? [[0, -2, 3], [0, -6, 5]] : [[0, -2, 3], [0, -9, 6], [0, -15, 9], [0, -18, 11]], 1.0, 0.7, skin, (e) => { for (let k = 0; k < 3; k++) hips.set(0, Math.round(e[1]) - k, Math.round(e[2]) + 1, ice, k === 1 ? 1 : 0, OT); hips.set(-1, Math.round(e[1]) - 1, Math.round(e[2]) + 1, mul(ice, 0.9), 0, OT); hips.set(1, Math.round(e[1]) - 1, Math.round(e[2]) + 1, mul(ice, 0.9), 0, OT); });
    }
    return { scale: sp.scale, neck: kid ? Math.round(sp.neck * 0.5) : sp.neck };
  }
  function buildPerson(L, opts) {
    const kid = L.age === 'child', elder = L.age === 'elder';
    const role = V.ROLES[L.role] || V.ROLES.farmer;
    const sd = strHash(V.lookKey(L));
    const rnd = (k) => H3(sd & 0xffff, k, sd >>> 16, 4242);
    const S = kid ? SKEL.child : SKEL.adult, A = kid ? SKULL.child : SKULL.adult, TR = kid ? TORSO.child : TORSO.adult;
    const skin = L.skin, hc = L.hair, shoes = L.shoes;
    const fam = V.familyOf(L);
    // the overlay of a trade over a Weißstadt robe or coat (the baker's apron, the mayor's sash, the healer's cross)
    const over = L.garb && !kid ? (/^(apron|apron2|sash|cross|armor)$/.test(role.acc || '') ? role.acc : null) : null;
    let shirt = L.shirt, pants = L.pants;
    if (fam === 'overalls') pants = 0x3A5A9A;
    if (fam === 'jumpsuit') pants = mul(shirt, 0.92);
    const trim = L.trim || 0xD8B048;
    const cx = (A.xl + A.xr) / 2, zc = (A.z0 + A.z1) / 2;
    const skinF = (x, y, z) => mul(skin, 1 + (H3(x, y, z, 5) - 0.5) * 0.02);
    const hcF = (x, y, z) => mul(hc, 0.9 + H3(x, y >> 1, z, 91) * 0.14);
    const cloth = (c, seed) => (x, y, z) => mul(c, 1 + (H3(x, y, z, seed) - 0.5) * 0.05);

    // ============================== head (the pivot at the chin, the face looks toward −z)
    const head = mkT(-9, 9, -10, 17, -10, 8, TG.skin);
    A.rows.forEach((r, y) => {
      for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) {
        const ex = x === r[0] || x === r[1], ez = z === r[2] || z === r[3];
        if (ex && ez && y > 0) continue;                                   // the vertical corners: a round skull
        if (y === A.top && (ex || ez) && !(x > r[0] && x < r[1] && ez)) continue;   // the crown rounds off
        head.set(x, y, z, skinF, 0, TG.skin);
      }
    });
    const F = (x, y, c, t) => head.set(x, y, A.z0, c, 0, t || TG.skin);
    const eyeY = 3, my = 1;
    // eyes (an iris dark enough to read on every skin), brows a voxel above
    const iris = mix(L.eye, 0x0A0806, 0.5);
    // (the eye sits a voxel deep under the brow — an eye socket: the brow, the cheek and the nose round it cast the
    // shadow a real eye sits in; the smooth surface makes it a soft hollow). The brow is the hair's colour laid over the
    // skin — a clear line under dark hair, a faint one under fair hair: a solid hair voxel there read as a second, bigger
    // eye on the smooth face
    const brow = mix(skin, elder ? mix(hc, 0xE0E0E0, 0.3) : mul(hc, 0.7), elder ? 0.32 : 0.45);
    // (u-worlds3: a native has no person's brows, nose and lips — a soft mouth line of the species instead, skin-tagged:
    // the smooth path wipes it and draws the species' own face, fineFace)
    const SPF = !!(L.species && !L.hero);
    for (const ex of A.eyes) { head.del(ex, eyeY, A.z0); head.set(ex, eyeY, A.z0 + 1, iris, 0, TG.eye); if (!SPF) F(ex, eyeY + 1, brow, TG.skin); }
    // the nose stands out a voxel (the child's is small: a shade only), the lips, the chin
    if (SPF) { const mc = mul(skin, 0.6); if (L.species === 'basalt') F(0, my, mc); else if (L.species !== 'ocker') { F(-1, my, mc); F(0, my, mc); F(1, my, mul(skin, 0.7)); } }
    else if (!kid) { head.set(0, 2, A.z0 - 1, mul(skin, 1.02), 0, TG.skin); F(0, my, mix(skin, LIP, 0.85)); F(-1, my, mix(skin, LIP, 0.4)); F(1, my, mix(skin, LIP, 0.4)); }
    else { F(-1, 2, mul(skin, 0.98)); F(0, 2, mul(skin, 0.98)); F(-1, my, mix(skin, LIP, 0.6)); F(0, my, mix(skin, LIP, 0.6)); }
    // cheeks, freckles, an elder's lines
    const pink = 0xFF7E86;
    if (kid) { F(A.eyes[0], 2, mix(skin, pink, 0.32)); F(A.eyes[1], 2, mix(skin, pink, 0.32)); }
    else if (L.freckles || rnd(2) < 0.3) { head.set(A.xl, 2, A.z0 + 1, mix(skin, pink, 0.2), 0, TG.skin); head.set(A.xr, 2, A.z0 + 1, mix(skin, pink, 0.2), 0, TG.skin); }
    if (L.freckles && !kid) { F(-1, 2, mul(skin, 0.86)); F(1, 2, mul(skin, 0.86)); }
    if (elder) { head.set(A.xl, eyeY, A.z0 + 1, mul(skin, 0.9), 0, TG.skin); head.set(A.xr, eyeY, A.z0 + 1, mul(skin, 0.9), 0, TG.skin); }
    // ears
    for (const ex of [A.xl - 1, A.xr + 1]) { head.set(ex, 2, 0, mul(skin, 0.95), 0, TG.skin); head.set(ex, 3, 0, mul(skin, 0.97), 0, TG.skin); }

    // ---- hair (the scalp, a shell of one voxel for volume, then the style)
    const hs = L.hs || 'short', bald = hs === 'bald';
    const H = (x, y, z) => head.set(x, y, z, hcF, 0, TG.hair);
    const shellTop = (y) => { for (let z = A.z0; z <= A.z1; z++) for (let x = A.xl; x <= A.xr; x++) { const ex = x === A.xl || x === A.xr, ez = z === A.z0 || z === A.z1; if (ex && ez) continue; H(x, y, z); } };
    if (!bald) {
      // the scalp: the crown row, the back of the head, the temples
      for (let y = 0; y <= A.top; y++) for (let z = A.z0; z <= A.z1; z++) for (let x = A.xl; x <= A.xr; x++) {
        if (!head.has(x, y, z) || head.tagAt(x, y, z) !== TG.skin) continue;
        if (y === A.top || (z === A.z1 && y >= 2) || ((x === A.xl || x === A.xr) && y >= A.top - 1 && z > A.z0)) H(x, y, z);
      }
      // the shell: over the crown, the temples (above the ears), the back
      shellTop(A.top + 1);
      for (const sx of [A.xl - 1, A.xr + 1]) for (let y = A.top - 2; y <= A.top; y++) for (let z = A.z0 + 1; z <= A.z1; z++) H(sx, y, z);
      // (the crown's rounded edge under the temples' shell filled with hair: the shell a voxel off the skull there left a
      // tunnel from the face to the back of the head — run 3's street: the wall behind it two light dots beside the eyes,
      // under a hat's brim most of all, as voxels and smooth alike)
      for (const x of [A.xl, A.xr]) for (let y = A.top - 2; y <= A.top; y++) for (let z = A.z0 + 1; z <= A.z1; z++) if (!head.has(x, y, z)) H(x, y, z);
      for (let y = 2; y <= A.top; y++) for (let x = A.xl; x <= A.xr; x++) { if (y === A.top && (x === A.xl || x === A.xr)) continue; H(x, y, A.z1 + 1); }
      // bangs over the forehead now and then (a fringe a voxel in front of the hairline)
      if ((hs === 'bob' || hs === 'long' || hs === 'pony' || hs === 'short') && rnd(5) < 0.45) for (let x = A.xl + 1; x <= A.xr - 1; x++) H(x, A.top, A.z0 - 1);
    } else {
      for (const sx of [A.xl - 1, A.xr + 1]) for (let y = 3; y <= 4; y++) for (let z = 0; z <= A.z1; z++) H(sx, y, z);
      for (let y = 2; y <= 4; y++) for (let x = A.xl; x <= A.xr; x++) H(x, y, A.z1 + 1);
    }
    const low = kid ? -4 : -6;
    if (hs === 'long') {
      // (the ends ragged from below: a strand's last row goes only where the row under it went too — a gap over a lower
      // strand let the light through the hair)
      for (let y = low; y <= A.top; y++) for (let x = A.xl - 1; x <= A.xr + 1; x++) { if (y < low + 2 && H3(x, low, 1, 7) < 0.4 && (y === low || H3(x, y, 1, 7) < 0.4)) continue; H(x, y, A.z1 + 1); if (y < A.top - 1 && y > low) H(x, y, A.z1 + 2); }
      for (const sx of [A.xl - 1, A.xr + 1]) for (let y = (kid ? -2 : -3); y <= A.top; y++) for (let z = A.z0 + 2; z <= A.z1 + 1; z++) { if (y < 0 && H3(z, y, sx, 8) < 0.35) continue; H(sx, y, z); }
    } else if (hs === 'bob') {
      for (const sx of [A.xl - 1, A.xr + 1]) for (let y = 0; y <= A.top; y++) for (let z = A.z0 + 1; z <= A.z1 + 1; z++) H(sx, y, z);
      for (let y = 0; y <= A.top; y++) for (let x = A.xl - 1; x <= A.xr + 1; x++) H(x, y, A.z1 + 1);
      for (let x = A.xl - 1; x <= A.xr + 1; x++) H(x, 0, A.z1 + 2);
    } else if (hs === 'bun') {
      head.ell(cx, A.top + 1.5, A.z1 + 1.5, 1.7, 1.5, 1.7, hcF, null, TG.hair);
      for (let x = A.xl + 1; x <= A.xr - 1; x++) head.set(x, A.top + 1, A.z1, mul(hc, 0.75), 0, TG.hair);
    } else if (hs === 'pony') {
      const tie = [0xE84A6A, 0x4AA0E8, 0xF0C040, 0x7AD07A][(sd >> 3) & 3], px = Math.round(cx);
      head.set(px, A.top - 1, A.z1 + 2, tie, 0, TG.other);
      for (let y = (kid ? -2 : -4); y <= A.top - 2; y++) { H(px, y, A.z1 + 2); if (y > 0) H(px, y, A.z1 + 3); }
    } else if (hs === 'curly') {
      for (let y = A.top - 4; y <= A.top + 2; y++) for (let z = A.z0; z <= A.z1 + 2; z++) for (let x = A.xl - 2; x <= A.xr + 2; x++) {
        if (head.has(x, y, z)) continue;
        if (z <= A.z0 && y < A.top) continue;
        let nb = 0; for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (head.tagAt(x + dx, y + dy, z + dz) === TG.hair) nb++;
        if (nb >= 1 && H3(x, y, z, 31) < 0.5) H(x, y, z);
      }
    } else if (hs === 'spiky') {
      // (ten tufts, a second voxel on one in five: six tall ones clustered into a pair of horns on the smooth head)
      for (let k = 0; k < 10; k++) { const x = A.xl + Math.floor(H3(k, 1, 2, sd) * (A.xr - A.xl + 1)), z = A.z0 + 1 + Math.floor(H3(k, 3, 4, sd) * (A.z1 - A.z0)); H(x, A.top + 2, z); if (H3(k, 5, 6, sd) < 0.2) H(x, A.top + 3, z); }
    } else if (hs === 'braids') {
      for (const sx of [A.xl - 1, A.xr + 1]) {
        for (let y = (kid ? -3 : -5); y <= A.top - 2; y++) head.set(sx, y, A.z1, ((y & 3) < 2) ? hc : mul(hc, 0.78), 0, TG.hair);
        head.set(sx, (kid ? -4 : -6), A.z1, 0xE84A6A, 0, TG.other);
      }
    } else if (hs === 'afro') {
      head.ell(cx, A.top - 0.5, zc + 0.3, (A.xr - A.xl) / 2 + 3, 4.2, 4.2, hcF, (x, y, z) => !(z <= A.z0 && y < A.top) && y >= 2 && !head.has(x, y, z), TG.hair);
    }
    // beard and moustache
    if (L.beard && !kid) {
      // a trimmed full beard: the chin and the jaw (the face's two lowest rows, front and sides) in the hair's colour, a
      // voxel of it before the chin, the sideburns up the cheeks' sides, the moustache as the mouth row's corners; the
      // lips stay (the old beard's moustache sat beside the nose and its sides covered the cheeks: black blotches)
      const bd = (x, y, z) => mix(hcF(x, y, z), skin, 0.1);
      for (let y = 0; y <= 1; y++) for (let z = A.z0; z <= A.z0 + 2; z++) for (let x = A.xl; x <= A.xr; x++) {
        if (!head.has(x, y, z)) continue;
        const front = z === A.z0, side = x === A.xl || x === A.xr;
        if (y === my && front && Math.abs(x) <= 1) continue;   // (the mouth row's middle: the lips and the moustache below)
        if (front || side) head.set(x, y, z, bd, 0, TG.hair);
      }
      for (const sx of [A.xl, A.xr]) for (let z = A.z0 + 1; z <= A.z0 + 2; z++) if (head.has(sx, 2, z)) head.set(sx, 2, z, bd, 0, TG.hair);
      head.set(0, 0, A.z0 - 1, bd, 0, TG.hair);
      F(-1, my, mix(hc, LIP, 0.2), TG.hair); F(1, my, mix(hc, LIP, 0.2), TG.hair);
    }
    // glasses (scholars, teachers, some elders): rims round the eyes, the bridge, the arms over the ears
    const glasses = !!(role.glasses || (elder && rnd(3) < 0.45)), frameC = elder ? 0x5A4A30 : 0x2A2A32;
    if (glasses) {
      // (thin dark frames at 3 cm a voxel: the bridge over the nose between the eyes, the outer rims on the face's edge
      // beside them, the arms back over the ears; the brows stay — a light frame over the brows read as goggles)
      const fr = frameC, rim = mix(skin, fr, 0.55);   // (the rims on the face half the frame's tone: a dark band read as sunglasses)
      F(0, eyeY, rim, TG.metal); F(A.xl, eyeY, rim, TG.metal); F(A.xr, eyeY, rim, TG.metal);
      for (const sx of [A.xl - 1, A.xr + 1]) for (let z = A.z0 + 1; z <= 0; z++) if (!head.has(sx, eyeY, z)) head.set(sx, eyeY, z, fr, 0, TG.metal);
    }
    // ---- u-worlds: a native of another world — the head's own feature (worldlife.js V.speciesLook sets L.feat):
    // fins along the crown and at the ears (the Wellari), curved horns (the Dunelin), a glowing crest of spikes (the
    // Glutani), two antennae with lit tips (the Regoli), crystal antlers (the Nivari) — our own designs
    if (L.feat) {
      const fc = L.featC || 0xffffff, em = L.glow ? 1 : 0, top = A.top, Xm = Math.round(cx), sc = kid ? 0.7 : 1;
      const P = (x, y, z, c, e) => { if (!head.has(x, y, z)) head.set(x, y, z, c, e || 0, TG.other); };
      const tip = mix(fc, 0xffffff, 0.35);
      if (L.feat === 'fins') {
        const hz = [1, 2, 3, 3, 2, 1];
        for (let k = 0; k < 6; k++) for (let y = 1; y <= Math.round(hz[k] * sc); y++) P(Xm, top + y, A.z0 + 1 + k, y === Math.round(hz[k] * sc) ? tip : fc);
        for (const ex of [A.xl - 2, A.xr + 2]) for (let y = 2; y <= 4; y++) for (let z = 0; z <= (y === 4 ? 2 : 1); z++) P(ex, y, z, fc);
      } else if (L.feat === 'horns') {
        for (const sx of [-1, 1]) { const x0 = sx < 0 ? A.xl : A.xr; const path = [[0, -1, -1], [sx, 0, -1], [sx, 1, 0], [2 * sx, 2, 1], [2 * sx, 3, 2], [2 * sx, 3, 3]]; path.slice(0, kid ? 3 : 6).forEach(([dx, dy, dz], i) => P(x0 + dx, top + dy, dz, i >= 4 ? tip : fc)); }
      } else if (L.feat === 'crest') {
        const hz = [2, 3, 4, 3, 2, 1];
        for (let k = 0; k < 6; k++) for (let y = 1; y <= Math.max(1, Math.round(hz[k] * sc)); y++) P(Xm, top + y, A.z0 + k, y >= hz[k] - 1 ? tip : fc, em);
      } else if (L.feat === 'antennae') {
        const n = kid ? 3 : 5;
        for (const x of [A.xl + 1, A.xr - 1]) { for (let y = 1; y <= n; y++) P(x + (y > 3 ? Math.sign(x - Xm) : 0), top + y, -1, mix(L.skin, 0x303040, 0.3)); const bx = x + Math.sign(x - Xm) * (n > 3 ? 1 : 0); P(bx, top + n + 1, -1, fc, 1); P(bx, top + n + 1, 0, fc, 1); P(bx, top + n + 2, -1, tip, 1); }
      } else if (L.feat === 'antlers') {
        for (const sx of [-1, 1]) { const x0 = sx < 0 ? A.xl : A.xr; for (let y = 1; y <= (kid ? 2 : 4); y++) P(x0, top + y, 0, fc, em); if (!kid) { P(x0 + sx, top + 3, 0, fc); P(x0 + 2 * sx, top + 4, 0, tip); P(x0, top + 3, -1, fc); P(x0, top + 5, 1, tip); P(x0 + sx, top + 5, 0, tip); } }
      }
    }
    // ---- hats (at the head's scale; H1 is the first row over the hair)
    const hat = L.feat ? null : kid ? L.kidHat : L.hat !== undefined ? L.hat : (elder ? (L.elderHat || role.hat) : role.hat);   // (u-worlds: a native's feature, never under a hat)
    const H1 = A.top + (bald ? 1 : 2);
    const disc = (y, r, c, hole, t) => { for (let z = Math.floor(zc - r - 1); z <= Math.ceil(zc + r + 1); z++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) { const d = (x - cx) * (x - cx) + (z - zc) * (z - zc); if (d > r * r + 0.3) continue; if (hole && d < hole * hole) continue; head.set(x, y, z, c, 0, t || TG.cloth); } };
    if (hat === 'straw') {
      const straw = (x, y, z) => mul(0xE6C466, 0.9 + (((x + z) & 1) ? 0.08 : 0) + H3(x, y, z, 12) * 0.05);
      disc(H1 - 1, 5.6, straw, 0, TG.other); disc(H1, 2.8, straw, 0, TG.other); disc(H1 + 1, 2.6, straw, 0, TG.other); disc(H1, 2.9, 0xB04A36, 2.3);
    } else if (hat === 'chef') {
      for (let y = A.top; y <= H1; y++) disc(y, 3.1, 0xFFFFFF, 2.2);
      head.ell(cx, H1 + 2.5, zc, 3.8, 2.4, 3.6, (x, y, z) => mul(0xF8F8F4, 0.94 + H3(x, y, z, 14) * 0.08), (x, y) => y > H1, TG.cloth);
    } else if (hat === 'hard') {
      head.ell(cx, A.top - 0.5, zc, 3.9, 3.4, 4.1, (x, y, z) => (Math.abs(x - cx) < 0.6 && y > A.top + 1) ? 0xF8C84A : mul(0xF0A020, 0.95 + H3(x, y, z, 15) * 0.08), (x, y, z) => y >= A.top - 1 && !(z <= A.z0 && y < A.top), TG.other);
      for (let x = A.xl - 1; x <= A.xr + 1; x++) for (let z = A.z0 - 2; z <= A.z0 - 1; z++) head.set(x, A.top - 1, z, 0xE89418, 0, TG.other);
    } else if (hat === 'top') {
      disc(H1, 4.2, 0x1A1A22); for (let y = H1 + 1; y <= H1 + 5; y++) disc(y, 2.7, y === H1 + 1 ? 0x8A2A3A : mul(0x22222A, 0.96 + H3(0, y, 0, 3) * 0.08));
    } else if (hat === 'visor') {
      head.ell(cx, A.top - 2, zc, 3.9, 4.4, 4.1, (x, y, z) => mul(0x3A4A3A, 0.93 + H3(x, y, z, 16) * 0.1), (x, y, z) => y >= eyeY - 1 && !(z <= A.z0 && y < A.top - 1 && x >= A.xl && x <= A.xr), TG.cloth);
      for (let x = A.xl; x <= A.xr; x++) { head.set(x, eyeY, A.z0 - 1, 0x3AF0FF, 1, TG.metal); head.set(x, eyeY + 1, A.z0 - 1, 0x1C2A2C, 0, TG.metal); }
    } else if (hat === 'goggles') {
      for (let z = A.z0 + 1; z <= A.z1 + 1; z++) for (const sx of [A.xl - 1, A.xr + 1]) head.set(sx, A.top - 1, z, 0x5A3A2A, 0, TG.leather);
      for (let x = A.xl; x <= A.xr; x++) head.set(x, A.top - 1, A.z1 + 1, 0x5A3A2A, 0, TG.leather);
      for (const ex of A.eyes) { head.set(ex, A.top - 1, A.z0 - 1, 0x8AD8FF, 1, TG.metal); head.set(ex + (ex < cx ? -1 : 1), A.top - 1, A.z0 - 1, 0xB07A3A, 0, TG.metal); }
    } else if (hat === 'cap') {
      for (let y = A.top; y <= H1; y++) disc(y, 3, 0xF6F6F2);
      if (L.role === 'healer') { F(Math.round(cx), A.top + 1, 0xE04040); }
      else for (let x = A.xl; x <= A.xr; x++) for (let z = A.z0 - 2; z <= A.z0 - 1; z++) head.set(x, A.top, z, 0xE8E8E2, 0, TG.cloth);
    } else if (hat === 'sun') {
      const sc = 0xF2E4C4;
      disc(H1 - 1, 6.4, (x, y, z) => mul(sc, 0.95 + H3(x, 0, z, 17) * 0.07), 0, TG.other); disc(H1, 2.8, 0x7AB05A); disc(H1 + 1, 2.6, sc, 0, TG.other);
      head.set(A.xr + 1, H1, A.z0 + 1, 0xE84A6A, 0, TG.other); head.set(A.xr + 2, H1, A.z0 + 1, 0xF6D23A, 0, TG.other);
    } else if (hat === 'beanie') {
      const bc = [0xE84A4A, 0x4A8AE8, 0xF0C040, 0x6AC06A, 0xC070E0][(sd >> 5) % 5];
      head.ell(cx, A.top - 0.5, zc, 3.9, 3, 3.9, (x, y) => (y & 1) ? bc : mul(bc, 0.84), (x, y, z) => y >= A.top - 1 && !(z <= A.z0 && y < A.top), TG.cloth);
      head.ell(cx, A.top + 3, zc, 1.1, 1.1, 1.1, 0xFFFFFF, null, TG.cloth);
    } else if (hat === 'kidcap') {
      const bc = [0xE84A4A, 0x4A8AE8, 0x40C0C0, 0xF08A30][(sd >> 7) & 3];
      for (let y = A.top; y <= H1; y++) disc(y, 3.3, bc);
      for (let x = A.xl; x <= A.xr; x++) for (let z = A.z0 - 2; z <= A.z0 - 1; z++) head.set(x, A.top, z, mul(bc, 0.8), 0, TG.cloth);
    } else if (hat === 'bow') {
      const bc = [0xF06A9A, 0xE84A4A, 0x9A6AF0][(sd >> 9) % 3];
      for (let z = A.z0 + 1; z <= A.z0 + 3; z++) { head.set(A.xr + 1, A.top + 1, z, z === A.z0 + 2 ? mul(bc, 0.8) : bc, 0, TG.other); if (z !== A.z0 + 2) head.set(A.xr + 1, A.top + 2, z, bc, 0, TG.other); }
    } else if (hat === 'flat') {
      for (let y = A.top + 1; y <= H1; y++) disc(y, 3.4, mul(0x6A5A4A, 0.95 + (y & 1) * 0.06));
      for (let x = A.xl; x <= A.xr; x++) for (let z = A.z0 - 2; z <= A.z0 - 1; z++) head.set(x, A.top + 1, z, 0x5A4A3A, 0, TG.cloth);
    }

    // blink lids and the talking mouth (drawn only while blinking / speaking): a voxel in front of each eye, of the mouth
    const lids = mkT(-5, 5, 0, 7, -7, -2, TG.skin);
    for (const ex of A.eyes) lids.set(ex, eyeY, A.z0, mul(skin, 0.92));
    const mouth = mkT(-4, 4, -1, 4, -7, -2, TG.skin);
    if (kid) { mouth.set(-1, my, A.z0 - 1, 0x5A1E26); mouth.set(0, my, A.z0 - 1, 0x5A1E26); } else mouth.set(0, my, A.z0 - 1, 0x5A1E26);

    // ============================== the torso: the hips (pivot at the hip joint) and the body above them
    const hw = S.hw;
    const hips = mkT(-16, 16, -32, 4, -14, 12, TG.cloth), body = mkT(-14, 14, -1, 24, -10, 10, TG.cloth);
    const shF = cloth(shirt, 11), paF = cloth(pants, 12);
    const rowOf = (y) => TR[y];
    const torso = (P, y0, y1, colAt, inset) => {
      for (let y = y0; y <= y1; y++) {
        const r = rowOf(y); if (!r) continue;
        const h = r[0] - (inset ? 1 : 0), z0 = r[1] + (inset ? 1 : 0), z1 = r[2] - (inset ? 1 : 0);
        for (let z = z0; z <= z1; z++) for (let x = -h; x <= h; x++) {
          const ex = x === -h || x === h, ez = z === z0 || z === z1;
          if (ex && ez && h >= 2) continue;
          const ct = colAt(x, y, z); if (!ct) continue;
          P.set(x, y, z, ct[0], 0, ct[1]);
        }
      }
    };
    const top = kid ? 13 : 18, neck0 = kid ? 14 : 19, shRow = S.sh - S.hip, beltY = 2;
    // the hips: the trousers (or the dress's lining), the belt
    torso(hips, kid ? -2 : -3, beltY, (x, y) => y === beltY && !kid ? [0x4A3222, TG.leather] : [paF(x, y, 0), TG.cloth]);
    if (!kid) { hips.set(0, beltY, rowOf(beltY)[1] - 1, 0xD8B24A, 0, TG.metal); }
    // the body: the shirt up to the shoulders, the neck (an inner row at the belt fills the gap when the chest turns)
    torso(body, beltY, beltY, () => [mul(shirt, 0.8), TG.cloth], true);
    torso(body, beltY + 1, top, (x, y, z) => [shF(x, y, z), TG.cloth]);
    torso(body, neck0, neck0 + 1, (x, y, z) => [mul(skin, 0.92 + 0.02 * (y - neck0)), TG.skin]);
    const front = (x, y, c, t, out) => { const r = rowOf(y); if (!r) return; body.set(x, y, r[1] - (out ? 1 : 0), c, 0, t || TG.cloth); };
    const back = (x, y, c, t, out) => { const r = rowOf(y); if (!r) return; body.set(x, y, r[2] + (out ? 1 : 0), c, 0, t || TG.cloth); };
    // the collar: a ring round the neck's base a shade lighter, open at the throat (a V of skin)
    const collar = (c) => {
      const r = rowOf(top); if (!r) return;
      for (let x = -2; x <= 2; x++) { body.set(x, top, r[1] - 1, Math.abs(x) <= 0 ? null : c, 0, TG.cloth); body.set(x, top + 1, r[1], Math.abs(x) <= 0 ? null : c, 0, TG.cloth); }
      for (const sx of [-2, 2]) for (let z = r[1]; z <= r[2]; z++) body.set(sx, top + 1, z, c, 0, TG.cloth);
      for (let x = -1; x <= 1; x++) body.set(x, top + 1, r[2], c, 0, TG.cloth);
      if (!kid) { front(0, top, mul(skin, 0.95), TG.skin); front(0, top - 1, mul(skin, 0.93), TG.skin); }
    };
    // a skirt (a coat's tails, a robe, a dress, a tunic's hem): a shell round the legs from the belt down, flaring a
    // little, with folds at the hem (every third voxel round it a voxel further out) — on the hips, so it sways with them
    // a skirt (a coat's tails, a robe, a dress, a tunic's hem): an elliptic A-line from the belt down to the hem's radii
    // (rxH, rzH: wide enough that the legs' stride stays inside it, def.stride), filled — the legs move inside it, hidden —
    // so the smooth surface has one side only (a cloth shell a voxel thick would fold its two sides into one sheet), with
    // folds at the hem (every other fourteenth of the circle a voxel further out); on the hips, so it sways with them
    const skirt = (yTop, yBot, rxH, rzH, colAt, hemC) => {
      const r0 = rowOf(0), rx0 = r0[0] + 1.5, rz0 = (r0[2] - r0[1]) / 2 + 1.5, czs = (r0[1] + r0[2]) / 2;
      const inside = (x, z, rx, rz) => (x * x) / (rx * rx) + ((z - czs) * (z - czs)) / (rz * rz) <= 1;
      const NF = 14;
      for (let y = yTop; y >= yBot; y--) {
        const t = yTop === yBot ? 1 : (yTop - y) / (yTop - yBot), e = t * (0.6 + 0.4 * t), rx = rx0 + (rxH - rx0) * e, rz = rz0 + (rzH - rz0) * e;
        const hem = y <= yBot + 1;
        for (let z = Math.floor(czs - rz) - 1; z <= Math.ceil(czs + rz) + 1; z++) for (let x = Math.floor(-rx) - 1; x <= Math.ceil(rx) + 1; x++) {
          if (!inside(x, z, rx, rz)) continue;
          let edge = false; for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && !inside(x + dx, z + dz, rx, rz)) { edge = true; break; }
          hips.set(x, y, z, hem && hemC && edge ? hemC : colAt(x, y, z), 0, TG.cloth);
          if (hem && edge && (Math.floor((Math.atan2(z - czs, x) + Math.PI) / (2 * Math.PI) * NF) & 1)) {
            const a = Math.atan2(z - czs, x);
            hips.set(x + Math.round(Math.cos(a)), y, z + Math.round(Math.sin(a)), hemC || mul(colAt(x, y, z), 0.9), 0, TG.cloth);
          }
        }
      }
    };
    const legLen = S.hip;
    switch (fam) {
      case 'overalls': {
        const den = cloth(0x3A5A9A, 13);
        for (let y = beltY + 1; y <= top - 7; y++) for (let x = -2; x <= 2; x++) front(x, y, den(x, y, 0));
        for (const sx of [-2, 2]) for (let y = top - 6; y <= top; y++) { front(sx, y, den(sx, y, 1)); back(sx, y, den(sx, y, 2)); }
        front(-2, top - 7, 0xE0C060, TG.metal, true); front(2, top - 7, 0xE0C060, TG.metal, true);
        for (let x = -1; x <= 1; x++) front(x, beltY + 3, mul(0x3A5A9A, 0.82));
        collar(mul(shirt, 1.12));
        break;
      }
      case 'apron': case 'smith': {
        const ac = fam === 'smith' ? 0x6A4028 : (role.acc === 'apron2' || over === 'apron2') ? 0x7AB05A : 0xFFFFFF, at = fam === 'smith' ? TG.leather : TG.cloth;
        const aF = cloth(ac, 14);
        // the bib on the chest, the apron over the hips down to above the knee, the neck strap, the waist tie
        for (let y = beltY; y <= top - 5; y++) for (let x = -3; x <= 3; x++) { if (y > top - 9 && Math.abs(x) === 3) continue; body.set(x, y, rowOf(y)[1] - 1, aF(x, y, 0), 0, at); }
        for (let y = kid ? -6 : -12; y <= beltY; y++) for (let x = -3; x <= 3; x++) hips.set(x, y, rowOf(0)[1] - 1, y === (kid ? -6 : -12) ? mul(ac, 0.9) : aF(x, y, 1), 0, at);
        for (const sx of [-2, 2]) for (let y = top - 4; y <= top; y++) front(sx, y, aF(sx, y, 2), at, true);
        for (let z = rowOf(beltY)[1]; z <= rowOf(beltY)[2]; z++) for (const sx of [-hw, hw]) hips.set(sx, beltY, z, mul(ac, 0.85), 0, at);
        if (fam === 'smith') for (const [x, y] of [[-3, 6], [3, 6], [-3, -6], [3, -6]]) (y > beltY ? body : hips).set(x, y, rowOf(y > beltY ? y : 0)[1] - 2, 0xC8A050, 0, TG.metal);
        if (role.acc === 'apron2') { hips.set(-2, -3, rowOf(0)[1] - 2, 0xE84A6A, 0, TG.other); hips.set(-1, -3, rowOf(0)[1] - 2, 0xF6D23A, 0, TG.other); }
        collar(mul(shirt, 1.1));
        break;
      }
      case 'tunic': case 'vest': {
        // a tunic to mid-thigh, belted (the crafter, the factory worker; the Weißstadt's with a gold hem); the builder's
        // high-visibility vest over a shirt
        if (fam === 'tunic') skirt(beltY - 1, kid ? -5 : -9, kid ? 4.5 : 6.2, kid ? 3.6 : 4.8, (x, y, z) => shF(x, y, z), L.garb ? trim : undefined);
        for (let z = rowOf(beltY)[1] - 1; z <= rowOf(beltY)[2] + 1; z++) for (let x = -hw - 1; x <= hw + 1; x++) { const ex = Math.abs(x) === hw + 1, ez = z === rowOf(beltY)[1] - 1 || z === rowOf(beltY)[2] + 1; if (ex && ez) continue; if (ex || ez) hips.set(x, beltY, z, 0x5A3A22, 0, TG.leather); }
        hips.set(0, beltY, rowOf(beltY)[1] - 2, 0xC8A050, 0, TG.metal);
        if (fam === 'vest') {
          const vest = (x, y, z) => mul(0xFF8A1A, 0.96 + H3(x, y, z, 19) * 0.06);
          for (let y = beltY + 1; y <= top - 1; y++) for (let x = -hw; x <= hw; x++) { if (Math.abs(x) < 2) continue; const c = (y === beltY + 4 || y === beltY + 9) ? 0xF4F4D0 : vest(x, y, 0); front(x, y, c); back(x, y, c); }
        } else for (let y = beltY + 1; y <= top - 1; y++) front(0, y, mul(shirt, 0.84));
        hips.set(-hw - 1, beltY - 1, 0, 0x7A5A3A, 0, TG.leather); hips.set(hw + 1, beltY - 1, -1, 0x9AA0A8, 0, TG.metal);
        collar(mul(shirt, 1.12));
        break;
      }
      case 'coat': case 'frock': case 'whitecoat': {
        // a coat to the knee: its tails on the hips, buttons down the front, a lighter collar standing up, the hem trimmed
        const cc = fam === 'whitecoat' ? 0xF4F4F0 : shirt, cF = cloth(cc, 41), hemC = fam === 'whitecoat' ? mul(cc, 0.92) : L.garb ? trim : mul(cc, 0.82);
        skirt(beltY - 1, -Math.round(legLen * (fam === 'frock' ? 0.5 : 0.52)), 6.8, 6.6, (x, y, z) => (x === 0 && z <= rowOf(0)[1] - 1) ? mul(cc, 0.8) : cF(x, y, z), hemC);
        for (let y = beltY; y <= top - 1; y++) front(0, y, mul(cc, 0.82));
        for (let y = beltY + 2; y <= top - 2; y += 3) front(1, y, L.garb ? trim : mul(cc, 0.6), TG.metal);
        for (let y = beltY; y <= top; y++) for (let x = -hw; x <= hw; x++) { const r = rowOf(y); body.paint(x, y, r[1], (Math.abs(x) <= 1 && y > top - 4) ? mul(cc, 1.12) : cF(x, y, 0)); }
        for (let y = beltY + 1; y <= top; y++) for (let x = -hw; x <= hw; x++) { const r = rowOf(y); body.paint(x, y, r[2], cF(x, y, 2)); }
        for (let y = beltY; y <= top; y++) { const r = rowOf(y); for (let z = r[1]; z <= r[2]; z++) for (const sx of [-r[0], r[0]]) body.paint(sx, y, z, cF(sx, y, z)); }
        // the lapels: a lighter collar standing a voxel out round the neck
        const lap = mul(cc, fam === 'whitecoat' ? 0.95 : 1.16);
        for (let x = -3; x <= 3; x++) { if (Math.abs(x) <= 1) continue; front(x, top, lap, TG.cloth, true); front(x, top - 1, lap, TG.cloth, true); }
        collar(lap);
        if (fam === 'whitecoat') { front(-2, top - 4, 0xE04040, TG.other, true); front(-2, top - 5, 0xE04040, TG.other, true); front(-2, top - 6, 0xE04040, TG.other, true); front(-3, top - 5, 0xE04040, TG.other, true); front(-1, top - 5, 0xE04040, TG.other, true); }
        if (fam === 'frock') for (let y = 0; y <= top - 1; y++) { const x = Math.round(-hw + (y / top) * (2 * hw)); front(x, y, 0xE0B040, TG.cloth, true); }
        break;
      }
      case 'robe': {
        // a robe to the ankle: the gold line down its front, a sash at the waist, a wide hem with folds
        const rF = cloth(shirt, 15), gold = L.garb ? trim : 0xE0C060;
        skirt(beltY - 1, -(legLen - 4), 8.2, 8.4, (x, y, z) => (x === 0 && z <= rowOf(0)[1] - 1) ? gold : rF(x, y, z), gold);
        for (let y = beltY + 1; y <= top - 1; y++) front(0, y, gold);
        for (let z = rowOf(beltY)[1] - 1; z <= rowOf(beltY)[2] + 1; z++) for (let x = -hw - 1; x <= hw + 1; x++) { const ex = Math.abs(x) === hw + 1, ez = z === rowOf(beltY)[1] - 1 || z === rowOf(beltY)[2] + 1; if (ex && ez) continue; if (ex || ez) hips.set(x, beltY, z, mul(gold, 0.9), 0, TG.cloth); }
        collar(mul(shirt, 1.12));
        break;
      }
      case 'gown': {
        // (the Weißstadt) a gown to the ankle: the bodice, a gold sash at the waist with its ends down the front, the skirt
        // in an A-line with a gold hem and its folds, a round neckline
        const gF = cloth(shirt, 43);
        skirt(beltY - 1, -(legLen - 3), 7.6, 7.4, (x, y, z) => (x === 0 && z <= rowOf(0)[1] - 1 && y > beltY - 6) ? mul(trim, 0.92) : gF(x, y, z), trim);
        for (let z = rowOf(beltY)[1] - 1; z <= rowOf(beltY)[2] + 1; z++) for (let x = -hw - 1; x <= hw + 1; x++) { const ex = Math.abs(x) === hw + 1, ez = z === rowOf(beltY)[1] - 1 || z === rowOf(beltY)[2] + 1; if (ex && ez) continue; if (ex || ez) hips.set(x, beltY, z, trim, 0, TG.cloth); }
        for (let y = beltY + 1; y <= beltY + 2; y++) for (let x = -hw; x <= hw; x++) body.paint(x, y, rowOf(y)[1], mul(trim, 0.94));
        for (let y = beltY + 3; y <= top - 4; y += 2) front(0, y, mul(shirt, 0.86));
        collar(mul(shirt, 1.08));
        break;
      }
      case 'cape': {
        // (the Weißstadt) a belted tunic under a shoulder cape: the cape over the shoulders and down the back to the waist
        // (open at the sides, where the arms swing), its hood down on the upper back, a gold clasp at the throat
        const cc = L.cape || mul(shirt, 0.7), cpF = cloth(cc, 44);
        skirt(beltY - 1, -9, 6.2, 4.8, (x, y, z) => shF(x, y, z), trim);
        for (let z = rowOf(beltY)[1] - 1; z <= rowOf(beltY)[2] + 1; z++) for (let x = -hw - 1; x <= hw + 1; x++) { const ex = Math.abs(x) === hw + 1, ez = z === rowOf(beltY)[1] - 1 || z === rowOf(beltY)[2] + 1; if (ex && ez) continue; if (ex || ez) hips.set(x, beltY, z, 0x5A3A22, 0, TG.leather); }
        hips.set(0, beltY, rowOf(beltY)[1] - 2, trim, 0, TG.metal);
        for (let y = beltY + 4; y <= top; y++) {
          const r = rowOf(y); if (!r) continue;
          const sh = y >= top - 2;   // (the shoulders: the cape across them, front to back)
          for (let z = sh ? r[1] : 0; z <= r[2] + 1; z++) for (let x = -r[0] - 1; x <= r[0] + 1; x++) {
            const out = z === r[2] + 1 || Math.abs(x) === r[0] + 1 || (y === top && Math.abs(x) >= 2);
            if (!out) continue;
            if (Math.abs(x) === r[0] + 1 && z === r[2] + 1) continue;
            if (!sh && Math.abs(x) === r[0] + 1 && z < r[2] - 1) continue;   // (the sides below the shoulders stay open)
            body.set(x, y, z, y === beltY + 4 && z === r[2] + 1 ? mul(cc, 0.86) : cpF(x, y, z), 0, TG.cloth);
          }
        }
        // the hood, down: a roll across the upper back under the collar
        for (let y = top - 3; y <= top; y++) for (let x = -2; x <= 2; x++) body.set(x, y, rowOf(y)[2] + 2, mul(cc, y === top ? 0.92 : 0.98), 0, TG.cloth);
        front(0, top, trim, TG.metal, true);
        collar(mul(shirt, 1.1));
        break;
      }
      case 'suit': {
        // a jacket over a light shirt: the shirt's V and a tie, the jacket's front edges, the buttons
        const jk = shirt, light = 0xF2F2EE, tie = [0x8A2A3A, 0x2A3A6A, 0x3A6A4A][(sd >> 4) % 3];
        for (let y = beltY + 4; y <= top; y++) for (let x = -1; x <= 1; x++) front(x, y, x === 0 ? tie : light);
        for (let y = beltY + 1; y <= beltY + 3; y++) front(0, y, mul(jk, 0.8));
        for (const y of [beltY + 2, beltY + 4]) front(-2, y, mul(jk, 0.6), TG.metal);
        skirt(beltY - 1, beltY - 4, 5.6, 4.0, (x, y, z) => mul(jk, 0.97));
        collar(mul(jk, 1.1));
        break;
      }
      case 'armor': {
        const pl = (x, y, z) => mul(0x5E6E5E, 0.92 + H3(x, y, z, 18) * 0.12);
        for (let y = beltY + 2; y <= top - 1; y++) for (let x = -3; x <= 3; x++) { front(x, y, pl(x, y, 0), TG.metal, true); back(x, y, pl(x, y, 1), TG.metal, true); }
        for (let x = -3; x <= 3; x++) front(x, beltY + 8, 0x3AF0FF, TG.metal, true), body.set(x, beltY + 8, rowOf(beltY + 8)[1] - 1, 0x3AF0FF, 1, TG.metal);
        collar(mul(shirt, 0.9));
        break;
      }
      case 'jumpsuit': {
        for (let x = -hw; x <= hw; x++) { body.paint(x, beltY + 7, rowOf(beltY + 7)[1], 0xFF7A1A); body.paint(x, beltY + 5, rowOf(beltY + 5)[1], 0x2A7AE0); }
        for (let y = beltY + 1; y <= top - 1; y++) front(0, y, mul(shirt, 0.84));
        front(-2, top - 3, 0x2A7AE0, TG.other, true); front(2, top - 3, 0x3AF0FF, TG.metal, true);
        collar(mul(shirt, 1.1));
        break;
      }
      case 'shawl': {
        const sc = [0xB04A3A, 0x6A7A4A, 0x7A6AA0, 0xC8A060][(sd >> 6) & 3];
        for (let y = top - 4; y <= top; y++) { const r = rowOf(y); for (let z = r[1] - 1; z <= r[2] + 1; z++) for (let x = -r[0] - 1; x <= r[0] + 1; x++) { const ex = Math.abs(x) === r[0] + 1, ez = z === r[1] - 1 || z === r[2] + 1; if (!(ex || ez) && y < top) continue; if (ex && ez) continue; if (z === r[1] - 1 && Math.abs(x) <= 1 && y < top) continue; body.set(x, y, z, ((x + y) & 1) ? sc : mul(sc, 0.9), 0, TG.cloth); } }
        break;
      }
      case 'dress': {
        const dc = L.dressCol || shirt, dF = cloth(dc, 20);
        torso(body, beltY + 1, top, (x, y, z) => [dF(x, y, z), TG.cloth]);
        skirt(beltY, kid ? -6 : -Math.round(legLen * 0.5), kid ? 5.4 : 7.0, kid ? 4.6 : 6.8, dF, mul(dc, 0.88));
        collar(mul(dc, 1.12));
        break;
      }
      case 'tee': {
        const em = L.emblem || 0, ec = [0xFFFFFF, 0xF6D23A, 0xFF7E9A, 0x7AE0FF][em & 3];
        if ((em >> 2) === 0) { front(0, 7, ec); front(-1, 6, ec); front(0, 6, ec); front(1, 6, ec); front(0, 5, ec); }
        else if ((em >> 2) === 1) { front(-1, 7, ec); front(1, 7, ec); front(0, 6, ec); front(0, 5, ec); }
        else for (let x = -hw; x <= hw; x++) { body.paint(x, 6, rowOf(6)[1], ec); body.paint(x, 8, rowOf(8)[1], ec); }
        collar(mul(shirt, 1.14));
        break;
      }
      default: {
        // a shirt tucked into trousers: the placket and its buttons, a pocket, the collar
        for (let y = beltY + 1; y <= top - 1; y++) front(0, y, (y - beltY) % 3 === 0 ? mul(shirt, 1.18) : mul(shirt, 0.86));
        for (let y = top - 6; y <= top - 4; y++) for (let x = 2; x <= 3; x++) body.paint(x, y, rowOf(y)[1], mul(shirt, 0.9));
        collar(mul(shirt, 1.12));
      }
    }
    // ---- a-adventure (R56-07): the scarf (L.scarf) — a knitted ring round the neck's base, one end hanging down the front
    if (L.scarf) {
      const sc = L.scarf, sk = (x, y) => (((x + y) & 1) ? sc : mul(sc, 0.86)), r = rowOf(top);
      if (r) for (let y = neck0; y <= neck0 + 1; y++) for (let z = r[1] - 1; z <= r[2] + 1; z++) for (let x = -3; x <= 3; x++) if (Math.abs(x) === 3 || z === r[1] - 1 || z === r[2] + 1) body.set(x, y, z, sk(x, y), 0, TG.cloth);
      for (let y = top - (kid ? 3 : 5); y <= top; y++) { front(-2, y, sk(-2, y), TG.cloth, true); front(-1, y, sk(-1, y), TG.cloth, true); }
    }
    // ---- a-adventure end
    // a trade's mark over a Weißstadt coat (the baker's apron is drawn by its family; the mayor's sash, the healer's cross)
    if (over === 'sash') for (let y = beltY; y <= top - 1; y++) { const x = Math.round(-hw + (y / top) * (2 * hw)); front(x, y, 0xE0B040, TG.cloth, true); }
    if (over === 'cross') { front(-2, top - 5, 0xE04040, TG.other, true); front(-2, top - 4, 0xE04040, TG.other, true); front(-3, top - 5, 0xE04040, TG.other, true); front(-1, top - 5, 0xE04040, TG.other, true); front(-2, top - 6, 0xE04040, TG.other, true); }
    if (over === 'apron' || over === 'apron2') { const ac = over === 'apron' ? 0xFFFFFF : 0x7AB05A; for (let y = -10; y <= beltY; y++) for (let x = -3; x <= 3; x++) hips.set(x, y, rowOf(0)[1] - 2, y === -10 ? mul(ac, 0.9) : ac, 0, TG.cloth); }

    // ============================== arms (the pivot at the shoulder; left and right are one grid)
    const longCoat = fam === 'coat' || fam === 'frock' || fam === 'robe' || fam === 'whitecoat' || fam === 'gown' || fam === 'cape';
    const sleeveC = fam === 'whitecoat' ? 0xF4F4F0 : fam === 'dress' ? (L.dressCol || shirt) : shirt;
    const slF = cloth(sleeveC, 21);
    const rolled = !kid && (L.role === 'smith' || L.role === 'builder' || L.role === 'farmer') && !longCoat;
    const shortSl = (kid && !L.longSleeves) || (fam === 'dress' && rnd(6) < 0.5);
    const elb = S.elbow, foreLen = kid ? 5 : 8, handLen = kid ? 4 : 5;
    const cuffC = longCoat ? (L.garb ? trim : mul(sleeveC, 0.8)) : mul(sleeveC, 0.82);
    // the upper arm: the shoulder's cap, the sleeve (short sleeves end above the elbow); a row past the elbow and the
    // forearm two rows up into it — each part's rounded end inside the other, so the smooth arm has no groove at the joint
    const upper = mkT(-4, 4, elb - 2, 3, -4, 4, TG.cloth);
    for (let y = elb - 1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
      if (y === 1 && (Math.abs(x) + Math.abs(z)) === 2) continue;   // the round of the shoulder
      const bare = shortSl && y < Math.round(elb * 0.45);
      upper.set(x, y, z, bare ? skinF(x, y, z) : slF(x, y, z), 0, bare ? TG.skin : TG.cloth);
    }
    if (shortSl) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) upper.paint(x, Math.round(elb * 0.45), z, mul(sleeveC, 0.88));
    if (fam === 'armor') for (let y = -3; y <= 1; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { if (Math.abs(x) < 2 && Math.abs(z) < 2) continue; if (Math.abs(x) === 2 && Math.abs(z) === 2) continue; upper.set(x, y, z, mul(0x5E6E5E, 0.92 + H3(x, y, z, 21) * 0.12), 0, TG.metal); }
    // the forearm: the sleeve to the wrist (rolled up for the trades that work with their hands), a cuff (a ring a voxel
    // out, a bell sleeve on a robe); the hand and what it holds below it (t-folk2: parts of their own on the smooth path)
    const forearm = (right, withHand) => {
      const P = mkT(-6, 6, -46, 2, -24, 8, TG.cloth);
      const sleeveEnd = shortSl ? 1 : rolled ? -2 : -foreLen;
      for (let y = 2; y >= -foreLen; y--) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
        if (y <= -foreLen + 1 && Math.abs(x) + Math.abs(z) === 2 && y < sleeveEnd) continue;   // the wrist narrows
        const sl = !shortSl && y >= sleeveEnd;
        P.set(x, y, z, sl ? slF(x, y - 40, z) : skinF(x, y, z), 0, sl ? TG.cloth : TG.skin);
      }
      if (!shortSl) {
        const cy = sleeveEnd;
        if (fam === 'robe') { for (let y = cy; y <= cy + 2; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { if (Math.abs(x) === 2 && Math.abs(z) === 2) continue; if (Math.abs(x) < 2 && Math.abs(z) < 2) continue; P.set(x, y, z, y === cy ? cuffC : slF(x, y, z), 0, TG.cloth); } }
        else for (const [x, z] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) P.set(x, cy, z, cuffC, 0, TG.cloth);
        for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) P.paint(x, cy, z, cuffC);
      }
      // (the voxel people — Very Low, Low, the far LOD — keep hand and tool in the forearm: the same part count, the
      // same draws; the hand at the wrist, the thing at the hand's grip, a tray turned to lie level on the forward forearm)
      if (withHand) {
        stamp(P, handGrid(!right), 0, -foreLen, 0);
        const it = right ? itemR : itemL;
        if (it) stamp(P, it, 0, -foreLen + GRIP[1], 0, it.tray ? 'tray' : null);
      }
      return P;
    };
    // ---- t-folk2: the hand (the owner: „Fäustlinge") at 32 a block, in its own frame: the wrist at the origin, the hand
    // hanging along −y, the palm toward −x (the body's middle for a right hand; the left hand mirrors it), the thumb forward
    // (−z). The palm 2 × 3 × 3 voxels (a row 0 inside the forearm's end closes the joint when the wrist bends), the four
    // fingers one block 2 × 3 × 3 whose tip row is two wide (the little finger's side shorter), a notch between the fingers
    // and the thumb on the palm's side, the thumb its own column at the palm's front edge; the palm's side a shade lighter
    // (palms are paler than the back of the hand, a dark skin's most)
    const nP = kid ? 2 : 3, nF = kid ? 2 : 3, palmC = mix(skin, 0xF4CCB8, 0.3);
    const handGrid = (left) => {
      const P = mkT(-3, 3, -9, 1, -4, 3, TG.skin), X = (x) => (left ? -1 - x : x);
      for (let k = 0; k <= nP + nF; k++) {
        const y = -k, tip = k === nP + nF, finger = k > nP;
        for (let z = -1; z <= 1; z++) for (const x of [-1, 0]) {
          if (tip && z === 1) continue;                                   // the little finger's side ends a row higher
          if (k === nP + 1 && x === -1 && z === -1) continue;             // the notch between the fingers and the thumb
          if (k === 0 && Math.abs(z) === 1 && x === -1) continue;         // the wrist row rounder
          const c = x === -1 && k > 0 ? palmC : skin;
          P.set(X(x), y, z, mul(c, (finger ? 0.97 : 1) * (tip ? 0.95 : 1)), 0, TG.skin);
        }
      }
      // the thumb: from the palm's front edge on the palm's side, down beside the fingers' first row
      for (let k = 2; k <= nP + 1; k++) P.set(X(-1), -k, -2, mul(skin, k === nP + 1 ? 0.94 : 0.98), 0, TG.skin);
      P.set(X(0), -2, -2, mul(skin, 0.98), 0, TG.skin);
      return P;
    };
    // the hand's grip (in the hand's frame: the fingers' middle row, half a voxel toward the palm) — where a held thing hangs
    const GRIP = [-0.5, -(nP + 2), 0];
    let caneLen = 24;
    // ---- what the hands hold, each in its own frame with the grip at its origin (a bag, a basket, a can, a tray and a cane
    // hang straight down from it — folkanim.js holdItems turns them back against the arm; tools sit in the fist)
    const tool = right0 => (right0 && !kid ? (L.tool !== undefined && L.tool !== null ? L.tool : role.tool) : null);
    const itemGrid = (t) => {
      if (!t) return null;
      const P = mkT(-12, 12, -34, 18, -16, 12, TG.other);
      const wood = (x, y, z) => mul(0x8A5A3A, 0.9 + H3(x, y, z, 22) * 0.12), metal = (x, y, z) => mul(0x9AA0A8, 0.9 + H3(x, y, z, 23) * 0.12);
      if (t === 'hammer') { for (let z = -8; z <= -2; z++) P.set(0, 0, z, wood, 0, TG.other); P.box(-1, -2, -10, 1, 2, -9, metal); }
      else if (t === 'hoe') { for (let y = -12; y <= 14; y++) P.set(0, y, -2, wood, 0, TG.other); for (let z = -6; z <= -2; z++) P.set(0, 14, z, metal, 0, TG.metal); P.set(0, 13, -6, metal, 0, TG.metal); }
      else if (t === 'rifle') { P.box(-1, -1, -14, 1, 1, -2, (x, y, z) => mul(0x3A3E46, 0.92 + H3(x, y, z, 24) * 0.1)); for (let z = -13; z <= -4; z++) P.set(0, 2, z, 0x3AF0FF, 1, TG.metal); }
      else if (t === 'book') { P.box(-2, -3, -5, 1, 2, -3, (x, y, z) => z === -5 || x === -2 ? 0x3F63A8 : 0xF0EAD8); P.set(-2, 0, -6, 0xE0C060); }
      else if (t === 'bread') { P.box(-2, -5, -3, 2, -2, 2, (x, y, z) => (x + y + z) & 1 ? 0xA07040 : 0x8A5A30); P.ell(-0.5, -1, -0.5, 1.6, 1, 1.4, 0xD89A50); P.ell(1.5, -1, 1, 1.2, 0.9, 1.2, 0xE8B060); }
      else if (t === 'bag') {
        // (two cord handles up into the fist, the paper bag below with its gold band)
        const bc = (x, y, z) => mul(0xC89A60, 0.94 + H3(x, y, z, 26) * 0.08);
        P.box(-3, -12, -2, 3, -4, 2, bc);
        for (let x = -3; x <= 3; x++) for (let z = -2; z <= 2; z++) P.paint(x, -5, z, 0xD8B048);
        for (const z of [-1, 1]) for (let y = -3; y <= -1; y++) P.set(0, y, z, 0x5A3F2A, 0, TG.leather);
      }
      else if (t === 'basket') {
        const wk = (x, y, z) => mul(0xB08850, ((x + y + z) & 1) ? 0.93 : 1.04);
        for (let y = -9; y <= -4; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) if (y === -9 || Math.abs(x) === 3 || Math.abs(z) === 3) { if (Math.abs(x) === 3 && Math.abs(z) === 3) continue; P.set(x, y, z, wk(x, y, z), 0, TG.other); }
        for (let z = -3; z <= 3; z++) { const h = Math.round(3 - (z * z) / 3); P.set(0, -4 + h, z, 0x8A6A40, 0, TG.other); }
        P.ell(-1, -4, -0.5, 1.8, 1, 1.2, 0xD89A50); P.ell(1.5, -4.5, 1, 1.1, 1.1, 1.1, 0xD8402E); P.ell(0.5, -4.5, 1.5, 1, 1, 1, 0x6AB04A);
      }
      else if (t === 'can') { P.box(-2, -6, -2, 2, -2, 2, (x, y, z) => mul(0x5A9AC0, 0.93 + H3(x, y, z, 25) * 0.08)); for (let k = 0; k < 4; k++) P.set(0, -4 + k, -3 - k, 0x5A9AC0); for (let y = -1; y <= 0; y++) P.set(0, y, 0, 0x3A6A8A, 0, TG.metal); }
      else if (t === 'tray') {
        // (the barista's round tray lying on the open hand, a voxel over the palm, its middle over the palm's: a cup and a
        // saucer on it)
        const tr = (x, y, z) => mul(0x6A4A3A, 0.95 + H3(x, y, z, 27) * 0.06);
        for (let z = -4; z <= 6; z++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x, z - 1); if (d > 5.4) continue; P.set(x, 2, z, d > 4.5 ? mul(0x6A4A3A, 0.8) : tr(x, 2, z), 0, TG.other); if (d > 4.6) P.set(x, 3, z, mul(0x6A4A3A, 0.85), 0, TG.other); }
        P.ell(-1.5, 3.6, 2.5, 1.4, 0.5, 1.4, 0xF4F2EC, null, TG.other); P.box(-2, 4, 2, -1, 5, 3, 0xF4F2EC); P.set(0, 5, 2, 0xF4F2EC);
        P.tray = true;
      }
      else if (speciesItem((x, y, z, c, e) => P.set(x, y, z, c, e, TG.other), t, 0, -2)) { /* u-worlds3 */ }
      else if (t === 'cane') {
        // (the crook over the fist, the stick straight down to the floor: as long as the grip stands over it at rest)
        const len = Math.round(caneLen);
        for (let y = -len; y <= 1; y++) P.set(0, y, 0, mul(0x8A5A3A, 0.92 + ((y & 1) ? 0.06 : 0)), 0, TG.other);
        P.set(0, 2, 0, 0x8A5A3A, 0, TG.other); P.set(0, 2, -1, 0x8A5A3A, 0, TG.other); P.set(0, 1, -2, 0x8A5A3A, 0, TG.other);
      }
      else return null;
      return P;
    };
    // (a part's voxels into another grid at an offset; 'tray': turned −90° about x — level on a forearm held forward)
    function stamp(dst, src, ox, oy, oz, rot) {
      const g = src.g;
      for (let y = 0; y < g.sy; y++) for (let z = 0; z < g.sz; z++) for (let x = 0; x < g.sx; x++) {
        const v = g.c[g.i(x, y, z)]; if (!v) continue;
        let px = x - g.ox, py = y - g.oy, pz = z - g.oz;
        if (rot === 'tray') { const t = py; py = pz; pz = -t; }
        const X = px + ox + dst.g.ox, Y = py + oy + dst.g.oy, Z = pz + oz + dst.g.oz;
        if (dst.g.in(X, Y, Z)) dst.g.c[dst.g.i(X, Y, Z)] = v;
      }
    }
    if (elder && role.tool === 'cane') {
      // the cane's length: the grip's height over the floor in the standing rest of the cane's arm (folkanim.js restCane:
      // the arm 0.16 forward and 0.1 out, the elbow 0.42; the elder's stoop on the body)
      const FA = VR.FolkAnim, R = (q) => FA.rotYXZ(q[0], q[1], q[2], new Float64Array(9)), mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
      const mm = (a, b) => { const o = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; };
      if (FA && FA.rotYXZ) {
        const Rb = R([-0.12, 0, 0]), Ra = mm(Rb, R([0.16, 0, -0.1])), Rf = mm(Ra, R([0.42, 0, 0]));
        const sh = mv(Rb, [-S.armX, S.sh - S.hip, 0]), el = mv(Ra, [0, S.elbow, 0]), wr = mv(Rf, [0, -S.fore, 0]), gr = mv(Rf, [GRIP[0] + 0.5, GRIP[1] + 0.5, 0.5]);
        caneLen = S.hip + sh[1] + el[1] + wr[1] + gr[1];
      }
    }
    const tR = tool(true), itemR = itemGrid(tR === 'cane' ? null : tR), itemL = elder && role.tool === 'cane' ? itemGrid('cane') : null;
    const fine0 = !!(opts && opts.fine);
    const foreL = forearm(false, !fine0), foreR = forearm(true, !fine0);
    const handL = fine0 ? handGrid(true) : null, handR = fine0 ? handGrid(false) : null;

    // ============================== legs (the pivot at the hip; left and right are one grid): the thigh to the knee,
    // the shin, the ankle and the shoe (the toe forward, the heel back, a darker sole)
    const kn = S.knee, ground = -S.hip - kn;   // the shin's frame: its row `ground` stands on the floor
    const thigh = mkT(-4, 4, kn - 2, 3, -4, 4, TG.cloth);
    const shortsTo = kid && !L.dress ? Math.round(kn * 0.55) : null;
    // (a row past the knee: the thigh's rounded end inside the shin's, no groove at the joint)
    for (let y = kn - 1; y <= 1; y++) {
      const thick = kid ? 1 : (y > kn + 5 ? 2 : 1.5);
      for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
        const ax = Math.abs(x), az = Math.abs(z);
        if (kid ? (ax > 1 || az > 1) : (thick === 2 ? (ax === 2 && az === 2) : (ax + az > 2))) continue;
        const bare = shortsTo !== null && y < shortsTo;
        thigh.set(x, y, z, bare ? skinF(x, y, z) : paF(x, y, z), 0, bare ? TG.skin : TG.cloth);
      }
    }
    const shin = mkT(-4, 4, ground - 1, 3, -8, 5, TG.cloth);
    const shoeH = kid ? 3 : 3, ankle = ground + shoeH;
    for (let y = 1; y >= ankle; y--) {
      const knee = y >= -1, calf = !kid && y <= -2 && y >= -7;
      for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
        const ax = Math.abs(x), az = Math.abs(z);
        if (kid) { if (ax > 1 || az > 1) continue; }
        else if (knee) { if (ax + az > 2) continue; }
        else if (calf) { if (ax > 1 || z < -1 || (z === 2 && ax > 0) ) continue; }
        else if (ax > 1 || az > 1 || (ax === 1 && az === 1 && y <= ankle + 1)) continue;
        const bare = (shortsTo !== null && (kid ? true : false)) || (fam === 'dress' && kid);
        const sock = kid && y <= ankle + 1;
        shin.set(x, y, z, sock ? 0xF4F4F0 : bare ? skinF(x, y, z) : paF(x, y, z), 0, sock ? TG.cloth : bare ? TG.skin : TG.cloth);
      }
    }
    if (!kid) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) shin.paint(x, ankle, z, mul(pants, 0.84));   // the trousers' hem
    const sole = mul(shoes, 0.55), shC = (x, y, z) => mul(shoes, 0.95 + H3(x, y, z, 28) * 0.08);
    const toe = kid ? -4 : -5, heel = kid ? 1 : 2;
    for (let y = ground; y < ankle; y++) for (let z = toe; z <= heel; z++) for (let x = -1; x <= 1; x++) {
      if (y === ankle - 1 && z < -1) continue;                     // the instep slopes down to the toe
      if (z === toe && Math.abs(x) === 1) continue;                // a round toe
      shin.set(x, y, z, y === ground ? sole : (kid && y === ankle - 1) ? 0xF4F4F0 : shC(x, y, z), 0, TG.leather);
    }

    // ---- u-worlds2: the natives' own body plans (L.species, worldlife.js V.speciesLook) — our own designs, friendly:
    // the head's shape, the eyes, a tail, shoulder plates, a back shell, crystals, a long neck (the rig lifts the head)
    const SPB = L.species && !L.hero ? speciesBody(L, { head, body, hips, upper, thigh, shin, A, S, skin, kid, eyeY, cx, zc }) : null;
    // ============================== the rig
    const hipY = S.hip, headY = S.head + (SPB && SPB.neck || 0), shY = S.sh, hx = S.hx;
    const legXl = -S.legX - (kid ? 0 : 0), legXr = S.legX;
    // (the smooth path: the head, its lids and its talking mouth at 64 a block — fineFace)
    const fine = opts && opts.fine ? fineFace({ head: head.g, A, eyeY, skin, hair: hc, eye: L.eye, kid, elder, beard: !!(L.beard && !kid), glasses, frame: frameC, freckles: !!L.freckles, lashes: !!L.lashes, bald, species: SPB ? L.species : null, featC: L.featC || 0xffffff }) : null;
    const def = {
      // stride: the largest swing of a thigh (rad) the outfit allows — a robe's or a coat's legs stay inside its hem
      unit: 32, h: kid ? 1.1 : 1.8, w: 0.3, gait: 'biped', kid, eyeY, person: true, fam, stride: STRIDE[fam] || 0.6,
      parts: { hips, body, head, arm_l: upper, arm_r: upper, fore_l: foreL, fore_r: foreR, leg_l: thigh, leg_r: thigh, shin_l: shin, shin_r: shin, lids, mouth },
      layout: { hips: [0, hipY, 0], body: [0, hipY, 0], head: [hx, headY, 0], lids: [hx, headY, 0], mouth: [hx, headY, 0], arm_l: [-S.armX, shY, 0], arm_r: [S.armX, shY, 0], leg_l: [legXl, hipY, 0], leg_r: [legXr, hipY, 0] },
      rig: { body: ['hips', [0, 0, 0]], head: ['body', [hx, headY - hipY, 0]], lids: ['head', [0, 0, 0]], mouth: ['head', [0, 0, 0]], arm_l: ['body', [-S.armX, shY - hipY, 0]], arm_r: ['body', [S.armX, shY - hipY, 0]], fore_l: ['arm_l', [0, elb, 0]], fore_r: ['arm_r', [0, elb, 0]], shin_l: ['leg_l', [0, kn, 0]], shin_r: ['leg_r', [0, kn, 0]] },
      order: ['hips', 'body', 'head', 'lids', 'mouth', 'arm_l', 'arm_r', 'fore_l', 'fore_r', 'leg_l', 'leg_r', 'shin_l', 'shin_r'],
      skel: S,
    };
    if (fine) def.fine = fine;
    // (u-folk2: the expressions hang on the head like the lids — the smooth path only; folkjoy.js shows them)
    if (fine && fine.joy) { def.parts.joy = def.parts.mouth; def.parts.wow = def.parts.mouth; def.rig.joy = ['head', [0, 0, 0]]; def.rig.wow = ['head', [0, 0, 0]]; def.layout.joy = def.layout.head; def.layout.wow = def.layout.head; def.order.splice(def.order.indexOf('mouth') + 1, 0, 'joy', 'wow'); }
    if (fine && fine.faceFar) { def.parts.faceFar = def.parts.mouth; def.rig.faceFar = ['head', [0, 0, 0]]; def.layout.faceFar = def.layout.head; def.order.splice(def.order.indexOf('wow') + 1, 0, 'faceFar'); }   // (u-folk3: the far face, folk3.js shows it)
    if (SPB) { def.species = L.species; def.h *= SPB.scale; }
    // (t-folk2: the smooth path's hands at the wrists and what they hold at the grips — their own bones: the wrist bends,
    // a bag hangs straight down; the voxel people keep them in the forearm)
    if (fine0) {
      def.parts.hand_l = handL; def.parts.hand_r = handR;
      def.rig.hand_l = ['fore_l', [0, -foreLen, 0]]; def.rig.hand_r = ['fore_r', [0, -foreLen, 0]];
      const ord = def.order, at = ord.indexOf('fore_r') + 1;
      const add = ['hand_l', 'hand_r'];
      if (itemL) { def.parts.item_l = itemL; def.rig.item_l = ['hand_l', GRIP.slice()]; add.push('item_l'); }
      if (itemR) { def.parts.item_r = itemR; def.rig.item_r = ['hand_r', GRIP.slice()]; add.push('item_r'); }
      ord.splice(at, 0, ...add);
    }
    def.grip = GRIP.slice(); def.wrist = -foreLen;
    return def;
  }

  // half-resolution copy for distant villagers
  function downsample(g) {
    const sx = Math.ceil(g.sx / 2), sy = Math.ceil(g.sy / 2), sz = Math.ceil(g.sz / 2);
    const o = new VR.VoxGrid(sx, sy, sz, g.ox / 2, g.oy / 2, g.oz / 2);
    for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      let n = 0, r = 0, gg = 0, b = 0, em = 0;
      for (let k = 0; k < 8; k++) {
        const v = g.get(x * 2 + (k & 1), y * 2 + ((k >> 1) & 1), z * 2 + (k >> 2));
        if (!v) continue;
        n++; r += (v >> 16) & 255; gg += (v >> 8) & 255; b += v & 255; if ((v >> 24) & 1) em++;
      }
      if (n >= 3) o.set(x, y, z, ((r / n) << 16) | ((gg / n) << 8) | (b / n), em * 2 >= n);
    }
    return o;
  }

  // u-folk3: the far LOD keeps its eyes — the averaging washed the one-voxel eyes into the skin (a blank face from 16 m on
  // Very Low and Low): each dark eye voxel of the head (tag eye) darkens the frontmost half-res voxel of its column; where
  // both eyes would meet in neighbouring columns the inner ones stay skin (two eyes, not a band). The same model: no cost.
  function lodEyes(g, o) {
    const cols = new Map();
    for (let Y = 0; Y < g.sy; Y++) for (let Z = 0; Z < g.sz; Z++) for (let X = 0; X < g.sx; X++) {
      const v = g.c[g.i(X, Y, Z)]; if (!v || ((v >>> 26) & 7) !== TG.eye) continue;
      const c = v & 0xffffff, lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
      if (lum >= 90) continue;
      const k = (X >> 1) + ',' + (Y >> 1), q = cols.get(k);
      if (!q || lum < q[2]) cols.set(k, [X >> 1, Y >> 1, lum, c]);
    }
    const list = [...cols.values()]; if (!list.length) return;
    const mid = list.reduce((s, q) => s + q[0], 0) / list.length;
    for (const [x, y, , c] of list) {
      if (list.some(q => q[1] === y && Math.abs(q[0] - mid) > Math.abs(x - mid) && Math.abs(q[0] - x) === 1)) continue;   // (the inner of two touching columns)
      for (let z = 0; z < o.sz; z++) if (o.get(x, y, z)) { o.set(x, y, z, ((((c >> 16) & 255) * 0.55) << 16) | ((((c >> 8) & 255) * 0.55) << 8) | ((c & 255) * 0.55), false); break; }
    }
  }
  const parts = (P) => { const o = {}; for (const k in P) o[k] = { grid: P[k].g || P[k], pivot: [0, 0, 0] }; return o; };
  V.JOINTS = ['body', 'head', 'arm_l', 'arm_r', 'fore_l', 'fore_r', 'leg_l', 'leg_r', 'shin_l', 'shin_r'];
  // the villagers: buildPerson (t-folk); the trailer heroes: their own build
  const buildFor = (L, opts) => (L.role === 'hero' ? build(L) : buildPerson(L, opts));
  V.buildPerson = buildPerson;
  V.buildHiRes = function (L) { const m = buildFor(L); m.parts = parts(m.parts); return m; };
  // the smooth path's rig (folksmooth.js FS.personFromLook, in the worker): buildHiRes and the fine head (def.fine)
  V.buildFine = function (L) { const m = buildFor(L, { fine: true }); m.parts = parts(m.parts); return m; };
  V.buildLow = function (L) {
    const m = buildFor(L);
    const out = {}; for (const k in m.parts) out[k] = { grid: downsample(m.parts[k].g || m.parts[k]), pivot: [0, 0, 0] };
    if (out.head && m.person) lodEyes(m.parts.head.g || m.parts.head, out.head.grid);   // (u-folk3)
    const lay = {}; for (const k in m.layout) lay[k] = m.layout[k].map(v => v / 2);
    const rig = {}; for (const k in m.rig) rig[k] = [m.rig[k][0], m.rig[k][1].map(v => v / 2)];
    return Object.assign({}, m, { unit: 16, parts: out, layout: lay, rig });
  };
  // model accessor: full detail close up, half-res further away
  V.model = function (gl, L, far) {
    const key = V.lookKey(L) + (far ? ':lo' : ':hi');
    if (!VR.VOXMODELS[key]) VR.VOXMODELS[key] = far ? () => V.buildLow(L) : () => V.buildHiRes(L);
    return VR.getVoxModel(gl, key);
  };
})(VR);

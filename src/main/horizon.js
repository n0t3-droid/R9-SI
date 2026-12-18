// ============================================================================
// Far-terrain horizon, main thread: a quadtree of LOD tiles (built by the
// workers, see shared/lod.js) is kept around the camera — 4-block cells near
// the loaded chunks, then 8, 16 and 32-block cells out to the horizon. A
// 64x64 mask of the chunks that are really drawn lets the shader cut the
// LOD away exactly where real terrain exists, so the two never overlap and
// unloaded chunks are never holes.
// ============================================================================
(function (VR) {
  'use strict';
  const mat4 = VR.mat4;
  const N = 32;
  const tileSize = (L) => N * (L < 0 ? 2 : 4 << L);   // (p-stream2: level -1 — 2-block cells, 64-block tiles: the fine level)
  // horizon setting → radius in blocks: 1 km, 2 km, 3 km, 5 km (level 4 tiles are 2 km wide with 64-block cells)
  const RADII = [0, 1024, 2048, 3072, 5120];
  const TOP = [0, 2, 3, 3, 4];           // coarsest tile level per setting
  const SPLIT = [1.2, 1.2, 1.35, 1.6, 1.6];

  class Horizon {
    constructor(g) {
      this.g = g; this.tiles = new Map(); this.radius = 0; this.inflight = 0; this.frame = 0;
      this.mask = new Uint8Array(64 * 64); this.maskTex = null;
      this.drawList = []; this.sentAvg = false; this.worldKey = ''; this.split = 1.35; this.level = 0;
      this.stats = { tiles: 0, drawn: 0, tris: 0, mb: 0, done: 0, want: 0 }; this.bytes = 0;
      // F-Far · ring 1 (farring.js): the forms between the chunks and these tiles, on High and Ultra (setFar)
      this.far = VR.FarRing ? new VR.FarRing(this) : null;
      this.maskF = null; this.maskTexF = null; this.maskTex1 = null;
    }
    // the preset's ring-1 radius in chunks (0 = off: the horizon works exactly as before)
    setFar(r1) { if (this.far) this.far.setRadius(r1); }
    farOn() { return !!(this.far && this.far.on()); }
    // f-first4 (critic_ux v0.54.9: no citadel, no isles on the horizon at 60 s — under a starved machine the landmark's tile
    // came after the coarse ring and ~240 other tiles): a tile within one tile's width of the focus (a vista start's
    // landmark, the arrival's aim, for the world's first FOCUS_MS) goes first, for the pool and the upload queue alike.
    // Without a focus the order is the old one: coarse and near first, relative to the tile's size. Pure: test/first4.js
    static focusD(F, L, tx, tz) { if (!F) return Infinity; const S = tileSize(L), x0 = tx * S, z0 = tz * S; return Math.hypot(Math.max(x0 - F[0], 0, F[0] - (x0 + S)), Math.max(z0 - F[1], 0, F[1] - (z0 + S))); }
    static prio(d, L, fd) { const S = tileSize(L); return d / S - L * 0.6 - (fd < S ? Horizon.FOCUS_K : 0); }
    // f-perf8: may this frame keep the last selection? (Very Low; pure on the horizon's fields — test/vl_budget.js)
    static keepSel(h, cam, w) { return !!h.selList && h.selWant === 0 && h.selVer === (h.ver | 0) && h.selW === w && h.selR === h.radius && h.selFar === h.farOn() && h.frame - h.selF < Horizon.KEEP_FRAMES && Math.abs(cam.x - h.selX) < Horizon.KEEP_D && Math.abs(cam.z - h.selZ) < Horizon.KEEP_D; }
    // the screen's share of the split: pixels per unit of view angle against a 1080-line picture at 70° (1 at most: a
    // bigger screen keeps today's detail), at least SCREEN_MIN
    static screenK(h, fov) { if (!(h > 0)) return 1; const f = fov > 0.2 && fov < 3 ? fov : 1.22; const px = h / (2 * Math.tan(f / 2)); return Math.max(Horizon.SCREEN_MIN, Math.min(1, px / Horizon.SCREEN_REF)); }
    static radiusFor(level) { return RADII[Math.max(0, Math.min(4, level | 0))]; }
    setLevel(level) { this.level = Math.max(0, Math.min(4, level | 0)); const r = Horizon.radiusFor(this.level); this.split = SPLIT[this.level] * (Horizon.SPLIT_MUL || 1) * (this.splitK || 1); if (r !== this.radius) { this.radius = r; } }
    // (f-perf8: a number, not a string — the selection looks up ~4 keys a tile a frame; |tx|, |tz| < 2^19 tiles: ±67 M blocks)
    key(L, tx, tz) { return (L * 1048576 + tx + 524288) * 1048576 + tz + 524288; }
    free(t) { this.ver = (this.ver | 0) + 1; const gl = this.g.renderer.gl; if (t.vao) { gl.deleteVertexArray(t.vao); gl.deleteBuffer(t.vbo); gl.deleteBuffer(t.ibo); t.vao = null; this.bytes -= t.bytes || 0; t.bytes = 0; } }
    // q-art4 · Runde Inseln (src/main/qart4.js): the tiles' isles as rounded forms — a change asks for every tile again
    setIsleForm(on) { on = !!on; if (on === !!this.isleForm) return; this.isleForm = on; this.reset(); }
    reset() { this.ver = (this.ver | 0) + 1; for (const t of this.tiles.values()) this.free(t); this.tiles.clear(); this.drawList.length = 0; this.inflight = 0; this.bytes = 0; this.focus = null; if (this.far) this.far.reset(); }
    // u-dims · a trip between the worlds of one save (travel.js): the tiles on the GPU stay for the way back (the same
    // world key finds them, the coarse ring is whole on the first frame home); what was still asked for is forgotten
    // with its jobs (the pool is cleared with the world), ring 1 starts again. Not drawn elsewhere (enabled: overworld)
    keepReady() { this.ver = (this.ver | 0) + 1; for (const [k, t] of this.tiles) if (!(t.state === 1 && (t.vao || t.empty))) this.tiles.delete(k); this.drawList.length = 0; this.inflight = 0; if (this.far) this.far.reset(); }
    // how much of the horizon around the camera is built (1 = every wanted tile is on the GPU)
    progress() { const s = this.stats; return s.want + s.done > 0 ? s.done / (s.want + s.done) : 1; }
    enabled() { const g = this.g, w = g.world; return this.radius > 0 && w && (g.dim || 'overworld') === 'overworld' && w.dim === 'overworld'; }
    // ---------------------------------------------------------------- per frame
    update(cam) {
      const g = this.g, w = g.world, r = g.renderer;
      // (f-perf8: the list is emptied where it is rebuilt — a kept selection on Very Low leaves it as it is: an emptied
      // array gives its storage back, and filling it again each frame was the horizon's garbage)
      const wasSel = this.listSel; this.listSel = false;
      if (!this.enabled() || !r) { this.drawList.length = 0; return; }
      // v0.55.67 · Ferne nach Bildpunkten: a tile splits when its cells would look coarse ON SCREEN — so the split follows
      // the picture's own pixel height (and the field of view): at a render height of 600 the far land is coarser where
      // a cell is smaller than a pixel anyway (measured on a Radeon APU: the far pass was a third of the GPU frame)
      { const k = Horizon.screenK(r.H, cam && cam.fov), kq = this.splitK;
        if (kq === undefined || Math.abs(k - kq) > 0.08) { this.splitK = Math.round(k * 20) / 20; const sp = SPLIT[this.level] * (Horizon.SPLIT_MUL || 1) * this.splitK; if (sp !== this.split) { this.split = sp; this.ver = (this.ver | 0) + 1; } } }
      // the mask is filtered linearly: the cut between far tiles and chunks is a soft band over a chunk (F8), not a step
      if (!this.maskTex) { const gl = r.gl; this.maskTex = VR.GL.tex2D(64, 64, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: this.mask, filter: gl.LINEAR }); }
      if (!this.sentAvg && g.tex && g.tex.avgColor) { g.pool.broadcast({ type: 'lodinit', avg: g.tex.avgColor }); this.sentAvg = true; }
      if (w !== this.wkW) {   // (f-perf8: the world's key made when the world object changes, not every frame)
        this.wkW = w;
        const wk = w.seed + ':' + (w.genOpts && w.genOpts.worldType || '') + ':' + (w.genOpts && w.genOpts.vgen || 1);
        if (wk !== this.worldKey) { this.reset(); this.worldKey = wk; }
      }
      // (f-first4) the landmark of a vista start's arrival: its tiles first for the world's first minutes
      { const av = (g.arrival && g.arrival.v) || (g.arrivalPending && g.arrivalPending.vista); if (av && Array.isArray(av.aim) && !this.focus) { this.focus = [av.aim[0], av.aim[2]]; this.focusAt = performance.now(); } if (this.focus && performance.now() - this.focusAt > Horizon.FOCUS_MS) this.focus = null; }
      // (F-Far) another world object (a dimension and back) took the old upload queue with it: the tiles and forms that
      // waited in it are asked for again
      if (w !== this.qWorld) { if (this.qWorld) this.dropQueued(); this.qWorld = w; }
      this.frame++;
      // F-Far: ring 1 first (it frees and asks for its forms), then the masks: with ring 1 on, the far mask covers 136 x 136
      // columns and carries ring 1's fades (updateMaskFar); without it, the 64 x 64 mask as before
      const far1 = this.farOn();
      if (this.far) this.far.update(cam);
      if (far1) this.updateMaskFar(cam); else this.updateMask(cam);
      // f-perf8 · Very Low: the selection below is kept while the camera stays within a block of it, no tile changed, it
      // wanted no tile (no request waits) and it is younger than 15 frames (its tiles are ≥ 128 blocks wide: the same tiles; the masks above stay per frame)
      if (r.q && r.q.lite && Horizon.keepSel(this, cam, w)) { if (!wasSel) { const K = this.selList; this.drawList.length = 0; for (let i = 0; i < K.length; i++) this.drawList.push(K[i]); } this.listSel = true; this.selKept = (this.selKept | 0) + 1; return; }
      // ---- quadtree selection (with ring 1 on, no tile finer than level 2: ring 1 is the land within 1 km)
      // p-stream2 · the fine level (-1, 2-block cells) within FINE_D blocks of the camera, only where the chunks are not shown
      // (a child tile whose 4 x 4 columns are all shown is not needed: never built, never drawn — standing still it costs
      // nothing); with the streaming plan on and ring 1 off (Very Low to Balanced)
      const fine = !far1 && !!(w && w.streamPlan) && Horizon.FINE_D > 0;
      const R = this.radius, Lr = TOP[this.level] || 2, Sr = tileSize(Lr), Lmin = far1 ? Math.min(2, Lr) : fine ? -1 : 0;
      const cx = cam.x, cz = cam.z;
      const want = [];
      const list = this.drawList; list.length = 0;
      let done = 0;
      const dist = (L, tx, tz) => { const S = tileSize(L), x0 = tx * S, z0 = tz * S; const dx = Math.max(x0 - cx, 0, cx - (x0 + S)), dz = Math.max(z0 - cz, 0, cz - (z0 + S)); return Math.sqrt(dx * dx + dz * dz); };   // (f-perf8: not Math.hypot — it allocated a call)
      const ready = (t) => t && t.state === 1;
      // a failed tile is forgotten after a while and asked for again
      const get = (L, tx, tz) => { const k = this.key(L, tx, tz), t = this.tiles.get(k); if (t && t.state === 2 && this.frame - t.failedAt > 300) { this.tiles.delete(k); this.ver = (this.ver | 0) + 1; return undefined; } return t; };
      const KT = this.ktS || (this.ktS = [[], [], [], [], [], [], []]);
      const visit = (L, tx, tz) => {
        const d = dist(L, tx, tz);
        if (d > R) return;
        const S = tileSize(L);
        const t = get(L, tx, tz);
        if (t) t.used = this.frame;
        if (L > Lmin && (L === 0 ? d < Horizon.FINE_D && Horizon.loadingNear(w, tx, tz, cx, cz) : d < this.split * S)) {
          // the four children (x, z) = (2tx + (i & 1), 2tz + (i >> 1)) — f-perf8: in a scratch row of this level, no arrays a visit
          const kt = KT[L]; let allReady = true;
          for (let i = 0; i < 4; i++) { const a = tx * 2 + (i & 1), b = tz * 2 + (i >> 1); const k = dist(L - 1, a, b) > R || (L === 0 && Horizon.shownUnder(w, a, b)) ? 'out' : get(L - 1, a, b); kt[i] = k; if (!(k === 'out' || ready(k))) allReady = false; }
          if (allReady || !ready(t)) {
            // descend: children draw themselves (or request themselves)
            for (let i = 0; i < 4; i++) if (kt[i] !== 'out') visit(L - 1, tx * 2 + (i & 1), tz * 2 + (i >> 1));
            if (!allReady && !t) want.push([d, L, tx, tz]);
            return;
          }
          // parent stands in until every child is ready
          for (let i = 0; i < 4; i++) { const k = kt[i]; if (k === 'out') continue; const a = tx * 2 + (i & 1), b = tz * 2 + (i >> 1); if (!k) want.push([dist(L - 1, a, b), L - 1, a, b]); else k.used = this.frame; }
          if (!t.empty) list.push(t);
          done++;
          return;
        }
        if (!t) { want.push([d, L, tx, tz]); return; }
        if (ready(t)) { done++; if (!t.empty) list.push(t); }
      };
      const a0 = Math.floor((cx - R) / Sr), a1 = Math.floor((cx + R) / Sr), b0 = Math.floor((cz - R) / Sr), b1 = Math.floor((cz + R) / Sr);
      for (let tz = b0; tz <= b1; tz++) for (let tx = a0; tx <= a1; tx++) visit(Lr, tx, tz);
      // the coarse ring: is every top-level tile around the camera on the GPU (itself or through its children)?
      let topN = 0, topOk = 0;
      const covered = (L, tx, tz) => { const t = this.tiles.get(this.key(L, tx, tz)); if (ready(t)) return true; if (L <= Lmin) return false; for (let i = 0; i < 4; i++) { const a = tx * 2 + (i & 1), b = tz * 2 + (i >> 1); if (dist(L - 1, a, b) > R) continue; if (!covered(L - 1, a, b)) return false; } return true; };
      for (let tz = b0; tz <= b1; tz++) for (let tx = a0; tx <= a1; tx++) { if (dist(Lr, tx, tz) > R) continue; topN++; if (covered(Lr, tx, tz)) topOk++; }
      this.stats.coarse = topN ? topOk / topN : 1;
      // ---- requests: coarse and near first (relative to tile size); the pool's far lane keeps them flowing
      // beside the chunk work, and a request the camera has left behind cancels itself before it runs
      const maxInflight = 4 + g.pool.workers.length * 2;
      let asked = 0;
      if (want.length && this.inflight < maxInflight) {
        const fo = this.focus; for (const w of want) w[4] = Horizon.prio(w[0], w[1], Horizon.focusD(fo, w[1], w[2], w[3]));
        // p-stream: in fast flight the tiles behind the camera wait (stream.js VR.StreamPlan tileK; the world's plan knows the motion)
        const gw = g.world, SP = VR.StreamPlan;
        if (SP && gw && gw.streamPlan && gw.planU && SP.moving(gw.planSpeed || 0)) for (const w of want) { const S = tileSize(w[1]); w[4] += SP.tileK(w[2] * S + S / 2, w[3] * S + S / 2, S, cx, cz, gw.planU[0], gw.planU[1], gw.planSpeed); }
        want.sort((p, q) => p[4] - q[4]);
        for (const [d, L, tx, tz, k] of want) { if (this.inflight >= maxInflight) break; if (!this.tiles.has(this.key(L, tx, tz))) { this.request(L, tx, tz, d, k); asked++; } }
      }
      this.stats.want = want.length - asked; this.stats.done = done;
      // ---- eviction: a tile cap and a memory budget that grow with the horizon level (F-Far: ring 1's forms count in the
      // same budget — the old unused tiles go first, then the farthest forms)
      const lv = this.level;
      const capN = [0, 150, 210, 290, 400][lv], capB = [0, 56, 84, 128, 192][lv] * 1048576, fb = far1 ? this.far.set.bytes : 0;
      if ((this.tiles.size > capN || this.bytes + fb > capB) && this.frame % 30 === 0) {
        const old = [...this.tiles.values()].filter(t => t.state !== 0 && this.frame - t.used > 90).sort((p, q) => p.used - q.used);
        let n = this.tiles.size, b = this.bytes;
        for (const t of old) { if (n <= capN - 10 && b + fb <= capB * 0.92) break; b -= t.bytes || 0; n--; this.free(t); this.tiles.delete(this.key(t.L, t.tx, t.tz)); }
        if (far1 && this.bytes + this.far.set.bytes > capB * 0.92) this.far.evict(capB * 0.92 - this.bytes);
      }
      this.stats.tiles = this.tiles.size; this.stats.mb = this.bytes / 1048576;
      // (f-perf8: the selection's moment, for Horizon.keepSel — after the eviction, so its frees count as before it)
      const K = this.selList || (this.selList = []); K.length = 0; for (let i = 0; i < list.length; i++) K.push(list[i]);
      this.selWant = want.length; this.selVer = this.ver | 0; this.selX = cam.x; this.selZ = cam.z; this.selF = this.frame; this.selW = w; this.selR = this.radius; this.selFar = far1; this.listSel = true;
    }
    request(L, tx, tz, d, k) {
      if (!Number.isFinite(k)) k = Horizon.prio(d, L, Infinity);
      const g = this.g, key = this.key(L, tx, tz), S = tileSize(L);
      const t = { L, tx, tz, S, x0: tx * S, z0: tz * S, state: 0, used: this.frame, empty: false };
      this.tiles.set(key, t); this.ver = (this.ver | 0) + 1;
      this.inflight++;
      // stale when nobody has wanted it for a while (the camera moved on) or the world changed
      const cancel = () => this.tiles.get(key) !== t || this.frame - t.used > 45;
      g.pool.submit({ type: 'lod', dim: 'overworld', level: L, tx, tz, lane: 1, cancel, isleForm: this.isleForm ? 1 : 0, soft: !!(VR.Gemalt && VR.Gemalt.farOn(g)) }, null, (m) => {   // (r-gemalt: soft — the land as a smooth height field)
        this.inflight = Math.max(0, this.inflight - 1);
        if (this.tiles.get(key) !== t) return;
        this.ver = (this.ver | 0) + 1;
        if (m.type === 'cancelled') { this.tiles.delete(key); return; }
        if (m.type !== 'lod') { t.state = 2; t.failedAt = this.frame; return; }
        if (m.empty) { t.state = 1; t.empty = true; return; }
        // (F-Far, F10) the tile goes up within the frame's upload bytes — the world's queue, its far lane, in the order it was
        // asked for — on every preset (before F10 only with ring 1 on: Very Low to Balanced uploaded a flight's burst of
        // tiles in one frame). A tile nobody wants any more (the camera moved on, evicted) is dropped before it costs a
        // byte, and forgotten, so it is asked for again when it is wanted again.
        const w = g.world;
        if (w && w.uploadQ && !t.queued) {
          t.queued = true;
          // (in parts: a coarse tile bigger than a frame's bytes straddles frames; drawn only once complete)
          const P = Horizon.parted(g.renderer.gl, m), mine = () => this.tiles.get(key) === t && !t.vao;
          w.uploadQ.push({ key: null, col: undefined, lane: 1, prio: k, x: t.x0 + S / 2, z: t.z0 + S / 2, bytes: P.bytes,
            alive: () => mine() && this.frame - t.used <= 120,
            abort: () => { P.abort(); if (mine()) { this.tiles.delete(key); this.ver = (this.ver | 0) + 1; } },
            step: P.step,
            commit: () => { if (mine()) this.put(t, m, S, P.take()); else P.abort(); },
            run: () => { if (mine()) this.put(t, m, S); } });
          return;
        }
        this.put(t, m, S);
      }, k);
    }
    // F10 · a tile's (or a form's) mesh in packets for the upload queue: the buffers take their full size on the first
    // packet, then the vertices (whole 12-byte vertices) and the indices are written a slice at a time; take() hands the
    // filled buffers to put / upload, which set up the vertex array then — nothing is drawn before; abort() deletes them
    static parted(gl, m) {
      const verts = new Uint8Array(m.verts), idx = m.idx, vb = verts.byteLength, ib = idx.byteLength, isz = idx.BYTES_PER_ELEMENT || 2;
      let made = null, vo = 0, io = 0;
      return {
        bytes: vb + ib,
        step(max) {
          if (!made) {
            made = { vbo: gl.createBuffer(), ibo: gl.createBuffer() };
            gl.bindVertexArray(null);   // (the element binding belongs to the bound vertex array: none of the scene's)
            gl.bindBuffer(gl.ARRAY_BUFFER, made.vbo); gl.bufferData(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib, gl.STATIC_DRAW);
          }
          let wrote = 0;
          if (vo < vb) {
            const k = Math.min(vb - vo, Math.floor(max / 12) * 12);
            if (k > 0) { gl.bindBuffer(gl.ARRAY_BUFFER, made.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, vo, verts, vo, k); vo += k; wrote += k; }
          }
          if (vo >= vb && io < ib) {
            const k = Math.min(ib - io, Math.floor((max - wrote) / isz) * isz);
            if (k > 0) { gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made.ibo); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, io, idx, io / isz, k / isz); io += k; wrote += k; }
          }
          return wrote;
        },
        take() { const b = made; made = null; return b; },
        abort() { if (made) { gl.deleteBuffer(made.vbo); gl.deleteBuffer(made.ibo); made = null; } },
      };
    }
    // (F-Far) the tiles whose mesh waited in a world's upload queue that is gone: asked for again; ring 1 likewise
    dropQueued() {
      this.ver = (this.ver | 0) + 1; for (const [k, t] of this.tiles) if (t.queued && !t.vao) this.tiles.delete(k);
      if (this.far) this.far.dropQueued();
    }
    // a tile's mesh onto the GPU (at once, or from the upload queue: F10 hands the buffers it filled in parts, `made`)
    put(t, m, S, made) {
      const g = this.g, gl = g.renderer.gl;
      t.vao = gl.createVertexArray(); t.vbo = made ? made.vbo : gl.createBuffer(); t.ibo = made ? made.ibo : gl.createBuffer();
      gl.bindVertexArray(t.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, t.vbo); if (!made) gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(m.verts), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, 12, 6);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 12, 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t.ibo); if (!made) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      t.count = m.count; t.type = m.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; t.minY = m.minY; t.maxY = m.maxY;
      t.bx0 = m.bx0 !== undefined ? m.bx0 : 0; t.bz0 = m.bz0 !== undefined ? m.bz0 : 0; t.bx1 = m.bx1 !== undefined ? m.bx1 : S; t.bz1 = m.bz1 !== undefined ? m.bz1 : S;
      t.bytes = m.verts.byteLength + m.idx.byteLength; this.bytes += t.bytes;
      t.state = 1; this.ver = (this.ver | 0) + 1;
    }
    // chunk sections that are really drawn → the far tiles are cut there. Each texel holds its chunk column's fade
    // (0..255; 255 = whole, 0 = not drawn): the cut follows the same dither thresholds as the chunk's fade-in (shaders.js
    // LOD_FS). The texel is set only for a column with a drawable section in the renderer's visible list — the list the
    // frame draws (collectVisible is cached by the camera's section, so this call costs the render nothing). A column that
    // is shown but whose sections the renderer culls (no line of sight) keeps its far tile, so no hole can open.
    // Rebuilt every frame: the list changes with the camera's section and with every upload.
    updateMask(cam) {
      const w = this.g.world, r = this.g.renderer, gl = r.gl;
      const ccx = Math.floor(cam.x) >> 4, ccz = Math.floor(cam.z) >> 4;
      const m = this.mask; m.fill(0);
      const list = w ? r.collectVisible(w, cam) : [];
      for (const s of list) {
        if (!s.hasMesh || !(s.fade > 0)) continue;
        const dx = (s.ox >> 4) - ccx, dz = (s.oz >> 4) - ccz;
        if (dx < -32 || dz < -32 || dx > 31 || dz > 31) continue;
        m[(dz + 32) * 64 + dx + 32] = Math.round(255 * s.fade);
      }
      this.holdMask(m, 64, ccx, ccz, w ? w.renderDist : 0, 'h0');
      gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RED, gl.UNSIGNED_BYTE, m);
    }
    // v0.55.91 · no one-frame flashes of the far land: the visible list comes from the cave-culling flood, and a column it
    // misses for a frame or two (the camera crossing a section, the flood's cache renewed) lost its cut, so the coarse far
    // land showed through for that frame (grey slabs behind a mountain). A column that was in the mask keeps its last fade
    // for HOLD frames after it drops out — inside the view distance only (at the edge a column really leaves).
    holdMask(m, N, ccx, ccz, rd, tag) {
      const HOLD = 12, H = N >> 1;
      let st = this[tag];
      if (!st || st.n !== N) st = this[tag] = { n: N, prev: new Uint8Array(N * N), hold: new Uint8Array(N * N), cx: ccx, cz: ccz, tmp: new Uint8Array(N * N) };
      if (st.cx !== ccx || st.cz !== ccz) {   // (the camera's column moved: the held texels move with the land)
        const ox = ccx - st.cx, oz = ccz - st.cz;
        for (const a of [st.prev, st.hold]) {
          const t = st.tmp; t.fill(0);
          for (let z = 0; z < N; z++) { const sz = z + oz; if (sz < 0 || sz >= N) continue; for (let x = 0; x < N; x++) { const sx = x + ox; if (sx >= 0 && sx < N) t[z * N + x] = a[sz * N + sx]; } }
          a.set(t);
        }
        st.cx = ccx; st.cz = ccz;
      }
      const lim = Math.max(0, rd - 1.5), lim2 = lim * lim, prev = st.prev, hold = st.hold;
      for (let z = 0; z < N; z++) {
        const dz = z - H;
        for (let x = 0; x < N; x++) {
          const i = z * N + x;
          if (m[i]) { prev[i] = m[i]; hold[i] = HOLD; continue; }
          if (!hold[i]) continue;
          const dx = x - H;
          if (dx * dx + dz * dz > lim2) { hold[i] = 0; continue; }
          hold[i]--; m[i] = prev[i];
        }
      }
    }
    // F-Far: the far mask while ring 1 is on — 136 x 136 columns around the camera's (ring 0 reaches 32 chunks on Ultra,
    // ring 1 64): maskF = the chunks' fades (rebuilt every frame from the renderer's visible list, as updateMask),
    // maskTex1 = the forms' fades (farring.js writes them when they change)
    updateMaskFar(cam) {
      const w = this.g.world, r = this.g.renderer, gl = r.gl, N = VR.FarRing.MASK_N, H = N >> 1;
      if (!this.maskF) {
        this.maskF = new Uint8Array(N * N);
        this.maskTexF = VR.GL.tex2D(N, N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: this.maskF, filter: gl.LINEAR });
        this.maskTex1 = VR.GL.tex2D(N, N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: this.far.maskG, filter: gl.LINEAR });
      }
      const ccx = Math.floor(cam.x) >> 4, ccz = Math.floor(cam.z) >> 4;
      const m = this.maskF; m.fill(0);
      const list = w ? r.collectVisible(w, cam) : [];
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (!s.hasMesh || !(s.fade > 0)) continue;
        const dx = (s.ox >> 4) - ccx, dz = (s.oz >> 4) - ccz;
        if (dx < -H || dz < -H || dx >= H || dz >= H) continue;
        m[(dz + H) * N + dx + H] = Math.round(255 * s.fade);
      }
      this.holdMask(m, N, ccx, ccz, w ? w.renderDist : 0, 'hF');
      gl.bindTexture(gl.TEXTURE_2D, this.maskTexF);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, m);
      if (this.far.maskUp) { gl.bindTexture(gl.TEXTURE_2D, this.maskTex1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, this.far.maskG); this.far.maskUp = false; }
    }
    // ---------------------------------------------------------------- drawing (after the opaque terrain)
    draw(r, E) {
      // F-Far: ring 1 first (not in the water's mirror: the mirror shows the horizon tiles there instead)
      const far1 = this.farOn() && this.maskF, refl = !!(r.viewProjR && r.viewProj === r.viewProjR);
      if (far1 && !refl) this.far.draw(r, E, this.maskTexF, this.maskTex1);
      const list = this.drawList; if (!list.length) { this.stats.drawn = 0; return; }
      const gl = r.gl, p = (far1 && r.farProgram('lodFar')) || r.P.lod, cam = r.cam;
      gl.useProgram(p.p); r.common(p, E);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, r.viewProj);
      gl.uniform3f(p.u.u_camFrac, r.camFrac[0], r.camFrac[1], r.camFrac[2]);
      gl.uniform3i(p.u.u_camInt, r.camInt[0], r.camInt[1], r.camInt[2]);
      if (p.u.u_emissiveBoost) gl.uniform1f(p.u.u_emissiveBoost, E.emissiveBoost);
      // coarse cells stay out of the player's immediate surroundings — unless nothing real is there yet (a long jump,
      // a flight outrunning the loader): then the horizon fills the view right down to the ground
      const w = this.g.world, rd = (w && w.renderDist) || 8;
      const near = Math.max(24, Math.min(80, rd * 8)), R = Math.ceil(near / 16);
      // (F8) inside `near` blocks of the eye the far tiles give way to the chunks, so every column there must be drawn whole:
      // the mask says 255 only for a column whose sections are in the frame's list and fully faded in (a column still
      // waiting for its upload, dissolving in, or culled would leave a hole around the eye)
      const ccx = Math.floor(cam.x) >> 4, ccz = Math.floor(cam.z) >> 4;
      let under = !!w;
      if (far1 && p !== r.P.lod) {
        const N = VR.FarRing.MASK_N, H = N >> 1;
        for (let dz = -R; dz <= R && under; dz++) for (let dx = -R; dx <= R && under; dx++) if (this.maskF[(dz + H) * N + dx + H] !== 255) under = false;
        gl.uniform1f(p.u.u_lodNear, under ? near : 4);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.maskTexF); gl.uniform1i(p.u.u_mask, 0);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.maskTex1); gl.uniform1i(p.u.u_mask1, 2);
        gl.uniform1f(p.u.u_g1, refl ? 0 : 1);
      } else {
        for (let dz = -R; dz <= R && under; dz++) for (let dx = -R; dx <= R && under; dx++) if (this.mask[(dz + 32) * 64 + dx + 32] !== 255) under = false;
        gl.uniform1f(p.u.u_lodNear, under ? near : 4);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.maskTex); gl.uniform1i(p.u.u_mask, 0);
      }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, r.texNoise); gl.uniform1i(p.u.u_noise, 1);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE);
      let n = 0, tris = 0;
      // v0.55.68 · Ferne mit Tiefenvorlauf (Horizon.ZPRE): the far shader cuts with discard, which stops a GPU from testing
      // depth before it shades — every far pixel behind a nearer hill was shaded too. First the tiles' depth alone (a
      // shader that returns after the cuts, no colour), then the colour with depth EQUAL from a copy of the shader without
      // a discard: the early depth test works, each visible pixel is shaded once. Front to back for the first pass.
      const zpre = Horizon.ZPRE && p === r.P.lod && !(E.climb && E.climb.cut1 > 0) && !refl && !far1;
      if (zpre) {
        const defs = r.q.lite ? [] : ['SOFTFADE'];
        const inv = (vs) => vs.replace(/(void main\(\)\s*\{)/, 'invariant gl_Position;\n$1');
        if (!r.P.lodZ) r.P.lodZ = VR.GL.program(inv(VR.SHADERS.LOD_VS), VR.SHADERS.LOD_FS, 'lodZ', defs.concat(['DEPTHONLY']));
        if (!r.P.lodEq) r.P.lodEq = VR.GL.program(inv(VR.SHADERS.LOD_VS), Horizon.noDiscard(VR.SHADERS.LOD_FS), 'lodEq', defs);
        list.sort((a, b) => Math.hypot(a.x0 + 64 - cam.x, a.z0 + 64 - cam.z) - Math.hypot(b.x0 + 64 - cam.x, b.z0 + 64 - cam.z));
        const lodNear = under ? near : 4;
        const setup = (q) => {
          gl.useProgram(q.p); r.common(q, E);
          gl.uniformMatrix4fv(q.u.u_viewProj, false, r.viewProj);
          gl.uniform3f(q.u.u_camFrac, r.camFrac[0], r.camFrac[1], r.camFrac[2]);
          gl.uniform3i(q.u.u_camInt, r.camInt[0], r.camInt[1], r.camInt[2]);
          if (q.u.u_emissiveBoost) gl.uniform1f(q.u.u_emissiveBoost, E.emissiveBoost);
          gl.uniform1f(q.u.u_lodNear, lodNear);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.maskTex); gl.uniform1i(q.u.u_mask, 0);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, r.texNoise); gl.uniform1i(q.u.u_noise, 1);
        };
        const pass = (q) => { for (const t of list) { const ox = t.x0 - cam.x, oz = t.z0 - cam.z; const cv = r.uCurve ? r.uCurve * (Math.max((ox + t.bx0) ** 2, (ox + t.bx1) ** 2) + Math.max((oz + t.bz0) ** 2, (oz + t.bz1) ** 2)) : 0; if (!mat4.boxInFrustum(r.planes, ox + t.bx0, t.minY - cam.y - cv, oz + t.bz0, ox + t.bx1, t.maxY - cam.y, oz + t.bz1)) continue; gl.uniform3f(q.u.u_tileOrigin, ox, -cam.y, oz); gl.bindVertexArray(t.vao); gl.drawElements(gl.TRIANGLES, t.count, t.type, 0); if (q === r.P.lodEq) { n++; tris += t.count / 3; } } };
        setup(r.P.lodZ); gl.colorMask(false, false, false, false); pass(r.P.lodZ);
        gl.colorMask(true, true, true, true); setup(r.P.lodEq); gl.depthFunc(gl.EQUAL); gl.depthMask(false); pass(r.P.lodEq);
        gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.bindVertexArray(null);
        this.stats.drawn = n; this.stats.tris = tris; r.stats.draws += n * 2; r.stats.tris += tris * 2;
        return;
      }
      const soft = !!(E.climb && E.climb.cut1 > 0); if (soft) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }   // u-orbitlod: the climb's far edge blends softly into Herzwelt's impostor (LOD_FS climbA)
      for (const t of list) {
        const ox = t.x0 - cam.x, oz = t.z0 - cam.z;
        const cv = r.uCurve ? r.uCurve * (Math.max((ox + t.bx0) ** 2, (ox + t.bx1) ** 2) + Math.max((oz + t.bz0) ** 2, (oz + t.bz1) ** 2)) : 0;   // u-ascent: the bend lowers the far boxes
        if (!mat4.boxInFrustum(r.planes, ox + t.bx0, t.minY - cam.y - cv, oz + t.bz0, ox + t.bx1, t.maxY - cam.y, oz + t.bz1)) continue;
        gl.uniform3f(p.u.u_tileOrigin, ox, -cam.y, oz);
        gl.bindVertexArray(t.vao);
        gl.drawElements(gl.TRIANGLES, t.count, t.type, 0);
        n++; tris += t.count / 3;
      }
      gl.bindVertexArray(null);
      if (soft) { gl.disable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }   // u-orbitlod
      this.stats.drawn = n; this.stats.tris = tris;
      r.stats.draws += n; r.stats.tris += tris;
    }
    farPlane() { return this.enabled() ? this.radius + 400 : 0; }
    destroy() { this.reset(); }
  }
  // p-stream2 · the fine level: an L0 tile within FINE_D blocks of the camera splits into four 64-block tiles of 2-block
  // cells (0: off); shownUnder — are all 16 chunk columns under fine tile (a, b) shown? (then it is not needed)
  Horizon.FINE_D = 72;
  Horizon.SCREEN_MIN = 0.5;
  // pixels per radian of the reference picture: 1028 = a 1440-line picture at 70° keeps today's detail, 1080 lines 0.75.
  // Measured with /kosten on a Radeon APU: the far pass is bound by its triangles (a depth pre-pass made it 3.7 ms
  // slower; a coarser split ×0.75 2.4 ms faster) — small far triangles cost, the cells may be a few pixels wide
  Horizon.SCREEN_REF = 1028;
  Horizon.ZPRE = false;   // (v0.55.68: the far tiles' depth pass — measured on a Radeon APU: +3.7 ms, the far pass is triangle-bound; kept off)
  // the far shader without its cuts (the colour pass after the depth pass: depth EQUAL does the cutting)
  Horizon.noDiscard = (fs) => { const i = fs.indexOf('void main()'); return fs.slice(0, i) + fs.slice(i).replace(/\bdiscard;/g, ';'); };   // (v0.55.67: the far land at most twice as coarse by the screen — screenK)
  Horizon.shownUnder = function (w, a, b) {
    if (!w || !w.cols) return false;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const c = w.cols.get(VR.ckey(a * 4 + i, b * 4 + j)); if (!c || !(c.shownAt >= 0) || (w.fading && w.fading.has(c))) return false; }   // (fading in: the tile fills the dither's other half)
    return true;
  };
  // (an L0 tile splits only while a column inside it within FINE_D of the camera is not shown: standing in loaded land the
  // tiles are exactly the old ones)
  Horizon.loadingNear = function (w, tx, tz, cx, cz) {
    if (!w || !w.cols) return false;
    const D = Math.min(Horizon.FINE_D, (w.renderDist || 4) * 16 - 8), c0 = Math.max(tx * 8, Math.floor((cx - D) / 16)), c1 = Math.min(tx * 8 + 7, Math.floor((cx + D) / 16));
    const r0 = Math.max(tz * 8, Math.floor((cz - D) / 16)), r1 = Math.min(tz * 8 + 7, Math.floor((cz + D) / 16));
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) {
      const dx = i * 16 + 8 - cx, dz = j * 16 + 8 - cz; if (dx * dx + dz * dz > D * D) continue;
      const c = w.cols.get(VR.ckey(i, j)); if (!c || !(c.shownAt >= 0)) return true;
    }
    return false;
  };
  Horizon.FOCUS_K = 10; Horizon.FOCUS_MS = 300000;   // (f-first4: the landmark's tiles ahead of everything, for 5 minutes)
  Horizon.KEEP_FRAMES = 15; Horizon.KEEP_D = 1;   // (f-perf8: Very Low keeps a selection ≤ 15 frames while the camera stays within a block)
  VR.Horizon = Horizon;
})(VR);

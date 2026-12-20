// ============================================================================
// Client world: column storage, worker pool, generation & mesh scheduling,
// cross-column light propagation (increase + removal), block get/set API.
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, F = VR.F;
  const ckey = VR.ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
  const PAD = 2, PS = 16 + PAD * 2, PSS = PS * PS;   // the mesher's padded section (mesher.js MESH_PAD)
  // 📽 Zeitraffer: every building change passes one of two doors here — setBlock with SB_EDIT (the player's hand;
  // SB_GUEST: a friend's edit at the host) and bulkSet with a kind (tools, blueprints and plans, the Werkbank, undo).
  // Both hand (x, y, z, old, new) of each real change to world.zr (zeit_rec.js), which only the player's own worlds have.
  VR.SB_EDIT = 8; VR.SB_GUEST = 16;
  VR.EDIT = { HAND: 1, TOOL: 2, PLAN: 3, BENCH: 4, UNDO: 5, GUEST: 6 };

  // ----------------------------------------------------------------- worker pool
  // Two lanes share the workers: lane 0 is the terrain around the player (generate, light, mesh), lane 1 the far
  // horizon tiles. While both have work, the far lane gets a fixed share of the workers' time (so the horizon keeps
  // filling in during a flight instead of waiting behind every chunk); an idle lane hands its time to the other.
  // A queued job may carry msg.cancel(): if it says so when its turn comes, the job is dropped and its callback
  // hears {type:'cancelled'} — stale requests (the player flew on) never cost worker time.
  // A worker that throws (an uncaught error in a job) answers nothing for the jobs it held: their owners would wait
  // forever (a section never meshed, a column never loaded) and the slots would stay counted as busy. A worker that
  // died outright (out of memory, a crashed process) says nothing at all. So: an error frees the worker's slots and
  // answers its jobs with {type:'error'}; a job that has had no answer for stuckMs means a dead worker — it is
  // terminated and a fresh one takes its place, told the world again (the last init, custom, style, look and
  // lodinit broadcasts are kept for that).
  class WorkerPool {
    constructor(src, n) {
      this.workers = [];
      this.cb = new Map();
      this.nextId = 1;
      this.queue = [];        // lane 0
      this.queueFar = [];     // lane 1
      this.farShare = 0.3;    // fraction of worker time the far lane gets while lane 0 has work
      this.laneMs = [0, 0];   // recent worker time per lane (decayed)
      this.started = new Map();
      this.state = new Map(); // the broadcasts a new worker must hear, by type
      this.stuckMs = 45000;   // a job unanswered this long = a dead worker (a town column takes 2 s, the textures 3–8 s)
      this.replaced = 0;
      this.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      for (let i = 0; i < n; i++) this.workers.push(this.spawn(i));
    }
    spawn(i) {
      const w = new Worker(this.url);
      w.inflight = 0; w.idx = i;
      w.onmessage = (e) => this.onMsg(w, e.data);
      w.onerror = (e) => { console.error('Worker error', e && (e.message || e)); if (e && e.preventDefault) e.preventDefault(); this.failWorker(w, 'error'); };
      return w;
    }
    // every job this worker holds is answered with an error (its owner asks again) and its slots are free
    failWorker(w, why) {
      const ids = [];
      for (const [id, st] of this.started) if (st.w === w) ids.push(id);
      w.inflight = 0; w.parkedN = 0;
      for (const id of ids) {
        this.started.delete(id);
        const cb = this.cb.get(id);
        if (cb) { this.cb.delete(id); try { cb({ type: 'error', id, msg: 'worker ' + why }); } catch (err) { console.error(err); } }
      }
      this.pump();
    }
    // a worker that has answered nothing for stuckMs is dead: a fresh one takes its place
    replaceWorker(w) {
      const i = this.workers.indexOf(w); if (i < 0) return;
      try { w.terminate(); } catch (e) { /* already gone */ }
      const nw = this.spawn(w.idx);
      this.workers[i] = nw;
      this.replaced++;
      // a machine this slow (a weak PC, a crowded test box) is not a dead worker: each replacement doubles the patience,
      // up to five minutes, so the same long job is not killed again and again in a loop
      this.stuckMs = Math.min(300000, this.stuckMs * 2);
      for (const t of ['init', 'custom', 'looks', 'style', 'look', 'lodinit', 'clockcol']) { const m = this.state.get(t); if (m) nw.postMessage(m); }
      console.warn('Worker', w.idx, 'did not answer for', (this.stuckMs / 1000) | 0, 's — replaced');
      this.failWorker(w, 'replaced');
    }
    onMsg(w, m) {
      if (m.type === 'log') { console.log('[worker]', m.msg); return; }
      if (!this.workers.includes(w)) return;   // a late word from a worker already replaced
      // a job waits for a town plan the worker is building a slice at a time (worker_main.js): it keeps its slot, and
      // its time out restarts (the plan is progressing, the worker is not stuck)
      // (p-stream2: the first such job on a worker — and a second — gives its slot back while it waits: a town's plan built in
      // 20 ms slices held both slots for seconds in fast flight, nothing else ran — test/stream_real.js; the slices go on
      // between the other jobs. Its answer then frees nothing)
      if (m.type === 'waiting') { const st = this.started.get(m.id); if (st) { st.t0 = performance.now(); if (!st.parked && (w.parkedN | 0) < 2) { st.parked = true; w.parkedN = (w.parkedN | 0) + 1; w.inflight = Math.max(0, w.inflight - 1); this.pump(); } } return; }
      const st = this.started.get(m.id);
      if (st && st.parked) w.parkedN = Math.max(0, (w.parkedN | 0) - 1); else w.inflight = Math.max(0, w.inflight - 1);
      if (st) { this.started.delete(m.id); if (!st.direct) { const ms = m.ms !== undefined ? m.ms : Math.min(400, (performance.now() - st.t0) / Math.max(1, st.q)); this.laneMs[st.lane] += ms; } }
      const cb = this.cb.get(m.id);
      if (cb) { this.cb.delete(m.id); try { cb(m); } catch (err) { console.error(err); } }
      if (m.type === 'error') console.error('Worker job failed:', m.msg);
      this.pump();
      if (this.onAnswer) this.onAnswer(m);   // (e-engine: game.loadPump)
    }
    // job: {msg, transfer, cb, prio}; msg.lane = 1 puts it on the far lane
    submit(msg, transfer, cb, prio) { (msg.lane === 1 ? this.queueFar : this.queue).push({ msg, transfer, cb, prio: prio || 0 }); this.queueDirty = true; }
    broadcast(msg) { if (msg && msg.type && msg.type !== 'textures') this.state.set(msg.type, msg); for (const w of this.workers) w.postMessage(msg); }
    direct(wi, msg, transfer, cb) {
      const id = this.nextId++; msg.id = id; if (cb) this.cb.set(id, cb);
      const w = this.workers[wi]; w.inflight++; this.started.set(id, { lane: 0, t0: performance.now(), q: 1, w, direct: true }); w.postMessage(msg, transfer || []);
    }
    // jobs unanswered for too long: their workers are dead — replaced (checked from pump, i.e. every frame)
    watchdog() {
      if (!this.started.size) return;
      const now = performance.now();
      let dead = null;
      for (const st of this.started.values()) if (now - st.t0 > this.stuckMs) { (dead || (dead = new Set())).add(st.w); }
      if (dead) for (const w of dead) this.replaceWorker(w);
    }
    // the next job to run: the far lane when it is owed time (or lane 0 is empty), lane 0 otherwise; cancelled jobs are skipped
    _next() {
      for (;;) {
        const q0 = this.queue, q1 = this.queueFar;
        if (!q0.length && !q1.length) return null;
        let lane = 0;
        if (q1.length) {
          if (!q0.length) lane = 1;
          else { const tot = this.laneMs[0] + this.laneMs[1]; if (tot < 1 || this.laneMs[1] < tot * this.farShare) lane = 1; }
        }
        const job = (lane ? q1 : q0).shift();
        if (job.msg.cancel && job.msg.cancel()) { delete job.msg.cancel; if (job.cb) { try { job.cb({ type: 'cancelled' }); } catch (err) { console.error(err); } } continue; }
        job.lane = lane;
        return job;
      }
    }
    pump(maxInflight) {
      const lim = maxInflight || this.maxInflight || 2;
      this.watchdog();
      if (!this.queue.length && !this.queueFar.length) return;
      if (this.queueDirty) { this.queue.sort((a, b) => a.prio - b.prio); this.queueFar.sort((a, b) => a.prio - b.prio); this.queueDirty = false; }
      // the lane clock forgets: recent seconds count, not the whole session
      const tot = this.laneMs[0] + this.laneMs[1];
      if (tot > 3000) { this.laneMs[0] *= 0.5; this.laneMs[1] *= 0.5; }
      for (;;) {
        let best = null;
        for (const w of this.workers) if (w.inflight < lim && (!best || w.inflight < best.inflight)) best = w;
        if (!best) return;
        const job = this._next();
        if (!job) return;
        const id = this.nextId++; job.msg.id = id;
        delete job.msg.cancel;
        if (job.cb) this.cb.set(id, job.cb);
        this.started.set(id, { lane: job.lane, t0: performance.now(), q: best.inflight + 1, w: best });
        best.inflight++;
        best.postMessage(job.msg, job.transfer || []);
      }
    }
    get busy() { let n = this.queue.length + this.queueFar.length; for (const w of this.workers) n += w.inflight; return n; }
    get queued() { return this.queue.length + this.queueFar.length; }
    // drop every queued job (a world is torn down); running jobs finish and are ignored by their owners
    clear() { for (const q of [this.queue, this.queueFar]) { for (const job of q) { delete job.msg.cancel; } q.length = 0; } }
    terminate() { for (const w of this.workers) w.terminate(); this.workers = []; this.started.clear(); this.cb.clear(); }
  }
  VR.WorkerPool = WorkerPool;
  // The number of workers: one generation/mesh worker on a 2-core machine (the main thread needs the other core), two
  // on 3–4 cores, cores − 2 above that (at most 6). The quality preset caps it: potato 2, low 3 (less terrain to make
  // at those render distances, and every worker keeps caches of its own — up to ~120 MB of pieces each).
  VR.poolSize = function (cores, preset) {
    const c = cores >= 1 ? Math.floor(cores) : 4;
    const base = c <= 2 ? 1 : c <= 4 ? 2 : Math.min(c - 2, 6);
    const cap = preset === 'potato' ? 2 : preset === 'low' ? 3 : 6;
    return Math.max(1, Math.min(base, cap));
  };

  // ----------------------------------------------------------------- column / section
  class Section {
    constructor() { this.count = 0; this.dirty = true; this.ver = 1; this.meshVer = 0; this.pending = false; this.vis = 0x7fff; this.mesh = [null, null, null, null, null]; this.hasMesh = false; this.meshed = false; }
  }
  class Column {
    constructor(cx, cz) {
      this.cx = cx; this.cz = cz; this.key = ckey(cx, cz);
      this.blocks = null; this.light = null; this.biome = null; this.caveBiome = null;
      this.grass = null; this.foliage = null; this.water = null; this.height = new Uint16Array(256);
      this.H = 256;                   // storage height (blocks/light hold H × 256 cells; grows where the player builds higher)
      this.sh = new Uint8Array(512);  // per column: top of the sun-blocking layer, bottom of it (heightmap shadows)
      this.sec = []; for (let i = 0; i < 16; i++) this.sec.push(new Section());
      this.shownAt = -1; this.fade = 0;   // F8: when the column was shown (all sections meshed) and its fade-in (0..1)
      this.ready = false; this.modified = false; this.lastSeen = 0; this.blockEntities = new Map();
      this.seamed = 0; // bitmask of neighbor seams done (1 N,2 E,4 S,8 W)
    }
  }
  VR.Column = Column;

  // ----------------------------------------------------------------- world
  class World {
    constructor(game, o) {
      this.game = game;
      // e-perf2: in play a column's seam light spreads within this many ms a frame (seamStep; 0: at once, as before) —
      // a seam was a 10–35 ms answer handler (the engine bench's flights); the takt (Ultra · Leicht) keeps its own budget
      this.seamMs = 2;
      if (game.vents) game.vents.reset();   // a new world brings its own vents (vents.js)
      this.dim = o.dim || 'overworld';
      this.seed = o.seed >>> 0;
      this.genOpts = o.genOpts || {};
      this.hasSky = VR.DimReg.sky(this.dim);   // u-dims: the dim registry's sky (src/shared/dimreg.js — overworld, drift, flat as before)
      this.cols = new Map();
      this.pending = new Map();       // key → true (gen requested)
      this.pool = o.pool;
      this.renderer = o.renderer;
      this.store = o.store;           // persistence (may be null)
      this.savedKeys = o.savedKeys || new Set();
      this.renderDist = o.renderDist || 8;
      // F8 · Sichtweite: finished meshes wait in a queue and go up a few milliseconds a frame (uploadBudget), columns in
      // their 300 ms fade-in are listed in `fading`, and the streaming rung is set by the governor (game.js)
      this.uploadQ = new VR.Stream.UploadScheduler({ msPerByte: 2e-6 });
      // F10: what an upload costs on this machine — measured once as the world starts (1 MB, gl.finish before and after;
      // renderer.calibrateUploads), then followed through the frames' fences (renderer.upGauge)
      if (this.renderer && this.renderer.calibrateUploads) { const cal = this.renderer.calibrateUploads(); if (cal) this.uploadQ.calibrate(cal.ms, cal.bytes); }
      this.fading = new Set(); this.streamRung = 0; this.viewDir = null; this.viewCos = 0.6;   // (viewCos: the cosine of the horizontal half field of view, game.js)
      this.listeners = [];
      this.frame = 0;
      this.stats = { gen: 0, mesh: 0, genMs: 0, meshMs: 0 };
      // light BFS queues
      this.qA = new Int32Array(1 << 16); this.qB = new Int32Array(1 << 16);
      this.changed = new Set();
      this.fancyLeaves = true; this.smooth = true;
      this.farMesh = true;   // Ferne schlicht (game.js: settings.farPlain)
      this.lightGreedy = true;   // v0.56.1 · Licht-Toleranz-Greedy (game.js: settings.lightGreedy)
      this.smoothProps = 0;   // t-smooth: the prop groups drawn smooth (1 palms, 2 furniture; game.js propMask)
      this.motion = 0;        // t-motion: the mesher writes the hung pieces' sway levels (game.js: the 'motion' setting)
      this.meshBudget = 6;
      this.streamPlan = !!VR.StreamPlan;   // p-stream (stream.js VR.StreamPlan; game.js follows the 'streamPlan' setting)
      this.colCacheN = 32 + 8 * this.renderDist;   // p-stream: untouched columns kept after unloading (~130 KB each: 9 MB at render distance 5)
      this.lastCol = null;
      this.shDirty = new Set(); this.shGone = new Set(); // columns whose shadow heights must reach the GPU
    }
    // the sun-blocking layer at the top of a column: [top, bottom] of the highest run of solid blocks or
    // leaves (water and air let light through) — the renderer marches sun rays through these
    shadowCol(c, col) {
      const B = c.blocks, T = R.T, M = F.SOLID | F.LEAVES;
      const occ = (s) => s && (T.flags[s] & M) && !(T.flags[s] & F.FLUID);
      let y = c.height[col];
      while (y > 0 && !occ(B[(y << 8) | col])) y--;
      let b = y;
      while (b > 0 && occ(B[((b - 1) << 8) | col])) b--;
      c.sh[col * 2] = Math.min(255, y); c.sh[col * 2 + 1] = Math.min(255, b);
    }
    // ---------- access ----------
    col(cx, cz) {
      const lc = this.lastCol;
      if (lc && lc.cx === cx && lc.cz === cz) return lc;
      const c = this.cols.get(ckey(cx, cz));
      if (c && c.ready) { this.lastCol = c; return c; }
      return null;
    }
    getBlock(x, y, z) {
      if (y < 0) return 0;
      const c = this.col(x >> 4, z >> 4);
      if (!c || y >= c.H) return 0;
      return c.blocks[(y << 8) | ((z & 15) << 4) | (x & 15)];
    }
    getLight(x, y, z) {
      if (y < 0) return 0;
      const c = this.col(x >> 4, z >> 4);
      if (!c) return this.hasSky ? 0xf000 : 0;
      if (y >= c.H) return 0xf000;
      return c.light[(y << 8) | ((z & 15) << 4) | (x & 15)];
    }
    // make room above a column's storage (the player builds higher than anything there): air in daylight, empty
    // sections; 32 blocks of headroom so a tower does not reallocate on every block
    growColumn(c, y) {
      if (y < c.H || y >= VR.MAXY) return y < c.H;
      const H = Math.min(VR.MAXY, Math.ceil((y + 33) / 16) * 16);
      const nb = new Uint16Array(H << 8), nl = new Uint16Array(H << 8);
      nb.set(c.blocks); nl.set(c.light);
      if (this.hasSky) nl.fill(0xf000, c.H << 8);
      c.blocks = nb; c.light = nl;
      for (let sy = c.H >> 4; sy < H >> 4; sy++) { const s = new Section(); s.dirty = false; s.meshed = true; c.sec.push(s); }
      c.H = H;
      if ((H >> 4) > (this.maxSec || 16)) this.maxSec = H >> 4;
      this.visDirty = true;
      return true;
    }
    isLoaded(x, z) { return !!this.col(x >> 4, z >> 4); }
    // how much terrain shades a point from the sun (0 = full sun, 1 = shade): the same heightmap ray
    // march the shaders do, for characters and props that are drawn as one piece
    sunShade(x, y, z, L) {
      if (!this.hasSky || L[1] < 0.02) return 0;
      const hs = Math.hypot(L[0], L[2]);
      let dt = Math.max(0.3, Math.min(1, 1 / Math.max(hs, 1e-3), 0.75 / L[1])), t = dt * 0.5, res = 1;
      const yTop = (this.shTop || 255) + 1;
      for (let i = 0; i < 48; i++) {
        const qx = x + L[0] * t, qy = y + L[1] * t, qz = z + L[2] * t;
        if (qy > yTop || t > 80) break;
        const fx = Math.floor(qx), fz = Math.floor(qz);
        const c = this.col(fx >> 4, fz >> 4);
        if (c) {
          const k = (((fz & 15) << 4) | (fx & 15)) * 2, h = c.sh[k];
          if (h > 0) {
            const top = h + 1, bot = c.sh[k + 1], hw = L[1] * dt * 0.5;
            if (qy - hw < top && qy + hw > bot) return 1;
            res = Math.min(res, (qy >= top ? qy - top : bot - qy) * 7 / t);
          }
        }
        t += dt; dt = Math.min(dt * 1.07, 4);
      }
      return 1 - Math.max(0, Math.min(1, res));
    }
    biomeAt(x, z) { const c = this.col(x >> 4, z >> 4); return c ? c.biome[((z & 15) << 4) | (x & 15)] : 0; }
    topAt(x, z) { const c = this.col(x >> 4, z >> 4); return c ? c.height[((z & 15) << 4) | (x & 15)] : 0; }
    sectionAt(cx, sy, cz) { const c = this.col(cx, cz); return c && sy >= 0 && sy < c.sec.length ? c.sec[sy] : null; }
    nbFn() { return this._nb || (this._nb = (x, y, z, d) => this.getBlock(x + VR.HF_DX[d], y, z + VR.HF_DZ[d])); }

    // ---------- streaming ----------
    // The loading centre runs ahead of a moving player (up to half the radius, in the direction of travel), so a
    // flight finds its terrain ready in front and lets go of it behind; the priority of a request is its distance,
    // discounted for columns ahead. Requests that drift out of range are cancelled before a worker touches them.
    // e-engine · off: a call between the frames (game.loadPump: the loading screen's streaming fed as the workers answer,
    // not only once a frame) — the arrivals, the requests and the mesh jobs; the uploads, the fades and the frame clock
    // stay with the frames
    update(px, py, pz, now, off) {
      this.frame++;
      this.now = now; this.cacheHits = 0;
      if (!off) {
      // F10: the interval since the last update is the frame the last uploads shared: the scheduler's frame factor, its
      // adaptive scale and the hitch meter learn from it
      if (this.lastUpd !== undefined && now > this.lastUpd) this.uploadQ.frame(now - this.lastUpd, now);
      this.lastUpd = now;
      this.stepFades(now);
      this.drainUploads(px, pz, now);
      }
      const pcx = Math.floor(px) >> 4, pcz = Math.floor(pz) >> 4;
      this.center = [pcx, pcz];
      this.farCheck();
      const rd = this.renderDist, loadR = rd + 1;
      // smoothed movement (blocks per second) → look-ahead
      const lp = this.lastPos;
      if (lp && now > lp[3]) {
        const dt = Math.min(0.25, (now - lp[3]) / 1000);
        if (dt > 0) { const vx = (px - lp[0]) / dt, vz = (pz - lp[2]) / dt; const sp = Math.hypot(vx, vz); const k = Math.hypot(px - lp[0], pz - lp[2]) > 64 ? 1 : 0.15; this.mvx = (this.mvx || 0) + ((sp < 200 ? vx : 0) - (this.mvx || 0)) * k; this.mvz = (this.mvz || 0) + ((sp < 200 ? vz : 0) - (this.mvz || 0)) * k; }
      }
      this.lastPos = [px, py, pz, now];
      const speed = Math.hypot(this.mvx || 0, this.mvz || 0);
      const ahead = speed > 2 ? Math.max(this.streamPlan ? 1 : 0, Math.min(rd * 0.5 + (this.streamPlan && VR.StreamPlan ? VR.StreamPlan.reach(speed) : 0), speed * 1.6 / 16)) : 0;   // chunks of look-ahead (1.6 s of travel; p-stream2: at least one chunk with the plan — at a walk the rim ahead is meshed before it comes into view)
      const ux = ahead ? (this.mvx / speed) : 0, uz = ahead ? (this.mvz / speed) : 0;
      const lcx = Math.round(pcx + ux * ahead), lcz = Math.round(pcz + uz * ahead);
      this.loadCenter = [lcx, lcz];
      // p-stream · the streaming plan (stream.js VR.StreamPlan): while moving fast only the columns still in view when they are ready
      // are asked for, in view order; the far tiles get more of the workers the more the chunks lag behind
      const SP = this.streamPlan && VR.StreamPlan, pfast = SP ? this.planStep(speed, ux, uz, now) : false;
      // F9 · Weltgenerierung im Takt: the columns that arrived are integrated within half the frame's streaming budget
      // (at least one a frame); the queued jobs follow the player
      if (this.arrivals && this.arrivals.length) this.integrate(pcx, pcz, lcx, lcz, this.streamTakt && this.streamMs !== undefined ? this.streamMs * 0.5 : undefined);
      if (this.streamTakt && VR.UL && this.frame % 15 === 0) this.reprio(pcx, Math.floor(py) >> 4, pcz, lcx, lcz, ux, uz, ahead);
      if (this.seamPending()) this.seamStep(this.streamTakt && this.streamMs !== undefined ? this.streamMs * 0.5 : this.seamBudget());
      // request missing columns (nearest first, bounded) — the scan runs every other frame
      const want = [];
      // (p-stream: with the plan the disk reaches rd + 0.5 + √2 — every column a mesh is wanted for, out to rd + 0.5, has its 8
      // neighbours inside it; before, the rim's off-axis columns waited for neighbours outside the disk until the player
      // came a chunk closer: 1–4 s late at a walk)
      // (in fast flight the worth rule's margin asks for the neighbours of what it wants shown; the rim would only add columns
      // beside the flight that are never shown)
      const reqR = SP && !pfast ? rd + SP.RIM : loadR + 0.5, LR = Math.ceil(reqR - 0.5);
      if (off || (this.frame & 1)) for (let dz = -LR; dz <= LR; dz++) for (let dx = -LR; dx <= LR; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > reqR * reqR) continue;
        const cx = lcx + dx, cz = lcz + dz, k = ckey(cx, cz);
        const c = this.cols.get(k);
        if (c) { c.lastSeen = now; continue; }
        if (this.pending.has(k)) continue;
        if (this.failed && this.retryAfter(k, now) > now) continue;
        // columns ahead of the flight come first: their distance is measured from a point further ahead
        const ex = cx - pcx, ez = cz - pcz;
        if (pfast && (this.planRest || !SP.worth(ex, ez, ux, uz, speed, this.lat || SP.LAT0, this.planCot))) continue;   // (p-stream: gone by when ready)
        const along = ahead ? Math.max(0, ex * ux + ez * uz) : 0;
        let pr = pfast ? SP.prio(ex, ez, ux, uz, ahead, this.viewCos || 0.6) : ex * ex + ez * ez - along * along * 0.5;
        // p-stream3 · walking: a column the look-ahead asks for beyond the rim (no column in view needs it as a neighbour yet)
        // waits behind the rim's meshes — its discount ahead put it first, and the rim coming into view waited (WALK_LATE)
        if (SP && !pfast && ahead && SP.WALK_LATE && ex * ex + ez * ez > (rd + SP.RIM) * (rd + SP.RIM)) pr += SP.WALK_LATE * rd * rd;
        want.push([pr, cx, cz, k]);
      }
      if (want.length > 1) want.sort((a, b) => a[0] - b[0]);
      if (off || (this.frame & 1)) this.lastWant = want.length;
      // p-stream3 · the idle ring: with nothing else to do (no column wanted, none pending) and not flying fast, the columns
      // one ring beyond the request disk on the side the player looks at are generated ahead of time (no mesh, never drawn:
      // the renderer stops at rd + 0.5) — a walk that starts finds the neighbours of the rim it walks into already made (the
      // late columns of a walk were all in its first second: stream_low.mjs traced 5–7 of 8 neighbours missing)
      if (SP && !pfast && !want.length && !this.pending.size && (off || (this.frame & 1)) && SP.IDLE_RING > 0) this.idleRing(pcx, pcz, rd + SP.RIM, now);
      const maxReq = Math.max(6, this.pool.workers.length * 4);
      let inflight = this.pending.size;
      for (const [d2, cx, cz, k] of want) {
        if (inflight >= maxReq) break;
        this.requestColumn(cx, cz, k, d2);
        inflight++;
      }
      // unload far columns (measured from the player and from the loading centre, so look-ahead never thrashes)
      if (this.frame % 30 === 0) {
        const ur = rd + 3, ur2 = ur * ur, ul2 = (loadR + 2) * (loadR + 2);
        for (const [k, c] of this.cols) {
          const dx = c.cx - pcx, dz = c.cz - pcz, ex = c.cx - lcx, ez = c.cz - lcz;
          if (dx * dx + dz * dz > ur2 && ex * ex + ez * ez > ul2) this.unloadColumn(c);
        }
      }
      // sections meshed without their mini-voxel detail get it back once the player is close (nearest first)
      if (this.frame % 8 === 0) this.detailReturn(px, py, pz);
      // schedule meshing (block edits mark sections dirty and ask for an urgent mesh themselves)
      this.scheduleMeshes(pcx, Math.floor(py) >> 4, pcz, lcx, lcz, [px, py, pz]);
      this.pool.pump();
    }
    // p-stream3 · the idle ring (see update): at most two columns asked for at a time, nearest the view line first
    idleRing(pcx, pcz, r0, now) {
      if (this.pool.queue && this.pool.queue.length) return;   // (the workers' near lane has work: not now)
      const vd = this.viewDir, r1 = r0 + VR.StreamPlan.IDLE_RING, L = Math.ceil(r1);
      let best = null, bp = Infinity, n = 0;
      for (let dz = -L; dz <= L; dz++) for (let dx = -L; dx <= L; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 <= r0 * r0 || d2 > r1 * r1) continue;
        const d = Math.sqrt(d2), c = vd ? (dx * vd[0] + dz * vd[1]) / d : 1;
        if (c < 0) continue;
        const k = ckey(pcx + dx, pcz + dz);
        if (this.cols.has(k)) { const col = this.cols.get(k); col.lastSeen = now; continue; }
        if (this.pending.has(k) || (this.failed && this.retryAfter(k, now) > now)) continue;
        const p = d2 * (2 - c);
        if (p < bp) { bp = p; best = [pcx + dx, pcz + dz, k]; }
        n++;
      }
      if (best) this.requestColumn(best[0], best[1], best[2], 1e4 + bp);
      return n;
    }
    // p-stream · one frame of the streaming plan: fast (and looking roughly the way of travel: a look aside keeps the old
    // order), the view cone, the far lane's share, every 15 frames the queued generations re-ordered from here
    planStep(speed, ux, uz, now) {
      const SP = VR.StreamPlan, cosH = this.viewCos || 0.6;
      this.planCot = cosH / Math.sqrt(Math.max(1e-6, 1 - cosH * cosH));
      let fast = SP.moving(speed);
      const vd = this.viewDir;
      if (fast && vd && (vd[0] * ux + vd[1] * uz) < 0.7) fast = false;
      this.planFast = fast; this.planSpeed = speed; this.planRest = fast && SP.rest(speed, this.lat || SP.LAT0, this.renderDist);
      if (fast) this.lat = SP.ease(this.lat || SP.LAT0);   // (p-stream2: always easing in fast flight — the samples pull it up; a stretch with none never leaves it stuck)
      const U = this.planU || (this.planU = [0, 0]); U[0] = ux; U[1] = uz;
      const pool = this.pool;
      if (pool && pool.farShare !== undefined) pool.farShare = SP.share(speed, this.lat || SP.LAT0, this.renderDist);
      if (fast && !this.streamTakt && pool && pool.queue && this.frame % 15 === 0 && this.center) {
        const pc = this.center, ahead = 1;
        for (const j of pool.queue) { const m = j.msg; if (m && (m.type === 'gen' || m.type === 'relight') && m.cx !== undefined) j.prio = SP.prio(m.cx - pc[0], m.cz - pc[1], ux, uz, ahead, cosH); }
        pool.queueDirty = true;
      }
      void now;
      return fast;
    }
    // when a column whose generation failed may be asked for again (5 s after the failure; a failed worker is
    // replaced meanwhile, a bug in one column costs a job every few seconds instead of every frame)
    retryAfter(k, now) { const t = this.failed && this.failed.get(k); if (t === undefined) return now; if (now - t > 5000) { this.failed.delete(k); return now; } return t + 5000; }
    requestColumn(cx, cz, k, prio) {
      this.pending.set(k, true);
      // p-stream · the column memory: a column unloaded a moment ago (untouched) comes back without the worker — its blocks
      // kept, its own light computed again (the same as a fresh generation: computeColumnLight), at most 2 a frame
      const hit = this.colCache && this.colCache.get(k);
      if (hit && (this.cacheHits | 0) < 2 && !this.savedKeys.has(k)) {
        this.colCache.delete(k); this.cacheHits = (this.cacheHits | 0) + 1;
        const m = { type: 'gen', cx, cz, blocks: hit.blocks, light: VR.computeColumnLight(hit.blocks, this.hasSky), biome: hit.biome, caveBiome: hit.caveBiome, grass: hit.grass, foliage: hit.foliage, water: hit.water, spawns: hit.spawns, be: hit.be, sv: hit.sv, cached: true };
        if (this.streamTakt) { (this.arrivals || (this.arrivals = [])).push({ k, m, epoch: this.styleEpoch || 0 }); return; }
        this.pending.delete(k); this.onColumn(m); return;
      }
      if (this.streamPlan && this.planFast) (this.reqAt || (this.reqAt = new Map())).set(k, this.now);   // p-stream: the latency in fast flight (checkShown)
      const epoch = this.styleEpoch || 0;
      const onGen = (m) => {
        // F9 · Weltgenerierung im Takt: the column waits for the frame (integrate); its request stays pending until then
        if (m.type === 'gen' && this.streamTakt && !this.dead) { (this.arrivals || (this.arrivals = [])).push({ k, m, epoch }); return; }
        this.pending.delete(k);
        if (m.type === 'cancelled' && this.reqAt) this.reqAt.delete(k);
        if (m.type === 'error') { (this.failed || (this.failed = new Map())).set(k, performance.now()); return; }   // asked again after a pause
        if (m.type !== 'gen') return;
        if (!this.pending && !this.cols) return;
        if (this.dead) return;
        if (epoch !== (this.styleEpoch || 0)) return;   // made under the old style: asked for again by the streaming
        this.onColumn(m);
      };
      // a request the player has flown away from is dropped when its turn comes
      const cancel = () => {
        if (this.dead) return true; const lc = this.loadCenter || this.center; if (!lc) return false;
        if (this.planFast && VR.StreamPlan && this.center && (this.planRest || !VR.StreamPlan.worth(cx - this.center[0], cz - this.center[1], this.planU[0], this.planU[1], this.planSpeed, this.lat || 1, this.planCot))) return true;   // p-stream: left behind
        if (this.streamTakt && VR.UL) { const pc = this.center || lc, sp = Math.hypot(this.mvx || 0, this.mvz || 0), mv = sp > 2; return VR.UL.Stream.away(cx - lc[0], cz - lc[1], cx - pc[0], cz - pc[1], this.renderDist, mv ? this.mvx / sp : 0, mv ? this.mvz / sp : 0, mv); }   // F9: left behind
        const dx = cx - lc[0], dz = cz - lc[1], r = this.renderDist + 3; return dx * dx + dz * dz > r * r;
      };
      if (this.savedKeys.has(k) && this.store) {
        this.store.loadColumn(this.dim, cx, cz).then((blocks) => {
          if (this.dead) return;
          if (!blocks) { this.pool.submit({ type: 'gen', dim: this.dim, cx, cz, cancel }, null, onGen, prio); return; }
          const be = blocks.blockEntities, sv = blocks.sv || 0;
          this.pool.submit({ type: 'relight', dim: this.dim, cx, cz, blocks, sv, cancel }, [blocks.buffer], (m) => { if (m.type === 'gen') { m.saved = true; m.be = be; } onGen(m); }, prio);
        }).catch(() => { this.pool.submit({ type: 'gen', dim: this.dim, cx, cz, cancel }, null, onGen, prio); });
      } else {
        this.pool.submit({ type: 'gen', dim: this.dim, cx, cz, cancel }, null, onGen, prio);
      }
    }
    onColumn(m) {
      const k = ckey(m.cx, m.cz);
      if (this.cols.has(k)) return;
      const c = new Column(m.cx, m.cz);
      c.blocks = m.blocks; c.light = m.light; c.biome = m.biome; c.caveBiome = m.caveBiome;
      c.H = m.blocks.length >> 8;
      for (let sy = 16; sy < c.H >> 4; sy++) c.sec.push(new Section());
      if ((c.H >> 4) > (this.maxSec || 16)) this.maxSec = c.H >> 4;
      c.grass = m.grass; c.foliage = m.foliage; c.water = m.water; c.flow = m.flow || null;   // (flow: the rivers' current, gen_rivers.js RV.flow)
      c.modified = !!m.saved; c.saved = !!m.saved;
      c.sv = m.sv || 0;
      c.lastSeen = performance.now();
      // section counts + heightmap
      const B = c.blocks, T = R.T;
      for (let sy = 0; sy < c.sec.length; sy++) {
        let n = 0; const o = sy << 12;
        for (let i = 0; i < 4096; i++) if (B[o + i]) n++;
        c.sec[sy].count = n;
      }
      for (let col = 0; col < 256; col++) {
        let y = c.H - 1;
        while (y > 0) { const s = B[(y << 8) | col]; if (s && (T.flags[s] & (F.SOLID | F.FLUID | F.LEAVES))) break; y--; }
        c.height[col] = y;
      }
      for (let col = 0; col < 256; col++) this.shadowCol(c, col);
      this.shDirty.add(c.key); this.shGone.delete(c.key);
      c.ready = true;
      this.checkShown(c, performance.now());   // a column with nothing to mesh is shown at once
      c.spawns = m.spawns && m.spawns.length ? m.spawns : null;
      if (c.spawns && this.game.vents) this.game.vents.absorb(c.spawns);   // the lava vents of the canyon (vents.js)
      this.cols.set(k, c);
      this.lastCol = null;
      if (m.be) for (const [k2, v] of m.be) c.blockEntities.set(k2, v);
      if (m.chests && m.chests.length) for (const ch of m.chests) c.blockEntities.set(((ch[1] << 8) | ((ch[2] & 15) << 4) | (ch[0] & 15)), { type: 'chest', loot: ch[3] || 'dungeon', items: null });
      // seam light with ready neighbors (F9 · in the takt: the seeds now, the spreading a little a frame — seamStep)
      if (this.streamTakt || this.seamBudget() !== undefined) this.seamQueue(c);
      else { this.seamLight(c); this.flushChanged(); }
      for (const s of c.sec) { s.dirty = true; s.ver++; }
      // neighbor border sections need remesh
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const n = this.col(c.cx + dx, c.cz + dz);
        if (n) for (const s of n.sec) { s.dirty = true; s.ver++; }
      }
      for (const l of this.listeners) if (l.onColumnLoaded) l.onColumnLoaded(c);
    }
    unloadColumn(c) {
      // (a construction site in it is finished first — baustelle.js: the save holds the whole building)
      for (const l of this.listeners) if (l.onColumnUnloading) l.onColumnUnloading(c);
      // a saved column comes back from the save when the player returns (it was regenerated before: edits vanished)
      // (a 📽 replay copy — c.zr — is never saved)
      if (c.modified && this.store && !c.zr) { this.store.saveColumn(this.dim, c); this.savedKeys.add(c.key); }
      for (const s of c.sec) if (s.hasMesh) this.renderer.freeSection(s);
      if (!c.modified && !c.zr && c.blocks && c.biome && this.colCacheN > 0) {   // p-stream: kept for a turn back (requestColumn)
        const C = this.colCache || (this.colCache = new Map());
        C.delete(c.key);
        C.set(c.key, { blocks: c.blocks, biome: c.biome, caveBiome: c.caveBiome, grass: c.grass, foliage: c.foliage, water: c.water, spawns: c.spawns, be: c.blockEntities.size ? [...c.blockEntities] : null, sv: c.sv || 0 });
        while (C.size > this.colCacheN) C.delete(C.keys().next().value);
      }
      this.cols.delete(c.key); this.fading.delete(c);
      if (this.reqAt) { const t = this.reqAt.get(c.key); if (t !== undefined) { this.reqAt.delete(c.key); } }   // (p-stream)
      this.lastCol = null;
      this.shDirty.delete(c.key); this.shGone.add(c.key);
      for (const l of this.listeners) if (l.onColumnUnloaded) l.onColumnUnloaded(c);
    }
    // the world's style changed (v0.34): every loaded column is brought up to the new rules in place — the worker
    // compares it with what the generator makes and changes only what the player left alone — then lit and meshed
    // again; columns still on their way are asked for again
    restyle() {
      this.styleEpoch = (this.styleEpoch || 0) + 1;
      const epoch = this.styleEpoch;
      if (this.colCache) this.colCache.clear();   // (p-stream: made under the old style)
      for (const k of [...this.pending.keys()]) this.pending.delete(k);
      const p = this.center || [0, 0];
      const cols = [...this.cols.values()].sort((a, b) => ((a.cx - p[0]) ** 2 + (a.cz - p[1]) ** 2) - ((b.cx - p[0]) ** 2 + (b.cz - p[1]) ** 2));
      cols.forEach((c, i) => {
        const blocks = c.blocks.slice();
        this.pool.submit({ type: 'relight', dim: this.dim, cx: c.cx, cz: c.cz, blocks, sv: c.sv || 0 }, [blocks.buffer], (m) => {
          if (m.type !== 'gen' || this.dead || epoch !== this.styleEpoch || this.cols.get(c.key) !== c) return;
          c.blocks = m.blocks; c.light = m.light; c.water = m.water; c.grass = m.grass; c.foliage = m.foliage; c.flow = m.flow || null;
          if (m.restyled) c.modified = true;
          c.sv = m.sv || 0;
          const B = c.blocks, T = R.T;
          for (let sy = 0; sy < c.sec.length; sy++) { let n = 0; const o = sy << 12; for (let j = 0; j < 4096; j++) if (B[o + j]) n++; c.sec[sy].count = n; }
          for (let col = 0; col < 256; col++) { let y = c.H - 1; while (y > 0) { const s = B[(y << 8) | col]; if (s && (T.flags[s] & (F.SOLID | F.FLUID | F.LEAVES))) break; y--; } c.height[col] = y; this.shadowCol(c, col); }
          this.shDirty.add(c.key);
          for (const s of c.sec) { s.dirty = true; s.ver++; }
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.col(c.cx + dx, c.cz + dz); if (n && n !== c) for (const s of n.sec) { s.dirty = true; s.ver++; } }
          for (const l of this.listeners) if (l.onColumnRestyled) l.onColumnRestyled(c);
        }, (c.cx - p[0]) * (c.cx - p[0]) + (c.cz - p[1]) * (c.cz - p[1]));
        void i;
      });
    }
    saveAll() {
      if (!this.store) return Promise.resolve();
      // the listeners finish what is half done first (a construction site: the save holds the whole building)
      for (const l of this.listeners) if (l.onBeforeSave) l.onBeforeSave(this);
      const ps = []; for (const c of this.cols.values()) if (c.modified && !c.zr) { ps.push(this.store.saveColumn(this.dim, c)); this.savedKeys.add(c.key); } return Promise.all(ps);
    }
    destroy() { this.dead = true; this.uploadQ.clear(); for (const c of this.cols.values()) for (const s of c.sec) if (s.hasMesh) this.renderer.freeSection(s); this.cols.clear(); }   // (F10: what waited in parts gives its ranges back)

    // ---------- F9 · Weltgenerierung im Takt (streamTakt; the rules: ultralite.js UL.Stream) ----------
    // the columns that arrived, nearest first, until the budget (ms) is spent — at least one a frame (none dropped counts);
    // one the player has left beyond the unload radius is dropped (its request is done; the scan asks again if needed)
    integrate(pcx, pcz, lcx, lcz, budgetMs) {
      const A = this.arrivals; if (!A || !A.length) return 0;
      const d2 = (a) => (a.m.cx - pcx) * (a.m.cx - pcx) + (a.m.cz - pcz) * (a.m.cz - pcz);
      if (A.length > 1) A.sort((a, b) => d2(a) - d2(b));
      const t0 = performance.now(), ur = this.renderDist + 3;
      let n = 0;
      while (A.length) {
        if (n > 0 && budgetMs !== undefined && performance.now() - t0 >= budgetMs) break;
        const a = A.shift();
        this.pending.delete(a.k);
        if (this.dead || a.epoch !== (this.styleEpoch || 0) || this.cols.has(a.k)) continue;
        const ex = a.m.cx - lcx, ez = a.m.cz - lcz;
        if (d2(a) > ur * ur && ex * ex + ez * ez > ur * ur) continue;
        this.onColumn(a.m); n++;
      }
      this.stats.integrated = (this.stats.integrated || 0) + n; this.stats.arrivals = A.length;
      return n;
    }
    // F9 · the seam light in the takt. A column's arrival only seeds its seams (the same comparisons as seamLight, the cells
    // that change pushed on a queue of their own); the spreading — a light-increase walk, whose end is the same whatever
    // its order — runs a little each frame (seamStep, within the budget, checked every 256 cells). The columns round a
    // spreading seam wait to be meshed (seamHold), so no section is meshed twice; when the queue is empty the touched
    // sections are marked and the hold is lifted. A block edit finishes the spreading first (updateLight).
    seamPending() { return (this.sqT || 0) > (this.sqH || 0); }
    // e-perf2: the seams' ms a frame outside the takt — in play only (the loading screen spreads them at once, as before);
    // seamMs at 60 frames a second, more in a longer frame (frameDt, the game's dt: a share of the frame, ≤ 6 ×)
    seamBudget() { return this.seamMs > 0 && this.game && this.game.state === 'play' ? this.seamMs * Math.min(6, Math.max(1, (this.frameDt || 0) * 60)) : undefined; }
    seamQueue(c) {
      let q = this.sq || (this.sq = new Int32Array(1 << 15)), qt = this.sqT || 0;
      if (!this.sqT) this.sqH = 0;
      const push = (x, y, z) => { if (qt + 3 >= q.length) { q = this.sq = this._grow(q); } q[qt++] = x; q[qt++] = y; q[qt++] = z; };
      const T = R.T, filter = T.filter;
      const x0 = c.cx * 16, z0 = c.cz * 16;
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let d = 0; d < 4; d++) {
        const n = this.col(c.cx + dirs[d][0], c.cz + dirs[d][1]);
        if (!n) continue;
        for (let k = 0; k < 16; k++) {
          let ax, az, bx, bz;
          if (d === 0) { ax = x0 + k; az = z0; bx = ax; bz = z0 - 1; }
          else if (d === 1) { ax = x0 + 15; az = z0 + k; bx = x0 + 16; bz = az; }
          else if (d === 2) { ax = x0 + k; az = z0 + 15; bx = ax; bz = z0 + 16; }
          else { ax = x0; az = z0 + k; bx = x0 - 1; bz = az; }
          const ai0 = ((az & 15) << 4) | (ax & 15), bi0 = ((bz & 15) << 4) | (bx & 15);
          const yTop = Math.min(c.H, n.H);
          for (let y = 0; y < yTop; y++) {
            const ai = (y << 8) | ai0, bi = (y << 8) | bi0;
            const la = c.light[ai], lb = n.light[bi];
            if (la === lb) continue;
            if (this._spread(la, n, bi, filter[n.blocks[bi]], false)) { push(bx, y, bz); this._touch(n, bx, y, bz); }
            if (this._spread(n.light[bi], c, ai, filter[c.blocks[ai]], false)) push(ax, y, az);
          }
        }
      }
      this.sqT = qt;
      // the columns round it wait for the spreading (nothing touched is meshed twice) — from their first hold at most
      // SEAM_HOLD frames: in a burst the queue may not empty for a while, then they are meshed anyway (seamHeld)
      const hold = this.seamHold || (this.seamHold = new Map());
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const k = ckey(c.cx + dx, c.cz + dz); if (!hold.has(k)) hold.set(k, this.frame); }
      if (!this.seamPending()) this.seamDone();
    }
    get SEAM_HOLD() { return this.streamTakt ? 8 : 20; }   // (e-perf2: outside the takt a seam may take a few more frames of 2 ms — a column at the edge of the view waits a third of a second at most rather than being meshed twice)
    // when its hold runs out (a burst of arrivals keeps the queue busy) the column takes the marks the spreading has left
    // on it so far, once: it is meshed with them, and the flush at the end of the spreading marks it again only if it was
    // touched after that (before: every touched section once more). It is not held again until the spreading is done.
    seamHeld(key) {
      const h = this.seamHold; if (!h || !h.size) return false;
      const f = h.get(key); if (f === undefined || f === -1e9) return false;
      if (this.frame - f < this.SEAM_HOLD) return true;
      h.set(key, -1e9);
      const ch = this.changed, c = this.cols.get(key), SC = VR.SECS;
      if (c && ch.size) for (let sy = 0; sy < c.sec.length; sy++) { const v = key * SC + sy; if (ch.delete(v)) { const s = c.sec[sy]; s.dirty = true; s.ver++; } }
      return false;
    }
    // the spreading, until the budget (ms) is spent (undefined: to the end); the same walk as _propagate
    seamStep(budgetMs) {
      let q = this.sq, qh = this.sqH || 0, qt = this.sqT || 0;
      if (!q || qh >= qt) return 0;
      const T = R.T, filter = T.filter, t0 = performance.now();
      const DX = [1, -1, 0, 0, 0, 0], DY = [0, 0, 1, -1, 0, 0], DZ = [0, 0, 0, 0, 1, -1];
      let n = 0;
      while (qh < qt) {
        if ((++n & 255) === 0 && budgetMs !== undefined && performance.now() - t0 >= budgetMs) break;
        const x = q[qh], y = q[qh + 1], z = q[qh + 2]; qh += 3;
        const c = this.col(x >> 4, z >> 4); if (!c) continue;
        const l = y >= c.H ? 0xf000 : c.light[(y << 8) | ((z & 15) << 4) | (x & 15)];
        if (l === 0) continue;
        for (let d = 0; d < 6; d++) {
          const nx = x + DX[d], ny = y + DY[d], nz = z + DZ[d];
          if (ny < 0 || ny >= VR.MAXY) continue;
          const nb = this.col(nx >> 4, nz >> 4); if (!nb) continue;
          if (ny >= nb.H) {
            if (!(l & 0x0fff) || (((l >> 8) & 15) <= 1 && ((l >> 4) & 15) <= 1 && (l & 15) <= 1)) continue;
            if (!this.growColumn(nb, ny)) continue;
          }
          const ni = (ny << 8) | ((nz & 15) << 4) | (nx & 15);
          if (this._spread(l, nb, ni, filter[nb.blocks[ni]], d === 3)) {
            this._touch(nb, nx, ny, nz);
            if (qt + 3 >= q.length) { q = this.sq = this._grow(q); }
            q[qt++] = nx; q[qt++] = ny; q[qt++] = nz;
          }
        }
        if (qh > 1 << 20 && qh > qt / 2) { q.copyWithin(0, qh, qt); qt -= qh; qh = 0; }
      }
      this.sqH = qh; this.sqT = qt;
      if (qh >= qt) this.seamDone();
      return n;
    }
    seamDone() { this.sqH = 0; this.sqT = 0; this.flushChanged(); if (this.seamHold) this.seamHold.clear(); }

    // the queued generations and meshes get their places again from where the player is now
    reprio(pcx, pcy, pcz, lcx, lcz, ux, uz, ahead) {
      const q = this.pool && this.pool.queue; if (!q || !q.length) return;
      const ST = VR.UL.Stream;
      for (const j of q) {
        const m = j.msg; if (!m) continue;
        if ((m.type === 'gen' || m.type === 'relight') && m.cx !== undefined) j.prio = ST.genPrio(m.cx - pcx, m.cz - pcz, ux, uz, ahead);
        else if (m.type === 'mesh' && m.ox !== undefined && j.prio > -1e8) {   // (an urgent mesh — a block the player set — stays first)
          const cx = m.ox >> 4, cz = m.oz >> 4, dx = cx - pcx, dz = cz - pcz, ex = cx - lcx, ez = cz - lcz, dy = m.sy - pcy;
          j.prio = Math.min(dx * dx + dz * dz, ex * ex + ez * ez) + dy * dy * 0.5;
        }
      }
      this.pool.queueDirty = true;
    }

    // ---------- streaming: the fade-in and the upload budget (F8 · Sichtweite) ----------
    // A column is shown once every one of its sections is meshed (or known empty). From then on it fades in over 300 ms:
    // the terrain shader dithers its sections in and the far tiles under it are cut by the same thresholds (horizon.js,
    // shaders.js), so nothing pops and no hole shows. Until it is shown its sections stay invisible (fade 0) and the far
    // tiles stand in for it.
    checkShown(c, now) {
      if (c.shownAt >= 0) return;
      for (let i = 0; i < c.sec.length; i++) if (!c.sec[i].meshed) return;
      // (f-stipple, R50-08) near the player whole at once and growing from the ground; beyond, the soft fade where the
      // renderer has it (the TSR resolves the turning dither), else whole at once (Stream.fadePlan)
      const lp = this.lastPos, r = this.renderer;
      let plan = VR.Stream.fadePlan(lp ? c.cx - (Math.floor(lp[0]) >> 4) : 99, lp ? c.cz - (Math.floor(lp[2]) >> 4) : 99, !!(r && r.fadeSoft));
      // p-stream3 · in fast flight within the fine level's reach the 2-block stand-in was there: the chunk replaces it whole
      // (the dither over a look-alike read as a seam of grain, not a fade)
      if (plan.fade < 1 && this.planFast && this.streamPlan && lp && VR.Horizon && VR.Horizon.FINE_D > 0) { const ex = c.cx * 16 + 8 - lp[0], ez = c.cz * 16 + 8 - lp[2]; if (ex * ex + ez * ez < VR.Horizon.FINE_D * VR.Horizon.FINE_D) plan = { fade: 1, grow: false }; }
      // (the latency is learnt in fast flight only: a world loading round a standing player queues far more than a flight)
      if (this.reqAt && this.reqAt.size) { const t = this.reqAt.get(c.key); if (t !== undefined) { this.reqAt.delete(c.key); if (this.now !== undefined && VR.StreamPlan) { if (this.planFast) this.lat = VR.StreamPlan.lat(this.lat, (this.now - t) / 1000); } } }   // (p-stream)
      c.shownAt = now; c.fade = plan.fade; c.grow = plan.grow ? 0 : 1; c.fadeMs = plan.ms || VR.Stream.FADE_MS;   // (f-stipple2: shorter far out)
      if (c.fade < 1 || c.grow < 1) this.fading.add(c);
      for (let i = 0; i < c.sec.length; i++) { c.sec[i].fade = c.fade; c.sec[i].grow = c.grow; }
    }
    stepFades(now) {
      if (!this.fading.size) return;
      for (const c of this.fading) {
        if (c.grow < 1) {   // (f-stipple) a near column grows; it is whole from the start
          const g = VR.Stream.growCurve(now - c.shownAt);
          c.grow = g; for (let i = 0; i < c.sec.length; i++) c.sec[i].grow = g;
          if (g >= 1 && c.fade >= 1) this.fading.delete(c);
          continue;
        }
        // (f-stipple2) the frames slowed down (no TSR history to resolve the dither): the fade completes at once
        const soft = !this.renderer || this.renderer.fadeSoft !== false;
        const f = soft ? Math.round(255 * VR.Stream.fadeCurve(now - c.shownAt, c.fadeMs)) / 255 : 1;   // 8-bit: the value the far mask holds
        if (f === c.fade) continue;
        c.fade = f;
        for (let i = 0; i < c.sec.length; i++) c.sec[i].fade = f;
        if (f >= 1) this.fading.delete(c);
      }
    }
    // the upload budget of one frame, in ms: the preset's (renderer.q.upload) times the streaming rung the governor set
    uploadBudget() {
      const base = (this.renderer && this.renderer.q && this.renderer.q.upload) || 2.5;
      return base * VR.Stream.streamScale(this.streamRung);
    }
    // uploads go up in view order (F10: the columns in the view first, nearest first, behind last) within the frame's
    // bytes; the rest waits. An item whose column was unloaded (or whose section has a newer mesh) drops out of the queue
    // and gives its staged ranges back. The numbers land in renderer.stats for the ⚙ line (F3) and the tests.
    // F9 · Weltgenerierung im Takt: also within the frame's streaming budget (streamMs: this frame's headroom in ms, so
    // the scheduler's frame factor does not stretch it) and 2 MB at most (the byte cap)
    drainUploads(px, pz, now) {
      const q = this.uploadQ, a = q.items;
      for (let i = 0; i < a.length; i++) { const it = a[i]; it.dx = it.x - px; it.dz = it.z - pz; }
      const vd = this.viewDir, tk = this.streamTakt && VR.UL && this.streamMs !== undefined;
      const base = tk ? Math.min(this.uploadBudget(), this.streamMs / (q.frameK > 1 ? q.frameK : 1)) : this.uploadBudget();
      const r = q.drain(base, this._clk || (this._clk = () => performance.now()), vd ? vd[0] : 0, vd ? vd[1] : 0, this.viewCos, tk ? VR.UL.Stream.BYTES : 0);
      this.stats.uploadMs = r.spentMs; this.stats.uploadQueue = r.left;
      this.stats.uploaded = (this.stats.uploaded || 0) + r.ran;
      const rs = this.renderer && this.renderer.stats;
      if (rs) {
        rs.uploadMs = r.spentMs; rs.uploadKB = r.bytes / 1024; rs.upBudgetKB = r.budgetBytes / 1024; rs.upQueue = r.left;
        rs.upMBs = q.mbps(); rs.upScale = q.scale; rs.hitches = q.hitches(now !== undefined ? now : performance.now());
      }
    }

    // ---------- meshing ----------
    // Dirty sections inside the render radius (around the player and around the loading centre ahead) are meshed
    // nearest first. The budget follows the workers, not the frame rate: the queue is topped up to a few jobs per
    // worker whenever it runs low, so a slow frame never starves them. Sections far from the player are meshed
    // without their mini-voxel detail (the averaged boxes draw there anyway) and get it when the player comes close.
    scheduleMeshes(pcx, pcy, pcz, lcx, lcz, pos) {
      // (F9: in the takt the starts also stop at half the frame's streaming budget — a start copies blocks on the main thread)
      const tk = !!(this.streamTakt && VR.UL && this.streamMs !== undefined), t0 = tk ? performance.now() : 0, cap = tk ? Math.max(0.25, this.streamMs * 0.5) : 0;
      const nw = this.pool.workers.length;
      const room = nw * 10 - (this.meshInflight || 0);      // ~two frames of mesh work per worker in flight, never more
      let budget = Math.min(room, 8 + nw * 8);
      if (this.meshBudget <= 3) budget = Math.min(budget, this.meshBudget * 2);   // smart quality asked for less main-thread work
      // F8: a job starts on the main thread (its padded block copy), so the starts share the frame's streaming budget too:
      // four jobs per millisecond of the upload budget (6 on Very Low), fewer as the governor drops the streaming rung
      budget = Math.min(budget, Math.max(2, Math.round(this.uploadBudget() * 4)));
      if (this.streamTakt && VR.UL && this.streamMs !== undefined) budget = Math.min(budget, VR.UL.Stream.jobs(this.streamMs));   // F9: the frame's headroom
      if (budget <= 0) return;                               // the workers are full: not even a look around (most frames while the world streams in)
      const rd = this.renderDist, r2 = (rd + 0.5) * (rd + 0.5);
      if (lcx === undefined) { lcx = pcx; lcz = pcz; }
      // the `budget` nearest dirty sections, kept in a short sorted list while the columns are scanned (a sort of every
      // dirty section — thousands after a look switch — cost more than a frame on a small machine); ties keep scan
      // order, as the stable sort did
      const best = this._best || (this._best = []);
      best.length = 0;
      let worst = Infinity, free = 0;
      const hold = this.seamHold && this.seamHold.size;   // (F9: round a spreading seam the columns wait a few frames)
      for (const c of this.cols.values()) {
        const dx = c.cx - pcx, dz = c.cz - pcz, ex = c.cx - lcx, ez = c.cz - lcz;
        const d2 = Math.min(dx * dx + dz * dz, ex * ex + ez * ez);
        if (d2 > r2) continue;
        if (hold && this.seamHeld(c.key)) continue;
        let anyDirty = false;
        for (let sy = 0; sy < c.sec.length; sy++) { const s = c.sec[sy]; if (s.dirty && !s.pending) { anyDirty = true; break; } }
        if (!anyDirty) { c.dirtyF = 0; continue; }
        // (u-worlds2: an empty section needs no job — it is done here, outside the budget, at most 64 a frame. On
        // Zinnober the sections round the lava ponds near the player were dirty again every frame, and the empty ones
        // high above the village waited behind them for ever: its columns were never shown. A section's priority also
        // grows with its wait (2 a frame), so a churn nearer by never starves the rest)
        // (in the takt they too stop at the frame's share of the budget)
        if (free < 64 && !(tk && free > 0 && performance.now() - t0 > cap)) for (let sy = 0; sy < c.sec.length; sy++) { const s = c.sec[sy]; if (s.dirty && !s.pending && s.count === 0 && free < 64) { if (tk && free > 0 && performance.now() - t0 > cap) break; free++; this.meshSection(c, sy, false, 0, pos); } }
        const fr = this.frame || 0;
        if (!c.dirtyF) c.dirtyF = fr || 1;
        if (best.length === budget && d2 - 2 * (fr - c.dirtyF) >= worst) continue;   // nothing in this column can beat the list
        // all 8 neighbors must be ready
        let ok = true;
        for (let oz = -1; oz <= 1 && ok; oz++) for (let ox = -1; ox <= 1; ox++) { if (!ox && !oz) continue; if (!this.col(c.cx + ox, c.cz + oz)) { ok = false; break; } }
        if (!ok) continue;
        for (let sy = 0; sy < c.sec.length; sy++) {
          const s = c.sec[sy];
          if (!s.dirty || s.pending) continue;
          if (!s.dirtyF) s.dirtyF = fr || 1;
          const dy = sy - pcy, prio = d2 + dy * dy * 0.5 - 2 * (fr - s.dirtyF);
          if (best.length === budget) { if (prio >= worst) continue; best.pop(); }
          let i = best.length;
          while (i > 0 && best[i - 1][0] > prio) i--;
          best.splice(i, 0, [prio, c, sy]);
          if (best.length === budget) worst = best[budget - 1][0];
        }
      }
      for (let i = 0; i < best.length; i++) { if (tk && i > 0 && performance.now() - t0 > cap) break; const b = best[i]; this.meshSection(b[1], b[2], false, b[0], pos); }   // same scale as the generation requests: nearest work first, whatever its kind
      best.length = 0;
    }
    // far-meshed sections inside the inner part of the keep ring are re-meshed with their detail
    detailReturn(px, py, pz) {
      if (this.planFast && this.streamPlan) return;   // (p-stream2: not while flying fast)
      if (this.vxSkipN) this.vxSkipReturn(px, pz);
      const D = (this.renderer && this.renderer.q && this.renderer.q.vxLod) || 48, back = (D * 1.5 + 16) * 0.8, back2 = back * back;
      const cr = Math.ceil(back / 16) + 1, pcx = Math.floor(px) >> 4, pcz = Math.floor(pz) >> 4;
      for (const c of this.cols.values()) {
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (dx * dx + dz * dz > cr * cr) continue;
        const ex = c.cx * 16 + 8 - px, ez = c.cz * 16 + 8 - pz;
        for (let sy = 0; sy < c.sec.length; sy++) {
          const s = c.sec[sy];
          if (!s.vxDropped || s.pending) continue;
          const ey = sy * 16 + 8 - py;
          if (ex * ex + ey * ey * 0.5 + ez * ez < back2) { s.vxDropped = false; s.dirty = true; s.ver++; }
        }
      }
    }
    // p-stream3 · the sections a fast flight meshed without their mini-voxel models are meshed again with them once it slows:
    // those inside the render distance (scheduleMeshes takes them nearest first); vxSkipN counts the ones left
    vxSkipReturn(px, pz) {
      const pcx = Math.floor(px) >> 4, pcz = Math.floor(pz) >> 4, r = this.renderDist + 0.5;
      let left = 0;
      for (const c of this.cols.values()) for (let sy = 0; sy < c.sec.length; sy++) {
        const s = c.sec[sy];
        if (!s.vxSkipped) continue;
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (s.pending || dx * dx + dz * dz > r * r) { left++; continue; }
        s.vxSkipped = false; s.dirty = true; s.ver++;
      }
      this.vxSkipN = left;
    }
    // does the section want its mini-voxel detail meshed? (inside the renderer's detail keep ring)
    wantDetail(c, sy, pos) {
      if (this.planFast && this.streamPlan) return false;   // (p-stream2: in fast flight the bare section first — a quarter less mesh time; the detail comes back once the flight slows, detailReturn)
      if (!pos) return true;
      const D = (this.renderer && this.renderer.q && this.renderer.q.vxLod) || 48, keep = D * 1.5 + 16;
      const dx = c.cx * 16 + 8 - pos[0], dy = sy * 16 + 8 - pos[1], dz = c.cz * 16 + 8 - pos[2];
      return dx * dx + dy * dy * 0.5 + dz * dz < keep * keep;
    }
    meshSection(c, sy, urgent, prio, pos, hand) {
      const s = c.sec[sy];
      s.dirty = false; s.dirtyF = 0;
      // empty section with empty neighbors above/below → no geometry
      if (s.count === 0) {
        s.uTok = (s.uTok || 0) + 1;   // a queued upload of an older mesh must not bring it back
        if (s.hasMesh) this.renderer.freeSection(s);
        s.vis = 0x7fff; s.meshVer = s.ver; s.meshed = true; s.vxDropped = false;
        this.checkShown(c, performance.now());
        return;
      }
      const detail = urgent || this.wantDetail(c, sy, pos || (this.lastPos ? this.lastPos : null));
      const job = this.buildJob(c, sy);
      job.vxDetail = detail;
      if (!urgent && this.planFast && this.streamPlan && (this.planSpeed || 0) >= VR.StreamPlan.VX_SKIP) job.vxSkip = true;   // p-stream3: the first mesh in fast flight without the mini-voxel models (they cost up to half of a heavy section's mesh); back once the flight slows (detailReturn)
      if (VR.SmoothVox) VR.SmoothVox.tagJob(job);   // t-form: the smooth models that are ready (smoothvox.js)
      s.pending = true;
      const ver = s.ver;
      job.cancel = () => { if (this.dead || this.cols.get(c.key) !== c) { s.pending = false; return true; } return false; };
      this.meshInflight = (this.meshInflight || 0) + 1;
      this.pool.submit(job, [job.blocks.buffer, job.light.buffer, job.grass.buffer, job.foliage.buffer, job.water.buffer], (m) => {
        s.pending = false;
        this.meshInflight = Math.max(0, this.meshInflight - 1);
        if (m.type !== 'mesh') {
          if (m.type === 'cancelled') s.dirty = true;
          // a job that failed (a worker that died or threw) is tried again — a few times, not forever
          else if (m.type === 'error') { s.fails = (s.fails || 0) + 1; if (s.fails <= 3) s.dirty = true; }
          return;
        }
        if (this.cols.get(c.key) !== c || this.dead) return;
        s.fails = 0;
        if (m.svWant && VR.SmoothVox) VR.SmoothVox.want(m.svWant, this, c, sy);   // t-form: ask for the smooth models this section holds
        this.stats.mesh++; this.stats.meshMs += m.ms || 0;
        s.vis = m.vis;
        s.softH = m.softH || null;   // r-gemalt: the drawn ground's column heights (gemalt.js lifts the bodies onto it)
        const tok = s.uTok = (s.uTok || 0) + 1;   // only the newest queued mesh of a section is uploaded
        // the upload waits in the streaming queue (drainUploads spends the frame's bytes on it, in view order): meshing
        // itself never blocks; a newer mesh of the section makes this one stale (alive), so an older mesh never lands
        // after a newer one
        if (m.q) for (const a of [m.opaque, m.cutout, m.trans, m.vx, m.vxFar]) if (a) a.q = true;   // (Viereck-Index: quads — the renderer draws them indexed)
        if (m.q) { if (m.vx && m.vxOut >= 0) m.vx.split = m.vxOut; if (m.vxFar && m.vxFarOut >= 0) m.vxFar.split = m.vxFarOut; }   // (Innenraum-Detail: the quads in the open first — renderer splitVx)
        const R = this.renderer, alive = () => !this.dead && this.cols.get(c.key) === c && s.uTok === tok;
        const done = () => {
          if (!detail && m.vxFar && m.vxFar.length) s.vxDropped = true;   // comes back for its detail when the player gets close
          s.vxSkipped = !!m.vxSkipped; if (s.vxSkipped) this.vxSkipN = (this.vxSkipN | 0) + 1;   // (p-stream3: models left out — meshed again once the flight slows)
          s.meshVer = ver; s.meshed = true;
          s.fade = c.shownAt >= 0 ? c.fade : 0; s.grow = c.shownAt >= 0 && c.grow !== undefined ? c.grow : 1;
          if (s.ver !== ver) s.dirty = true;
          this.checkShown(c, performance.now());
          this.visDirty = true;
        };
        const it = { key: c.key, col: c, x: c.cx * 16 + 8, z: c.cz * 16 + 8, urgent: !!hand, alive };   // (hand: the player's own edit goes first and whole)
        if (R.newStage) {
          // F10: in packets that may straddle frames; the section draws its old mesh until the last byte is up
          const st = R.newStage(m.opaque, m.cutout, m.trans, m.vx, m.vxFar, m.props);
          it.bytes = st.bytes;
          it.step = (max) => R.stagePart(st, max);
          it.commit = () => { R.commitStage(st, s, c, sy); done(); };
          it.abort = () => R.dropStage(st);
        } else {
          const bl = (a) => (a ? (a.byteLength !== undefined ? a.byteLength : a.length * 4) : 0);
          it.bytes = bl(m.opaque) + bl(m.cutout) + bl(m.trans) + bl(m.vx) + bl(m.vxFar);
          it.run = () => { if (!alive()) return; R.uploadSection(s, c, sy, m.opaque, m.cutout, m.trans, m.vx, m.vxFar, m.props); done(); };
        }
        this.uploadQ.push(it);
      }, urgent ? -1e9 : (prio || 0));
    }
    // the padded section for the mesher: 20³ blocks and light (16 + 2 of the neighbours on every side), 20² tints.
    // A row of 16 blocks along x is one contiguous run in a column (y-major, then z, then x), so the middle of every
    // padded row is one straight copy; only the two pad cells at each end come from the side neighbours one by one.
    // Ferne schlicht: the column's mesh detail (0 full, 1 plain) — chosen when its first job is built, changed by
    // farCheck (the hysteresis band keeps it from flickering); farD: the distance in chunks (0: off, World.farD)
    colLod(c) {
      const D = this.farMesh ? World.farD(this.renderDist) : 0;
      if (!D) return 0;
      if (c.lod === undefined) { const p = this.center || [0, 0]; c.lod = World.lodWant(Math.hypot(c.cx - p[0], c.cz - p[1]), 0, D); }
      return c.lod;
    }
    // v0.56.1 · Licht-Toleranz-Greedy: the light tolerance of a column's merge (mesher.js job.lgt) — exact within
    // World.LGT_D chunks of the eye, 1 level beyond, 2 in the plain far band (Ferne schlicht); a chunk of hysteresis
    colLgt(c) {
      if (!this.lightGreedy) return 0;
      if (c.lgt === undefined) { const p = this.center || [0, 0]; c.lgt = World.lgtWant(Math.hypot(c.cx - p[0], c.cz - p[1]), 0, this.colLod(c)); }
      return c.lgt;
    }
    // every 20th frame: the columns that crossed the band are meshed again (nearest first, a few at a time)
    farCheck() {
      if (this.frame % 20 !== 0 || !this.center) return;
      const D = this.farMesh ? World.farD(this.renderDist) : 0, p = this.center, ch = [];
      for (const c of this.cols.values()) {
        if (c.lod === undefined && c.lgt === undefined) continue;   // (no job built yet)
        const d = Math.hypot(c.cx - p[0], c.cz - p[1]), w = D ? World.lodWant(d, c.lod, D) : 0;
        const lg = c.lgt === undefined ? undefined : this.lightGreedy ? World.lgtWant(d, c.lgt, w) : 0;
        if ((c.lod !== undefined && w !== c.lod) || (lg !== undefined && lg !== c.lgt)) ch.push([d, c, w, lg]);
      }
      if (!ch.length) return;
      ch.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < Math.min(6, ch.length); i++) { const c = ch[i][1]; if (c.lod !== undefined) c.lod = ch[i][2]; if (ch[i][3] !== undefined) c.lgt = ch[i][3]; for (const s of c.sec) if (s.meshed || s.hasMesh) { s.dirty = true; s.ver++; } }
      this.farSwaps = (this.farSwaps | 0) + Math.min(6, ch.length);
    }
    buildJob(c, sy) {
      const blocks = new Uint16Array(PS * PS * PS), light = new Uint16Array(PS * PS * PS);
      const grass = new Uint16Array(PS * PS), foliage = new Uint16Array(PS * PS), water = new Uint16Array(PS * PS);
      const nb = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) nb.push(this.col(c.cx + dx, c.cz + dz));
      const y0 = sy * 16 - PAD;
      const skyFull = this.hasSky ? 0xf000 : 0;
      for (let pz = 0; pz < PS; pz++) {
        const lz = pz - PAD, cz = lz < 0 ? 0 : lz > 15 ? 2 : 1, iz = (lz + 16) & 15;
        const nL = nb[cz * 3], nM = nb[cz * 3 + 1], nR = nb[cz * 3 + 2];
        // tints
        const tz = pz * PS;
        for (let px = 0; px < PS; px++) {
          const lx = px - PAD, n = lx < 0 ? nL : lx > 15 ? nR : nM, ix = (lx + 16) & 15;
          if (n) { const ci = (iz << 4) | ix, ti = tz + px; grass[ti] = n.grass[ci]; foliage[ti] = n.foliage[ci]; water[ti] = n.water[ci]; }
        }
        for (let py = 0; py < PS; py++) {
          const y = y0 + py, o = py * PSS + tz;
          if (y < 0) continue;   // below the world: air, no light (the arrays start at zero)
          // the middle 16: the column itself
          if (nM && y < nM.H) { const i = (y << 8) | (iz << 4), mb = nM.blocks, ml = nM.light, d = o + PAD; for (let k = 0; k < 16; k++) { blocks[d + k] = mb[i + k]; light[d + k] = ml[i + k]; } }
          else { const v = nM ? 0xf000 : skyFull, d = o + PAD; for (let k = 0; k < 16; k++) light[d + k] = v; }
          // the pads: PAD cells of the west and east neighbours
          for (let k = 0; k < PAD; k++) {
            const iL = (y << 8) | (iz << 4) | (16 - PAD + k), iR = (y << 8) | (iz << 4) | k;
            if (nL && y < nL.H) { blocks[o + k] = nL.blocks[iL]; light[o + k] = nL.light[iL]; } else light[o + k] = nL ? 0xf000 : skyFull;
            if (nR && y < nR.H) { blocks[o + PAD + 16 + k] = nR.blocks[iR]; light[o + PAD + 16 + k] = nR.light[iR]; } else light[o + PAD + 16 + k] = nR ? 0xf000 : skyFull;
          }
        }
      }
      return { type: 'mesh', key: c.key, sy, ver: c.sec[sy].ver, blocks, light, grass, foliage, water, flow: c.flow ? c.flow.slice() : null, ox: c.cx * 16, oz: c.cz * 16, fancyLeaves: this.fancyLeaves, smooth: this.smooth, smoothProps: this.smoothProps === true ? 1 : (this.smoothProps | 0), vxLod: true, motion: this.motion ? 1 : 0, dim: this.dim, quads: !!(this.renderer && this.renderer.idx), lod: this.colLod(c), lgt: this.colLgt(c) };   // (Ferne schlicht: World.lodWant)   // (Viereck-Index: quads for the shared index buffer, renderer.js quadIB)   // (q-art4: dim — the worker finds the isles' columns for Runde Inseln) (t-motion: the hung pieces' sway levels)
    }
    markDirty(x, y, z) {
      const sy = y >> 4;
      const c = this.col(x >> 4, z >> 4);
      if (!c) return;
      const s = c.sec[sy]; if (!s) return; s.dirty = true; s.ver++;
    }
    markDirtyAround(x, y, z) {
      const lx = x & 15, ly = y & 15, lz = z & 15;
      this.markDirty(x, y, z);
      if (lx === 0) this.markDirty(x - 1, y, z); else if (lx === 15) this.markDirty(x + 1, y, z);
      if (lz === 0) this.markDirty(x, y, z - 1); else if (lz === 15) this.markDirty(x, y, z + 1);
      if (ly === 0 && y > 0) this.markDirty(x, y - 1, z); else if (ly === 15) this.markDirty(x, y + 1, z);
      // diagonal neighbors for AO/smooth light at corners
      if ((lx === 0 || lx === 15) && (lz === 0 || lz === 15)) this.markDirty(x + (lx === 0 ? -1 : 1), y, z + (lz === 0 ? -1 : 1));
    }

    // ---------- block set ----------
    // flags: 1 = no light update, 2 = no neighbor notify, 4 = urgent remesh, 8 = a building change (VR.SB_EDIT:
    // recorded for 📽), 16 = by a friend (VR.SB_GUEST)
    setBlock(x, y, z, state, flags) {
      if (y < 0 || y >= VR.MAXY) return false;
      const c = this.col(x >> 4, z >> 4);
      if (!c) return false;
      if (y >= c.H) { if (!state) return false; this.growColumn(c, y); }
      const i = (y << 8) | ((z & 15) << 4) | (x & 15);
      const old = c.blocks[i];
      if (old === state) return false;
      c.blocks[i] = state;
      c.modified = true; c.bv = (c.bv | 0) + 1;   // (bv: the blocks' own version — light changes leave it; hzgame.js keys its runs on it)
      if ((flags & 8) && this.zr) this.zr.one(x, y, z, old, state, this.dim, (flags & 16) ? 6 : 1);
      const s = c.sec[y >> 4];
      if (!old && state) s.count++; else if (old && !state) s.count--;
      // heightmap
      const T = R.T, col = i & 255;
      const blocksRain = (st) => st && (T.flags[st] & (F.SOLID | F.FLUID | F.LEAVES));
      if (blocksRain(state) && y > c.height[col]) c.height[col] = y;
      else if (y === c.height[col] && !blocksRain(state)) { let yy = y - 1; while (yy > 0 && !blocksRain(c.blocks[(yy << 8) | col])) yy--; c.height[col] = yy; }
      if (y + 1 >= c.sh[col * 2 + 1]) { const t0 = c.sh[col * 2], b0 = c.sh[col * 2 + 1]; this.shadowCol(c, col); if (c.sh[col * 2] !== t0 || c.sh[col * 2 + 1] !== b0) this.shDirty.add(c.key); }
      if (!(flags & 1)) this.updateLight(x, y, z, old, state);
      this.markDirtyAround(x, y, z);
      this.flushChanged();
      if (flags & 4) this.urgentRemesh(x, y, z, (flags & 8) !== 0);   // (8 = SB_EDIT: the player's own edit — its upload goes whole, F10)
      if (!(flags & 2)) for (const l of this.listeners) if (l.onBlockChanged) l.onBlockChanged(x, y, z, old, state);
      return true;
    }
    // bulk edit without per-block light updates; columns are relit in workers afterwards. kind (VR.EDIT): a building
    // change, recorded as one batch for 📽 — or, with defer (a Set), the touched columns go into it and the caller
    // relights them once (a wonder rising in thirty slices). bulkSet(list, notify, kindOrDefer, defer)
    bulkSet(list, notify, kind, defer) {
      if (kind && typeof kind === 'object' && typeof kind.add === 'function') { defer = kind; kind = undefined; }
      const touched = new Map();
      const T = R.T, Z = kind ? this.zr : null;
      let zb = false;
      for (const [x, y, z, state] of list) {
        if (y < 0 || y >= VR.MAXY) continue;
        const c = this.col(x >> 4, z >> 4); if (!c) continue;
        if (y >= c.H) { if (!state) continue; this.growColumn(c, y); }
        const i = (y << 8) | ((z & 15) << 4) | (x & 15);
        const old = c.blocks[i]; if (old === state) continue;
        c.blocks[i] = state; c.modified = true; c.bv = (c.bv | 0) + 1;
        if (Z) { if (!zb) { Z.begin(kind, this.dim); zb = true; } Z.add(x, y, z, old, state); }
        const s = c.sec[y >> 4];
        if (!old && state) s.count++; else if (old && !state) s.count--;
        const col = i & 255;
        const br = (st) => st && (T.flags[st] & (F.SOLID | F.FLUID | F.LEAVES));
        if (br(state) && y > c.height[col]) c.height[col] = y;
        else if (y === c.height[col] && !br(state)) { let yy = y - 1; while (yy > 0 && !br(c.blocks[(yy << 8) | col])) yy--; c.height[col] = yy; }
        if (y + 1 >= c.sh[col * 2 + 1]) { this.shadowCol(c, col); this.shDirty.add(c.key); }
        touched.set(c.key, c);
        if (notify) for (const l of this.listeners) if (l.onBlockChanged) l.onBlockChanged(x, y, z, old, state);
      }
      if (zb) Z.end();
      if (defer) { for (const c of touched.values()) defer.add(c); return touched.size; }
      this.relightColumns([...touched.values()]);
      return touched.size;
    }
    // 🏗 the Baustelle's write (baustelle.js): cells a … b of a list, a layer at a time — blocks, height map, sun-shadow
    // columns and the sections to remesh, without the whole-column relight bulkSet does (that twenty times a second
    // would remesh the world twenty times a second): the touched columns (collected in `touched`, key → column) are
    // relit once when the building stands. A cell opened to the sky gets the sky's light at once, so a hill dug away
    // from the top never shows black faces meanwhile; returns how many cells changed.
    buildSet(list, a, b, touched) {
      const T = R.T, flags = T.flags, filter = T.filter, MASK = F.SOLID | F.FLUID | F.LEAVES;
      let n = 0;
      for (let k = a; k < b; k++) {
        const e = list[k], x = e[0], y = e[1], z = e[2], state = e[3];
        if (y < 0 || y >= VR.MAXY) continue;
        const c = this.col(x >> 4, z >> 4); if (!c) continue;
        if (y >= c.H) { if (!state) continue; this.growColumn(c, y); }
        const i = (y << 8) | ((z & 15) << 4) | (x & 15);
        const old = c.blocks[i]; if (old === state) continue;
        c.blocks[i] = state; c.modified = true; c.bv = (c.bv | 0) + 1; n++;
        const s = c.sec[y >> 4];
        if (!old && state) s.count++; else if (old && !state) s.count--;
        const col = i & 255;
        if (state && (flags[state] & MASK) && y > c.height[col]) c.height[col] = y;
        else if (y === c.height[col] && !(state && (flags[state] & MASK))) { let yy = y - 1; while (yy > 0 && !(c.blocks[(yy << 8) | col] && (flags[c.blocks[(yy << 8) | col]] & MASK))) yy--; c.height[col] = yy; }
        if (y + 1 >= c.sh[col * 2 + 1]) { this.shadowCol(c, col); this.shDirty.add(c.key); }
        if (!state && filter[old] > 0) c.light[i] = y > c.height[col] ? (c.light[i] & 0x0fff) | 0xf000 : (y + 1 < c.H ? c.light[i + 256] : 0xf000);
        this.markDirtyAround(x, y, z);
        if (touched) touched.set(c.key, c);
      }
      return n;
    }
    relightColumns(cols) {
      for (const c of cols) {
        const copy = c.blocks.slice();
        this.pool.submit({ type: 'lightonly', dim: this.dim, blocks: copy }, [copy.buffer], (m) => {
          if (m.type !== 'lightonly' || !this.cols.has(c.key)) return;
          if (m.light.length !== c.blocks.length) return;   // the column grew meanwhile: its own light updates cover it
          c.light = m.light;
          this.seamLight(c);
          this.flushChanged();
          for (const s of c.sec) { s.dirty = true; s.ver++; }
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.col(c.cx + dx, c.cz + dz); if (n && n !== c) for (const s of n.sec) { s.dirty = true; s.ver++; } }
        }, -1e8);
        for (const s of c.sec) { s.dirty = true; s.ver++; }
      }
      this.pool.queueDirty = true;
    }
    urgentRemesh(x, y, z, hand) {
      // remesh the edited section (and touched neighbors) immediately, bypassing the queue
      const cx = x >> 4, cz = z >> 4, sy = y >> 4;
      const touch = [[cx, sy, cz]];
      const lx = x & 15, ly = y & 15, lz = z & 15;
      if (lx === 0) touch.push([cx - 1, sy, cz]); if (lx === 15) touch.push([cx + 1, sy, cz]);
      if (lz === 0) touch.push([cx, sy, cz - 1]); if (lz === 15) touch.push([cx, sy, cz + 1]);
      if (ly === 0 && sy > 0) touch.push([cx, sy - 1, cz]); if (ly === 15) touch.push([cx, sy + 1, cz]);
      for (const [a, b, d] of touch) {
        const c = this.col(a, d); if (!c || b >= c.sec.length) continue;
        let ok = true;
        for (let oz = -1; oz <= 1 && ok; oz++) for (let ox = -1; ox <= 1; ox++) if (!this.col(a + ox, d + oz)) { ok = false; break; }
        if (!ok) continue;
        const s = c.sec[b];
        if (s.pending) { s.dirty = true; continue; }
        this.meshSection(c, b, true, undefined, undefined, hand);
      }
    }

    // ---------- light ----------
    _grow(q) { const n = new Int32Array(q.length * 2); n.set(q); return n; }
    // sky light seam + block light seam between column c and ready neighbors
    seamLight(c) {
      let q = this.qA, qt = 0;
      const push = (x, y, z) => { if (qt + 3 >= q.length) { q = this.qA = this._grow(q); } q[qt++] = x; q[qt++] = y; q[qt++] = z; };
      const T = R.T, filter = T.filter;
      const x0 = c.cx * 16, z0 = c.cz * 16;
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let d = 0; d < 4; d++) {
        const n = this.col(c.cx + dirs[d][0], c.cz + dirs[d][1]);
        if (!n) continue;
        // border cells: in c along edge d, and in n along opposite edge
        for (let k = 0; k < 16; k++) {
          let ax, az, bx, bz; // world coords of pair (a in c, b in n)
          if (d === 0) { ax = x0 + k; az = z0; bx = ax; bz = z0 - 1; }
          else if (d === 1) { ax = x0 + 15; az = z0 + k; bx = x0 + 16; bz = az; }
          else if (d === 2) { ax = x0 + k; az = z0 + 15; bx = ax; bz = z0 + 16; }
          else { ax = x0; az = z0 + k; bx = x0 - 1; bz = az; }
          const ai0 = ((az & 15) << 4) | (ax & 15), bi0 = ((bz & 15) << 4) | (bx & 15);
          const yTop = Math.min(c.H, n.H);
          for (let y = 0; y < yTop; y++) {
            const ai = (y << 8) | ai0, bi = (y << 8) | bi0;
            const la = c.light[ai], lb = n.light[bi];
            if (la === lb) continue;
            // a → b
            if (this._spread(la, n, bi, filter[n.blocks[bi]], false)) { push(bx, y, bz); this._touch(n, bx, y, bz); }
            if (this._spread(n.light[bi], c, ai, filter[c.blocks[ai]], false)) push(ax, y, az);
          }
        }
      }
      this.qA = q;
      this._propagate(qt);
    }
    // record a light/geometry change at world cell → section ids to remesh (incl. neighbors on borders)
    _touch(col, x, y, z) {
      const lx = x & 15, lz = z & 15, ly = y & 15, sy = y >> 4, k = col.key, ch = this.changed, SC = VR.SECS;
      ch.add(k * SC + sy);
      if (ly === 0 && sy > 0) ch.add(k * SC + sy - 1); else if (ly === 15 && sy < SC - 1) ch.add(k * SC + sy + 1);
      const ex = lx === 0 ? -1 : lx === 15 ? 1 : 0, ez = lz === 0 ? -1 : lz === 15 ? 1 : 0;
      if (ex) ch.add((k + ex * 65536) * SC + sy);
      if (ez) ch.add((k + ez) * SC + sy);
      if (ex && ez) ch.add((k + ex * 65536 + ez) * SC + sy);
    }
    // try spreading light value l into cell (col n, index i) with filter f. returns true if increased
    _spread(l, n, i, f, down) {
      if (f >= 15) return false;
      const cur = n.light[i];
      const s = l >>> 12, r = (l >> 8) & 15, g = (l >> 4) & 15, b = l & 15;
      const dec = 1 + f;
      let ns = (down && s === 15 && f === 0) ? 15 : s - dec;
      let nr = r - dec, ng = g - dec, nb = b - dec;
      const cs = cur >>> 12, cr = (cur >> 8) & 15, cg = (cur >> 4) & 15, cb = cur & 15;
      if (ns > cs || nr > cr || ng > cg || nb > cb) {
        n.light[i] = (Math.max(ns, cs) << 12) | (Math.max(nr, cr) << 8) | (Math.max(ng, cg) << 4) | Math.max(nb, cb);
        return true;
      }
      return false;
    }
    // increase BFS over queue qA[0..qt) of world coords
    _propagate(qt) {
      let q = this.qA, qh = 0;
      const T = R.T, filter = T.filter;
      const DX = [1, -1, 0, 0, 0, 0], DY = [0, 0, 1, -1, 0, 0], DZ = [0, 0, 0, 0, 1, -1];
      let guard = 0;
      while (qh < qt) {
        const x = q[qh], y = q[qh + 1], z = q[qh + 2]; qh += 3;
        if (++guard > 4000000) break;
        const c = this.col(x >> 4, z >> 4); if (!c) continue;
        const l = y >= c.H ? 0xf000 : c.light[(y << 8) | ((z & 15) << 4) | (x & 15)];   // above the storage: open daylight
        if (l === 0) continue;
        for (let d = 0; d < 6; d++) {
          const nx = x + DX[d], ny = y + DY[d], nz = z + DZ[d];
          if (ny < 0 || ny >= VR.MAXY) continue;
          const n = this.col(nx >> 4, nz >> 4); if (!n) continue;
          if (ny >= n.H) {
            // open air in full daylight up there: only block light needs the cell stored (room is made for it)
            if (!(l & 0x0fff) || (((l >> 8) & 15) <= 1 && ((l >> 4) & 15) <= 1 && (l & 15) <= 1)) continue;
            if (!this.growColumn(n, ny)) continue;
          }
          const ni = (ny << 8) | ((nz & 15) << 4) | (nx & 15);
          if (this._spread(l, n, ni, filter[n.blocks[ni]], d === 3)) {
            this._touch(n, nx, ny, nz);
            if (qt + 3 >= q.length) { q = this.qA = this._grow(q); }
            q[qt++] = nx; q[qt++] = ny; q[qt++] = nz;
          }
        }
        // compact queue occasionally
        if (qh > 1 << 20 && qh > qt / 2) { q.copyWithin(0, qh, qt); qt -= qh; qh = 0; }
      }
    }
    // Light update after block change at (x,y,z)
    updateLight(x, y, z, oldS, newS) {
      if (this.seamPending()) this.seamStep(undefined);   // (F9: seams still spreading are finished first: the edit works on settled light)
      const T = R.T, filter = T.filter, emit = T.emit;
      const c = this.col(x >> 4, z >> 4); if (!c) return;
      const i = (y << 8) | ((z & 15) << 4) | (x & 15);
      const cur = c.light[i];
      const fOld = filter[oldS], fNew = filter[newS], eOld = emit[oldS], eNew = emit[newS];
      const seeds = [];
      // removal when the cell becomes darker (more opaque or lost emission)
      if (fNew > fOld || eOld) {
        for (let ch = 0; ch < 4; ch++) this._removeChannel(x, y, z, ch, seeds);
      }
      // new emitter
      if (eNew) {
        const l = c.light[i];
        const r = Math.max((l >> 8) & 15, (eNew >> 8) & 15), g = Math.max((l >> 4) & 15, (eNew >> 4) & 15), b = Math.max(l & 15, eNew & 15);
        c.light[i] = (l & 0xf000) | (r << 8) | (g << 4) | b;
        seeds.push(x, y, z);
      }
      // cell became more transparent: pull light from neighbors
      if (fNew < fOld || fNew < 15) {
        for (let d = 0; d < 6; d++) {
          const nx = x + VR.DX[d], ny = y + VR.DY[d], nz = z + VR.DZ[d];
          if (ny < 0 || ny >= VR.MAXY) continue;
          seeds.push(nx, ny, nz);
        }
      }
      // sky: if cell opened to sky straight above, re-seed from above
      let q = this.qA, qt = 0;
      for (let k = 0; k < seeds.length; k += 3) { if (qt + 3 >= q.length) q = this.qA = this._grow(q); q[qt++] = seeds[k]; q[qt++] = seeds[k + 1]; q[qt++] = seeds[k + 2]; }
      this._touch(c, x, y, z);
      this._propagate(qt);
      void cur;
    }
    // removal BFS for channel ch (0 sky, 1 r, 2 g, 3 b). Collects re-propagation seeds.
    _removeChannel(x, y, z, ch, seeds) {
      const shift = ch === 0 ? 12 : ch === 1 ? 8 : ch === 2 ? 4 : 0;
      const mask = ~(15 << shift) & 0xffff;
      const c0 = this.col(x >> 4, z >> 4); if (!c0) return;
      const i0 = (y << 8) | ((z & 15) << 4) | (x & 15);
      const v0 = (c0.light[i0] >> shift) & 15;
      if (!v0) return;
      c0.light[i0] &= mask;
      let q = this.qB, qt = 0, qh = 0;
      q[qt++] = x; q[qt++] = y; q[qt++] = z; q[qt++] = v0;
      const DX = [1, -1, 0, 0, 0, 0], DY = [0, 0, 1, -1, 0, 0], DZ = [0, 0, 0, 0, 1, -1];
      let guard = 0;
      while (qh < qt) {
        const px = q[qh], py = q[qh + 1], pz = q[qh + 2], pv = q[qh + 3]; qh += 4;
        if (++guard > 2000000) break;
        for (let d = 0; d < 6; d++) {
          const nx = px + DX[d], ny = py + DY[d], nz = pz + DZ[d];
          if (ny < 0 || ny >= VR.MAXY) continue;
          const n = this.col(nx >> 4, nz >> 4); if (!n || ny >= n.H) continue;   // above the storage: open daylight, depends on nothing
          const ni = (ny << 8) | ((nz & 15) << 4) | (nx & 15);
          const nv = (n.light[ni] >> shift) & 15;
          if (!nv) continue;
          const dependent = nv < pv || (ch === 0 && d === 3 && pv === 15 && nv === 15);
          if (dependent) {
            // emitters keep their own emission
            const e = ch === 0 ? 0 : (R.T.emit[n.blocks[ni]] >> shift) & 15;
            n.light[ni] = (n.light[ni] & mask) | (e << shift);
            this._touch(n, nx, ny, nz);
            if (e) seeds.push(nx, ny, nz);
            if (qt + 4 >= q.length) q = this.qB = this._grow(q);
            q[qt++] = nx; q[qt++] = ny; q[qt++] = nz; q[qt++] = nv;
          } else if (nv >= pv) {
            seeds.push(nx, ny, nz);
          }
        }
      }
      this.qB = q;
    }
    flushChanged() {
      if (!this.changed.size) return;
      const SC = VR.SECS;
      for (const v of this.changed) {
        const key = Math.floor(v / SC), sy = v - key * SC;
        const c = this.cols.get(key); if (!c) continue;
        const s = c.sec[sy]; if (!s) continue; s.dirty = true; s.ver++;
      }
      this.changed.clear();
    }
  }
  // Ferne schlicht: inside D chunks full detail, beyond D + 1 plain, in the band between it keeps what it has
  World.LGT_D = 3;
  World.lgtWant = (dist, cur, lod) => (lod === 1 ? 2 : dist > World.LGT_D + 1 ? 1 : dist < World.LGT_D ? 0 : Math.min(1, cur | 0));
  World.lodWant = (dist, cur, D) => (!D ? 0 : dist > D + 1 ? 1 : dist < D ? 0 : (cur | 0));
  // D by the view: off below 10 chunks (Very Low … Balanced's small views never change), then 40 % of the view, 5 … 12
  World.farD = (rd) => (rd < 10 ? 0 : Math.min(12, Math.max(5, Math.round(rd * 0.4))));
  VR.World = World;
})(VR);

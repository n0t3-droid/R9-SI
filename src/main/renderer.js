// ============================================================================
// Renderer: arena-allocated section meshes, multi-draw, cave+frustum culling,
// shadow map, HDR scene, sky with cosmic layer, water refraction, clouds,
// particles, voxel models, decals, bloom / god rays / ACES / FXAA, dynamic res.
// ============================================================================
(function (VR) {
  'use strict';
  const GL = VR.GL, S = VR.SHADERS, mat4 = VR.mat4;
  const VSTRIDE = 16;
  // Innenraum-Detail (v0.56.9): the mini-voxel pieces under a roof keep their detail within k × the detail distance
  // (at least 12 blocks), their boxes beyond, and cast nothing into the sun's map. 1 = as before — the default: on the
  // owner's APU it bought about a millisecond in his town at Ultra (/kosten, 27 Nov 2026), within the noise; /kosten vxin
  // measures it on any card (k 0.4)
  VR.VxIn = VR.VxIn || { k: 1 };

  // ----------------------------------------------------------------- arena allocator
  class Arena {
    constructor(gl, capVerts, ib) {
      this.gl = gl; this.cap = capVerts;
      this.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, capVerts * VSTRIDE, gl.DYNAMIC_DRAW);
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 16, 0);
      for (let i = 1; i <= 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribIPointer(i, 1, gl.UNSIGNED_SHORT, 16, 4 + i * 2); }
      if (ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);   // Viereck-Index: the shared quad indices (part of the VAO's state)
      gl.bindVertexArray(null);
      this.free = [[0, capVerts]];
      this.used = 0;
    }
    alloc(n) {
      const f = this.free;
      for (let i = 0; i < f.length; i++) {
        const b = f[i];
        if (b[1] >= n) {
          const off = b[0];
          if (b[1] === n) f.splice(i, 1); else { b[0] += n; b[1] -= n; }
          this.used += n;
          return off;
        }
      }
      return -1;
    }
    release(off, n) {
      const f = this.free;
      this.used -= n;
      let lo = 0, hi = f.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (f[m][0] < off) lo = m + 1; else hi = m; }
      f.splice(lo, 0, [off, n]);
      // coalesce with next / prev
      if (lo + 1 < f.length && f[lo][0] + f[lo][1] === f[lo + 1][0]) { f[lo][1] += f[lo + 1][1]; f.splice(lo + 1, 1); }
      if (lo > 0 && f[lo - 1][0] + f[lo - 1][1] === f[lo][0]) { f[lo - 1][1] += f[lo][1]; f.splice(lo, 1); }
    }
  }

  // ----------------------------------------------------------------- renderer
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = this.gl = GL.init(canvas);
      if (!gl) throw new Error('WebGL2 is not available on this device/browser.');
      this.multi = !!GL.ext.multiDraw;
      this.idx = Renderer.IDX !== false;   // Viereck-Index (quadIB): the world asks the workers for quads (world.quads)
      this.hdr = !!(GL.ext.cbf || GL.ext.cbhf);
      this.arenas = [];
      this.arenaSize = 1 << 21; // 2M vertices = 32 MB
      this.proj = mat4.create(); this.view = mat4.create(); this.viewProj = mat4.create(); this.invViewProj = mat4.create();
      this.planes = new Float32Array(24);
      this.shadowPlanes = new Float32Array(24);
      this.shadowMat = mat4.create(); this.shadowBase = mat4.create(); this.shadowCam = [0, 0, 0];
      this.frameNo = 0;
      this.stats = { draws: 0, tris: 0, sections: 0, shadowDraws: 0, ms: 0 };
      this.q = { scale: 1, shadows: 2048, shadowDist: 64, bloom: true, rays: true, fxaa: true, clouds: 2, water: 2, bevel: 1, particles: 1, renderDist: 10, magic: 0.8, matTier: 0 };
      this.visList = []; this.visDirty = true; this.visKey = '';
      this.propSecs = new Set(); this.propM = undefined;   // t-smooth: the sections with prop anchors; the prop models (propInit)
      this.firsts = new Int32Array(512); this.counts = new Int32Array(512); this.origins = new Float32Array(512 * 4);
      this.tmpM = mat4.create(); this.tmpM2 = mat4.create();
    }

    // ------------------------------------------------ setup
    init(tex) {
      const gl = this.gl;
      this.layers = tex.layers;
      // texture arrays
      const mk = (levels, srgb) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, tex.levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, tex.size, tex.size, tex.layers);
        for (let lv = 0; lv < tex.levels; lv++) { const n = tex.size >> lv; gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, lv, 0, 0, 0, n, n, tex.layers, gl.RGBA, gl.UNSIGNED_BYTE, levels[lv]); }
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
        return t;
      };
      this.texAlbedo = mk(tex.albedo, true);
      this.texMaterial = mk(tex.material);
      this.setAniso(4);
      // noise
      this.texNoise = GL.tex2D(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { data: tex.noise, wrap: gl.REPEAT, filter: gl.LINEAR });
      // the average luminance per texture layer (64 × 64, R32F) for recoloured blocks (B1 „🎨 Aussehen", looks.js) —
      // filled by the game for the layers a look uses; never part of the cached textures
      this.texAvgLum = GL.tex2D(64, 64, gl.R32F, gl.RED, gl.FLOAT, { data: new Float32Array(4096).fill(0.5), filter: gl.NEAREST });
      // F2: the material family of every texture layer (tex_mat.js), one byte per layer, one row: the detail layer and the
      // material response read it (padded to 4 bytes: the upload's row alignment)
      const famBytes = new Uint8Array((tex.layers + 3) & ~3);
      if (VR.R && VR.R.texNames && VR.matFamilies && VR.R.texNames.length === tex.layers) famBytes.set(VR.matFamilies(VR.R.texNames));
      this.texFam = GL.tex2D(tex.layers, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: famBytes, wrap: gl.CLAMP_TO_EDGE, filter: gl.NEAREST });
      // t-material: the PBR-lite material table (tex_pbr.js), four bytes a layer: metal, clear coat, roughness scale, flags
      const pbrBytes = new Uint8Array(tex.layers * 4).fill(0); for (let l = 0; l < tex.layers; l++) pbrBytes[l * 4 + 2] = 128;
      if (VR.R && VR.R.texNames && VR.PBR && VR.R.texNames.length === tex.layers) pbrBytes.set(VR.PBR.row(VR.R.texNames).subarray(0, tex.layers * 4));
      this.texPbr = GL.tex2D(tex.layers, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { data: pbrBytes, wrap: gl.CLAMP_TO_EDGE, filter: gl.NEAREST });
      // t-material · hero textures (tex_hi.js): the table (a layer's hero + 1) all 0 and a one-texel set until the 64 × 64 set
      // comes from the worker or the cache (uploadTexHi) — the TEXHI programs then read it; the others never bind it
      this.texHiMap = GL.tex2D(tex.layers, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: new Uint8Array((tex.layers + 3) & ~3), wrap: gl.CLAMP_TO_EDGE, filter: gl.NEAREST });
      this.texHiAlb = this.texHiArray({ size: 1, levels: 1, layers: 1, albedo: [new Uint8Array([128, 128, 128, 0])] }, 'albedo', true);
      this.texHiMat = this.texHiArray({ size: 1, levels: 1, layers: 1, material: [new Uint8Array([128, 128, 217, 0])] }, 'material', false);
      this.texHiN = 0;
      // height texture for precipitation occlusion (128x128 R8)
      this.heightData = new Uint8Array(128 * 128);
      this.texHeights = GL.tex2D(128, 128, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: this.heightData, filter: gl.NEAREST });
      this.buildPrograms();
      this.buildStatic();
      this.initPuffs();
      // origins UBO
      if (this.multi) {
        this.ubo = gl.createBuffer();
        gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo);
        gl.bufferData(gl.UNIFORM_BUFFER, 512 * 16, gl.DYNAMIC_DRAW);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
      }
      this.emptyVAO = gl.createVertexArray();
      this.resize(true);
    }
    setAvgLum(table) {
      const gl = this.gl; if (!this.texAvgLum || !table) return;
      gl.bindTexture(gl.TEXTURE_2D, this.texAvgLum);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RED, gl.FLOAT, table);
    }
    setAniso(level) {
      this.anisoLevel = level;   // (F10: a texture set swapped in later gets the same)
      const gl = this.gl, ext = GL.ext.aniso;
      if (!ext) return;
      const mx = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      for (const t of [this.texAlbedo, this.texMaterial].concat(this.texHiN ? [this.texHiAlb, this.texHiMat] : [])) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(mx, level)); }
    }
    // t-material · hero textures: one array of the 64 × 64 set (or the one-texel stand-in), filtered as the block textures
    texHiArray(tex, which, srgb, empty) {
      const gl = this.gl, t = gl.createTexture(), lv = tex[which];
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, tex.levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, tex.size, tex.size, tex.layers);
      if (!empty) for (let i = 0; i < tex.levels; i++) { const n = tex.size >> i; gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, 0, n, n, tex.layers, gl.RGBA, gl.UNSIGNED_BYTE, lv[i]); }
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, tex.levels > 1 ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      return t;
    }
    // the 64 × 64 set from the worker or the cache: its arrays replace the stand-in, the table names each hero's layer
    texHiOk(tex) { const R = VR.R; return !!(this.gl && tex && tex.type === 'texhi' && VR.TexHi && R && R.texNames && R.texNames.length === this.layers && this.texHiMap); }
    uploadTexHi(tex) {
      if (!this.texHiOk(tex)) return false;
      this.texHiTok = (this.texHiTok || 0) + 1;   // (e-engine: a queued set still on its way is dropped)
      return this.applyTexHi(tex, this.texHiArray(tex, 'albedo', true), this.texHiArray(tex, 'material', false));
    }
    // e-engine: the set through the world's upload queue in parts (as queueTextures: ~9 MB in one call held the page —
    // seconds behind a busy GPU process here, a hitch on a GPU that shares the system memory), swapped in when complete
    queueTexHi(tex, Q, done) {
      if (!this.texHiOk(tex)) return false;
      const gl = this.gl, R = this, tok = this.texHiTok = (this.texHiTok || 0) + 1, L = tex.layers, N = tex.size, lvls = [tex.albedo, tex.material];
      let made = null, a = 0, lv = 0, z = 0, bytes = 0;
      for (let l = 0; l < tex.levels; l++) bytes += 2 * (N >> l) * (N >> l) * 4 * L;
      const step = (max) => {
        if (!made) made = [R.texHiArray(tex, 'albedo', true, true), R.texHiArray(tex, 'material', false, true)];
        let wrote = 0;
        while (a < 2) {
          const n = N >> lv, per = n * n * 4;
          let k = Math.min(L - z, Math.floor((max - wrote) / per));
          if (k <= 0) { if (wrote || max < per * 0.25) break; k = 1; }   // (one layer at least)
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, made[a]);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, lv, 0, 0, z, n, n, k, gl.RGBA, gl.UNSIGNED_BYTE, lvls[a][lv], z * per);
          z += k; wrote += k * per;
          if (z >= L) { z = 0; lv++; if (lv >= tex.levels) { lv = 0; a++; } }
        }
        return wrote;
      };
      const commit = () => { const m = made; made = null; if (R.applyTexHi(tex, m[0], m[1]) && done) done(); };
      Q.push({ prio: -1, x: 0, z: 0, bytes, alive: () => R.texHiTok === tok, step, commit,
        abort: () => {
          if (R.texHiTok === tok) { while (a < 2) step(Infinity); commit(); return; }   // (not replaced: finished at once)
          if (made) { gl.deleteTexture(made[0]); gl.deleteTexture(made[1]); made = null; }
        } });
      return true;
    }
    applyTexHi(tex, alb, mat) {
      const gl = this.gl, R = VR.R, HI = VR.TexHi;
      gl.deleteTexture(this.texHiAlb); gl.deleteTexture(this.texHiMat);
      this.texHiAlb = alb; this.texHiMat = mat; this.texHiN = tex.layers;
      const map = new Uint8Array((this.layers + 3) & ~3); map.set(HI.map(R.texNames, tex.names));
      gl.bindTexture(gl.TEXTURE_2D, this.texHiMap); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.layers, 1, gl.RED, gl.UNSIGNED_BYTE, map);
      this.texHiBytes = HI.bytes(tex.layers);
      if (this.anisoLevel) this.setAniso(this.anisoLevel);
      return true;
    }
    // e-engine: the batch is compiled without waiting for each program (GL.deferred: its status at its first use)
    buildPrograms() {
      const G = VR.GL, was = G.deferred;
      G.deferred = true;
      try { this.buildProgramsNow(); } finally { G.deferred = was; }
    }
    buildProgramsNow() {
      if (VR.Light2) { VR.Light2.use(this.q); this.l2Key = VR.Light2.key ? VR.Light2.key(this.q) : ''; if (VR.GL && !VR.GL.defineHook) VR.GL.defineHook = VR.Light2.hook; }   // (t-light2: its switches are defines, light2.js)
      if (VR.Sky3) { VR.Sky3.use(this.q); this.s3Key = VR.Sky3.key(this.q); }
      if (VR.LField) { VR.LField.use(this.q); this.lfKey = VR.LField.key(this.q); }   // (v-light: Lichtpfützen is a define, lightfield.js)
      if (VR.Look) { VR.Look.use(this.q); this.lvKey = VR.Look.key(this.q); }   // (v-look: the film look's switches are composite defines, look.js)   // (t-sky3: the sky's switches are defines too, sky3.js — its hook follows the light's)
      const md = this.multi ? ['MULTIDRAW'] : [];
      const sh = (this.q.shadows ? ['SHADOWS'] : []).concat(this.q.hshadow ? ['HSHADOW'] : []).concat(this.q.lite ? ['LITE'] : []).concat(this.q.motion ? ['MOTION'] : []).concat(this.q.cloudShadow ? ['CLOUDSH'] : []);   // LITE: flat materials, no normal map / specular / macro noise (very low PCs) · MOTION (t-motion): the wind in everything (wind.js; off on Very Low) · CLOUDSH (t-motion): the clouds' shadows (Balanced+)
      const P = this.P = {};
      const bindUBO = (p) => GL.onReady(p, (q) => { if (this.multi) { const gl = this.gl; const bi = gl.getUniformBlockIndex(q.p, 'Origins'); if (bi !== 0xffffffff && bi !== -1) gl.uniformBlockBinding(q.p, bi, 0); } });   // (e-engine: when the program is ready)
      // FADE: the chunk terrain programs dither a column's sections in over 300 ms (the ship programs stay whole)
      const pb = VR.PBR ? VR.PBR.defines(this.q) : [];   // t-material: PBR (tier ≥ 1), SSR (tier 2); none on the lite look (Very Low)
      const th = this.q.texHi && !this.q.lite ? ['TEXHI'] : [];   // t-material · hero textures (Balanced and up; never Very Low)
      // f-stipple (R50-08): SOFTFADE — the turning dither the TSR resolves, a near column's growth; Very Low pops (its text as before)
      const sf = this.q.lite ? [] : ['SOFTFADE'];
      P.opaque = bindUBO(GL.program(S.TERRAIN_VS, S.TERRAIN_FS, 'terrain', [...md, ...sh, 'FADE', ...pb, ...th, ...sf]));
      P.cutout = bindUBO(GL.program(S.TERRAIN_VS, S.TERRAIN_FS, 'terrainCut', [...md, ...sh, 'CUTOUT', 'FADE'].concat(this.q.zPre ? ['ZINV'] : [], pb, th, sf)));   // (F10 · zPre: invariant positions)
      P.trans = bindUBO(GL.program(S.TERRAIN_VS, S.TRANS_FS, 'trans', [...md, ...sh, 'FADE', ...pb, ...sf]));
      P.shipOpaque = GL.program(S.TERRAIN_VS, S.TERRAIN_FS, 'shipOpaque', [...sh, 'MODEL', ...pb.filter(d => d !== 'SSR')]);
      P.shipCutout = GL.program(S.TERRAIN_VS, S.TERRAIN_FS, 'shipCutout', [...sh, 'MODEL', 'CUTOUT', ...pb.filter(d => d !== 'SSR')]);
      P.shipTrans = GL.program(S.TERRAIN_VS, S.TRANS_FS, 'shipTrans', [...sh, 'MODEL', ...pb.filter(d => d !== 'SSR')]);
      P.shadow = bindUBO(GL.program(S.SHADOW_VS, S.SHADOW_FS, 'shadow', [...md]));
      P.shadowCut = bindUBO(GL.program(S.SHADOW_VS, S.SHADOW_FS, 'shadowCut', [...md, 'CUTOUT']));
      P.sky = GL.program(S.FS_VS, S.SKY_FS, 'sky', (this.q.lite ? ['LITE'] : []).concat(this.q.wxDrama ? ['WXDRAMA'] : []).concat(this.q.motion ? ['MOTION'] : []));   // LITE: two-octave nebula, no dust (Very Low) · WXDRAMA (t-motion): the storm's side, the bolt, the rainbow
      P.cloud = GL.program(S.CLOUD_VS, S.CLOUD_FS, 'cloud');
      P.puff = GL.program(S.PUFF_VS, S.PUFF_FS, 'puff', this.q.wxDrama ? ['WXDRAMA'] : []);   // t-clouds: cumulus, fog banks, anchors (balanced and above) · WXDRAMA (t-motion): a storm's clouds dark, lit by the bolt
      P.bloomPre = GL.program(S.FS_VS, S.BLOOM_PRE_FS, 'bloomPre');
      P.down = GL.program(S.FS_VS, S.DOWN_FS, 'down');
      P.up = GL.program(S.FS_VS, S.UP_FS, 'up');
      P.rays = GL.program(S.FS_VS, S.RAYS_FS, 'rays');
      P.composite = GL.program(S.FS_VS, S.COMPOSITE_FS, 'composite');
      P.fxaa = GL.program(S.FS_VS, S.FXAA_FS, 'fxaa');
      P.tsr = GL.program(S.FS_VS, S.TSR_FS, 'tsr');
      P.copy = GL.program(S.FS_VS, S.COPY_FS, 'copy');
      P.mesh = GL.program(S.MESH_VS, S.MESH_FS, 'mesh');
      P.vox = GL.program(S.VOX_VS, S.VOX_FS, 'vox', this.q.lite ? undefined : ['APPEAR', 'SOFTFADE']);   // (APPEAR: the soft fade-in of the living world's figures, Low and up — lifekit.js VR.Appear; SOFTFADE: its threshold the terrain's turning grain)
      P.voxInst = GL.program(S.VOX_VS, S.VOX_FS, 'voxInst', ['INST']);   // (the Baustelle's scaffold: one mesh, many instances)
      P.part = GL.program(S.PART_VS, S.PART_FS, 'part');
      P.line = GL.program(S.LINE_VS, S.LINE_FS, 'line');
      P.rain = GL.program(S.RAIN_VS, S.RAIN_FS, 'rain', this.q.wxDrama ? ['WXDRAMA'] : []);   // (t-motion: the rain blown sideways in sheets)
      P.decal = GL.program(S.DECAL_VS, S.DECAL_FS, 'decal');
      P.lod = GL.program(S.LOD_VS, S.LOD_FS, 'lod', this.q.lite ? [] : ['SOFTFADE']);   // (f-stipple: the far tiles' cut turns with the chunks' dither)
      // (the smooth props' programs are compiled on their first use, propProgram: Very Low never compiles them)
    }
    rebuildShadowPrograms() { this.buildPrograms(); }
    // F10 · zPre: the cut-out layer's depth prepass program — the terrain shader cut after its alpha test (ZPRE), with the
    // colour pass's defines (ZINV: both place their fragments alike); made on first use, dropped with P
    zProgram() {
      const P = this.P;
      if (P.cutZ) return P.cutZ;
      const md = this.multi ? ['MULTIDRAW'] : [], sh = (this.q.shadows ? ['SHADOWS'] : []).concat(this.q.hshadow ? ['HSHADOW'] : []).concat(this.q.lite ? ['LITE'] : []).concat(this.q.motion ? ['MOTION'] : []).concat(this.q.cloudShadow ? ['CLOUDSH'] : []);   // (t-motion: the colour pass's MOTION too — the same displaced fragments)
      const p = GL.program(S.TERRAIN_VS, S.TERRAIN_FS, 'terrainCutZ', [...md, ...sh, 'CUTOUT', 'FADE', 'ZINV', 'ZPRE', ...(this.q.lite ? [] : ['SOFTFADE'])]);   // (f-stipple2: the colour pass's fade, growth and cut)
      GL.onReady(p, (q) => { if (this.multi) { const gl = this.gl, bi = gl.getUniformBlockIndex(q.p, 'Origins'); if (bi !== 0xffffffff && bi !== -1) gl.uniformBlockBinding(q.p, bi, 0); } });   // (e-engine: when ready)
      return (P.cutZ = p);
    }
    // e-engine: the programs the first frames of play compile on their first use (the depth prepass; the smooth props' and
    // furniture's, never on Very Low's lite look) asked for while the world loads — compiled side by side with the loading
    // (GL.deferred: checked at their first use, where they were made before), so the first frame does not wait for them
    warmPrograms() {
      if (!this.P || this.warmedP === this.P) return;
      this.warmedP = this.P;
      const was = GL.deferred; GL.deferred = true;
      try {
        if (this.q.zPre) this.zProgram();
        if (!this.q.lite) { this.propProgram(false); this.furnProgram(false); if (this.q.shadows) { this.propProgram(true); this.furnProgram(true); } }
      } finally { GL.deferred = was; }
    }
    // F10 · zPre: the cut-out layer's depth first (leaves, grass, flowers, fences: alpha-tested, so a GPU cannot reject their
    // hidden fragments before it shades them) with the colour writes off; render() then draws the layer with depth writes off
    // and LEQUAL — the full shader runs for the nearest texel only. count (a test): the colour on, adding 1/255 a fragment
    zPrepass(list, E, camPos, count) {
      const gl = this.gl, p = this.zProgram();
      gl.useProgram(p.p);
      this.common(p, E);
      this.bindTerrainTextures(p);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
      gl.uniform3i(p.u.u_camInt, this.camInt[0], this.camInt[1], this.camInt[2]);
      if (p.u.u_wind) gl.uniform1f(p.u.u_wind, E.wind); if (p.u.u_windDir && E.windDir) gl.uniform2f(p.u.u_windDir, E.windDir[0], E.windDir[1]); if (p.u.u_gust) gl.uniform1f(p.u.u_gust, E.gust || 0);
      if (p.u.u_mipScale) gl.uniform1f(p.u.u_mipScale, VR.Stream.mipK(!!this.jit, VR.Stream.softOk(this.drawGap), this.w / this.W, !!this.q.lite));   // (f-stipple2)   // (as the colour pass: the same mip, the same alpha)
      if (p.u.u_shadowMat) gl.uniformMatrix4fv(p.u.u_shadowMat, false, this.shadowMat);
      gl.disable(gl.CULL_FACE);
      if (count) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } else gl.colorMask(false, false, false, false);
      const d0 = this.stats.draws;
      this.drawSections(list, 1, p, camPos, this.planes, false);
      if (count) gl.disable(gl.BLEND); else gl.colorMask(true, true, true, true);
      gl.enable(gl.CULL_FACE);
      this.stats.zpreDraws = this.stats.draws - d0;
    }
    // test hook (test/ipu.mjs, renderer.zCount): the cut-out layer's fragment work in this frame's view — how many of its
    // fragments reach the full shader in one pass (each one that passes the depth test as the layer is drawn) and after the
    // prepass (only those at the nearest depth), counted into a scratch target that starts from the opaque pass's depth
    zCountPass(list, E, camPos) {
      const gl = this.gl, w = this.w, h = this.h;
      let z = this.zc;
      if (!z || z.w !== w || z.h !== h) {
        if (z) { gl.deleteFramebuffer(z.fb); gl.deleteTexture(z.col); gl.deleteTexture(z.depth); }
        const col = GL.tex2D(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { filter: gl.NEAREST }), depth = GL.tex2D(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
        z = this.zc = { w, h, col, depth, fb: GL.fbo([col], depth), px: new Uint8Array(w * h * 4) };
      }
      const run = (pre) => {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sceneFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, z.fb);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, z.fb); gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.depthMask(true);
        if (pre) { this.zPrepass(list, E, camPos); gl.depthMask(false); }
        this.zPrepass(list, E, camPos, true);
        gl.depthMask(true);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, z.px);
        let n = 0; for (let i = 0; i < z.px.length; i += 4) n += z.px[i];
        return n;
      };
      this.stats.zCount = { one: run(false), pre: run(true), px: w * h };
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB); gl.viewport(0, 0, w, h);
    }
    // F-Far: the far programs, made when ring 1 first needs them (Very Low … Balanced never compile them): 'form' = ring 1,
    // 'lodFar' = the horizon tiles cut by ring 1 too. A failed compile answers null (the caller draws nothing then).
    farProgram(name) {
      const P = this.P, k = 'far_' + name;
      if (P[k] !== undefined) return P[k];
      try { P[k] = GL.program(S.LOD_VS, S.LOD_FS, name, [name === 'form' ? 'FORM' : 'FAR1'].concat(this.q.lite ? [] : ['SOFTFADE'])); } catch (e) { console.error(e); P[k] = null; }
      return P[k];
    }

    // ------------------------------------------------ heightmap shadows (see hShadow in the shaders)
    ensureHmap() {
      if (this.hmapTex) return;
      const gl = this.gl;
      this.hmapTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.hmapTex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, 1024, 1024);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 1024, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(1024 * 1024 * 2));
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      this.hmapOwner = new Map(); this.hmapZero = new Uint8Array(512); this.hTop = 0; this.hmapWorld = null;
    }
    // stream changed columns into the texture (a 16×16 patch each); texel = world x,z & 1023
    updateHmap(world) {
      if (!this.q.hshadow || !world) return;
      this.ensureHmap();
      const gl = this.gl;
      if (this.hmapWorld !== world) { // a new world: every slot is stale
        this.hmapWorld = world; this.hmapOwner.clear(); this.hTop = 0;
        for (const k of world.cols.keys()) world.shDirty.add(k);
        gl.bindTexture(gl.TEXTURE_2D, this.hmapTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 1024, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(1024 * 1024 * 2));
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      }
      if (!world.shDirty.size && !world.shGone.size) return;
      gl.bindTexture(gl.TEXTURE_2D, this.hmapTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      let n = 0;
      const slot = (cx, cz) => (cx & 63) | ((cz & 63) << 6);
      for (const k of world.shGone) {
        world.shGone.delete(k);
        const cx = Math.floor(k / 65536) - 32768, cz = (k % 65536) - 32768, sl = slot(cx, cz);
        if (this.hmapOwner.get(sl) !== k) continue; // the slot already holds a newer column
        this.hmapOwner.delete(sl);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (cx * 16) & 1023, (cz * 16) & 1023, 16, 16, gl.RG, gl.UNSIGNED_BYTE, this.hmapZero);
        if (++n >= 48) break;
      }
      let top = this.hTop;
      for (const k of world.shDirty) {
        world.shDirty.delete(k);
        const c = world.cols.get(k); if (!c || !c.ready) continue;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (c.cx * 16) & 1023, (c.cz * 16) & 1023, 16, 16, gl.RG, gl.UNSIGNED_BYTE, c.sh);
        this.hmapOwner.set(slot(c.cx, c.cz), k);
        let m = 0; for (let i = 0; i < 512; i += 2) if (c.sh[i] > m) m = c.sh[i];
        if (m > top) top = m;
        if (++n >= 96) break;
      }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      this.hTop = top; world.shTop = top;
    }

    buildStatic() {
      const gl = this.gl;
      // cloud cube (36 verts: corner + normal)
      const cube = [];
      const F = [[[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 0, 0], [0, 1, 1], [0, 1, 0]]],
      [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [0, 1, 0], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 0], [1, 0, 1], [0, 0, 1]]],
      [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 0], [1, 1, 0], [1, 0, 0]]]];
      for (const [n, vs] of F) for (const v of vs) cube.push(v[0], v[1], v[2], n[0], n[1], n[2]);
      this.cloudVBO = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudVBO); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW);
      this.cloudInst = gl.createBuffer();
      this.cloudVAO = gl.createVertexArray(); gl.bindVertexArray(this.cloudVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudVBO);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudInst);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(2, 1);
      gl.bindVertexArray(null);
      this.cloudCount = 0; this.cloudKey = '';
      // particle quad + instance buffer
      this.partVBO = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
      this.partInst = gl.createBuffer(); this.partCap = 4096; this.partData = new Float32Array(this.partCap * 14);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partInst); gl.bufferData(gl.ARRAY_BUFFER, this.partData.byteLength, gl.DYNAMIC_DRAW);
      this.partVAO = gl.createVertexArray(); gl.bindVertexArray(this.partVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partInst);
      const pst = 14 * 4;
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, pst, 0); gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, pst, 16); gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, pst, 32); gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, pst, 48); gl.vertexAttribDivisor(4, 1);
      gl.bindVertexArray(null);
      // rain: seeds × quad
      const nR = 6000, seeds = new Float32Array(nR * 3);
      for (let i = 0; i < nR; i++) { seeds[i * 3] = Math.random(); seeds[i * 3 + 1] = Math.random(); seeds[i * 3 + 2] = Math.random(); }
      this.rainCount = nR;
      this.rainSeed = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.rainSeed); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      this.rainVAO = gl.createVertexArray(); gl.bindVertexArray(this.rainVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.rainSeed); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.vertexAttribDivisor(0, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 8, 0);
      gl.bindVertexArray(null);
      // lines (outline box)
      this.lineVBO = gl.createBuffer(); this.lineVAO = gl.createVertexArray();
      gl.bindVertexArray(this.lineVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO); gl.bufferData(gl.ARRAY_BUFFER, 4096 * 12, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
      gl.bindVertexArray(null);
      // decal quads (pos3 uv2)
      this.decalVBO = gl.createBuffer(); this.decalVAO = gl.createVertexArray();
      gl.bindVertexArray(this.decalVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.decalVBO); gl.bufferData(gl.ARRAY_BUFFER, 1024 * 20, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      gl.bindVertexArray(null);
    }

    // ------------------------------------------------ framebuffers
    resize(force) {
      const gl = this.gl;
      const dpr = Math.min(window.devicePixelRatio || 1, this.q.maxDpr || 1.5);
      let W = Math.max(2, Math.floor(this.canvas.clientWidth * dpr)), H = Math.max(2, Math.floor(this.canvas.clientHeight * dpr));
      // F10 · dprLite (ipu.js backing): never larger than the physical screen; on Ultra · Leicht at most 1920 × 1080 worth of pixels
      if (this.q.dprLite && VR.IPU) { const sc = window.screen || {}, b = VR.IPU.backing(this.canvas.clientWidth, this.canvas.clientHeight, window.devicePixelRatio || 1, this.q.maxDpr || 1.5, sc.width, sc.height, true, !!this.q.dprCap, this._bk || (this._bk = {})); W = b.W; H = b.H; }
      if (this.capK) { W = Math.floor(W * this.capK); H = Math.floor(H * this.capK); }   // (t-first · 📷: the photo's frame at k × the screen)
      const sc = this.capK ? 1 : this.q.scale;
      const w = Math.max(2, Math.floor(W * sc)), h = Math.max(2, Math.floor(H * sc));
      if (!force && W === this.W && H === this.H && w === this.w && h === this.h) return;
      // only touch the canvas when its size really changes: re-assigning width/height reallocates the drawing buffer
      if (this.canvas.width !== W) this.canvas.width = W;
      if (this.canvas.height !== H) this.canvas.height = H;
      this.W = W; this.H = H; this.w = w; this.h = h;
      const del = (k) => { if (this[k]) { if (this[k] instanceof WebGLFramebuffer) gl.deleteFramebuffer(this[k]); else gl.deleteTexture(this[k]); this[k] = null; } };
      for (const k of ['sceneFB', 'sceneCol', 'sceneDepth', 'copyFB', 'copyCol', 'copyDepth', 'ldrFB', 'ldrTex', 'raysFB', 'raysTex']) del(k);
      // the upscaler's history is kept at screen size: it survives changes of the internal resolution
      const outChanged = this.histW !== W || this.histH !== H || !this.q.tsr || force;
      if (outChanged) for (const k of ['histFB0', 'histTex0', 'histFB1', 'histTex1']) del(k);
      if (this.bloom) for (const b of this.bloom) { gl.deleteFramebuffer(b.fb); gl.deleteTexture(b.tex); }
      const cfmt = this.hdr ? gl.RGBA16F : gl.RGBA8, ctype = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      // F10 · hdrLite: the scene colour, its copy, the bloom chain and the rays in R11F_G11F_B10F (ipu.js; the TSR history
      // below keeps cfmt: it is fed back every frame)
      this._sf = null; const sf = this.sceneFmt().gl;
      this.sceneCol = GL.tex2D(w, h, sf[0], sf[1], sf[2], {});
      this.sceneDepth = GL.tex2D(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
      this.sceneFB = GL.fbo([this.sceneCol], this.sceneDepth);
      if (!this.sceneFB && this.capK) { this.capFail = true; return; }   // (t-first · 📷: too big for this GPU — the photo is refused, the formats stay)
      if (!this.sceneFB && this._sf.name === 'R11F_G11F_B10F') { GL.r11 = false; return this.resize(true); }   // (F10: refused after all → RGBA16F)
      if (!this.sceneFB && this.hdr) { this.hdr = false; return this.resize(true); }
      this.copyCol = GL.tex2D(w, h, sf[0], sf[1], sf[2], {});
      this.copyDepth = GL.tex2D(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
      this.copyFB = GL.fbo([this.copyCol], this.copyDepth);
      this.ldrTex = GL.tex2D(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, {});
      this.ldrFB = GL.fbo([this.ldrTex]);
      // R9 Super Resolution: two full-size history images, written in turn
      if (this.q.tsr && !this.histFB0) {
        this.histTex0 = GL.tex2D(W, H, cfmt, gl.RGBA, ctype, {}); this.histFB0 = GL.fbo([this.histTex0]);
        this.histTex1 = GL.tex2D(W, H, cfmt, gl.RGBA, ctype, {}); this.histFB1 = GL.fbo([this.histTex1]);
        if (!this.histFB0 || !this.histFB1) this.q.tsr = false;
        this.histW = W; this.histH = H; this.tsrReset = true;
      }
      // bloom chain (half res and below)
      this.bloom = [];
      let bw = Math.max(1, w >> 1), bh = Math.max(1, h >> 1);
      for (let i = 0; i < 5; i++) {
        const t = GL.tex2D(bw, bh, sf[0], sf[1], sf[2], {});
        this.bloom.push({ tex: t, fb: GL.fbo([t]), w: bw, h: bh });
        bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
      }
      const rw = Math.max(1, w >> 2), rh = Math.max(1, h >> 2);
      this.raysTex = GL.tex2D(rw, rh, sf[0], sf[1], sf[2], {}); this.raysFB = GL.fbo([this.raysTex]); this.raysW = rw; this.raysH = rh;
      this.ensureShadowMap();
    }
    // F10 · hdrLite (ipu.js): the scene targets' format { name, bytes, gl: [internal, format, type] } — R11F_G11F_B10F with the
    // switch where the probe passed, else RGBA16F / RGBA8 as before; made once per resize (the mirror and the far cache read it)
    sceneFmt() {
      if (this._sf) return this._sf;
      const gl = this.gl, IPU = VR.IPU, lite = !!(this.q && this.q.hdrLite) && this.hdr;
      const f = IPU ? IPU.colorFormat(this.hdr, lite, lite && IPU.probe(gl, GL.ext)) : { name: this.hdr ? 'RGBA16F' : 'RGBA8', bytes: this.hdr ? 8 : 4 };
      f.gl = f.name === 'R11F_G11F_B10F' ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : this.hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
      if (this.stats) this.stats.sceneFmt = f.name;
      if (this.fc && this.sfLast && this.sfLast !== f.name) this.fcDrop();   // (the far cache is drawn again in the new format)
      this.sfLast = f.name;
      return (this._sf = f);
    }
    ensureShadowMap() {
      const gl = this.gl, size = this.q.shadows;
      if (this.shadowSize === size) return;
      if (this.shadowFB) { gl.deleteFramebuffer(this.shadowFB); gl.deleteTexture(this.shadowTex); this.shadowFB = null; }
      this.shadowSize = size;
      if (!size) return;
      this.shadowTex = GL.tex2D(size, size, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.LINEAR, compare: true });
      this.shadowFB = GL.fbo([], this.shadowTex);
      if (!this.shadowFB) { this.shadowSize = 0; this.q.shadows = 0; }
    }
    // the texture-array layer of a named texture (-1 when it is not loaded): the shader picks layers by number
    texLayer(name) { const R = VR.R, i = R && R.texIndex ? R.texIndex[name] : undefined; return i === undefined ? -1 : i; }
    setQuality(q) {
      this.qBase = Object.assign(this.qBase || {}, q);
      this.applyQ(true);
    }
    // R9 Smart Quality: the game lays temporary overrides (shadow cadence, ray/cloud/VX-detail cuts, a
    // small resolution step) over the chosen settings; the settings themselves stay untouched
    setOverride(o) {
      const prev = JSON.stringify(this.qOver || null), next = JSON.stringify(o || null);
      if (prev === next) return false;
      this.qOver = o ? Object.assign({}, o) : null;
      this.applyQ(false);
      return true;
    }
    applyQ(full) {
      const prevSh = !!this.q.shadows, prevH = !!this.q.hshadow, prevScale = this.q.scale, prevSize = this.q.shadows, prevLite = !!this.q.lite;
      const prevZ = !!this.q.zPre, prevT = !!this.q.texLite;   // (F10 · zPre: its own program define; texLite: the sampler)
      const prevM = !!this.q.motion, prevD = !!this.q.wxDrama, prevC = !!this.q.cloudShadow;   // (t-motion: the MOTION, WXDRAMA and CLOUDSH defines)
      const prevPbr = this.q.pbr | 0, prevHi = !!this.q.texHi;   // (t-material: the gloss tier and the hero textures are program defines)
      Object.assign(this.q, this.qBase || {}, this.qOver || {});
      this.q.ssr = (this.q.pbr | 0) >= 2 && !this.q.lite;   // (t-material: the screen-space mirror comes with gloss tier 2)
      if (!!this.q.shadows !== prevSh || !!this.q.hshadow !== prevH || !!this.q.lite !== prevLite || !!this.q.zPre !== prevZ || !!this.q.motion !== prevM || !!this.q.wxDrama !== prevD || !!this.q.cloudShadow !== prevC || (this.q.pbr | 0) !== prevPbr || !!this.q.texHi !== prevHi) this.buildPrograms();
      if (!!this.q.texLite !== prevT && this.texAlbedo) this.setAniso(this.q.texLite ? 2 : 4);   // (F10 · texLite: anisotropic filtering 4 → 2 — no preset turns it on: plan)
      this.shadowValid = false;
      if (VR.Light2 && VR.Light2.key && VR.Light2.key(this.q) !== this.l2Key) this.buildPrograms();   // (t-light2: the light's switches are program defines)
      else if (VR.Sky3 && VR.Sky3.key(this.q) !== this.s3Key) this.buildPrograms();
      else if (VR.LField && VR.LField.key(this.q) !== this.lfKey) this.buildPrograms();   // (v-light: Lichtpfützen's define)
      else if (VR.Look && VR.Look.key(this.q) !== this.lvKey) { if (this.lvRebuild) this.lvRebuild(); else this.buildPrograms(); }   // (v-look: the film look's switches are the composite's defines: that one program again)   // (t-sky3: the same for the sky's)
      if (full || this.q.shadows !== prevSize) this.ensureShadowMap();
      this.resize(full || this.q.scale !== prevScale);
    }
    // GPU frame time (EXT_disjoint_timer_query_webgl2): tells the smart-quality controller whether the GPU or
    // the main thread is the bottleneck; undefined when the browser does not expose it. With the F3 overlay open
    // (profDetail) every pass gets its own query: GPU-Profil, gpuprof.js — the overlay shows the time per pass.
    gpuTimerBegin() {
      if (!this.prof) this.prof = new VR.GpuProf(this.gl);
      this.prof.begin(!!this.profDetail);
      if (this.prof.total !== undefined) this.gpuMs = this.prof.total;
    }
    gpuPass(name) { if (this.prof) this.prof.mark(name); }
    // the sections of a list the horizon cull did not hide this frame (hzgame.js marks them with its token)
    hzVisible(list) {
      const H = VR.HzGame.hidTok, out = this._hzVis || (this._hzVis = []);
      out.length = 0;
      for (let i = 0; i < list.length; i++) { const s = list[i]; if (s.hzH !== H) out.push(s); }
      return out;
    }
    gpuTimerEnd() { const PS = VR.Pruefstand; if (PS && PS.gpuOn) { this.gpuPass('pruef'); PS.gpuBurn(this.gl, this); } if (this.prof) this.prof.end(); }   // (/prüfstand's GPU load inside the frame's timer)

    // ------------------------------------------------ section meshes
    // Viereck-Index: ONE index buffer for every arena — quad k is 4k 4k+1 4k+2, 4k 4k+2 4k+3 (the old expansion's
    // triangles). A quad mesh at vertex off (a multiple of 4: arena blocks are multiples of 96) draws the elements from
    // byte off·6 (off/4 quads · 6 indices · 4 bytes), count n·1.5. Grown with the biggest arena, re-bound into every VAO.
    quadIB(capVerts) {
      const gl = this.gl;
      if (this._qib && this._qibCap >= capVerts) return this._qib;
      const ib = this._qib || (this._qib = gl.createBuffer()), cap = Math.max(capVerts, this._qibCap || 0);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Renderer.quadIndices(cap >> 2), gl.STATIC_DRAW);
      this._qibCap = cap;
      for (const a of this.arenas) { gl.bindVertexArray(a.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); }
      gl.bindVertexArray(null);
      return ib;
    }
    allocMesh(n) {
      const gl = this.gl;
      const cap = Math.ceil(n / 96) * 96;
      for (const a of this.arenas) { const off = a.alloc(cap); if (off >= 0) return { arena: a, off, cap, count: n }; }
      const a = new Arena(gl, Math.max(this.arenaSize, cap), this.idx ? this.quadIB(Math.max(this.arenaSize, cap)) : null);
      this.arenas.push(a);
      const off = a.alloc(cap);
      return { arena: a, off, cap, count: n };
    }
    uploadSection(sec, col, sy, opaque, cutout, trans, vx, vxFar, props) {
      const gl = this.gl;
      this.propSet(sec, props);
      const data = [opaque, cutout, trans, vx, vxFar];
      if (sec.mesh.length < 5) sec.mesh.push(null, null);
      for (let l = 0; l < 5; l++) {
        const d = data[l];
        const n = d ? d.length >> 3 : 0;
        // (f-stipple, R50-12) a resident detail keeps drawing until the new one is up (vxOld), never the far boxes
        if (l === 3 && sec.mesh[3] && n) { sec.vxOld = true; sec.vxData = d; sec.vxDropped = false; continue; }
        if (sec.mesh[l]) { sec.mesh[l].arena.release(sec.mesh[l].off, sec.mesh[l].cap); sec.mesh[l] = null; }
        if (l === 3) { sec.vxOld = false; sec.vxData = n ? d : null; sec.vxDropped = false; continue; }   // mini-voxel detail stays in RAM; vxResidency uploads it within the detail distance
        if (!n) continue;
        const m = this.allocMesh(n); m.q = !!d.q; m.split = d.split === undefined ? -1 : d.split;   // (Viereck-Index: the worker's quads, world.js marks them; Innenraum-Detail: the quads in the open first)
        gl.bindBuffer(gl.ARRAY_BUFFER, m.arena.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, m.off * VSTRIDE, d);
        sec.mesh[l] = m;
      }
      sec.hasMesh = !!(sec.mesh[0] || sec.mesh[1] || sec.mesh[2] || sec.vxData || sec.mesh[4]);
      sec.transW = this.transWaterOf(trans);   // (F10 · postLite: water or aether among its translucent faces)
      sec.transG = this.transGlassOf(trans);   // (t-material: glass among them — the window panes read the copy on High)
      sec.ox = col.cx * 16; sec.oy = sy * 16; sec.oz = col.cz * 16;
      this.visDirty = true;
      this.nearShadow(sec);
    }
    // ---- F10 · a section's mesh in packets (world.js queues it; the upload scheduler spends the frame's bytes on it).
    // newStage keeps the mesh's layers; stagePart writes up to maxBytes of them in layer order (opaque, cutout, trans,
    // vxFar — whole vertices; a layer takes its arena range on its first packet, a big layer is split across frames);
    // commitStage swaps the staged ranges in once every byte is up — until then the section draws its old mesh (or
    // nothing), never half of a new one; dropStage gives the ranges back (a newer mesh, an unloaded column).
    // The mini-voxel detail (vx) stays in RAM as before (vxResidency) and the prop anchors come with the commit.
    newStage(opaque, cutout, trans, vx, vxFar, props) {
      const d = [opaque || null, cutout || null, trans || null, null, vxFar || null];
      let bytes = 0;
      for (let l = 0; l < 5; l++) if (d[l]) bytes += (d[l].length >> 3) * VSTRIDE;
      return { d, vx: vx || null, props: props || null, m: [null, null, null, null, null], l: 0, o: 0, bytes };
    }
    stagePart(st, maxBytes) {
      const gl = this.gl;
      let done = 0;
      while (st.l < 5) {
        const l = st.l, d = st.d[l], n = d ? d.length >> 3 : 0;
        if (st.o >= n) { st.l++; st.o = 0; continue; }
        const k = Math.min(n - st.o, Math.floor((maxBytes - done) / VSTRIDE));
        if (k <= 0) break;
        if (!st.m[l]) { st.m[l] = this.allocMesh(n); st.m[l].q = !!d.q; st.m[l].split = d.split === undefined ? -1 : d.split; }
        const m = st.m[l];
        gl.bindBuffer(gl.ARRAY_BUFFER, m.arena.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, (m.off + st.o) * VSTRIDE, d, st.o * 8, k * 8);
        st.o += k; done += k * VSTRIDE;
      }
      return done;
    }
    commitStage(st, sec, col, sy) {
      this.propSet(sec, st.props);
      if (sec.mesh.length < 5) sec.mesh.push(null, null);
      const vn = st.vx ? st.vx.length >> 3 : 0;
      for (let l = 0; l < 5; l++) {
        const o = sec.mesh[l];
        // (f-stipple, R50-12) the resident detail draws on until the new detail is up (vxResidency asks for it at once);
        // without new detail it goes now
        if (l === 3) { if (o && vn) { sec.vxOld = true; continue; } sec.vxOld = false; }
        if (o) o.arena.release(o.off, o.cap);
        sec.mesh[l] = st.m[l]; st.m[l] = null;
      }
      sec.vxData = vn ? st.vx : null; sec.vxDropped = false;
      sec.hasMesh = !!(sec.mesh[0] || sec.mesh[1] || sec.mesh[2] || sec.vxData || sec.mesh[4]);
      sec.transW = this.transWaterOf(st.d[2]);   // (F10 · postLite: water or aether among its translucent faces)
      sec.transG = this.transGlassOf(st.d[2]);   // (t-material)
      sec.ox = col.cx * 16; sec.oy = sy * 16; sec.oz = col.cz * 16;
      this.visDirty = true;
      this.nearShadow(sec);
    }
    dropStage(st) {
      for (let l = 0; l < 5; l++) { const m = st.m[l]; if (m) { m.arena.release(m.off, m.cap); st.m[l] = null; } }
      st.l = 5;
    }
    // ---- F10 · what an upload costs on this machine. Once as a world starts: a 1 MB buffer, gl.finish(), then the upload
    // and gl.finish() again (twice; the faster counts) — finish waits for the GPU process and the GPU, so the copy into a
    // GPU that shares the system memory is in the number (the JS call alone returns after a memcpy).
    calibrateUploads() {
      const gl = this.gl;
      if (!gl || !gl.finish || !gl.bufferSubData) return null;
      const N = 1 << 20, data = new Uint8Array(N);
      for (let i = 0; i < N; i += 64) data[i] = i >> 6;   // (not all zeros: no shortcut for a cleared buffer)
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, N, gl.DYNAMIC_DRAW);
      gl.finish();
      let best = Infinity;
      for (let r = 0; r < 2; r++) { const t0 = performance.now(); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); gl.finish(); best = Math.min(best, performance.now() - t0); }
      gl.deleteBuffer(b);
      this.upCal = { ms: Math.max(0.05, best), bytes: N };
      return this.upCal;
    }
    // ---- F10 · the GPU side of the uploads, seen through fences: at the end of a frame that uploaded (and of every 4th
    // frame within 120 frames of the last upload: the base line) a fence; polled at the next frames with
    // clientWaitSync(sync, 0, 0) — timeout 0, never blocking; at most four pending. The lag from the fence to its seen
    // signal and the frame's bytes go to the scheduler's fit (stream.js gpuSample). A settled world sets none.
    upGauge(Q, now) {
      const gl = this.gl;
      if (!Q || !gl || !gl.fenceSync || !gl.clientWaitSync) return;
      const R = this.upRing || (this.upRing = { s: [null, null, null, null], t: new Float64Array(4), b: new Float64Array(4), h: 0, n: 0, quiet: 1e9, k: 0 });
      while (R.n) {
        const i = R.h, st = gl.clientWaitSync(R.s[i], 0, 0);
        if (st === gl.TIMEOUT_EXPIRED) break;
        if (st !== gl.WAIT_FAILED) Q.gpuSample(R.b[i], now - R.t[i]);
        gl.deleteSync(R.s[i]); R.s[i] = null; R.h = (i + 1) & 3; R.n--;
      }
      const L = Q.last, bytes = L && !L.gauged ? L.bytes : 0;   // (this frame's drain, counted once)
      if (L) L.gauged = true;
      R.quiet = bytes > 0 ? 0 : R.quiet + 1;
      if (R.n >= 4 || (bytes <= 0 && (R.quiet > 120 || (++R.k & 3)))) return;
      const i = (R.h + R.n) & 3;
      R.s[i] = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); R.t[i] = now; R.b[i] = bytes; R.n++;
    }
    // ---- F10 · the block look's textures (game.js reloadTextures: Klassisch ↔ Nahtlos, ~20 MB) through the upload queue:
    // new arrays are filled a slice of layers at a time (each mip level of each array) within the frame's bytes, ahead of
    // the sections, and swapped in once complete — the old look draws until then, no block half in one look and half in
    // the other. A newer set aborts this one (its arrays deleted); dropped for any other reason (its world went away) it
    // is finished at once, so the look is never lost.
    queueTextures(tex, Q, done) {
      const gl = this.gl, R = this, tok = this.texTok = (this.texTok || 0) + 1, L = tex.layers, N = tex.size, lvls = [tex.albedo, tex.material];
      let made = null, a = 0, lv = 0, z = 0, bytes = 0;
      for (let l = 0; l < tex.levels; l++) bytes += 2 * (N >> l) * (N >> l) * 4 * L;
      const step = (max) => {
        if (!made) made = [R.texArray(tex, true), R.texArray(tex, false)];
        let wrote = 0;
        while (a < 2) {
          const n = N >> lv, per = n * n * 4;
          let k = Math.min(L - z, Math.floor((max - wrote) / per));
          if (k <= 0) { if (wrote || max < per * 0.25) break; k = 1; }   // (one layer at least: never stuck behind a small budget)
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, made[a]);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, lv, 0, 0, z, n, n, k, gl.RGBA, gl.UNSIGNED_BYTE, lvls[a][lv], z * per);
          z += k; wrote += k * per;
          if (z >= L) { z = 0; lv++; if (lv >= tex.levels) { lv = 0; a++; } }
        }
        return wrote;
      };
      const commit = () => {
        const old = [R.texAlbedo, R.texMaterial];
        R.texAlbedo = made[0]; R.texMaterial = made[1]; made = null;
        gl.deleteTexture(old[0]); gl.deleteTexture(old[1]);
        if (VR.GL.ext && VR.GL.ext.aniso) R.setAniso(R.anisoLevel || 4);
        if (done) done();
      };
      Q.push({ prio: -1, x: 0, z: 0, bytes, alive: () => R.texTok === tok, step, commit,
        abort: () => {
          if (R.texTok === tok) { while (a < 2) step(Infinity); commit(); return; }   // (not replaced: finished at once)
          if (made) { gl.deleteTexture(made[0]); gl.deleteTexture(made[1]); made = null; }
        } });
    }
    // an empty texture array for a texture set, with the block textures' sampling (as init's)
    texArray(tex, srgb) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, tex.levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, tex.size, tex.size, tex.layers);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      return t;
    }
    // ---- F10 · a section's mini-voxel detail through the upload queue (vxResidency asks once per section): packets
    // within the frame's bytes, in place once complete; dropped data (the player went away, a new mesh) aborts it
    queueVx(s, Q) {
      const d = s.vxData, n = d.length >> 3, R = this;
      const it = { x: s.ox + 8, z: s.oz + 8, bytes: n * VSTRIDE, m: null, o: 0,
        alive: () => s.vxData === d && (!s.mesh[3] || s.vxOld),
        step: (max) => {
          const k = Math.min(n - it.o, Math.floor(max / VSTRIDE));
          if (k <= 0) return 0;
          if (!it.m) { it.m = R.allocMesh(n); it.m.q = !!d.q; it.m.split = d.split === undefined ? -1 : d.split; }
          const gl = R.gl;
          gl.bindBuffer(gl.ARRAY_BUFFER, it.m.arena.buf);
          gl.bufferSubData(gl.ARRAY_BUFFER, (it.m.off + it.o) * VSTRIDE, d, it.o * 8, k * 8);
          it.o += k;
          return k * VSTRIDE;
        },
        commit: () => { s.vxQ = null; const o = s.mesh[3]; if (o) o.arena.release(o.off, o.cap); s.mesh[3] = it.m; s.vxOld = false; it.m = null; R.nearShadow(s); },
        abort: () => { if (s.vxQ === it) s.vxQ = null; if (it.m) { it.m.arena.release(it.m.off, it.m.cap); it.m = null; } } };
      s.vxQ = it;
      Q.push(it);
    }
    // a changed section inside the cached shadow map's area: redraw the map next frame
    nearShadow(sec) {
      if (this.sht) { this.shtMark(sec); return; }   // F9 · Schatten-Takt: only the tiles under it
      const c = this.shadowCam; if (!c || this.shadowDirty) return;
      const R = (this.q.shadowDist || 64) + 24;
      if (Math.abs(sec.ox + 8 - c[0]) < R && Math.abs(sec.oz + 8 - c[2]) < R) this.shadowDirty = true;
    }
    freeSection(sec) {
      if (sec.hasMesh) this.nearShadow(sec);
      for (let l = 0; l < sec.mesh.length; l++) if (sec.mesh[l]) { sec.mesh[l].arena.release(sec.mesh[l].off, sec.mesh[l].cap); sec.mesh[l] = null; }
      sec.vxData = null; sec.vxOld = false; sec.transW = false;
      this.propSet(sec, null);
      sec.hasMesh = false; sec.meshed = false;
      this.visDirty = true;
    }
    // VX detail residency: the detailed furniture/facade meshes live on the GPU only for sections inside the detail
    // distance (plus a hysteresis band); beyond it the averaged boxes draw and the data waits in RAM. A few uploads per
    // frame, nearest first, keep the hitches small; video memory stays bounded whatever the town size.
    vxResidency(list, camPos) {
      const D = this.q.vxLod || 48, up2 = D * D, down2 = (D * 1.35 + 8) * (D * 1.35 + 8);
      // the RAM copy is kept within a wider ring; beyond it the data is dropped and the section re-meshes when it comes back
      const keep = D * 1.5 + 16, keep2 = keep * keep, back2 = keep * 0.8 * keep * 0.8;
      let uploads = 0, best = null, bestD = 1e18;
      for (const s of list) {
        if (!s.vxData && !s.mesh[3]) { if (s.vxDropped) { const dx = s.ox + 8 - camPos[0], dy = s.oy + 8 - camPos[1], dz = s.oz + 8 - camPos[2]; if (dx * dx + dy * dy * 0.5 + dz * dz < back2) { s.vxDropped = false; s.dirty = true; } } continue; }
        const dx = s.ox + 8 - camPos[0], dy = s.oy + 8 - camPos[1], dz = s.oz + 8 - camPos[2], d2 = dx * dx + dy * dy * 0.5 + dz * dz;
        if (s.mesh[3]) { if (d2 > down2) { s.mesh[3].arena.release(s.mesh[3].off, s.mesh[3].cap); s.mesh[3] = null; s.vxOld = false; continue; } if (!s.vxOld) continue; }   // (vxOld: a stale detail draws while the new one goes up)
        if (d2 > keep2) { s.vxData = null; s.vxDropped = true; continue; }
        if (d2 < up2) {
          if (this.upQ) { if (!s.vxQ) this.queueVx(s, this.upQ); }   // (F10: the world's upload queue — one budget for everything)
          else if (uploads < 4) { this.uploadVx(s); uploads++; }
          else if (d2 < bestD) { best = s; bestD = d2; }
        }
      }
      if (best && uploads < 6) this.uploadVx(best);
    }
    uploadVx(s) {
      const gl = this.gl, d = s.vxData, n = d.length >> 3;
      const m = this.allocMesh(n); m.q = !!d.q; m.split = d.split === undefined ? -1 : d.split;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.arena.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, m.off * VSTRIDE, d);
      if (s.mesh[3]) s.mesh[3].arena.release(s.mesh[3].off, s.mesh[3].cap);
      s.mesh[3] = m; s.vxOld = false;
      this.nearShadow(s);
    }
    arenaMax() { let c = this.arenaSize; for (const a of this.arenas) c = Math.max(c, a.cap); return c; }
    gpuMemoryMB() { let u = 0; for (const a of this.arenas) u += a.used; return (u * VSTRIDE / 1048576); }

    // ------------------------------------------------ visibility (cave culling BFS + frustum)
    collectVisible(world, cam) {
      const rd = world.renderDist;
      const scx = Math.floor(cam.x) >> 4, scz = Math.floor(cam.z) >> 4;
      let scy = Math.floor(cam.y) >> 4;
      const topSec = (world.maxSec || 16) - 1;
      const outside = scy < 0 || scy > topSec;
      scy = Math.max(0, Math.min(topSec, scy));
      const key = scx + ',' + scy + ',' + scz + ',' + rd;
      if (!this.visDirty && !world.visDirty && key === this.visKey && this.frameNo % 20 !== 0) return this.visList;
      this.visKey = key; this.visDirty = false; world.visDirty = false;
      const list = this.visList; list.length = 0;
      const start = world.sectionAt(scx, scy, scz);
      const rd2 = (rd + 0.5) * (rd + 0.5);
      const cam0 = [cam.x, cam.y, cam.z];
      if (!start || outside || this.q.noCaveCull) {
        // fallback: all loaded sections in range
        for (const c of world.cols.values()) {
          const dx = c.cx - scx, dz = c.cz - scz;
          if (dx * dx + dz * dz > rd2) continue;
          for (let sy = 0; sy < c.sec.length; sy++) { const s = c.sec[sy]; if (s.hasMesh) list.push(s); }
        }
        list.sort((a, b) => ((a.ox - cam0[0]) ** 2 + (a.oy - cam0[1]) ** 2 + (a.oz - cam0[2]) ** 2) - ((b.ox - cam0[0]) ** 2 + (b.oy - cam0[1]) ** 2 + (b.oz - cam0[2]) ** 2));
        return list;
      }
      // the flood through the sections: a byte per section of the (2rd+3)² × (topSec+1) box around the camera says
      // "seen", the columns of that box are looked up once each, the queue is a reused Int32Array (5 ints per entry).
      // (A Set of big numbers and a growing array for the same walk cost 3 ms a frame at render distance 10 — and the
      // walk runs every frame while sections arrive.)
      const W = 2 * rd + 3, NS = topSec + 1, cells = W * W;
      const need = cells * NS, needQ = need * 5;
      if (!this.visSeen || this.visSeen.length < need) { this.visSeen = new Uint8Array(need); this.visQ = new Int32Array(needQ); this.visCols = new Array(cells); this.visColSeen = new Uint8Array(cells); }
      const seen = this.visSeen, q = this.visQ, colsAt = this.visCols, colSeen = this.visColSeen;
      seen.fill(0, 0, need); colSeen.fill(0, 0, cells);
      const colOf = (cx, cz) => {
        const ci = (cz - scz + rd + 1) * W + (cx - scx + rd + 1);
        if (!colSeen[ci]) { colSeen[ci] = 1; colsAt[ci] = world.col(cx, cz); }
        return colsAt[ci];
      };
      let qt = 0, qh = 0;
      // the start
      seen[(scy * W + rd + 1) * W + rd + 1] = 1;
      q[0] = scx; q[1] = scy; q[2] = scz; q[3] = -1; q[4] = 0; qt = 5;
      const DXs = VR.DX, DYs = VR.DY, DZs = VR.DZ, OPP = VR.OPP;
      while (qh < qt) {
        const cx = q[qh], sy = q[qh + 1], cz = q[qh + 2], from = q[qh + 3], mask = q[qh + 4]; qh += 5;
        const c = colOf(cx, cz);
        const s = c && sy < c.sec.length ? c.sec[sy] : null;
        if (!s) continue;
        if (s.hasMesh) list.push(s);
        const vis = s.meshed ? s.vis : 0x7fff;
        for (let d = 0; d < 6; d++) {
          if (mask & (1 << OPP[d])) continue; // never walk back toward the camera
          if (from >= 0 && from !== d && !(vis & (1 << VR.visPair(Math.min(from, d), Math.max(from, d))))) continue;
          const nx = cx + DXs[d], ny = sy + DYs[d], nz = cz + DZs[d];
          if (ny < 0 || ny > topSec) continue;
          const dx = nx - scx, dz = nz - scz;
          if (dx * dx + dz * dz > rd2) continue;
          const si = (ny * W + dz + rd + 1) * W + dx + rd + 1;
          if (seen[si]) continue;
          seen[si] = 1;
          q[qt] = nx; q[qt + 1] = ny; q[qt + 2] = nz; q[qt + 3] = OPP[d]; q[qt + 4] = mask | (1 << d); qt += 5;
        }
      }
      for (let i = 0; i < cells; i++) colsAt[i] = null;   // no column kept alive by the cache
      return list;
    }

    // ------------------------------------------------ camera
    setupCamera(cam) {
      const aspect = this.W / this.H;
      mat4.perspective(this.proj, cam.fov, aspect, Renderer.NEAR, cam.far || 1200);
      if (!this.projNJ) this.projNJ = mat4.create();
      this.projNJ.set(this.proj);     // before the sub-pixel jitter: the reflection must not wobble
      const v = this.view;
      // the upscaler only runs when the scene really is rendered below screen size; at 100 % the picture stays native (+ FXAA)
      const tsr = !!(this.q.tsr && this.histFB0 && this.w < this.W - 2);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      // forward vector
      const fx = -sy * cp, fyy = sp, fz = -cy * cp;
      mat4.lookAt(v, 0, 0, 0, fx, fyy, fz, 0, 1, 0);
      if (cam.roll) { mat4.rotZ(this.tmpM, mat4.create(), cam.roll); mat4.mul(v, this.tmpM, v); }
      if (!this.vpNJ) { this.vpNJ = mat4.create(); this.invVPNJ = mat4.create(); this.prevVP = mat4.create(); }
      mat4.mul(this.vpNJ, this.proj, v);
      mat4.invert(this.invVPNJ, this.vpNJ);
      this.jit = null;
      if (tsr) {
        // sub-pixel jitter (Halton 2,3 over 8 frames), in clip space of the low-res target
        const k = (this.frameNo % 8) + 1, hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
        const jx = (hal(k, 2) - 0.5) * 2 / this.w, jy = (hal(k, 3) - 0.5) * 2 / this.h;
        this.proj[8] += jx; this.proj[9] += jy;
        this.jit = [jx * 0.5, jy * 0.5];
      }
      // f-stipple (R50-08): with the TSR the fade's dither turns with the frame (its history makes a soft blend of it);
      // without it, or with „Sanftes Einblenden" off, things arrive whole (world.js / farring.js read fadeSoft)
      // f-stipple2 (R52-05): and only while the drawn frames come close enough for the TSR to resolve it (Stream.softOk on
      // the gap between drawn frames, smoothed upward fast: one stall stops it; a slow PC or a stall pops things whole)
      this.fadeSoft = !!(tsr && this.q.fadeIn !== false && !this.q.lite) && VR.Stream.softOk(this.drawGap);
      this.fadePhase = this.fadeSoft ? VR.Stream.fadePhase(this.frameNo) : 0;
      mat4.mul(this.viewProj, this.proj, v);
      mat4.invert(this.invViewProj, this.viewProj);
      mat4.frustum(this.planes, this.viewProj);
      this.camFwd = [fx, fyy, fz];
      this.camRight = [cy, 0, -sy];
      const up = [this.camRight[1] * fz - this.camRight[2] * fyy, this.camRight[2] * fx - this.camRight[0] * fz, this.camRight[0] * fyy - this.camRight[1] * fx];
      this.camUp = up;
      this.camInt = [Math.floor(cam.x), Math.floor(cam.y), Math.floor(cam.z)];
      this.camFrac = [cam.x - this.camInt[0], cam.y - this.camInt[1], cam.z - this.camInt[2]];
      this.cam = cam;
    }

    // ------------------------------------------------ uniforms
    common(p, E) {
      const gl = this.gl, u = p.u;
      const v3 = (n, a) => { if (u[n]) gl.uniform3f(u[n], a[0], a[1], a[2]); };
      if (u.u_fadePhase) gl.uniform1f(u.u_fadePhase, this.fadePhase || 0);   // (f-stipple)
      v3('u_sunDir', E.sunDir); v3('u_moonDir', E.moonDir); v3('u_sunColor', E.sunColor); v3('u_moonColor', E.moonColor);
      v3('u_ambSky', E.ambSky); v3('u_skyZenith', E.zenith); v3('u_skyHorizon', E.horizon); v3('u_sunset', E.sunset);
      // t-sky: the sky's middle stop, the stops' heights and the space by day (env.js VR.Sky)
      v3('u_skyMid', E.skyMid || E.horizon);
      // (the shader takes the reciprocals of the widths: a multiply per pixel instead of a division)
      if (u.u_skyStops) { const s = E.skyStops || [0.25, 0.1, 1.0, 0.45]; gl.uniform4f(u.u_skyStops, 1 / Math.max(1e-3, s[0]), s[1], 1 / Math.max(1e-3, s[2] - s[1]), s[3] === undefined ? 0.45 : s[3]); }
      if (u.u_skySpace) { const s = E.skySpace || [0.2, 0.9, 0.5, 1.3]; gl.uniform4f(u.u_skySpace, s[0], 1 / Math.max(1e-3, s[1] - s[0]), s[2], s[3]); }
      if (u.u_skyDay) { const z = E.skyDay || [0.6, 1, 0, 0]; gl.uniform4f(u.u_skyDay, z[0], z[1], z[2], z[3]); }   // t-sky2: the horizon's haze band (strength, tightness), the day palette's weight
      v3('u_fogColor', E.fogColor); v3('u_blockLightTint', E.blockTint); v3('u_planetDir', E.planetDir); v3('u_planet2Dir', E.planet2Dir); v3('u_ringNormal', E.ringNormal);
      if (u.u_fog) gl.uniform4f(u.u_fog, E.fog[0], E.fog[1], E.fog[2], E.fog[3]);
      // the grade's knobs (env.js VR.Grade): the cosmic veil, the sun's disc in HDR, the Klassisch block edges
      if (u.u_nebula) gl.uniform1f(u.u_nebula, E.nebula !== undefined ? E.nebula : 1);
      if (u.u_sunDisc) gl.uniform1f(u.u_sunDisc, E.sunDisc !== undefined ? E.sunDisc : 16);
      if (u.u_gridK) gl.uniform1f(u.u_gridK, E.gridK !== undefined ? E.gridK : 0.12);
      if (u.u_rain) gl.uniform1f(u.u_rain, E.rain);
      if (u.u_wet) gl.uniform1f(u.u_wet, E.wet || 0);     // wet ground (weather.js via env): the terrain's top faces darken in the rain
      // F2: the material detail tier (0 Very Low … 3 High) and the puddles (env.js: they fill in the rain and dry over minutes)
      if (u.u_matTier) gl.uniform1f(u.u_matTier, this.q.matTier || 0);
      if (u.u_puddle) gl.uniform1f(u.u_puddle, E.puddle || 0);
      if (u.u_time) gl.uniform1f(u.u_time, E.time);
      // Animierte Anzeigen (settings.anim, off on Very Low): the holo displays, the portal veil and the hall's light pulses
      if (u.u_animOn) gl.uniform1f(u.u_animOn, this.q.anim === false ? 0 : 1);
      if (u.u_pulseA) gl.uniform1f(u.u_pulseA, this.texLayer('vx_tech_hex'));
      if (u.u_pulseB) gl.uniform1f(u.u_pulseB, this.texLayer('vx_tech_dark_strip'));
      if (u.u_night) gl.uniform1f(u.u_night, E.night);
      if (u.u_dim) gl.uniform1i(u.u_dim, E.dimId);
      if (u.u_lavaTint) gl.uniform1f(u.u_lavaTint, VR.Polish && VR.Polish.off && VR.Polish.off.lava ? 0 : 1);   // f-polish: the worlds' melt
      if (u.u_skyMagic) gl.uniform1f(u.u_skyMagic, this.q.magic);
      // t-motion · Wetter-Drama (env.js E.storm / E.bolt) and the snow cover (E.snowCover)
      if (u.u_storm) { const st = E.storm || [1, 0, 0, 0]; gl.uniform4f(u.u_storm, st[0], st[1], st[2], st[3]); }
      if (u.u_bolt) { const b = E.bolt || [1, 0, 0, 0]; gl.uniform4f(u.u_bolt, b[0], b[1], b[2], b[3]); }
      if (u.u_snowCover) gl.uniform1f(u.u_snowCover, E.snowCover || 0);
      if ((u.u_season || u.u_seasonFx) && VR.Seasons && VR.Seasons.setUniforms) VR.Seasons.setUniforms(gl, u, E);   // w-seasons: the season's tints, the ice, the leaves and petals (seasons.js)
      this.uCurve = E.climb ? E.climb.curve || 0 : 0; if (u.u_curve) gl.uniform1f(u.u_curve, this.uCurve); if (u.u_climbCut) gl.uniform2f(u.u_climbCut, E.climb ? E.climb.cut0 || 0 : 0, E.climb ? E.climb.cut1 || 0 : 0);   // u-ascent: the world's bend and the tiles' far edge in the climb (ascent.js)
      if (u.u_dip) gl.uniform1f(u.u_dip, E.climb ? E.climb.dip || 0 : 0);   // u-orbitlod: the sky's band on the dipped horizon (ascent.js)
      // the sky bodies (skybodies.js): directions and angular radii of the giant, the blue planet and the four moons
      const B = E.bodies;
      if (B) {
        const v4 = (n, a) => { if (u[n]) gl.uniform4f(u[n], a[0], a[1], a[2], a[3]); };
        v4('u_giant', [B.giant[0], B.giant[1], B.giant[2], B.radius.giant]);
        v4('u_blue', [B.blue[0], B.blue[1], B.blue[2], B.radius.blue]);
        for (let mi = 0; mi < 4; mi++) v4('u_moon' + mi, B.moons[mi]);
      }
      // the block look (Klassisch v2): natural blocks shaded per block, normal maps turned with the tile, still water
      // and the far terrain per block
      if (u.u_blockVar) gl.uniform1f(u.u_blockVar, VR.LOOK && VR.LOOK.vary ? 1 : 0);
      if (this.l2Uniforms) this.l2Uniforms(p, E);   // (t-light2: the light's values, light2_gl.js)
      if (this.s3Uniforms) this.s3Uniforms(p, E);   // (t-sky3: the sky's and the clouds' values, sky3_gl.js)
    }
    // t-polish2 · rain under roofs: the rain's height map (game.js F.rainMap while the ground is wet — the precipitation's
    // 128² R8 texture, uploaded once per refresh) for the PBR terrain programs on unit 9; without this frame's map the
    // shader's flag (u_rainMap.z) is 0 and the sky light alone decides, as before. The sampler is always bound (unit 9 holds
    // a 2D texture), so it never shares unit 0 with the albedo array
    bindRainMap(p) {
      const gl = this.gl, m = this.rainMapF;
      if (m && m.heights && this.rainMapVer !== m.ver) {
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, this.texHeights);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 128, gl.RED, gl.UNSIGNED_BYTE, m.heights);
        this.rainMapVer = m.ver; this.precipOrigin = null;   // (the rain pass uploads its own copy again on its next refresh)
      }
      gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, this.texHeights); gl.uniform1i(p.u.u_rainTop, 9);
      if (p.u.u_rainMap) gl.uniform4f(p.u.u_rainMap, m ? m.hx : 0, m ? m.hz : 0, m && m.heights ? 1 : 0, 128);
    }
    bindTerrainTextures(p) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texAlbedo); if (p.u.u_albedo) gl.uniform1i(p.u.u_albedo, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texMaterial); if (p.u.u_material) gl.uniform1i(p.u.u_material, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.texNoise); if (p.u.u_noise) gl.uniform1i(p.u.u_noise, 2);
      if (p.u.u_avgLum && this.texAvgLum) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, this.texAvgLum); gl.uniform1i(p.u.u_avgLum, 7); }
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.texFam); if (p.u.u_fam) gl.uniform1i(p.u.u_fam, 4);
      if (p.u.u_pbr && this.texPbr) { gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.texPbr); gl.uniform1i(p.u.u_pbr, 10); }   // (t-material: the material table)
      if (p.u.u_rainTop) this.bindRainMap(p);   // (t-polish2: the rain's height map, unit 9 — rain under glass roofs)
      if (p.u.u_hiMap && this.texHiMap) {   // (t-material · hero textures: the 64 × 64 set and its table)
        // (units 11, 13, 15: t-light2 reads its contact shadows on unit 12 and t-motion the cloud shadows on 14 in these
        //  same programs — one unit, one sampler type)
        gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texHiAlb); if (p.u.u_albedoHi) gl.uniform1i(p.u.u_albedoHi, 11);
        gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texHiMat); if (p.u.u_materialHi) gl.uniform1i(p.u.u_materialHi, 15);
        gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, this.texHiMap); gl.uniform1i(p.u.u_hiMap, 13);
      }
      if (p.u.u_shadowMap) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.shadowRead || this.shadowTex); gl.uniform1i(p.u.u_shadowMap, 3); }
      if (p.u.u_holoLayer) { if (this.holoLayer === undefined) this.holoLayer = (VR.R && VR.R.texIndex && VR.R.texIndex['vx_holo']) || 0; gl.uniform1f(p.u.u_holoLayer, this.holoLayer); }
      if (p.u.u_hmap && this.hmapTex) {
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.hmapTex); gl.uniform1i(p.u.u_hmap, 6);
        gl.uniform4f(p.u.u_hsh, this.q.hshadowDist || 72, this.hTop || 255, 7, 0);
      }
      // t-motion: the clouds' shadow mask (unit 14 — t-material takes 10–13; updateCloudShadow keeps it): strength 0 until it exists
      if (p.u.u_cloudShadow) {
        const m = this.csTex ? this.csM : null;
        gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, this.csTex || this.texNoise); gl.uniform1i(p.u.u_cloudShadow, 14);
        if (p.u.u_cloudShadowM) gl.uniform4f(p.u.u_cloudShadowM, m ? m[0] : 0, m ? m[1] : 0, m ? m[2] : 0, m ? m[3] : 0);
      }
    }
    // t-motion · the cloud shadows: the mask (clouds.js shadowMask, 128² R8) rebuilt when the camera has moved 64 blocks in
    // cloud space or the cover changed; the drift moves its origin every frame. Only where the clouds are sprites
    // (Balanced+) and the switch is on; strength 0 otherwise (the shaders compiled without CLOUDSH never read it)
    updateCloudShadow(E, cam) {
      const C = VR.Clouds, on = this.q.cloudShadow && this.q.clouds >= 2 && E.dimId === 0 && C && C.shadowMask;
      if (!on) { if (this.csM) this.csM[3] = 0; return; }
      const gl = this.gl, S = C.SHADOW, N = S.n, dr = E.cloudDrift, wx = dr ? dr[0] : E.time * 0.9, wz = dr ? dr[1] : 0;
      let cx = cam.x + wx, cz = cam.z + wz, cov = Math.round(E.cloudCover * 20) / 20;
      if (!this.csTex) {
        this.csTex = GL.tex2D(N, N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: new Uint8Array(N * N).fill(255), filter: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE });
        this.csBuf = new Uint8Array(N * N); this.csAt = null; this.csM = [0, 0, 0, 0];
      }
      const at = this.csAt;
      // e-perf2: a new mask is built in slices of rows (csBudget ms a frame; the old one, still good for 500 blocks round,
      // is read meanwhile) and swapped in whole — the same mask as one built at once (clouds.js shadowRows); the first at once
      const job = this.csJob, bud = C.shadowRows ? (this.csBudget === undefined ? 1 : this.csBudget) : 0;   // (csBudget 0: at once, as before)
      if (job || !at || Math.abs(at[0] - cx) > S.move || Math.abs(at[1] - cz) > S.move || at[2] !== cov) {
        if (!at || !bud || Math.abs(at[0] - cx) > N * S.texel * 0.4 || Math.abs(at[1] - cz) > N * S.texel * 0.4) { this.csJob = null; C.shadowMask(cx, cz, cov, this.csBuf); }   // (a jump past the old mask — a teleport, a trip: at once)
        else {
          const J = job || (this.csJob = { cx, cz, cov, j: 0, acc: (this.csAcc || (this.csAcc = new Float32Array(N * N))).fill(0), memo: new Map(), buf: this.csBuf2 || (this.csBuf2 = new Uint8Array(N * N)) });
          const t0 = performance.now();
          do { const j1 = Math.min(N, J.j + 8); C.shadowRows(J.cx, J.cz, J.cov, J.buf, J.acc, J.j, j1, J.memo); J.j = j1; } while (J.j < N && performance.now() - t0 < bud);
          if (J.j < N) return this.csUniforms(E, wx, wz);
          this.csJob = null; this.csBuf2 = this.csBuf; this.csBuf = J.buf; cx = J.cx; cz = J.cz; cov = J.cov;
        }
        gl.bindTexture(gl.TEXTURE_2D, this.csTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, this.csBuf);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        this.csAt = [cx, cz, cov]; this.stats.csBuilds = (this.stats.csBuilds | 0) + 1;
      }
      this.csUniforms(E, wx, wz);
    }
    csUniforms(E, wx, wz) {
      const C = VR.Clouds, S = C.SHADOW, N = S.n;
      const half = N * S.texel / 2;
      this.csM[0] = this.csAt[0] - half - wx; this.csM[1] = this.csAt[1] - half - wz; this.csM[2] = 1 / (N * S.texel);
      this.csM[3] = C.shadowStrength(E.sunDir[1], E.cloudCover);
    }

    // sections with mini-voxel pieces, split by distance: near ones draw the detailed VX mesh, far ones the LOD boxes
    // Innenraum-Detail (v0.56.9): within the detail distance D the quads under a roof (mesher partSky: after the ones in
    // the open) keep their detail only within Rin = D × q.vxInK (at least 12): between Rin and D a section draws its
    // open-sky detail and the boxes of its indoor part (mid). noMid (the shadow pass): no mid list
    // (the shadow pass: part 1 — the pieces in the open — while Innenraum-Detail is on, the whole mesh otherwise)
    vxInPart() { const k = this.q.vxInK === undefined ? (VR.VxIn ? VR.VxIn.k : 1) : this.q.vxInK; return k < 1 ? 1 : 0; }
    splitVx(list, camPos, maxD, noMid) {
      const near = this._vxNear || (this._vxNear = []), far = this._vxFar || (this._vxFar = []), mid = this._vxMid || (this._vxMid = []);
      near.length = 0; far.length = 0; mid.length = 0;
      const D = Math.min(this.q.vxLod || 48, maxD || 1e9), D2 = D * D;
      const kIn = this.q.vxInK === undefined ? (VR.VxIn ? VR.VxIn.k : 1) : this.q.vxInK, Rin = noMid || kIn >= 1 ? D : Math.min(D, Math.max(12, D * kIn)), R2 = Rin * Rin;
      for (const s of list) {
        if (!s.mesh[3] && !s.mesh[4]) continue;
        const dx = s.ox + 8 - camPos[0], dy = s.oy + 8 - camPos[1], dz = s.oz + 8 - camPos[2], d2 = dx * dx + dy * dy * 0.5 + dz * dz;
        if (d2 < D2) {
          if (!s.mesh[3]) far.push(s);
          else if (d2 >= R2 && s.mesh[4] && s.mesh[3].split >= 0 && s.mesh[4].split >= 0) mid.push(s);
          else near.push(s);
        } else { if (s.mesh[4]) far.push(s); else near.push(s); }
      }
      return { near, far, mid };
    }
    // ------------------------------------------------ section drawing
    drawSections(list, layer, prog, originsFrom, planes, reverse, part) {
      const gl = this.gl, cam = this.cam;
      const n = list.length;
      let batchArena = null, batchQ = false, cnt = 0;
      const firsts = this.firsts, counts = this.counts, org = this.origins;
      const flush = () => {
        if (!cnt) return;
        gl.bindVertexArray(batchArena.vao);
        // Viereck-Index: a batch of quad meshes draws elements of the shared index buffer (firsts: byte offsets)
        if (this.multi) {
          gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo);
          gl.bufferSubData(gl.UNIFORM_BUFFER, 0, org, 0, cnt * 4);
          if (batchQ) GL.ext.multiDraw.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, firsts, 0, cnt);
          else GL.ext.multiDraw.multiDrawArraysWEBGL(gl.TRIANGLES, firsts, 0, counts, 0, cnt);
        } else {
          for (let i = 0; i < cnt; i++) {
            gl.uniform3f(prog.u.u_origin, org[i * 4], org[i * 4 + 1], org[i * 4 + 2]); if (prog.u.u_fade) gl.uniform1f(prog.u.u_fade, org[i * 4 + 3]);
            if (batchQ) gl.drawElements(gl.TRIANGLES, counts[i], gl.UNSIGNED_INT, firsts[i]); else gl.drawArrays(gl.TRIANGLES, firsts[i], counts[i]);
          }
        }
        this.stats.draws += this.multi ? 1 : cnt;
        cnt = 0;
      };
      for (let k = 0; k < n; k++) {
        const s = list[reverse ? n - 1 - k : k];
        const m = s.mesh[layer];
        if (!m) continue;
        // a chunk section in its fade-in (s.fade, 0..1) is dithered in by the terrain shader; one not shown yet (0) is
        // skipped: it is invisible and casts no shadow. Sections without a fade (ships, props) are whole.
        let fade = s.fade === undefined ? 1 : s.fade;
        if (fade <= 0 && !this.shtAll) continue;
        if (this.mirrorPass && fade < 1) { if (fade < 0.5) continue; fade = 1; }   // (f-stipple: no dither in the planar mirror — it has no TSR; a fading column shows there from its half way)
        const ox = s.ox - originsFrom[0], oy = s.oy - originsFrom[1], oz = s.oz - originsFrom[2];
        if (planes && !mat4.boxInFrustum(planes, ox, oy, oz, ox + 16, oy + 16, oz + 16)) continue;
        const q = !!m.q;
        // /kosten probe (Renderer.PROBE): 'halfSec' draws every second section (half the draws AND triangles), 'halfTri'
        // every section with half its triangles (all the draws, half the triangles) — what the terrain's time follows
        const PR = Renderer.PROBE; if (PR === 'halfSec' && (k & 1)) continue;
        if (m.arena !== batchArena || q !== batchQ || cnt === 512) { flush(); batchArena = m.arena; batchQ = q; if (q && !this._qib && this.quadIB) this.quadIB(this.arenaMax()); }
        if (part && q && m.split >= 0) {
          // (Innenraum-Detail: part 1 the quads in the open, part 2 the ones under a roof — mesher partSky)
          const nq = m.count >> 2, q0 = part === 1 ? 0 : Math.min(nq, m.split), q1 = part === 1 ? Math.min(nq, m.split) : nq;
          if (q1 <= q0) continue;
          firsts[cnt] = (m.off + q0 * 4) * 6; counts[cnt] = (q1 - q0) * 6;
        } else if (part === 2) continue;   // (no split known: the whole mesh went with part 1)
        else if (q) { firsts[cnt] = m.off * 6; counts[cnt] = m.count * 1.5; } else { firsts[cnt] = m.off; counts[cnt] = m.count; }
        if (PR === 'halfTri') counts[cnt] = Math.max(q ? 6 : 3, Math.floor(counts[cnt] / (q ? 12 : 6)) * (q ? 6 : 3));
        org[cnt * 4] = ox; org[cnt * 4 + 1] = oy; org[cnt * 4 + 2] = oz; org[cnt * 4 + 3] = s.grow !== undefined && s.grow < 1 ? 2 + s.grow : fade;   // (f-stipple: Stream.originW — a near column growing)
        cnt++;
        this.stats.tris += q ? counts[cnt - 1] / 3 : m.count / 3;
      }
      flush();
      void cam;
    }

    // ------------------------------------------------ shadows
    renderShadows(world, E) {
      const gl = this.gl;
      if (!this.q.shadows || !this.shadowFB) return false;
      const sunUp = E.sunDir[1] > 0.02;
      const L0 = sunUp ? E.sunDir : E.moonDir;
      if (L0[1] < 0.06) return false;
      // step the light angle (~0.25°) so shadow edges don't crawl/shimmer while the sun moves
      const qe = Math.round(Math.asin(Math.max(-1, Math.min(1, L0[1]))) / 0.0044) * 0.0044, qz = Math.round(Math.atan2(L0[2], L0[0]) / 0.0044) * 0.0044;
      const L = [Math.cos(qz) * Math.cos(qe), Math.sin(qe), Math.sin(qz) * Math.cos(qe)];
      const qa = qe * 1000 + qz;
      const cam = this.cam, R = this.q.shadowDist, size = this.shadowSize;
      // cached: the map is only redrawn when the sun stepped, the camera left the well-covered middle of
      // the map, or blocks nearby changed — most frames skip the whole shadow pass (render() slides the
      // kept map along with the camera)
      const key = qa.toFixed(4) + (sunUp ? 's' : 'm');
      const c0 = this.shadowCam;
      const moved = c0 ? Math.hypot(cam.x - c0[0], cam.z - c0[2]) + Math.abs(cam.y - c0[1]) * 0.5 : 1e9;
      if (this.shadowValid && key === this.shadowKey && moved < R * 0.18 && !this.shadowDirty && this.shadowFor === this.shadowSize) return true;
      this.shadowKey = key; this.shadowDirty = false; this.shadowFor = this.shadowSize;
      this.stats.shadowRenders = (this.stats.shadowRenders || 0) + 1;
      // light view (rotation only)
      const lv = this.tmpM;
      mat4.lookAt(lv, 0, 0, 0, -L[0], -L[1], -L[2], Math.abs(L[1]) > 0.99 ? 1 : 0, Math.abs(L[1]) > 0.99 ? 0 : 1, 0);
      // snap camera position in light space to texel grid
      const texel = (2 * R) / size;
      const wx = cam.x, wy = cam.y, wz = cam.z;
      const lx = lv[0] * wx + lv[4] * wy + lv[8] * wz, ly = lv[1] * wx + lv[5] * wy + lv[9] * wz, lz = lv[2] * wx + lv[6] * wy + lv[10] * wz;
      const sx = Math.floor(lx / texel) * texel, sy = Math.floor(ly / texel) * texel;
      const ox = lx - sx, oy = ly - sy;
      const pr = this.tmpM2;
      mat4.ortho(pr, -R, R, -R, R, -260, 260);
      // shadowMat = ortho * T(ox,oy,0) * lv   (applied to camera-relative positions)
      const t = mat4.create(); t[12] = ox; t[13] = oy; t[14] = 0;
      const m1 = mat4.create(); mat4.mul(m1, t, lv);
      mat4.mul(this.shadowMat, pr, m1);
      mat4.frustum(this.shadowPlanes, this.shadowMat);
      this.shadowBase.set(this.shadowMat); this.shadowCam = [cam.x, cam.y, cam.z];
      void lz;
      // gather casters around camera
      const list = this.shadowList || (this.shadowList = []);
      list.length = 0;
      const rs = Math.ceil(R / 16) + 1;
      const pcx = Math.floor(cam.x) >> 4, pcz = Math.floor(cam.z) >> 4;
      for (let dz = -rs; dz <= rs; dz++) for (let dx = -rs; dx <= rs; dx++) {
        const c = world.col(pcx + dx, pcz + dz); if (!c) continue;
        for (let s = 0; s < c.sec.length; s++) { const sec = c.sec[s]; if (sec.hasMesh && (sec.mesh[0] || sec.mesh[1] || sec.mesh[3] || sec.mesh[4])) list.push(sec); }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
      gl.viewport(0, 0, size, size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3.0);
      const camPos = [cam.x, cam.y, cam.z];
      const draws0 = this.stats.draws;
      const vxSplit = this.splitVx(list, camPos, 28, true);   // shadows of furniture detail only close by; boxes cast the rest (Innenraum-Detail on: nothing under a roof casts into the sun's map — vxInPart)
      for (const [p, layer] of [[this.P.shadow, 0], [this.P.shadowCut, 1]]) {
        gl.useProgram(p.p);
        gl.uniformMatrix4fv(p.u.u_viewProj, false, this.shadowMat);
        if (layer === 1) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texAlbedo); gl.uniform1i(p.u.u_albedo, 0); }
        this.drawSections(list, layer, p, camPos, this.shadowPlanes, false);
        if (layer === 0) { this.drawSections(vxSplit.near, 3, p, camPos, this.shadowPlanes, false, this.vxInPart()); this.drawSections(vxSplit.far, 4, p, camPos, this.shadowPlanes, false, this.vxInPart()); }
      }
      if (this.q.smoothProps || this.q.smoothFurn) this.drawProps(E, camPos, true);   // the palms and the furniture cast their shadows too
      gl.disable(gl.POLYGON_OFFSET_FILL);
      this.stats.shadowDraws = this.stats.draws - draws0;
      return true;
    }

    // ------------------------------------------------ F9 · Schatten-Takt (q.shadowTakt; the rules: ultralite.js UL.Shadow)
    // The frame's shadow map. Without the takt: the cached whole map as before (renderShadows; redrawn when the sun steps,
    // the eye moved 0.18 R or a section near changed). With it the same map (size, reach, texels, filtering) is kept up to
    // date in tiles: toroidal addressing (the window moves by tiles, only entering tiles are drawn), a changed section
    // redraws the tiles under it (ring 0 the same frame, ring 1 every 2nd, ring 2 every 4th), a sun step is built in a
    // second map over UL.Shadow.SLICES frames while the first is read, then the two swap.
    shadowFrame(world, E, cam) {
      if (!this.q.shadowTakt || !this.q.shadows || !this.shadowFB || !world || !VR.UL) {
        if (this.sht) this.shtDrop();
        const shadowOn = world && (this.frameNo % (this.q.shadowEvery || 1) === 0 || !this.shadowValid) ? this.renderShadows(world, E) : this.shadowValid;
        this.shadowValid = shadowOn;
        // a shadow map kept from an earlier frame was made around the old camera position: shift its matrix
        // by the camera movement so shadows stay glued to the world instead of flickering every other frame
        if (shadowOn) { const c0 = this.shadowCam, t = mat4.create(); t[12] = cam.x - c0[0]; t[13] = cam.y - c0[1]; t[14] = cam.z - c0[2]; mat4.mul(this.shadowMat, this.shadowBase, t); }
        return shadowOn;
      }
      return this.shtFrame(world, E, cam);
    }
    shtFrame(world, E, cam) {
      const SH = VR.UL.Shadow, sunUp = E.sunDir[1] > 0.02, L0 = sunUp ? E.sunDir : E.moonDir;
      let st = this.sht;
      if (L0[1] < 0.06) { if (st) st.front.ok = false; this.shadowValid = false; return false; }   // (the next light starts a fresh map)
      const sk = SH.sunKey(L0), key = sk.key + (sunUp ? 's' : 'm');
      if (!st || st.size !== this.shadowSize || st.R !== this.q.shadowDist || st.tex !== this.shadowTex) st = this.shtInit(this.shadowSize, this.q.shadowDist);
      const f = st.front;
      st.listAt = -1; st.drawn = 0;
      const drift = f.ok ? Math.hypot(cam.x - f.P0[0], cam.z - f.P0[2]) + Math.abs(cam.y - f.P0[1]) * 0.5 : 1e9;
      this.shtBegin();
      if (!f.ok || drift > SH.REBASE) { if (st.back) this.shtCancelBack(st); this.shtFull(st, f, key, sk.L, world, E, cam); }
      else {
        if (f.key !== key && !st.back) this.shtBeginBack(st, key, sk.L, world, cam);
        if (st.back) this.shtBackSlice(st, world, E, cam);
        this.shtMove(st, world, E, cam);
        if (this.frameNo % 4 === 0) this.shtFlips(st, world, cam);
        this.shtDirty(st, world, E, cam);
      }
      this.shtEnd();
      this.shtLookup(st, cam);
      this.stats.shadowTiles = st.drawn;
      this.shadowValid = true;
      return true;
    }
    shtInit(size, R) {
      const SH = VR.UL.Shadow, N = SH.N;
      const layer = () => ({ ok: false, key: '', ser: 0, lv: new Float32Array(16), P0: [0, 0, 0], lP0: [0, 0, 0], wc: [0, 0], k: 0, casters: null, changed: null });
      if (this.shadowFB2 && this.shadowTex2Size !== size) this.shtFreeBack();
      this.shtWrap(this.shadowTex, true);
      if (!this.shadowOff) this.shadowOff = [0, 0];
      return (this.sht = { size, R, T: SH.tile(R), N, ts: size / N, front: layer(), back: null, spare: layer(), dirty: new Uint8Array(N * N), ser: 0, tex: this.shadowTex, list: [], part: [], listAt: -1, drawn: 0, tr: [0, 0, 0, 0], d: [0, 0, 0], due: [] });
    }
    shtWrap(tex, on) { const gl = this.gl; if (!tex) return; const m = on ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, m); }
    shtFreeBack() { const gl = this.gl; if (this.shadowFB2) gl.deleteFramebuffer(this.shadowFB2); if (this.shadowTex2) gl.deleteTexture(this.shadowTex2); this.shadowFB2 = null; this.shadowTex2 = null; this.shadowTex2Size = 0; }
    ensureShadowBack() {
      const gl = this.gl, size = this.shadowSize;
      if (this.shadowFB2 && this.shadowTex2Size === size) return true;
      this.shtFreeBack();
      this.shadowTex2 = GL.tex2D(size, size, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.LINEAR, compare: true, wrap: gl.REPEAT });
      this.shadowFB2 = GL.fbo([], this.shadowTex2);
      this.shadowTex2Size = size;
      return !!this.shadowFB2;
    }
    // the takt off (or the map gone): the plain map again, the second one freed
    shtDrop() {
      this.shtFreeBack();
      this.shtWrap(this.shadowTex, false);
      this.sht = null;
      if (this.shadowOff) { this.shadowOff[0] = 0; this.shadowOff[1] = 0; }
      this.shadowValid = false;
    }
    shtBegin() { const gl = this.gl; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3.0); }
    shtEnd() { const gl = this.gl; gl.disable(gl.SCISSOR_TEST); gl.disable(gl.POLYGON_OFFSET_FILL); }
    // the casters as renderShadows gathers them (every section with a mesh within reach of the eye), once a frame
    shtList(world, cam) {
      const st = this.sht;
      if (st.listAt === this.frameNo) return st.list;
      const list = st.list; list.length = 0;
      const rs = Math.ceil(this.q.shadowDist / 16) + 1, pcx = Math.floor(cam.x) >> 4, pcz = Math.floor(cam.z) >> 4;
      for (let dz = -rs; dz <= rs; dz++) for (let dx = -rs; dx <= rs; dx++) {
        const c = world.col(pcx + dx, pcz + dz); if (!c) continue;
        for (let s = 0; s < c.sec.length; s++) { const sec = c.sec[s]; if (sec.hasMesh && (sec.mesh[0] || sec.mesh[1] || sec.mesh[3] || sec.mesh[4])) list.push(sec); }
      }
      st.listAt = this.frameNo;
      return list;
    }
    // one rectangle of tiles [ax..bx] × [ay..by] (absolute indices, not across the texels' wrap) of a map: its matrix,
    // viewport and scissor; cleared when asked; then the casters (culled by its frustum) and, when asked, the props
    shtRect(st, layer, casters, cam, E, ax, bx, ay, by, clear, props) {
      const gl = this.gl, SH = VR.UL.Shadow, T = st.T, ts = st.ts, N = st.N, d = st.d;
      d[0] = cam.x - layer.P0[0]; d[1] = cam.y - layer.P0[1]; d[2] = cam.z - layer.P0[2];
      SH.tileMatrix(this.shadowMat, layer.lv, d, ax * T - layer.lP0[0], (bx + 1) * T - layer.lP0[0], ay * T - layer.lP0[1], (by + 1) * T - layer.lP0[1]);
      mat4.frustum(this.shadowPlanes, this.shadowMat);
      const sx = SH.slot(ax, N) * ts, sy = SH.slot(ay, N) * ts, sw = (bx - ax + 1) * ts, sh = (by - ay + 1) * ts;
      gl.viewport(sx, sy, sw, sh); gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, sw, sh);
      if (clear) gl.clear(gl.DEPTH_BUFFER_BIT);
      const camPos = this.shtCam || (this.shtCam = [0, 0, 0]); camPos[0] = cam.x; camPos[1] = cam.y; camPos[2] = cam.z;
      this.shtAll = true;   // (casters are drawn whatever their fade: a column fading in casts its shadow at once)
      const vxSplit = this.splitVx(casters, camPos, 28, true);
      for (const [p, l] of [[this.P.shadow, 0], [this.P.shadowCut, 1]]) {
        gl.useProgram(p.p);
        gl.uniformMatrix4fv(p.u.u_viewProj, false, this.shadowMat);
        if (l === 1) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texAlbedo); gl.uniform1i(p.u.u_albedo, 0); }
        this.drawSections(casters, l, p, camPos, this.shadowPlanes, false);
        if (l === 0) { this.drawSections(vxSplit.near, 3, p, camPos, this.shadowPlanes, false, this.vxInPart()); this.drawSections(vxSplit.far, 4, p, camPos, this.shadowPlanes, false, this.vxInPart()); }
      }
      this.shtAll = false;
      if (props && (this.q.smoothProps || this.q.smoothFurn)) this.drawProps(E, camPos, true);
      st.drawn += (bx - ax + 1) * (by - ay + 1);
    }
    // a block of tiles of the front map, split where the texels wrap; their dirty marks go
    shtRange(st, world, E, cam, i0, i1, j0, j1) {
      const SH = VR.UL.Shadow, gl = this.gl, N = st.N, casters = this.shtList(world, cam);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
      for (const [ax, bx] of SH.runs(i0, i1, N)) for (const [ay, by] of SH.runs(j0, j1, N)) {
        this.shtRect(st, st.front, casters, cam, E, ax, bx, ay, by, true, true);
        for (let j = ay; j <= by; j++) for (let i = ax; i <= bx; i++) st.dirty[SH.slot(j, N) * N + SH.slot(i, N)] = 0;
      }
    }
    // the whole front map, new: the stepped light, the depth origin at the eye, the window around it
    shtFull(st, f, key, L, world, E, cam) {
      const SH = VR.UL.Shadow;
      f.key = key; f.ser = ++st.ser; SH.lightView(f.lv, L);
      f.P0 = [cam.x, cam.y, cam.z]; f.lP0 = SH.toLight(f.lv, f.P0);
      f.wc = [SH.center(null, f.lP0[0], st.T), SH.center(null, f.lP0[1], st.T)];
      f.ok = true; st.dirty.fill(0);
      const wx = SH.windowTiles(f.wc[0], st.T, st.N), wy = SH.windowTiles(f.wc[1], st.T, st.N);
      this.shtRange(st, world, E, cam, wx[0], wx[1], wy[0], wy[1]);
      this.stats.shadowRenders = (this.stats.shadowRenders || 0) + 1;
    }
    // a sun step: the next map is begun in the second buffer (cleared; the casters of this moment, a slice a frame)
    shtBeginBack(st, key, L, world, cam) {
      const SH = VR.UL.Shadow, gl = this.gl;
      if (!this.ensureShadowBack()) return;
      const b = st.back = st.spare; st.spare = null;
      b.key = key; b.ser = ++st.ser; SH.lightView(b.lv, L);
      b.P0 = [cam.x, cam.y, cam.z]; b.lP0 = SH.toLight(b.lv, b.P0);
      b.wc = [SH.center(null, b.lP0[0], st.T), SH.center(null, b.lP0[1], st.T)];
      b.k = 0; b.casters = this.shtList(world, cam).slice(); b.changed = new Set(); b.ok = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB2); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, st.size, st.size); gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    shtCancelBack(st) { const b = st.back; if (!b) return; b.casters = null; b.changed = null; st.spare = b; st.back = null; }
    shtBackSlice(st, world, E, cam) {
      const SH = VR.UL.Shadow, gl = this.gl, b = st.back, N = st.N, part = st.part;
      const [s, e] = SH.slice(b.casters.length, SH.SLICES, b.k);
      part.length = 0; for (let i = s; i < e; i++) part.push(b.casters[i]);
      const last = b.k === SH.SLICES - 1;
      const wx = SH.windowTiles(b.wc[0], st.T, N), wy = SH.windowTiles(b.wc[1], st.T, N);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB2);
      for (const [ax, bx] of SH.runs(wx[0], wx[1], N)) for (const [ay, by] of SH.runs(wy[0], wy[1], N)) this.shtRect(st, b, part, cam, E, ax, bx, ay, by, false, last);
      st.drawn = Math.round(st.drawn / SH.SLICES);   // (a slice of the whole map counts as its share of the tiles)
      if (++b.k < SH.SLICES) return;
      // done: the two maps swap; what changed meanwhile is marked on the new one
      const f = st.front;
      st.front = b; st.back = null; st.spare = f; f.ok = false; f.casters = null; f.changed = null;
      let t = this.shadowTex; this.shadowTex = this.shadowTex2; this.shadowTex2 = t;
      t = this.shadowFB; this.shadowFB = this.shadowFB2; this.shadowFB2 = t;
      st.tex = this.shadowTex; b.ok = true; st.dirty.fill(0);
      const ch = b.changed; b.changed = null; b.casters = null;
      for (const sec of ch) this.shtMark(sec);
      this.stats.shadowRenders = (this.stats.shadowRenders || 0) + 1;
    }
    // the window follows the eye by whole tiles: only the strips that enter are drawn
    shtMove(st, world, E, cam) {
      const SH = VR.UL.Shadow, f = st.front, T = st.T, N = st.N;
      const l = SH.toLight(f.lv, [cam.x, cam.y, cam.z]);
      const nx = SH.center(f.wc[0], l[0], T), ny = SH.center(f.wc[1], l[1], T);
      if (nx === f.wc[0] && ny === f.wc[1]) return;
      const ex = SH.entering(Math.round(f.wc[0] / T), Math.round(nx / T), N), ey = SH.entering(Math.round(f.wc[1] / T), Math.round(ny / T), N);
      f.wc[0] = nx; f.wc[1] = ny;
      const wx = SH.windowTiles(nx, T, N), wy = SH.windowTiles(ny, T, N);
      if (ex === 'all' || ey === 'all') { this.shtRange(st, world, E, cam, wx[0], wx[1], wy[0], wy[1]); return; }
      if (ex) this.shtRange(st, world, E, cam, ex[0], ex[1], wy[0], wy[1]);
      if (ey) this.shtRange(st, world, E, cam, wx[0], wx[1], ey[0], ey[1]);
    }
    // a section's light-space box under the front map's light (cached until the light steps)
    shtLB(st, sec) {
      if (sec.shSer !== st.front.ser) {
        const e = 0.05;   // (a hair wider: the GPU's float placement never leaves the marked tiles)
        sec.shLB = VR.UL.Shadow.lightBox(st.front.lv, sec.ox - e, sec.oy - e, sec.oz - e, sec.ox + 16 + e, sec.oy + 16 + e, sec.oz + 16 + e, sec.shLB || [0, 0, 0, 0]);
        sec.shSer = st.front.ser;
      }
      return sec.shLB;
    }
    // a changed section: the tiles under it are redrawn (and it is drawn again on the map being built)
    shtMark(sec) {
      const st = this.sht, SH = VR.UL.Shadow, f = st.front;
      if (st.back && st.back.changed) st.back.changed.add(sec);
      if (!f.ok || sec.ox === undefined) return;
      const tr = SH.tilesOf(this.shtLB(st, sec), st.T, st.tr);
      const wx = SH.windowTiles(f.wc[0], st.T, st.N), wy = SH.windowTiles(f.wc[1], st.T, st.N);
      const i0 = Math.max(tr[0], wx[0]), i1 = Math.min(tr[1], wx[1]), j0 = Math.max(tr[2], wy[0]), j1 = Math.min(tr[3], wy[1]);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) st.dirty[SH.slot(j, st.N) * st.N + SH.slot(i, st.N)] = 1;
    }
    // the detail meshes (VX) and the furniture near the eye cast their full shapes, farther their boxes: a section that
    // crossed that line (28 blocks) since it was drawn is drawn again
    shtFlips(st, world, cam) {
      const list = this.shtList(world, cam), D2 = 28 * 28;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (!s.mesh[3] && !s.mesh[4] && !s.propN) continue;
        const dx = s.ox + 8 - cam.x, dy = s.oy + 8 - cam.y, dz = s.oz + 8 - cam.z, near = dx * dx + dy * dy * 0.5 + dz * dz < D2;
        if (s.shNear === undefined) { s.shNear = near; continue; }
        if (s.shNear !== near) { s.shNear = near; this.shtMark(s); }
      }
    }
    // the dirty tiles that are due this frame (ring 0 every frame, ring 1 every 2nd, ring 2 every 4th; slower when the
    // governor asks), nearest rings first, at most MAX_TILES; a row's neighbours merge into one rectangle, rows with the
    // same span merge too
    shtDirty(st, world, E, cam) {
      const SH = VR.UL.Shadow, f = st.front, N = st.N, T = st.T, dirty = st.dirty;
      let any = false; for (let i = 0; i < dirty.length; i++) if (dirty[i]) { any = true; break; }
      if (!any) return;
      const wx = SH.windowTiles(f.wc[0], T, N), wy = SH.windowTiles(f.wc[1], T, N);
      const l = SH.toLight(f.lv, [cam.x, cam.y, cam.z]), ci = Math.floor(l[0] / T), cj = Math.floor(l[1] / T);
      const slow = this.q.shadowEvery || 1, due = st.due; due.length = 0;
      for (let ring = 0; ring <= 2 && due.length < SH.MAX_TILES; ring++) {
        if (!SH.due(ring, this.frameNo, slow)) continue;
        for (let tj = wy[0]; tj <= wy[1]; tj++) for (let ti = wx[0]; ti <= wx[1]; ti++) {
          if (!dirty[SH.slot(tj, N) * N + SH.slot(ti, N)] || SH.ring(ti, tj, ci, cj) !== ring) continue;
          if (due.length >= SH.MAX_TILES) break;
          due.push(ti, tj);
        }
      }
      if (!due.length) return;
      // rows: runs of consecutive tiles within one texel period
      const rows = [];
      for (let k = 0; k < due.length; k += 2) rows.push([due[k + 1], due[k], due[k]]);
      rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const spans = [];
      for (const r of rows) { const s = spans[spans.length - 1]; if (s && s[0] === r[0] && s[2] + 1 === r[1] && Math.floor(r[1] / N) === Math.floor(s[1] / N)) s[2] = r[1]; else spans.push([r[0], r[1], r[1]]); }
      // rectangles: the same span in the next row (within one period) joins
      spans.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
      const rects = [];
      for (const s of spans) { const q = rects[rects.length - 1]; if (q && q[0] === s[1] && q[1] === s[2] && q[3] + 1 === s[0] && Math.floor(s[0] / N) === Math.floor(q[2] / N)) q[3] = s[0]; else rects.push([s[1], s[2], s[0], s[0]]); }
      for (const q of rects) this.shtRange(st, world, E, cam, q[0], q[1], q[2], q[3]);
    }
    // the lookup for this frame: the camera-relative matrix and the wrap offset of the front map
    shtLookup(st, cam) {
      const SH = VR.UL.Shadow, f = st.front, d = st.d;
      d[0] = cam.x - f.P0[0]; d[1] = cam.y - f.P0[1]; d[2] = cam.z - f.P0[2];
      SH.lookupMatrix(this.shadowMat, f.lv, d, [f.wc[0] - f.lP0[0], f.wc[1] - f.lP0[1]], st.R);
      this.shadowOff[0] = SH.offset(f.wc[0], st.R); this.shadowOff[1] = SH.offset(f.wc[1], st.R);
    }
    // the shaders' wrap offset (0 without the takt)
    shadowOffUni(u) { if (u.u_shadowOff) { const o = this.shadowOff; this.gl.uniform2f(u.u_shadowOff, o ? o[0] : 0, o ? o[1] : 0); } }

    // ------------------------------------------------ F9 · Fern-Cache (q.farCache; the rules: ultralite.js UL.Far)
    // render() asks here before the sky. null: the frame is drawn as before (the cache is off, not ready, too far off,
    // or the eye moves faster than a run or turns faster than TURN_FAST). Else the cached sky and far world (the sections
    // beyond half the render distance, ring 1, the horizon tiles) have been composited into the scene — colour and depth,
    // reprojected — and the answer lists the near sections render() draws live over them. A new cache is drawn into the
    // second buffer a vertical strip a frame (UL.Far.SLICES) while this one is shown (or, with none to show, while the
    // frames draw live), then the two swap: no frame pays for the whole far world.
    farFrame(F, E, world, vis, camPos) {
      const FC = VR.UL.Far, cam = F.cam, now = performance.now(), fw = this.camFwd;
      const st = this.fc || (this.fc = { front: this.fcLayer(), back: null, spare: this.fcLayer(), near: [], speed: 0, turn: 0, last: null });
      // the eye's speed and turn rate (smoothed): a flight or a quick look round draws everything live (every frame would
      // begin a new cache, and a cache would be off before it is done)
      const L = st.last;
      if (L) { const dt = (now - L[3]) / 1000; if (dt > 0) { const v = Math.hypot(cam.x - L[0], cam.y - L[1], cam.z - L[2]) / dt, om = Math.acos(Math.max(-1, Math.min(1, fw[0] * L[4] + fw[1] * L[5] + fw[2] * L[6]))) / dt; st.speed += (Math.min(500, v) - st.speed) * Math.min(1, dt * 4); st.turn += (Math.min(60, om) - st.turn) * Math.min(1, dt * 8); } }
      const l = st.last || (st.last = new Float64Array(7)); l[0] = cam.x; l[1] = cam.y; l[2] = cam.z; l[3] = now; l[4] = fw[0]; l[5] = fw[1]; l[6] = fw[2];
      if (st.speed > FC.FAST) { st.front.ok = false; this.fcCancel(st); this.stats.farCache = 'fast'; return null; }
      if (st.turn > FC.TURN_FAST) { this.fcCancel(st); this.stats.farCache = 'turning'; return null; }
      const info = st.info || (st.info = {});
      info.x = cam.x; info.y = cam.y; info.z = cam.z; info.fx = fw[0]; info.fy = fw[1]; info.fz = fw[2]; info.fov = cam.fov; info.aspect = this.W / this.H;
      // a cache still being drawn for an eye already too far off is dropped (a jump, a turn)
      if (st.back && !FC.within(st.back, info)) this.fcCancel(st);
      const why = FC.stale(st.front, info, now, E.sunDir, this.w, this.h, this.q.farSlow);
      if (why && !st.back) this.fcBegin(st, F, E, world, vis, info, now);
      if (st.back) this.fcSlice(st, F, E);
      // nothing to show (yet) or the shown cache too far off: this frame draws live (the new one goes on a strip a frame)
      if (!FC.showable(st.front, info)) { this.stats.farCache = 'live'; return null; }
      this.fcComposite(st, F);
      this.stats.farCache = why || 'cached';
      // the near sections: within the near radius of the shown cache's eye (the cache holds the rest)
      const f = st.front, R2 = f.R * f.R, near = st.near; near.length = 0;
      for (let i = 0; i < vis.length; i++) { const s = vis[i], dx = s.ox + 8 - f.x, dz = s.oz + 8 - f.z; if (dx * dx + dz * dz <= R2) near.push(s); }
      this.stats.farNear = near.length;
      return st;
    }
    fcLayer() { return { ok: false, fb: null, col: null, depth: null, tw: 0, th: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, fov: 0, aspect: 0, w: 0, h: 0, t: 0, sun: [0, 1, 0], R: 0, k: 0, list: [], proj: mat4.create(), vp: mat4.create(), inv: mat4.create(), planes: new Float32Array(24), scale: [1, 1], camInt: [0, 0, 0], camFrac: [0, 0, 0], cam: null }; }
    fcCancel(st) { if (st.back) { st.spare = st.back; st.back = null; } }
    // the buffers of a layer at the size of its view (made or resized when needed)
    fcEnsure(L, tw, th) {
      const gl = this.gl, sf = this.sceneFmt();   // (F10 · hdrLite: the scene's format)
      if (L.fb && L.tw === tw && L.th === th && L.hdr === this.hdr && L.fmt === sf.name) return true;
      if (L.fb) { gl.deleteFramebuffer(L.fb); gl.deleteTexture(L.col); gl.deleteTexture(L.depth); L.fb = null; }
      L.fmt = sf.name;
      L.col = GL.tex2D(tw, th, sf.gl[0], sf.gl[1], sf.gl[2], { filter: gl.LINEAR });
      L.depth = GL.tex2D(tw, th, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
      L.fb = GL.fbo([L.col], L.depth);
      L.tw = tw; L.th = th; L.hdr = this.hdr;
      return !!L.fb;
    }
    fcDrop() {
      const gl = this.gl, st = this.fc; if (!st) return;
      for (const L of [st.front, st.back, st.spare]) if (L && L.fb) { gl.deleteFramebuffer(L.fb); gl.deleteTexture(L.col); gl.deleteTexture(L.depth); L.fb = null; }
      this.fc = null;
    }
    // a new cache: this frame's eye and look, a wider projection (no sub-pixel jitter), the far sections of this moment
    fcBegin(st, F, E, world, vis, info, now) {
      const FC = VR.UL.Far, b = st.spare, os = FC.grid(info.fov, info.aspect, this.w, this.h);   // (the screen's pixel grid, whole pixels round it)
      const tw = os.tw, th = os.th;
      if (!b || !this.fcEnsure(b, tw, th)) return;
      st.back = b; st.spare = null;
      b.x = info.x; b.y = info.y; b.z = info.z; b.fx = info.fx; b.fy = info.fy; b.fz = info.fz; b.fov = info.fov; b.aspect = info.aspect;
      b.w = this.w; b.h = this.h; b.t = now; b.sun[0] = E.sunDir[0]; b.sun[1] = E.sunDir[1]; b.sun[2] = E.sunDir[2];
      b.scale[0] = os.sx; b.scale[1] = os.sy; b.R = FC.near(world.renderDist);
      mat4.perspective(b.proj, os.fov, os.aspect, 0.06, F.cam.far || 1200);
      mat4.mul(b.vp, b.proj, this.view); mat4.invert(b.inv, b.vp); mat4.frustum(b.planes, b.vp);
      // the strips' frustums (a strip's columns cropped to the whole clip range: what lies outside it is not drawn there)
      const K = FC.SLICES, C = this.fcCrop || (this.fcCrop = mat4.create()), T = this.fcTmp || (this.fcTmp = mat4.create());
      if (!b.strips) b.strips = [];
      for (let k = 0; k < K; k++) {
        const [x0, x1] = FC.strip(k, K, tw), n0 = 2 * x0 / tw - 1, n1 = 2 * x1 / tw - 1, sx = 2 / Math.max(1e-6, n1 - n0);
        C.fill(0); C[0] = sx; C[5] = 1; C[10] = 1; C[15] = 1; C[12] = -(n0 + n1) / 2 * sx;
        mat4.mul(T, C, b.vp);
        if (!b.strips[k]) b.strips[k] = new Float32Array(24);
        mat4.frustum(b.strips[k], T);
      }
      b.camInt[0] = this.camInt[0]; b.camInt[1] = this.camInt[1]; b.camInt[2] = this.camInt[2];
      b.camFrac[0] = this.camFrac[0]; b.camFrac[1] = this.camFrac[1]; b.camFrac[2] = this.camFrac[2];
      b.cam = Object.assign({}, F.cam);
      // (only those in the cache's view: the slices share out what is really drawn)
      const R2 = b.R * b.R; b.list.length = 0;
      for (let i = 0; i < vis.length; i++) {
        const s = vis[i], dx = s.ox + 8 - b.x, dz = s.oz + 8 - b.z;
        if (dx * dx + dz * dz <= R2) continue;
        const ox = s.ox - b.x, oy = s.oy - b.y, oz = s.oz - b.z;
        if (mat4.boxInFrustum(b.planes, ox, oy, oz, ox + 16, oy + 16, oz + 16)) b.list.push(s);
      }
      b.k = 0; b.ok = false;
      this.stats.farBegun = (this.stats.farBegun || 0) + 1;
    }
    // one strip of the cache being drawn (strip 0 first clears it all): within its columns the sky, the far sections
    // (culled by the strip's frustum) and ring 1 with the horizon tiles (they cull by r.planes too); after the last one
    // the two caches swap. Each frame pays about a SLICES-th of the far world, whatever lies where.
    fcSlice(st, F, E) {
      const FC = VR.UL.Far, gl = this.gl, b = st.back, K = FC.SLICES, k = b.k;
      const sv = [this.viewProj, this.invViewProj, this.planes, this.camFrac, this.camInt, this.cam, this.shadowMat];
      this.viewProj = b.vp; this.invViewProj = b.inv; this.planes = b.strips[k]; this.camFrac = b.camFrac; this.camInt = b.camInt; this.cam = b.cam;
      // the shadow lookup is for this frame's eye: moved to the cache's eye, where the strip is drawn from
      const T = this.fcTmp2 || (this.fcTmp2 = mat4.create()), SM = this.fcShadowM || (this.fcShadowM = mat4.create());
      T.fill(0); T[0] = 1; T[5] = 1; T[10] = 1; T[15] = 1; T[12] = b.x - F.cam.x; T[13] = b.y - F.cam.y; T[14] = b.z - F.cam.z;
      this.shadowMat = mat4.mul(SM, sv[6], T);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.tw, b.th);
      gl.disable(gl.SCISSOR_TEST);
      if (k === 0) { gl.depthMask(true); gl.clearColor(E.fogColor[0], E.fogColor[1], E.fogColor[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
      const [x0, x1] = FC.strip(k, K, b.tw);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, 0, x1 - x0, b.th);
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      const p = this.P.sky; gl.useProgram(p.p); this.common(p, E);
      if (p.u.u_skyProbe) gl.uniform1f(p.u.u_skyProbe, this.skyProbe ? 1 : 0);
      gl.uniformMatrix4fv(p.u.u_invViewProj, false, b.inv);
      if (p.u.u_cirrus) gl.uniform1f(p.u.u_cirrus, this.q.clouds >= 2 ? 1 : 0);
      this.fs(p);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      const eye = [b.x, b.y, b.z];
      this.fcTerrain(b.list, E, eye);
      // (step 4) the furniture beyond the near radius: drawn here once, not every frame (liveProps draws the rest)
      if (this.q.smoothFurn) { const sp = this.fcSplitFar || (this.fcSplitFar = { x: 0, y: 0, z: 0, R2: 0, far: true }); sp.x = b.x; sp.y = b.y; sp.z = b.z; sp.R2 = b.R * b.R; this.drawProps(E, eye, false, 0, sp); }
      if (F.horizon) F.horizon.draw(this, E);
      gl.disable(gl.SCISSOR_TEST);
      this.viewProj = sv[0]; this.invViewProj = sv[1]; this.planes = sv[2]; this.camFrac = sv[3]; this.camInt = sv[4]; this.cam = sv[5]; this.shadowMat = sv[6];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB); gl.viewport(0, 0, this.w, this.h);
      if (++b.k < K) return;
      b.ok = true; st.spare = st.front; st.front = b; st.back = null;
      this.stats.farBuilt = (this.stats.farBuilt || 0) + 1;
    }
    // the far sections of a slice, as render() draws its terrain (opaque, cut-out, the VX boxes), from the cache's eye
    fcTerrain(list, E, camPos) {
      const gl = this.gl;
      for (const [p, layer] of [[this.P.opaque, 0], [this.P.cutout, 1]]) {
        gl.useProgram(p.p);
        this.common(p, E);
        this.bindTerrainTextures(p);
        gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
        gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
        gl.uniform3i(p.u.u_camInt, this.camInt[0], this.camInt[1], this.camInt[2]);
        if (p.u.u_wind) gl.uniform1f(p.u.u_wind, E.wind); if (p.u.u_windDir && E.windDir) gl.uniform2f(p.u.u_windDir, E.windDir[0], E.windDir[1]); if (p.u.u_gust) gl.uniform1f(p.u.u_gust, E.gust || 0);
        if (p.u.u_emissiveBoost) gl.uniform1f(p.u.u_emissiveBoost, E.emissiveBoost);
        if (p.u.u_normalStrength) gl.uniform1f(p.u.u_normalStrength, this.q.normals === 0 ? 0 : 1);
        if (p.u.u_mipScale) gl.uniform1f(p.u.u_mipScale, 1);
        if (p.u.u_shadowMat) gl.uniformMatrix4fv(p.u.u_shadowMat, false, this.shadowMat);
        if (p.u.u_shadowTexel) gl.uniform1f(p.u.u_shadowTexel, 1 / (this.shadowSize || 1024));
        this.shadowOffUni(p.u);
        if (layer === 1) gl.disable(gl.CULL_FACE);
        this.drawSections(list, layer, p, camPos, this.planes, false);
        if (layer === 0) { const sp = this.splitVx(list, camPos, undefined, true); this.drawSections(sp.near, 3, p, camPos, this.planes, false); this.drawSections(sp.far, 4, p, camPos, this.planes, false); }
        gl.enable(gl.CULL_FACE);
      }
    }
    // the shown cache into the scene: colour and depth for every pixel (the sky where it has none)
    fcComposite(st, F) {
      const gl = this.gl, f = st.front, S = VR.SHADERS;
      const p = this.P.farComp || (this.P.farComp = GL.program(S.FS_VS, S.FAR_COMP_FS, 'farComp'));
      gl.useProgram(p.p);
      gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
      this.tex(0, f.col, p.u.u_fcCol); this.tex(1, f.depth, p.u.u_fcDepth);
      gl.uniformMatrix4fv(p.u.u_invVP, false, this.invViewProj);
      gl.uniformMatrix4fv(p.u.u_curVP, false, this.viewProj);
      gl.uniformMatrix4fv(p.u.u_fcVP, false, f.vp);
      gl.uniformMatrix4fv(p.u.u_fcInvVP, false, f.inv);
      gl.uniform3f(p.u.u_delta, F.cam.x - f.x, F.cam.y - f.y, F.cam.z - f.z);
      gl.uniform2f(p.u.u_scale, f.scale[0], f.scale[1]);
      { const n = this.w * this.h, sb = this.sceneFmt().bytes; this.fsMark('farComp', this.w, this.h, n * (sb + 4) * 2, n * (sb + 4)); }   // (reads its colour and depth about twice: the reprojection's steps)
      this.fs(p);
      gl.depthFunc(gl.LEQUAL);
    }

    // ------------------------------------------------ smooth props (t-smooth, props.js): one instanced draw per model
    // A section keeps its prop anchors (propSet): per anchor 12 doubles — the origin in world blocks, then the variation
    // and the light. Each frame the origins are written camera-relative into two lists: the full palms within vxLod and
    // the far crosses out to twice that (a bare trunk has no cross; none beyond). Lists and buffers are reused; the
    // shadow pass draws the same lists. Very Low (smoothProps 0) never gets here: the mesher leaves the voxel palms.
    // The furniture (props.js, kinds >= FURN0) rides the same anchors: each piece goes to its model's slot — the smooth
    // mesh nearer than F1 (0.6 × vxLod, 14…28 blocks), the far boxes out to F2 (2 × vxLod, at least 48) — culled by the
    // frustum; one draw per model and distance (opaque, then the glass and the contact shadows blended).
    propSet(sec, props) {
      const PR = VR.Props, n = props ? props.length / 6 : 0;
      if (!n || !PR) { sec.propN = 0; sec.propData = null; sec.propKind = null; sec.propSlot = null; this.propSecs.delete(sec); return; }
      const data = new Float64Array(n * PR.INST), kind = new Int32Array(n), slot = new Int16Array(n);   // (t-form: the surface-nets models' kinds start at 4096)
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        kind[i] = props[o + 3];
        slot[i] = props[o + 3] >= PR.FURN0 ? this.furnSlotOf(props[o + 3], props[o + 4]) : -1;
        PR.anchorData(props[o + 3], props[o], props[o + 1], props[o + 2], props[o + 5], data, i * PR.INST, props[o + 4]);
      }
      sec.propN = n; sec.propData = data; sec.propKind = kind; sec.propSlot = slot;
      this.propSecs.add(sec);
    }
    // the slot of a furniture kind: its model, its reach (for the frustum), its two instance lists (near, far)
    furnSlotOf(kind, facing) {
      const PR = VR.Props, S = this.furnSlots || (this.furnSlots = []), byKind = this.furnByKind || (this.furnByKind = {});
      const ck = kind * 16 + (((facing | 0) >> 2) & 15);   // (a joining sofa's row bits, a rug's sides choose its variant)
      if (byKind[ck] !== undefined) return byKind[ck];
      const key = PR.furnKey(kind, facing | 0), md = key && PR.FURN[key];
      if (!md) return (byKind[ck] = -1);
      let i = S.findIndex(sl => sl.key === key);
      if (i < 0) { i = S.length; S.push({ key, rad: Math.max(md.size[0], md.size[2]) / 2 + 0.3, h: md.size[1] + 0.5, near: new Float32Array(PR.INST * 16), far: new Float32Array(PR.INST * 16), nn: 0, nf: 0, gNear: null, gFar: null, fine: !!md.fine, fl: null, nfi: 0, gFine: null }); this.furnWarm(key); }   // (t-form: fine — a surface-nets model's 32-a-block surface, drawn close by)
      return (byKind[ck] = i);
    }
    // a new model is built in an idle tick, one a tick, when its first piece arrives with a section (a cold build takes
    // up to some 50 ms: in the draw it would stall the frame the house comes into view); the draw builds what is not
    // ready yet itself
    furnWarm(key) {
      const Q = this.furnQ || (this.furnQ = []);
      Q.push(key);
      if (this.furnT) return;
      const tick = () => { this.furnT = 0; const k = Q.shift(); if (k !== undefined && VR.Props) VR.Props.furnModel(k); if (Q.length) this.furnT = setTimeout(tick, 16); };
      this.furnT = setTimeout(tick, 16);
    }
    // a mesh on the GPU: its vertices, indices and an instance buffer in one vertex array (the layout of props.js)
    propVao(m) {
      const gl = this.gl, PR = VR.Props, ST = PR.VSTRIDE * 4, IST = PR.INST * 4;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
      [[0, 3], [3, 3], [6, 2], [8, 3], [11, 1], [12, 1], [13, 1]].forEach(([o, k], loc) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, k, gl.FLOAT, false, ST, o * 4); });
      const inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(7 + k); gl.vertexAttribPointer(7 + k, 4, gl.FLOAT, false, IST, k * 16); gl.vertexAttribDivisor(7 + k, 1); }
      gl.bindVertexArray(null);
      return { vao, inst, cap: 0, n: m.idx.length, nOpaque: m.nOpaque === undefined ? m.idx.length : m.nOpaque };
    }
    propTex(img) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE8); const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    }
    propInit() {
      if (this.propM !== undefined) return this.propM;
      const gl = this.gl, PR = VR.Props;
      if (!PR || !gl || !gl.createVertexArray) return (this.propM = null);
      // the palms' meshes and textures come on the first palm, the furniture's on its first piece (propModels)
      this.propM = { palm: null, cross: null, furnTex: null };
      this.propA = new Float32Array(PR.INST * 256); this.propB = new Float32Array(PR.INST * 256);
      return this.propM;
    }
    palmModels() {
      const ps = this.propM, PR = VR.Props;
      if (!ps.palm) { ps.palm = this.propVao(PR.palm()); ps.palm.tex = this.propTex(PR.atlas()); ps.cross = this.propVao(PR.cross()); ps.cross.tex = this.propTex(PR.silhouette()); }
      return ps;
    }
    // the prop programs, compiled on first use with the terrain's shadow defines (buildPrograms drops them with P)
    propProgram(shadow) {
      const P = this.P, S = VR.SHADERS;
      if (shadow) return P.propShadow || (P.propShadow = GL.program(S.PROP_VS, S.PROP_SHADOW_FS, 'propShadow', this.q.motion ? ['MOTION'] : []));   // (t-motion: the shadow bends with the fronds)
      if (!P.prop) P.prop = GL.program(S.PROP_VS, S.PROP_FS, 'prop', this.propDefines().concat(this.q.motion ? ['MOTION'] : []));
      return P.prop;
    }
    furnProgram(shadow) {
      const P = this.P, S = VR.SHADERS;
      if (shadow) return P.furnShadow || (P.furnShadow = GL.program(S.FURN_VS, S.FURN_SHADOW_FS, 'furnShadow', this.q.motion ? ['MOTION'] : []));
      if (!P.furn) P.furn = GL.program(S.FURN_VS, S.FURN_FS, 'furn', this.propDefines().concat(this.q.motion ? ['MOTION'] : []));   // (t-motion: the hung pieces swing, u_hang)
      return P.furn;
    }
    // t-motion · a smooth piece that hangs (FURN_VS u_hang): [mode, hook, lever] — 1 a lantern hanging from its hook (the
    // 'lantern:1' variant: a chain to the block above; y from the floor of its cell), 2 the town's awnings (their wall at
    // +z of their own frame: the cloth's distance from it, as voxarch.js VX.hangOf); [0, 0, 1] a piece that stands still.
    // (t-polish2, gap 7: a fourth number — 1 for cloth, the awnings: FURN_VS swings it ×gain and ripples its valance)
    hangOf(key) {
      const c = this._hang || (this._hang = new Map());
      let h = c.get(key);
      if (h) return h;
      h = [0, 0, 1, 0];
      if (/^lantern:1$/.test(key)) h = [1, 1.0, 0.8, 0];
      else if (/^auto:vm_town_awning_/.test(key)) { const PR = VR.Props, m = PR && PR.furnModel ? PR.furnModel(key) : null, D = m && m.size ? m.size[2] : 2; h = [2, D / 2 + 0.08 * D, D, 1]; }
      c.set(key, h);
      return h;
    }
    propDefines() { return (this.q.shadows ? ['SHADOWS'] : []).concat(this.q.hshadow ? ['HSHADOW'] : []).concat(this.q.lite ? ['LITE'] : []); }
    // the anchors in reach, camera-relative: list A (full palms, nearer than D1), list B (crosses, nearer than D2), and
    // the furniture by model (near F1, far F2, in the frustum)
    propGather(cam, lvl, D1, D2, furn, planes, refl, shadow, split) {
      const PR = VR.Props, K = PR.INST, FURN0 = PR.FURN0, r1 = D1 * D1, r2m = D2 * D2;
      // refl (t-smooth2): 1 the mirror on tier 1 — the furniture's far forms only; 2 the mirror on tier 2 — the models
      // within 16 blocks, the far forms to 64 (the mirror is half the frame and rippled: run 2 measured +64 draws and
      // +126 k triangles at the pool with the main pass's radii)
      const lod = this.q.vxLod || 48, F1 = Math.max(14, Math.min(28, lod * 0.6)) * (refl === 2 ? 0.6 : 1), F2 = refl === 2 ? 64 : Math.max(48, 2 * lod), f1 = refl === 1 ? 0 : F1 * F1, f2 = F2 * F2;
      // t-form: a surface-nets model's fine surface (32 a block) nearer than F0 (a quarter of vxLod, 8…18 blocks) in the
      // main pass; its shadow and its mirror image take the 16-a-block one. Niedrig (vxLod < SmoothVox.FINE_LOD): none
      const SVx = VR.SmoothVox, F0 = !refl && !shadow && lod >= ((SVx && SVx.FINE_LOD) || 44) ? Math.max(8, Math.min(18, lod * 0.25)) : 0, f0 = F0 * F0;
      const slots = this.furnSlots || [];
      for (let s = 0; s < slots.length; s++) { slots[s].nn = 0; slots[s].nf = 0; slots[s].nfi = 0; }
      let A = this.propA, B = this.propB, nA = 0, nB = 0, nF = 0;
      for (const sec of this.propSecs) {
        const d = sec.propData, kind = sec.propKind, n = sec.propN, ms = sec.propSlot;
        for (let i = 0; i < n; i++) {
          const o = i * K, dx = d[o] - cam[0], dy = d[o + 1] - cam[1], dz = d[o + 2] - cam[2], r2 = dx * dx + dy * dy + dz * dz;
          if (kind[i] >= FURN0) {
            if (!furn || r2 >= f2) continue;
            if (split) { const ex = d[o] - split.x, ez = d[o + 2] - split.z, e2 = ex * ex + ez * ez; if (split.far ? e2 < split.R2 : e2 >= split.R2) continue; }
            const sl = slots[ms[i]]; if (!sl) continue;
            const R = sl.rad;
            if (planes && !mat4.boxInFrustum(planes, dx - R, dy - 0.2, dz - R, dx + R, dy + sl.h, dz + R)) continue;
            let L, at;
            if (sl.fine && r2 < f0) { if (!sl.fl || (sl.nfi + 1) * K > sl.fl.length) { const N = new Float32Array(sl.fl ? sl.fl.length * 2 : K * 16); if (sl.fl) N.set(sl.fl); sl.fl = N; } L = sl.fl; at = sl.nfi++ * K; }
            else if (r2 < f1) { if ((sl.nn + 1) * K > sl.near.length) { const N = new Float32Array(sl.near.length * 2); N.set(sl.near); sl.near = N; } L = sl.near; at = sl.nn++ * K; }
            else { if ((sl.nf + 1) * K > sl.far.length) { const N = new Float32Array(sl.far.length * 2); N.set(sl.far); sl.far = N; } L = sl.far; at = sl.nf++ * K; }
            for (let k = 3; k < K; k++) L[at + k] = d[o + k];
            L[at] = dx; L[at + 1] = dy; L[at + 2] = dz;
            nF++;
            continue;
          }
          if (r2 >= r2m) continue;
          let L, at;
          if (lvl >= 2 && r2 < r1) { if ((nA + 1) * K > A.length) { const N = new Float32Array(A.length * 2); N.set(A); A = this.propA = N; } L = A; at = nA++ * K; }
          else if (kind[i] === 1) { if ((nB + 1) * K > B.length) { const N = new Float32Array(B.length * 2); N.set(B); B = this.propB = N; } L = B; at = nB++ * K; }
          else continue;
          for (let k = 3; k < K; k++) L[at + k] = d[o + k];
          L[at] = dx; L[at + 1] = dy; L[at + 2] = dz;
        }
      }
      this.propNA = nA; this.propNB = nB; this.propNF = nF;
    }
    // one model, one draw: its instance buffer takes the list; the index range [first, first + count) of the mesh
    propFlush(m, n, arr, u, tex, first, count) {
      if (!n) return;
      const gl = this.gl, K = VR.Props.INST, c = count === undefined ? m.n : count;
      if (!c) return;
      gl.bindVertexArray(m.vao);
      if (arr) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
        if (n > m.cap) { m.cap = Math.max(16, Math.ceil(n * 1.5)); gl.bufferData(gl.ARRAY_BUFFER, m.cap * K * 4, gl.DYNAMIC_DRAW); }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, n * K);
      }
      if (u.u_tex && tex) { gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.u_tex, 8); }
      gl.drawElementsInstanced(gl.TRIANGLES, c, gl.UNSIGNED_SHORT, (first | 0) * 2, n);
      this.stats.draws++; this.stats.tris += (c / 3) * n;
      gl.bindVertexArray(null);
    }
    propUniforms(p, E, shadow) {
      const gl = this.gl, u = p.u;
      gl.useProgram(p.p);
      this.common(p, E);
      gl.uniformMatrix4fv(u.u_viewProj, false, shadow ? this.shadowMat : this.viewProj);
      if (u.u_wind) gl.uniform1f(u.u_wind, E.wind);
      if (u.u_windDir) { const wd = E.windDir || [1, 0]; gl.uniform2f(u.u_windDir, wd[0], wd[1]); }
      if (u.u_gust) gl.uniform1f(u.u_gust, E.gust || 0);   // (t-motion: MOTION's palms stand in the gust bands)
      if (u.u_camPos) { const pc = this.propCam; if (pc) gl.uniform3f(u.u_camPos, pc[0], pc[1], pc[2]); else if (this.cam) gl.uniform3f(u.u_camPos, this.cam.x, this.cam.y, this.cam.z); }   // (the point the instances are relative to: propGather's camPos)
      if (u.u_emissiveBoost) gl.uniform1f(u.u_emissiveBoost, E.emissiveBoost || 0);
      if (!shadow) {
        if (u.u_shadowMat) gl.uniformMatrix4fv(u.u_shadowMat, false, this.shadowMat);
        if (u.u_shadowTexel) gl.uniform1f(u.u_shadowTexel, 1 / (this.shadowSize || 1024));
        this.shadowOffUni(u);
        if (u.u_shadowMap && this.shadowTex) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.shadowRead || this.shadowTex); gl.uniform1i(u.u_shadowMap, 3); }
      }
      return u;
    }
    // F9 · (step 4) the props of the main pass: with the far cache shown, the furniture beyond its near radius is in the
    // cache (fcSlice draws it there once) — only the pieces within it are drawn here every frame
    liveProps(E, camPos, fc) {
      if (!this.q.smoothProps && !this.q.smoothFurn) return;
      let split = null;
      if (fc && fc.front && this.q.smoothFurn) { const f = fc.front; split = this.fcSplitNear || (this.fcSplitNear = { x: 0, y: 0, z: 0, R2: 0, far: false }); split.x = f.x; split.y = f.y; split.z = f.z; split.R2 = f.R * f.R; }
      this.drawProps(E, camPos, false, 0, split);
    }
    // refl (t-smooth2): the water's mirrored pass (reflectPass) — 2 the props as in the main pass, 1 their far forms only
    // (the crosses and the boxes: the quarter-size reflection of the lower water tier); no glass, no contact shadows there
    // split (F9): the furniture only on one side of a radius round a point ({x, z, R2, far}); far: the far cache's pass
    // (furniture only, the palms stay live: they sway)
    drawProps(E, camPos, shadow, refl, split) {
      const lvl0 = this.q.smoothProps | 0, furn = this.q.smoothFurn | 0, lvl = split && split.far ? 0 : refl === 1 ? Math.min(1, lvl0) : lvl0;
      if ((!lvl0 && !furn) || !this.propSecs || !this.propSecs.size) return;
      const ps = this.propInit(); if (!ps) return;
      const gl = this.gl, D1 = this.q.vxLod || 48;
      this.propCam = camPos;   // (t-motion: MOTION's palms find their place in the gust bands from it)
      this.propGather(camPos, lvl, lvl >= 2 ? D1 : 0, lvl ? 2 * D1 : 0, furn, shadow ? this.shadowPlanes : this.planes, refl | 0, !!shadow, split);
      const cullWas = gl.isEnabled(gl.CULL_FACE);
      // the palms: two-sided fronds
      if (this.propNA || this.propNB) {
        const pm = this.palmModels(), u = this.propUniforms(this.propProgram(shadow), E, shadow);
        gl.disable(gl.CULL_FACE);
        this.propFlush(pm.palm, this.propNA, this.propA, u, pm.palm.tex);
        this.propFlush(pm.cross, this.propNB, this.propB, u, pm.cross.tex);
      }
      // the furniture: closed meshes (back faces culled; the leaves carry both faces), then the glass and the soft
      // contact shadows blended over the scene (the main pass only)
      if (this.propNF) {
        const PR = VR.Props, slots = this.furnSlots, u = this.propUniforms(this.furnProgram(shadow), E, shadow);
        if (!ps.furnTex) ps.furnTex = this.propTex(PR.furnAtlas());
        gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
        for (const sl of slots) {
          if (u.u_hang) { const h = this.hangOf(sl.key); gl.uniform4f(u.u_hang, h[0], h[1], h[2], h[3]); }   // (t-motion)
          if (sl.nn) { if (!sl.gNear) { const m = PR.furnModel(sl.key); sl.gNear = this.propVao(m.near); } this.propFlush(sl.gNear, sl.nn, sl.near, u, ps.furnTex, 0, sl.gNear.nOpaque); }
          if (sl.nf) { if (!sl.gFar) { const m = PR.furnModel(sl.key); sl.gFar = m.far ? this.propVao(m.far) : { n: 0 }; } if (sl.gFar.n) this.propFlush(sl.gFar, sl.nf, sl.far, u, ps.furnTex, 0, sl.gFar.nOpaque); }
          if (sl.nfi) { if (!sl.gFine) { const m = PR.furnModel(sl.key); sl.gFine = m.fine ? this.propVao(m.fine) : { n: 0 }; } if (sl.gFine.n) this.propFlush(sl.gFine, sl.nfi, sl.fl, u, ps.furnTex, 0, sl.gFine.nOpaque); }   // t-form
        }
        if (!shadow && !refl) {
          gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
          for (const sl of slots) if (sl.nn && sl.gNear && sl.gNear.n > sl.gNear.nOpaque) { if (u.u_hang) { const h = this.hangOf(sl.key); gl.uniform4f(u.u_hang, h[0], h[1], h[2], h[3]); } this.propFlush(sl.gNear, sl.nn, null, u, ps.furnTex, sl.gNear.nOpaque, sl.gNear.n - sl.gNear.nOpaque); }
          for (const sl of slots) if (sl.nfi && sl.gFine && sl.gFine.n > sl.gFine.nOpaque) { if (u.u_hang) { const h = this.hangOf(sl.key); gl.uniform4f(u.u_hang, h[0], h[1], h[2], h[3]); } this.propFlush(sl.gFine, sl.nfi, null, u, ps.furnTex, sl.gFine.nOpaque, sl.gFine.n - sl.gFine.nOpaque); }   // t-form
          gl.depthMask(true); gl.disable(gl.BLEND);
        }
      }
      if (cullWas) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
    }

    // ------------------------------------------------ clouds
    updateClouds(E, cam) {
      const cell = 12, R = (this.q.clouds >= 2 ? 44 : 30) + (this.q.horizon ? 20 : 0); // cells radius
      const dr = E.cloudDrift, wind = dr ? dr[0] : E.time * 0.9, windZ = dr ? dr[1] : 0;   // (t-motion: the drift along the wind's heading)
      const ocx = Math.floor((cam.x + wind) / cell), ocz = Math.floor((cam.z + windZ) / cell);
      const cov = Math.round(E.cloudCover * 20) / 20;
      const key = ocx + ',' + ocz + ',' + cov.toFixed(2) + ',' + R;
      if (key !== this.cloudKey) {
        this.cloudKey = key;
        // (e-perf2: the instances in a kept Float64Array with a count — the step made ~0.2 MB of garbage a frame on Very Low;
        // an array's length set to 0 lets its store go, so every step grew it again)
        let inst = this.cloudTmp || (this.cloudTmp = new Float64Array(16384)), ni = 0;
        const nz = VR.cloudNoise || (VR.cloudNoise = new VR.Simplex(9173));
        const thr = VR.Clouds ? VR.Clouds.boxThr(cov) : 0.72 - cov * 0.36;   // t-sky2: clear weather sparser (clouds.js)
        // cumulus: every run of cloud cells is a flat base slab; where the cloud noise peaks, narrower and
        // taller boxes stack on top of it (instance w = yOffset·8 + thickness, in cells of 4 blocks)
        const push = (x0, z, len, yo, th) => { if (ni + 4 > inst.length) { const g = new Float64Array(inst.length * 2); g.set(inst); inst = this.cloudTmp = g; } inst[ni++] = x0; inst[ni++] = z; inst[ni++] = len; inst[ni++] = yo * 8 + Math.min(7.9, th); };
        // e-engine: the cells' noise kept by their place (256 × 256, wider than the grid): a step of the camera by one cell
        // computes one new row, not the whole grid again (it was a 20–27 ms frame every ~0.6 s of flight here)
        const CV = this.cloudV || (this.cloudV = { v: new Float64Array(65536), gx: new Int32Array(65536).fill(-2147483648), gz: new Int32Array(65536) });
        for (let z = -R; z <= R; z++) {
          let run = 0, runStart = 0, ex = 0;
          for (let x = -R; x <= R + 1; x++) {
            let on = false, v = 0;
            if (x <= R && x * x + z * z <= R * R) {
              const gx = ocx + x, gz = ocz + z, ci = ((gz & 255) << 8) | (gx & 255);
              if (CV.gx[ci] === gx && CV.gz[ci] === gz) v = CV.v[ci];
              else { v = (nz.n2(gx * 0.085, gz * 0.085) * 0.65 + nz.n2(gx * 0.27 + 50, gz * 0.27) * 0.35) * 0.5 + 0.5; CV.v[ci] = v; CV.gx[ci] = gx; CV.gz[ci] = gz; }
              on = v > thr;
            }
            if (on) { if (!run) { runStart = x; ex = 0; } run++; ex = Math.max(ex, v - thr); }
            else if (run) {
              const gz = ocz + z, alt = (gz * 7 + runStart * 13) & 1;
              push(runStart, z, run, 0, 1.2 + alt * 0.4);
              const puff = Math.min(1, ex / 0.14);
              if (run >= 3 && puff > 0.15) push(runStart + 1, z, run - 2, 1.2 + alt * 0.4, 0.8 + puff * 2.6);
              if (run >= 5 && puff > 0.45) push(runStart + 2, z, run - 4, 2.0 + alt * 0.4 + puff * 2.6, 0.6 + puff * 2.2);
              run = 0;
            }
          }
        }
        // front-to-back so that (with depth writes on) each pixel blends about one cloud face, not dozens
        // (e-perf2: the order sorted as indices by a kept key array — ties by place, as the stable sort of the arrays did —
        // and written straight into a kept Float32Array: the same bytes, no array a run)
        const cxr = (cam.x + wind) / cell - ocx, czr = (cam.z + windZ) / cell - ocz, n = ni >> 2;
        if (!this.cloudKeyD || this.cloudKeyD.length < n) { const cap = Math.max(1024, n * 2); this.cloudKeyD = new Float64Array(cap); this.cloudOrd = new Uint32Array(cap); this.cloudData = new Float32Array(cap * 4); }
        const kd = this.cloudKeyD, ord = this.cloudOrd.subarray(0, n), data = this.cloudData;
        for (let r = 0; r < n; r++) { const i = r * 4, mx = inst[i] + inst[i + 2] * 0.5; kd[r] = (mx - cxr) ** 2 + (inst[i + 1] + 0.5 - czr) ** 2 + Math.floor(inst[i + 3] / 8) * 0.3; ord[r] = r; }
        ord.sort((a, b) => (kd[a] < kd[b] ? -1 : kd[a] > kd[b] ? 1 : a - b));   // (small integers back: a float difference is a heap number each call)
        for (let j = 0; j < n; j++) { const i = ord[j] * 4, o = j * 4; data[o] = inst[i]; data[o + 1] = inst[i + 1]; data[o + 2] = inst[i + 2]; data[o + 3] = inst[i + 3]; }
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudInst);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW, 0, n * 4);   // (WebGL 2: the first n × 4 floats)
        this.cloudCount = n;
        this.cloudCell = cell; this.cloudBase = [ocx, ocz]; this.cloudR = R * cell;
      }
      return { cell, wind, windZ };
    }
    drawClouds(E) {
      if (!this.q.clouds || E.dimId !== 0 && E.dimId !== 3) return;
      // balanced and above (t-clouds): the cumulus as sprites, the fog banks under the Sky Isles and the citadel's anchors
      if (this.q.clouds >= 2 && E.dimId === 0) { this.drawPuffs(E); return; }
      const gl = this.gl, cam = this.cam;
      const { cell, wind, windZ } = this.updateClouds(E, cam);
      if (!this.cloudCount) return;
      const p = this.P.cloud;
      gl.useProgram(p.p);
      this.common(p, E);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      const cloudY = E.dimId === 3 ? 60 : 250;   // above the Mountain Station's mast; the citadel spire tip pierces the deck
      const ox = this.cloudBase[0] * cell - wind - cam.x, oz = this.cloudBase[1] * cell - windZ - cam.z;
      gl.uniform3f(p.u.u_cloudOrigin, ox, cloudY - cam.y, oz);
      gl.uniform3f(p.u.u_cell, cell, 4, cell);
      gl.uniform1f(p.u.u_cloudAlpha, 0.86);
      if (p.u.u_cloudR) gl.uniform1f(p.u.u_cloudR, this.cloudR || 500);
      // t-sky2: by day in clear weather the box clouds high in the view fade out fully (clouds.js BOX_HIGH: from 20°, gone by
      // 37°): the nebula overhead stays clear on Low and Very Low too, and the runs faded to nothing are not drawn
      if (p.u.u_cloudHigh && VR.Clouds) { const BH = VR.Clouds.BOX_HIGH || VR.Clouds.HIGH; gl.uniform4f(p.u.u_cloudHigh, BH.from, 1 / (BH.to - BH.from), VR.Clouds.clearDay(E.cloudCover, E.skyDay ? E.skyDay[2] : 0), 0); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.CULL_FACE);
      gl.depthMask(true); gl.depthFunc(gl.LESS);
      gl.bindVertexArray(this.cloudVAO);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.cloudCount);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // ------------------------------------------------ puffs (t-clouds, balanced and above): sprites, see clouds.js
    initPuffs() {
      const gl = this.gl;
      this.puffCorner = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffCorner);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
      // 0: the fog banks and anchors (world space), 1: the cumulus (cloud space, drawn at − wind)
      this.puffVAO = [0, 1].map(() => {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.puffCorner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
        gl.bindVertexArray(null);
        return { vao, buf, n: 0 };
      });
      this.puffKey = ''; this.puffCount = 0;
    }
    updatePuffs(E, cam) {
      const dr = E.cloudDrift, cov = VR.Sky3 && VR.Sky3.puffCover ? VR.Sky3.puffCover(E) : Math.round(E.cloudCover * 20) / 20, wind = dr ? dr[0] : E.time * 0.9, windZ = dr ? dr[1] : 0, cell = VR.Clouds.CELL;   // (t-motion: the drift along the wind's heading, env.js)
      const ocx = Math.floor((cam.x + wind) / cell), ocz = Math.floor((cam.z + windZ) / cell);
      const key = ocx + ',' + ocz + ',' + cov.toFixed(2) + ',' + Math.floor(cam.x / 96) + ',' + Math.floor(cam.z / 96) + ',' + (this.valleyFogV | 0);   // (t-motion: the valley fog's version)
      if (key === this.puffKey) return;
      this.puffKey = key;
      const f = VR.Clouds.field(cam, wind, { cover: cov, windZ, ground: this.bankGround }), gl = this.gl;   // (f-golden: the isles' banks over the void only — game.js sets bankGround)
      let fogL = f.fog;
      if (this.valleyFog && this.valleyFog.length) { const d2 = (q) => (q[0] - cam.x) * (q[0] - cam.x) + (q[2] - cam.z) * (q[2] - cam.z); fogL = this.valleyFog.concat(f.fog).sort((a, b) => d2(b) - d2(a)); }   // (t-motion: the morning's banks in the valleys, game.js — far to near with the others)
      const lists = [VR.Clouds.pack(fogL), VR.Clouds.pack(f.cumulus)];
      for (let i = 0; i < 2; i++) {
        const v = this.puffVAO[i];
        gl.bindBuffer(gl.ARRAY_BUFFER, v.buf); gl.bufferData(gl.ARRAY_BUFFER, lists[i], gl.DYNAMIC_DRAW);
        v.n = lists[i].length / VR.Clouds.SPRITE_FLOATS;
      }
    }
    drawPuffs(E) {
      const gl = this.gl, cam = this.cam;
      const vol = !!(VR.Sky3 && VR.Sky3.vol(this.q));   // (t-sky3 · Wolken mit Volumen: its own atlas — thickness, normal, occlusion: sky3.js)
      if (this.cloudAtlas && vol !== !!this.cloudAtlasVol) { gl.deleteTexture(this.cloudAtlas); this.cloudAtlas = null; }
      if (!this.cloudAtlas) { this.cloudAtlasVol = vol; this.cloudAtlas = GL.tex2D(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { data: vol ? VR.Sky3.atlas() : VR.Clouds.atlas(), filter: gl.LINEAR }); }
      this.updatePuffs(E, cam);
      const p = this.P.puff, u = p.u;
      gl.useProgram(p.p); this.common(p, E);
      gl.uniformMatrix4fv(u.u_viewProj, false, this.viewProj);
      // the billboard axes of the game's camera (player.lookDir: yaw 0 looks along −z)
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const right = [cy, 0, -sy], up = [sy * sp, cp, cy * sp];
      gl.uniform3f(u.u_camRight, right[0], right[1], right[2]); gl.uniform3f(u.u_camUp, up[0], up[1], up[2]);
      const L = E.sunDir, lx = L[0] * right[0] + L[2] * right[2], ly = L[0] * up[0] + L[1] * up[1] + L[2] * up[2];
      const ll = Math.hypot(lx, ly) || 1, sk = Math.min(1, Math.max(0, (L[1] + 0.12) / 0.24));
      gl.uniform2f(u.u_sunScreen, lx / ll, ly / ll); gl.uniform1f(u.u_sunK, sk * sk * (3 - 2 * sk));
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      this.tex(0, this.cloudAtlas, u.u_cloudTex);
      const fog = this.puffVAO[0], cu = this.puffVAO[1];
      // the fade radius: the fog banks are fixed in the world (they reach 300 blocks from the islands), the cumulus fades at
      // the edge of its window (clouds.js RANGE cells), so no cloud pops in or out at the window's edge
      gl.uniform1f(u.u_fogK, 1); gl.uniform1f(u.u_cloudR, 640); gl.uniform3f(u.u_origin, -cam.x, -cam.y, -cam.z);
      const HI = VR.Clouds.HIGH;
      if (u.u_cloudHigh) gl.uniform4f(u.u_cloudHigh, HI.from, 1 / (HI.to - HI.from), 0, 0);
      if (fog.n) { gl.bindVertexArray(fog.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, fog.n); }
      // t-sky2: by day in clear weather the high cumulus thin out (clouds.js HIGH): the ones seen sit low and far
      if (u.u_cloudHigh) gl.uniform4f(u.u_cloudHigh, HI.from, 1 / (HI.to - HI.from), HI.k * VR.Clouds.clearDay(E.cloudCover, E.skyDay ? E.skyDay[2] : 0), 0);
      gl.uniform1f(u.u_fogK, 0); gl.uniform1f(u.u_cloudR, VR.Clouds.RANGE * VR.Clouds.CELL * 1.04);
      { const dr = E.cloudDrift; gl.uniform3f(u.u_origin, -(dr ? dr[0] : E.time * 0.9) - cam.x, -cam.y, -(dr ? dr[1] : 0) - cam.z); }
      if (cu.n) { gl.bindVertexArray(cu.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cu.n); }
      this.puffCount = fog.n + cu.n;
      gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
    }

    // ------------------------------------------------ ships (block grids with a model matrix)
    uploadShip(sections) {
      const out = [];
      for (const sec of sections) {
        const o = { ox: sec.ox, oy: sec.oy, oz: sec.oz, mesh: [null, null, null] };
        this.uploadSection(o, { cx: 0, cz: 0 }, 0, sec.opaque, sec.cutout, sec.trans);
        o.ox = sec.ox; o.oy = sec.oy; o.oz = sec.oz;
        out.push(o);
      }
      return out;
    }
    freeShip(list) { for (const o of list) this.freeSection(o); }
    // F10 · postLite: a ship with water (rare) when this frame skipped the refraction copy — copied now, before its
    // translucent faces (the copy then holds the terrain's water too; nothing else differs)
    shipCopy(ship) {
      let w = false; for (const s of ship.gpu) if (s.transW) { w = true; break; }
      if (!w) return;
      const gl = this.gl;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sceneFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.copyFB);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB);
      this.copied = true;
    }
    drawShip(ship, E, layerSet) {
      const gl = this.gl, cam = this.cam;
      const model = ship.modelMat, nm = ship.normalMat;
      const progs = layerSet === 'trans' ? [[this.P.shipTrans, 2]] : [[this.P.shipOpaque, 0], [this.P.shipCutout, 1]];
      for (const [p, layer] of progs) {
        gl.useProgram(p.p);
        this.common(p, E);
        this.bindTerrainTextures(p);
        if (layer === 2 && this.q.postLite && !this.copied) this.shipCopy(ship);   // (F10 · postLite: the frame skipped the copy)
        if (layer === 2) { this.tex(4, this.copyCol, p.u.u_sceneColor); this.tex(5, this.copyDepth, p.u.u_sceneDepth); if (p.u.u_reflDepth) gl.uniform1i(p.u.u_reflDepth, 9); gl.uniform2f(p.u.u_screen, this.w, this.h); gl.uniform2f(p.u.u_nearFar, 0.06, cam.far || 1200); if (p.u.u_underwater) gl.uniform1f(p.u.u_underwater, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
        gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
        gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
        gl.uniform3i(p.u.u_camInt, this.camInt[0], this.camInt[1], this.camInt[2]);
        gl.uniformMatrix4fv(p.u.u_model, false, model);
        gl.uniformMatrix3fv(p.u.u_normalMat, false, nm);
        if (p.u.u_wind) gl.uniform1f(p.u.u_wind, 0);
        if (p.u.u_emissiveBoost) gl.uniform1f(p.u.u_emissiveBoost, E.emissiveBoost);
        if (p.u.u_normalStrength) gl.uniform1f(p.u.u_normalStrength, 1);
        if (p.u.u_clipNear) gl.uniform1f(p.u.u_clipNear, ship.clipNear || 0);
        if (p.u.u_shadowMat) gl.uniformMatrix4fv(p.u.u_shadowMat, false, this.shadowMat);
        if (p.u.u_shadowTexel) gl.uniform1f(p.u.u_shadowTexel, 1 / (this.shadowSize || 1024));
        this.shadowOffUni(p.u);
        gl.disable(gl.CULL_FACE);
        for (const s of ship.gpu) {
          const m = s.mesh[layer]; if (!m) continue;
          gl.bindVertexArray(m.arena.vao);
          gl.uniform3f(p.u.u_origin, s.ox, s.oy, s.oz);
          if (m.q) gl.drawElements(gl.TRIANGLES, m.count * 1.5, gl.UNSIGNED_INT, m.off * 6); else gl.drawArrays(gl.TRIANGLES, m.off, m.count);
          this.stats.draws++;
        }
        gl.enable(gl.CULL_FACE);
        if (layer === 2) gl.disable(gl.BLEND);
      }
    }

    // ------------------------------------------------ fullscreen helpers
    fs(p) { const gl = this.gl; gl.bindVertexArray(this.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); void p; }
    // F10 · the frame's full-screen passes and blits (stats.fsPasses) and, with passLog on (the tests), each with its size and
    // the bytes it reads and writes (stats.fsList; ipu.js bytes sums them) — no allocation unless passLog is on
    fsMark(name, w, h, rd, wr, fetch) { const s = this.stats; s.fsPasses = (s.fsPasses || 0) + 1; if (this.passLog) (s.fsList || (s.fsList = [])).push({ name, w, h, rd, wr, fetch: fetch || 0 }); }
    // F10 · postLite: does a translucent layer hold water or aether (the mesher's kinds 1, 6, 7 in w5 bits 8–10; w5 is the 6th
    // ushort of a vertex) — they read the refraction copy, glass does not. Once per upload.
    transWaterOf(d) {
      if (!d) return false;
      for (let i = 5; i < d.length; i += 8) { const k = (d[i] >> 8) & 7; if (k === 1 || k === 6 || k === 7) return true; }
      return false;
    }
    // t-material: does a translucent layer hold glass (the mesher's kind 0: panes, stained glass, VX glass) — once per upload
    transGlassOf(d) {
      if (!d) return false;
      for (let i = 5; i < d.length; i += 8) if (((d[i] >> 8) & 7) === 0) return true;
      return false;
    }
    // t-material: glass in this frame's view (as waterInView)
    glassInView(vis) {
      const cam = this.cam, P = this.planes;
      for (let i = 0; i < vis.length; i++) {
        const s = vis[i];
        if (!s.transG || !s.mesh[2] || (s.fade !== undefined && s.fade <= 0)) continue;
        const ox = s.ox - cam.x, oy = s.oy - cam.y, oz = s.oz - cam.z;
        if (mat4.boxInFrustum(P, ox, oy, oz, ox + 16, oy + 16, oz + 16)) return true;
      }
      return false;
    }
    // water or aether in this frame's view (a visible section with such a translucent layer inside the frustum)
    waterInView(vis) {
      const cam = this.cam, P = this.planes;
      for (let i = 0; i < vis.length; i++) {
        const s = vis[i];
        if (!s.transW || !s.mesh[2] || (s.fade !== undefined && s.fade <= 0)) continue;
        const ox = s.ox - cam.x, oy = s.oy - cam.y, oz = s.oz - cam.z;
        if (mat4.boxInFrustum(P, ox, oy, oz, ox + 16, oy + 16, oz + 16)) return true;
      }
      return false;
    }
    // the god rays' strength this frame (0: none) — the same rule as post(): the sun (or the moon) on the screen
    raysAt(F, E) {
      if (!this.q.rays || E.dimId !== 0 || F.underwater) return 0;
      const L = E.sunDir[1] > 0 ? E.sunDir : E.moonDir, m = this.viewProj;
      const c0 = L[0] * 100, c1 = L[1] * 100, c2 = L[2] * 100;
      const cx = m[0] * c0 + m[4] * c1 + m[8] * c2 + m[12], cy = m[1] * c0 + m[5] * c1 + m[9] * c2 + m[13], cw = m[3] * c0 + m[7] * c1 + m[11] * c2 + m[15];
      if (cw <= 0) return 0;
      const sx = (cx / cw) * 0.5 + 0.5, sy = (cy / cw) * 0.5 + 0.5;
      return Math.max(0, 1 - Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5)) * 1.6) * Math.min(1, L[1] * 4) * (1 - E.rain);
    }
    // ---- the refraction copy: the water and the aether read the scene's colour and depth under them; TSR and the god rays
    // read the depth (the hand clears it before it is drawn). F10 · postLite: the colour only when water or aether is in
    // view, the depth only when that, TSR or the rays need it (a ship's water copies on demand in drawShip)
    refrCopy(F, E, vis) {
      const gl = this.gl;
      let col = true, dep = true;
      if (this.q.postLite && this.q.plCopy !== false) { col = this.waterInView(vis) || ((this.q.pbr | 0) >= 2 && this.glassInView(vis)); dep = col || !!this.jit || this.raysAt(F, E) > 0.02; }   // (plCopy / plRays false: one part off, for the measurement; t-material: the window panes read it on High)
      this.copied = col; this.depCopied = !!dep;   // (warp.js reads the opaque depth from the copy: the hand's pass clears the scene's)
      if (!col && !dep) return;
      const n = this.w * this.h, sb = this.sceneFmt().bytes;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sceneFB);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.copyFB);
      if (col) { this.fsMark('copyColour', this.w, this.h, n * sb, n * sb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
      if (dep) { this.fsMark('copyDepth', this.w, this.h, n * 4, n * 4); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); }
    }
    // F10 · postLite: the god rays from a ¼-res sky mask (one pass reads the full-res depth and colour once), then the same
    // 28-step march over the mask
    raysLite(sx, sy, strength) {
      const gl = this.gl, P = this.P, sb = this.sceneFmt().bytes, rw = this.raysW, rh = this.raysH;
      if (!this.raysMaskTex || this.raysMaskW !== rw || this.raysMaskH !== rh || this.raysMaskFmt !== this.sceneFmt().name) {
        if (this.raysMaskFB) { gl.deleteFramebuffer(this.raysMaskFB); gl.deleteTexture(this.raysMaskTex); }
        const sf = this.sceneFmt().gl;
        this.raysMaskTex = GL.tex2D(rw, rh, sf[0], sf[1], sf[2], {}); this.raysMaskFB = GL.fbo([this.raysMaskTex]);
        this.raysMaskW = rw; this.raysMaskH = rh; this.raysMaskFmt = this.sceneFmt().name;
      }
      const pm = P.raysMask || (P.raysMask = GL.program(S.FS_VS, S.RAYS_MASK_FS, 'raysMask'));
      gl.useProgram(pm.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.raysMaskFB); gl.viewport(0, 0, rw, rh);
      this.tex(0, this.copyDepth, pm.u.u_depth); this.tex(1, this.sceneCol, pm.u.u_color);
      gl.uniform2f(pm.u.u_texel, 1 / this.w, 1 / this.h);
      this.fsMark('raysMask', rw, rh, this.w * this.h * sb + this.w * this.h, rw * rh * sb, rw * rh * 8);
      this.fs(pm);
      const p = P.raysM || (P.raysM = GL.program(S.FS_VS, S.RAYS_FS, 'raysM', ['MASK']));
      gl.useProgram(p.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.raysFB); gl.viewport(0, 0, rw, rh);
      this.tex(1, this.raysMaskTex, p.u.u_color);
      gl.uniform2f(p.u.u_sunScreen, sx, sy);
      gl.uniform1f(p.u.u_raysStrength, strength);
      this.fsMark('rays', rw, rh, rw * rh * sb, rw * rh * sb, rw * rh * 28);
      this.fs(p);
    }
    // ---- t-material · the screen-space mirror (plan 2026-10-15-t-material.md, step 2; gloss tier 2 = High and up). The
    // terrain draws into its own framebuffer — the scene's colour and depth and a second target (RGBA8: the normal, the
    // mirror's weight and roughness), so no other pass ever writes that target; ssrPass then marches the reflected rays at
    // half size and mixes the hits into the scene by the full-size weight. Off: nothing is made, nothing is drawn.
    ssrFree() {
      const gl = this.gl, S = this.ssr; if (!S) return;
      for (const f of [S.mrtFB, S.fb, S.applyFB, S.tdFB]) if (f) gl.deleteFramebuffer(f);
      for (const t of [S.mat, S.tex, S.tdepth]) if (t) gl.deleteTexture(t);
      this.ssr = null;
    }
    // t-polish2 · gap 1 (docs/superpowers/plans/2026-10-16-t-polish2.md): the mirror sees the furniture, the people and the
    // ships — t1_22's floor holds the heroes and the posts upside down. After the terrain its depth is kept (one depth
    // blit, High and up: the mirror's tier), the props, the far land and the models are drawn into the scene alone, and
    // only then does ssrPass march: the rays meet the lamp posts and the people, and a pixel where one of them stands in
    // front of the mirror's surface (its depth nearer than the kept one) keeps no mirror. Without the kept depth (a driver
    // that cannot make the target) the mirror marches right after the terrain as before.
    ssrKeep() {
      const gl = this.gl, S = this.ssr;
      if (!S || !S.tdFB) return false;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.mrtFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.tdFB);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB); gl.viewport(0, 0, this.w, this.h);
      this.fsMark('ssrKeep', this.w, this.h, this.w * this.h * 4, this.w * this.h * 4);
      return (S.kept = true);
    }
    ssrBegin() {
      const gl = this.gl;
      this.ssrOn = false;
      // (a driver that cannot draw into the two targets: the mirror stays off for this scene format — not built and thrown
      //  away again every frame; a new format tries once more)
      if (!this.q.ssr || !this.sceneFB || this.ssrBroken === this.sceneFmt().name) { if (this.ssr) this.ssrFree(); return false; }
      let S = this.ssr;
      if (!S || S.col !== this.sceneCol || S.w !== this.w || S.h !== this.h || S.fmt !== this.sceneFmt().name) {
        this.ssrFree();
        const w = this.w, h = this.h, hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), hdr = this.hdr;
        const mat = GL.tex2D(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { filter: gl.NEAREST });
        const tex = GL.tex2D(hw, hh, hdr ? gl.RGBA16F : gl.RGBA8, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, { filter: gl.LINEAR });
        S = this.ssr = { col: this.sceneCol, w, h, hw, hh, fmt: this.sceneFmt().name, mat, tex, mrtFB: GL.fbo([this.sceneCol, mat], this.sceneDepth), fb: GL.fbo([tex]), applyFB: GL.fbo([this.sceneCol]) };
        if (!S.mrtFB || !S.fb || !S.applyFB) { this.ssrFree(); this.ssrBroken = S.fmt; return false; }
        // (t-polish2: the terrain's kept depth — ssrKeep; none, and the mirror marches before the props as before)
        S.tdepth = GL.tex2D(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
        S.tdFB = S.tdepth ? GL.fbo([], S.tdepth) : null;
      }
      S.kept = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.mrtFB);
      gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
      this.ssrOn = true;
      return true;
    }
    ssrPass(F, E) {
      const gl = this.gl, S = this.ssr, P = this.P, t0 = performance.now();
      if (!S) return;
      if (!P.ssr) { P.ssr = GL.program(VR.SHADERS.FS_VS, VR.SHADERS.SSR_FS, 'ssr'); P.ssrApply = GL.program(VR.SHADERS.FS_VS, VR.SHADERS.SSR_APPLY_FS, 'ssrApply'); }
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      // the march, half size
      let p = P.ssr; gl.useProgram(p.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, S.hw, S.hh);
      const td = S.kept ? S.tdepth : this.sceneDepth, far = (F.cam && F.cam.far) || 1200;   // (t-polish2: the terrain's kept depth; none kept — the scene's, which is the terrain's then)
      this.tex(0, this.sceneDepth, p.u.u_depth); this.tex(1, S.mat, p.u.u_mat); this.tex(2, this.sceneCol, p.u.u_color); this.tex(3, td, p.u.u_tdepth);
      gl.uniformMatrix4fv(p.u.u_vp, false, this.viewProj); gl.uniformMatrix4fv(p.u.u_invVP, false, this.invViewProj);
      gl.uniform2f(p.u.u_nearFar, 0.06, far);
      const sb = this.sceneFmt().bytes, n = this.w * this.h, hn = S.hw * S.hh;
      this.fsMark('ssr', S.hw, S.hh, hn * (4 + 4) + hn * 18 * 4 + hn * sb, hn * (this.hdr ? 8 : 4), hn * 18);
      this.fs(p);
      // the apply, full size over the scene's colour
      p = P.ssrApply; gl.useProgram(p.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.applyFB); gl.viewport(0, 0, this.w, this.h);
      this.tex(0, S.mat, p.u.u_mat); this.tex(1, S.tex, p.u.u_ssr); this.tex(2, this.sceneDepth, p.u.u_depth); this.tex(3, td, p.u.u_tdepth);
      gl.uniform2f(p.u.u_nearFar, 0.06, far);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.fsMark('ssrApply', this.w, this.h, n * 4 + hn * (this.hdr ? 8 : 4), n * sb);
      this.fs(p);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB); gl.viewport(0, 0, this.w, this.h);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      this.stats.ssr = { ms: +(performance.now() - t0).toFixed(2), w: S.hw, h: S.hh };
    }
    tex(unit, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, unit); }

    // ------------------------------------------------ main frame
    // F: {cam, world, env E, entities, particles, outline, crack, hand, underwater, damage, portal, fps}
    render(F) {
      const gl = this.gl, E = F.env, world = F.world;
      const t0 = performance.now();
      if (GL.pending && GL.pending.size) GL.settle();   // (e-engine: the deferred programs before the first draw, not between draws)
      this.frameNo++;
      this.gpuTimerBegin();
      this.stats.draws = 0; this.stats.tris = 0; this.stats.guide = 0;
      this.stats.fsPasses = 0; if (this.stats.fsList) this.stats.fsList.length = 0;   // (F10 · Bandbreite: the full-screen passes, fsMark)
      this.upQ = world && world.uploadQ && world.uploadQ.drain ? world.uploadQ : null;   // (F10: the one upload queue — vxResidency, upGauge)
      if (this.l2Frame) this.l2Frame(F, E);   // (t-light2: the light's values this frame, light2_gl.js)
      this.rainMapF = F.rainMap || null;   // (t-polish2: the rain's height map while the ground is wet — bindRainMap)
      this.resize(false);
      if (!this.q.lite) { const nowD = performance.now(), gapD = this._drawAt !== undefined ? nowD - this._drawAt : 0; this._drawAt = nowD;   // (f-stipple2: the drawn frames' gap, for fadeSoft)
        this.drawGap = gapD > (this.drawGap || 0) ? gapD : (this.drawGap || 0) * 0.85 + gapD * 0.15; }
      this.setupCamera(F.cam);
      const camPos = [F.cam.x, F.cam.y, F.cam.z];
      // visibility
      const vis = world ? this.collectVisible(world, F.cam) : [];
      this.stats.sections = vis.length;
      if (world) this.updateHmap(world);
      // shadows (the cached map as before, or F9's Schatten-Takt: shadowFrame)
      this.gpuPass('shadow');
      this.shadowFrame(world, E, F.cam);
      // (t-folk2: the people's copy of the map with them in it — folkgpu.js castShadows; the frame reads shadowRead)
      this.shadowRead = null; if (VR.FolkGPU && VR.FolkGPU.castShadows) VR.FolkGPU.castShadows(this, E, F.cam);
      // ---------------- scene
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB);
      gl.viewport(0, 0, this.w, this.h);
      gl.depthMask(true);
      gl.clearColor(E.fogColor[0], E.fogColor[1], E.fogColor[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // F9 · Fern-Cache: the sky and the far world composited from the cache (null: drawn as before)
      if (world && this.q.farCache && VR.UL) this.gpuPass('farcache');
      const fc = world && this.q.farCache && VR.UL ? this.farFrame(F, E, world, vis, camPos) : null;
      if (!this.q.farCache && this.fc) this.fcDrop();
      const nearAll = fc ? fc.near : vis;
      // Horizontschatten (hzgame.js, src/shared/hzcull.js): the live sections hidden behind solid ground leave the opaque,
      // cutout, mini-voxel, depth and translucent passes — the picture is the same; shadows, mirror, far cache and masks
      // keep them all
      const near = VR.HzGame && world && this.q.hzCull !== false ? VR.HzGame.frame(this, world, F.cam, nearAll, vis) : nearAll;
      // sky
      this.gpuPass('sky');
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      if (!fc && !F.noSky) {   // u-space0: F.noSky — the space scene draws its own sky (spacescene.js)
        const p = this.P.sky; gl.useProgram(p.p); this.common(p, E);
        if (p.u.u_skyProbe) gl.uniform1f(p.u.u_skyProbe, this.skyProbe ? 1 : 0);   // test hook: the sky paints magenta for a hole check
        gl.uniformMatrix4fv(p.u.u_invViewProj, false, this.invViewProj);
        if (p.u.u_cirrus) gl.uniform1f(p.u.u_cirrus, this.q.clouds >= 2 ? (E.climb ? Math.pow(E.climb.airK || 0, 2) : 1) : 0);   // t-clouds: cirrus from balanced up · u-ascent: they stay below the climb (gone with the air)
        if (p.u.u_cirrusDrift) { const dr = E.cloudDrift || [E.time * 0.9, 0], qx = dr[0] / 4000, qz = dr[1] / 4000; gl.uniform2f(p.u.u_cirrusDrift, qx * 0.35 + qz * 0.2, qz * 5.0); }   // (t-motion: the cirrus far up, slow — parallax with the cumulus)
        this.fsMark('sky', this.w, this.h, 0, this.w * this.h * this.sceneFmt().bytes);
        this.fs(p);
      }
      if (E.climb && VR.Ascent && VR.Ascent.drawSky) VR.Ascent.drawSky(this, E, F);   // u-ascent: space behind the thinning air, Herzwelt beyond the tiles (ascent.js, spaceflight.js)
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      if (this.q.cloudShadow) this.updateCloudShadow(E, F.cam);   // (t-motion: the clouds' shadow mask)
      // terrain opaque + cutout
      let ssrLate = false;   // (t-polish2: the mirror after the props and the models — ssrKeep)
      if (world) {
        const ssr = this.ssrBegin();   // t-material: on High the terrain writes the mirror's second target too (ssrPass)
        for (const [p, layer] of [[this.P.opaque, 0], [this.P.cutout, 1]]) {
          this.gpuPass(layer === 0 ? 'opaque' : 'cutout');
          if (layer === 1 && this.zCount) { this.zCountPass(near, E, camPos); if (ssr) gl.bindFramebuffer(gl.FRAMEBUFFER, this.ssr.mrtFB); }   // (test hook: test/ipu.mjs; t-material: back to the mirror's framebuffer)
          if (layer === 1 && this.q.zPre) { this.gpuPass('zpre'); this.zPrepass(near, E, camPos); this.gpuPass('cutout'); }   // (F10 · zPre)
          gl.useProgram(p.p);
          this.common(p, E);
          this.bindTerrainTextures(p);
          gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
          gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
          gl.uniform3i(p.u.u_camInt, this.camInt[0], this.camInt[1], this.camInt[2]);
          if (p.u.u_wind) gl.uniform1f(p.u.u_wind, E.wind); if (p.u.u_windDir && E.windDir) gl.uniform2f(p.u.u_windDir, E.windDir[0], E.windDir[1]); if (p.u.u_gust) gl.uniform1f(p.u.u_gust, E.gust || 0);
          if (p.u.u_emissiveBoost) gl.uniform1f(p.u.u_emissiveBoost, E.emissiveBoost);
          if (p.u.u_normalStrength) gl.uniform1f(p.u.u_normalStrength, this.q.normals === 0 ? 0 : 1);
          if (p.u.u_probeFlat) gl.uniform1f(p.u.u_probeFlat, Renderer.PROBE === 'flatFS' ? 1 : 0);
          if (p.u.u_mipScale) gl.uniform1f(p.u.u_mipScale, VR.Stream.mipK(!!this.jit, VR.Stream.softOk(this.drawGap), this.w / this.W, !!this.q.lite));   // (f-stipple2)   // lite: natural mips (cheaper texture reads on weak GPUs)
          if (p.u.u_shadowMat) gl.uniformMatrix4fv(p.u.u_shadowMat, false, this.shadowMat);
          if (p.u.u_shadowTexel) gl.uniform1f(p.u.u_shadowTexel, 1 / (this.shadowSize || 1024));
          this.shadowOffUni(p.u);
          if (layer === 1) gl.disable(gl.CULL_FACE);
          const zp = layer === 1 && this.q.zPre;   // F10 · zPre: the layer's depth is there already — LEQUAL, no depth writes
          if (zp) gl.depthMask(false);
          this.drawSections(near, layer, p, camPos, this.planes, false);
          if (zp) gl.depthMask(true);
          if (layer === 0) {
            // mini-voxel pieces: full detail up close, averaged boxes beyond the VX detail distance
            this.vxResidency(vis, camPos);
            const sp = this.splitVx(near, camPos);
            this.drawSections(sp.near, 3, p, camPos, this.planes, false);
            if (sp.mid.length) { this.drawSections(sp.mid, 3, p, camPos, this.planes, false, 1); this.drawSections(sp.mid, 4, p, camPos, this.planes, false, 2); }   // (Innenraum-Detail)
            this.drawSections(sp.far, 4, p, camPos, this.planes, false);
          }
          gl.enable(gl.CULL_FACE);
        }
        // (t-material: the screen-space mirror, right after the terrain — t-polish2: after the props and the models, the
        // terrain's depth kept for it: ssrKeep)
        ssrLate = ssr && this.ssrKeep();
        if (ssr && !ssrLate) { this.gpuPass('ssr'); this.ssrPass(F, E); }
      }
      // smooth props (t-smooth): the palms and the furniture after the opaque terrain, one instanced draw per model
      if (world && (this.q.smoothProps || this.q.smoothFurn)) { this.gpuPass('props'); this.liveProps(E, camPos, fc); }
      if (world && this.gmTuft) this.gmTuft(E, camPos);   // r-gemalt 2 · Pinselgras: the painted grass clumps round the eye (gemalt2_gl.js)
      // far-terrain horizon (cut away where real chunks are drawn; with the Fern-Cache it is in the cache)
      if (F.horizon && !fc) { this.gpuPass('far'); F.horizon.draw(this, E); }
      // voxel models & meshes
      if (F.drawOpaque) { this.gpuPass('models'); F.drawOpaque(this, E); }
      if (F.funke && F.funke.draw) F.funke.draw(this, E, F.cam);   // e-funke: the companion drone (funke.js)
      if (ssrLate) { this.gpuPass('ssr'); this.ssrPass(F, E); }   // (t-polish2 · gap 1: the mirror sees the furniture, the people, the ships)
      if (this.l2Ssao) this.l2Ssao(F, E);   // (t-light2: the contact shadows from this depth — the next frame reads them, light2_gl.js)
      // ---------------- planar reflection of the water (F7): the near world and the sky, mirrored about the water plane
      this.reflOn = false;
      this.stats.reflMs = 0;
      if (world && this.q.water > 0 && !F.underwater && !this.noRefl) {
        if (this.q.reflEvery > 1 && this.reflKept && this.frameNo % this.q.reflEvery) this.reflOn = true;   // F9 (a governor rung on Ultra · Leicht): last frame's mirror again
        else { this.gpuPass('mirror'); const tr = performance.now(); this.reflectPass(F, E, world, vis, camPos); this.stats.reflMs = performance.now() - tr; this.reflKept = this.reflOn; }
      } else this.reflKept = false;
      // ---------------- copy scene for refraction (F10 · postLite: only what this frame reads, refrCopy)
      this.gpuPass('copy');
      this.refrCopy(F, E, vis);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB);
      // clouds (behind translucent terrain; depth tested)
      this.gpuPass('clouds');
      this.drawClouds(E);
      // translucent terrain
      if (world) {
        this.gpuPass('water');
        const p = this.P.trans;
        gl.useProgram(p.p);
        this.common(p, E);
        this.bindTerrainTextures(p);
        this.tex(4, this.copyCol, p.u.u_sceneColor);
        this.tex(5, this.copyDepth, p.u.u_sceneDepth);
        this.waterUniforms(p, E);
        gl.uniform2f(p.u.u_screen, this.w, this.h);
        gl.uniform2f(p.u.u_nearFar, 0.06, F.cam.far || 1200);
        gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
        gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
        gl.uniform3i(p.u.u_camInt, this.camInt[0], this.camInt[1], this.camInt[2]);
        if (p.u.u_wind) gl.uniform1f(p.u.u_wind, E.wind); if (p.u.u_windDir && E.windDir) gl.uniform2f(p.u.u_windDir, E.windDir[0], E.windDir[1]); if (p.u.u_gust) gl.uniform1f(p.u.u_gust, E.gust || 0);
        if (p.u.u_underwater) gl.uniform1f(p.u.u_underwater, F.underwater ? 1 : 0);
        if (p.u.u_glassRefr) gl.uniform1f(p.u.u_glassRefr, (this.q.pbr | 0) >= 2 && this.copied ? 1 : 0);   // (t-material: the panes filter the copy)
        if (p.u.u_shadowMat) gl.uniformMatrix4fv(p.u.u_shadowMat, false, this.shadowMat);
        if (p.u.u_shadowTexel) gl.uniform1f(p.u.u_shadowTexel, 1 / (this.shadowSize || 1024));
        this.shadowOffUni(p.u);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);
        // (v0.57 · Horizontschatten for the translucent terrain too: a section hidden behind solid ground holds no visible
        // water or glass either — the cull's targets are the sections' whole content, grown by PAD for the waves)
        const visT = near !== nearAll && VR.HzGame ? this.hzVisible(vis) : vis;
        this.stats.hzT = vis.length - visT.length;
        this.drawSections(visT, 2, p, camPos, this.planes, true);
        gl.disable(gl.BLEND);
        gl.enable(gl.CULL_FACE);
      }
      this.gpuPass('rest');
      if (F.drawTranslucent) F.drawTranslucent(this, E);
      if (F.funke && F.funke.drawFx) F.funke.drawFx(this, E, F.cam);   // e-funke: the way's light line, the scan's glowing boxes
      if (this.l2Beams) this.l2Beams(F, E);   // (t-light2: the lighthouses' beams at night, light2_gl.js)
      // precipitation
      if (F.precip && F.precip.amount > 0.01) this.drawPrecip(F, E);
      // particles
      if (F.particles && F.particles.count) this.drawParticles(F.particles, E);
      if (F.motes && F.motes.count) this.drawMotes(F.motes, E);   // v-dusk: the Flausellichter (dusk.js), additive, one draw
      // selection outline + crack
      if (F.outline) this.drawOutline(F.outline);
      if (F.outlines) for (const o of F.outlines) this.drawOutline(o);
      if (F.guide) this.drawGuide(F.guide);
      if (F.crack) this.drawCrack(F.crack);
      if (this.popFx) this.popFx(F);   // a-builder: a placed block's pop, the stamp's ghost (buildfx.js)
      if (this.l2Vol) this.l2Vol(F, E);   // (t-light2: the light in the air, from this depth before the hand clears it — light2_gl.js)
      // first-person hand (separate depth range)
      if (F.drawHand) { gl.clear(gl.DEPTH_BUFFER_BIT); F.drawHand(this, E); }
      // ---------------- R9 Super Resolution
      this.upTex = null;
      if (this.jit) { this.gpuPass('tsr'); this.superRes(F); }
      // ---------------- post
      this.gpuPass('post');
      this.post(F, E);
      if (this.passLog && VR.IPU) this.stats.fsBytes = VR.IPU.bytes(this.stats.fsList);   // (F10: what the passes moved)
      this.gpuTimerEnd();
      if (this.upQ) this.upGauge(this.upQ, performance.now());   // (F10: a fence after the frame that uploaded)
      this.stats.ms = performance.now() - t0;
      if (this.capNext && !this.capK) this.captureNow(F);   // (t-first · 📷: a photo asked for — this frame once more at 2×)
    }
    // t-first · 📷 Fotomodus (photomode.js): the frame just drawn once more at k × the screen's pixels — scale 1, no upscaler —
    // read back from the drawing buffer, then the size as it was and the frame again at it (in the same task: the canvas
    // never shows the big one). k is cut to what the GPU takes; a size it refuses gives null. capNext = { k, cb(img|null) }
    captureNow(F) {
      const job = this.capNext; this.capNext = null; if (!job) return;
      const gl = this.gl, vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096, 4096];
      const lim = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096, vp[0], vp[1]);
      const k = Math.max(1, Math.min(job.k || 2, lim / Math.max(1, this.W, this.H)));
      let out = null;
      try {
        this.capK = k; this.capFail = false; this.resize(true);
        if (this.sceneFB && !this.capFail) {
          this.render(F);
          const w = this.W, h = this.H, data = new Uint8Array(w * h * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
          out = { w, h, k, data };
        }
      } catch (e) { console.warn('photo', e); out = null; }
      this.capK = 0; this.capFail = false; this.resize(true);
      try { this.render(F); } catch (e) { /* the next frame draws */ }
      try { job.cb(out); } catch (e) { console.warn('photo', e); }
    }

    // ------------------------------------------------ planar water reflection (F7)
    // the water surface on the centre ray: its height in blocks, or null when solid ground or nothing comes first
    waterPlane(world, cam) {
      const R = VR.R, F = VR.F, fw = this.camFwd;
      if (!fw || !R || !R.T) return null;
      // the steep ray (the bottom of the picture, where the water usually is) first, then the centre
      for (const k of [0.6, 0.3, 0]) {
        let dx = fw[0], dy = fw[1] - k, dz = fw[2];
        const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        for (let t = 0.6; t < 90; t += 0.6) {
          const x = Math.floor(cam.x + dx * t), y = Math.floor(cam.y + dy * t), z = Math.floor(cam.z + dz * t);
          if (y < 0 || y > 511) continue;
          const s = world.getBlock(x, y, z);
          if (!s) continue;
          const fl = R.T.flags[s];
          if (fl & F.WATER) {
            if (R.T.flags[world.getBlock(x, y + 1, z)] & F.WATER) break;   // inside a body, not its surface
            const lv = R.types[R.T.type[s]].get(s, 'level');
            return y + (lv === 0 ? 0.875 : lv >= 8 ? 1 : (8 - lv) / 9);     // the mesher's surface heights
          }
          if (fl & F.OPAQUE) break;
        }
      }
      return null;
    }
    // the reflection target: a quarter of the frame on tier 1, half on tier 2 (made when first needed, kept until the
    // size or the colour format changes)
    ensureReflection() {
      const gl = this.gl, k = this.q.water >= 2 && !this.q.reflLite ? 0.5 : 0.25;   // (F9 · Spiegelung leicht: a quarter, read edge-aware)
      const rw = Math.max(16, Math.floor(this.w * k)), rh = Math.max(9, Math.floor(this.h * k));
      const sf = this.sceneFmt();   // (F10 · hdrLite: the scene's format)
      if (this.reflFB && rw === this.reflW && rh === this.reflH && this.reflHdr === this.hdr && this.reflFmt === sf.name) return true;
      if (this.reflFB) gl.deleteFramebuffer(this.reflFB);
      if (this.reflCol) gl.deleteTexture(this.reflCol);
      if (this.reflDepth) gl.deleteTexture(this.reflDepth);
      this.reflFB = null; this.reflFmt = sf.name;
      this.reflCol = GL.tex2D(rw, rh, sf.gl[0], sf.gl[1], sf.gl[2], { filter: gl.LINEAR });
      this.reflDepth = GL.tex2D(rw, rh, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
      this.reflFB = GL.fbo([this.reflCol], this.reflDepth);
      this.reflW = rw; this.reflH = rh; this.reflHdr = this.hdr;
      return !!this.reflFB;
    }
    // v0.57 · the screen rectangle (NDC [x0, y0, x1, y1]) where translucent surfaces may read the mirror, or null when it
    // is (nearly) the whole screen or a section reaches behind the eye. The water's lookup is the pixel's own place
    // shifted by n.xz · (0.22, 0.4) (shaders.js, the trans pass); n is the wave normal: |g| ≤ ak · Σ Aᵢkᵢ, its upward part
    // ≥ 1 − ak · Σ qᵢ (water_wave.js), ak ≤ the storm factor, and the rain's rings add at most the rain to |n.xz|. Plus the
    // edge-aware read's 2 × 2 texels and the sub-pixel jitter: a few pixels.
    mirrorRect(vis, camPos, E) {
      const WW = VR.WaterWave, M4 = VR.mat4, M = this.mrM || (this.mrM = M4.create());
      M4.mul(M, this.projNJ, this.view);
      let x0 = 1, y0 = 1, x1 = -1, y1 = -1, any = false;
      const P = (VR.HzCull && VR.HzCull.PAD) || 1.25, S = 16 + 2 * P;   // (the boxes grown as the horizon cull grows them: the waves move the surface past its blocks)
      // (a box reaching behind the eye is cut at the near plane: what lies nearer is never drawn — the corners in front
      // and the points where the box's edges cross the plane bound what can show)
      const NEAR = Renderer.NEAR, cx = this.mrX || (this.mrX = new Float64Array(8)), cy = this.mrY || (this.mrY = new Float64Array(8)), cw = this.mrW || (this.mrW = new Float64Array(8));
      const add = (X, Y, W) => { const nx = X / W, ny = Y / W; if (nx < x0) x0 = nx; if (nx > x1) x1 = nx; if (ny < y0) y0 = ny; if (ny > y1) y1 = ny; any = true; };
      for (const s of vis) {
        if (!s.mesh[2]) continue;
        const bx = s.ox - P - camPos[0], by = s.oy - P - camPos[1], bz = s.oz - P - camPos[2];
        let front = 0;
        for (let c = 0; c < 8; c++) {
          const x = bx + (c & 1 ? S : 0), y = by + (c & 2 ? S : 0), z = bz + (c & 4 ? S : 0);
          cx[c] = M[0] * x + M[4] * y + M[8] * z + M[12]; cy[c] = M[1] * x + M[5] * y + M[9] * z + M[13]; cw[c] = M[3] * x + M[7] * y + M[11] * z + M[15];
          if (cw[c] >= NEAR) front++;
        }
        if (!front) continue;
        for (let c = 0; c < 8; c++) if (cw[c] >= NEAR) add(cx[c], cy[c], cw[c]);
        if (front < 8) {
          for (let c = 0; c < 8; c++) for (let b = 1; b < 8; b <<= 1) {
            if (c & b) continue;
            const d = c | b; if ((cw[c] >= NEAR) === (cw[d] >= NEAR)) continue;
            const t = (NEAR - cw[c]) / (cw[d] - cw[c]);
            add(cx[c] + (cx[d] - cx[c]) * t, cy[c] + (cy[d] - cy[c]) * t, NEAR);
          }
        }
      }
      if (!any) { this.stats.reflWhy = 'none'; return [0, 0, 0, 0]; }
      let sA = 0, sQ = 0; for (const o of WW.OCT) { sA += o.amp * (Math.PI * 2 / o.lam); sQ += o.sharp * WW.QK; }
      const ak = WW.stormK(E.wind), up = Math.max(0.05, 1 - ak * sQ), rain = (this.q.water | 0) > 0 ? Math.max(0, E.rain || 0) : 0;
      const n = Math.min(1, (ak * sA + rain) / up);
      const px = 8 / Math.max(1, this.w), py = 8 / Math.max(1, this.h);   // (4 px each way: the 2 × 2 read, the jitter)
      x0 = Math.max(-1, x0 - 0.44 * n - px); x1 = Math.min(1, x1 + 0.44 * n + px);
      y0 = Math.max(-1, y0 - 0.8 * n - py); y1 = Math.min(1, y1 + 0.8 * n + py);
      if ((x1 - x0) * (y1 - y0) > 3.6) { this.stats.reflWhy = 'big'; return null; }   // (90 % of the screen or more: nothing to gain)
      this.stats.reflWhy = 'rect';
      return [x0, y0, x1, y1];
    }
    // the four side planes of a frustum narrowed to the NDC rectangle r (planes as VR.mat4.frustum keeps them)
    narrowPlanes(p, m, r) {
      const set = (i, a, b, c, d) => { const l = Math.hypot(a, b, c) || 1; p[i * 4] = a / l; p[i * 4 + 1] = b / l; p[i * 4 + 2] = c / l; p[i * 4 + 3] = d / l; };
      set(0, m[0] - r[0] * m[3], m[4] - r[0] * m[7], m[8] - r[0] * m[11], m[12] - r[0] * m[15]);
      set(1, r[2] * m[3] - m[0], r[2] * m[7] - m[4], r[2] * m[11] - m[8], r[2] * m[15] - m[12]);
      set(2, m[1] - r[1] * m[3], m[5] - r[1] * m[7], m[9] - r[1] * m[11], m[13] - r[1] * m[15]);
      set(3, r[3] * m[3] - m[1], r[3] * m[7] - m[5], r[3] * m[11] - m[9], r[3] * m[15] - m[13]);
      return p;
    }
    // the mirrored pass: the sky (its directions mirrored, see u_skyOff), the opaque and cut-out sections above the
    // water within reach, and the horizon on tier 2. Lengyel's oblique near plane clips what lies under the water.
    reflectPass(F, E, world, vis, camPos) {
      const gl = this.gl, WW = VR.WaterWave, M4 = VR.mat4, cam = this.cam;
      if (!this.ensureReflection()) return false;
      const plane = this.waterPlane(world, cam);
      if (plane === null || cam.y < plane + 0.02) return false;
      const d = plane - cam.y;                                    // the plane, camera-relative
      if (!this.mirM) { this.mirM = M4.create(); this.clipC = M4.create(); this.projR = M4.create(); this.viewProjR = M4.create(); this.invViewProjR = M4.create(); this.planesR = new Float32Array(24); }
      WW.mirrorY(this.mirM, d);
      WW.planeInView(this.clipC, this.view, d);
      WW.obliqueProj(this.projR, this.projNJ, this.clipC);
      M4.mul(this.tmpM, this.view, this.mirM);
      M4.mul(this.viewProjR, this.projR, this.tmpM);
      M4.frustum(this.planesR, this.viewProjR);
      M4.invert(this.invViewProjR, this.viewProjR);
      // v0.57 · the mirror only where the water can read it: the screen rectangle of the translucent sections (water,
      // glass) grown by the most the waves can shift a lookup — the mirror's frustum narrowed to it, the rest scissored
      this.stats.reflWhy = 'off';
      const rect = Renderer.MIRROR_RECT && !(this.q.reflEvery > 1) ? this.mirrorRect(vis, camPos, E) : null;
      if (rect) this.narrowPlanes(this.planesR, this.viewProjR, rect);
      this.stats.reflRect = rect ? (rect[2] - rect[0]) * (rect[3] - rect[1]) / 4 : 1;
      // the sections that can show in the mirror: their top is above the water and they are within reach
      const reach = this.q.water >= 2 && !this.q.reflLite ? 160 : 96, reach2 = reach * reach, list = this.reflList || (this.reflList = []);   // (F9: the far ones are the horizon's)
      list.length = 0;
      for (const sec of vis) {
        if (sec.oy - cam.y + 16 <= d) continue;
        if (sec.oy - cam.y > 40) continue;     // the high sky (clouds): their mirror images read as stray cubes on the water
        const dx = sec.ox + 8 - cam.x, dz = sec.oz + 8 - cam.z;
        if (dx * dx + dz * dz > reach2) continue;
        list.push(sec);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflFB);
      gl.viewport(0, 0, this.reflW, this.reflH);
      if (rect) {
        const x0 = Math.max(0, Math.floor((rect[0] + 1) * 0.5 * this.reflW)), x1 = Math.min(this.reflW, Math.ceil((rect[2] + 1) * 0.5 * this.reflW));
        const y0 = Math.max(0, Math.floor((rect[1] + 1) * 0.5 * this.reflH)), y1 = Math.min(this.reflH, Math.ceil((rect[3] + 1) * 0.5 * this.reflH));
        gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
      }
      gl.clearColor(E.fogColor[0], E.fogColor[1], E.fogColor[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      {
        const p = this.P.sky; gl.useProgram(p.p); this.common(p, E);
        gl.uniformMatrix4fv(p.u.u_invViewProj, false, this.invViewProjR);
        if (p.u.u_skyOff) gl.uniform3f(p.u.u_skyOff, 0, 2 * d, 0);
        this.fsMark('mirrorSky', this.reflW, this.reflH, 0, this.reflW * this.reflH * this.sceneFmt().bytes);
        this.fs(p);
        if (p.u.u_skyOff) gl.uniform3f(p.u.u_skyOff, 0, 0, 0);
      }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.frontFace(gl.CW);                                        // the mirror turns every triangle inside out
      const savedVP = this.viewProj, savedPlanes = this.planes;
      this.viewProj = this.viewProjR; this.planes = this.planesR;
      const dr0 = this.stats.draws;
      for (const [p, layer] of [[this.P.opaque, 0], [this.P.cutout, 1]]) {
        gl.useProgram(p.p);
        this.common(p, E);
        this.bindTerrainTextures(p);
        gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProjR);
        gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
        gl.uniform3i(p.u.u_camInt, this.camInt[0], this.camInt[1], this.camInt[2]);
        if (p.u.u_wind) gl.uniform1f(p.u.u_wind, E.wind);
        if (p.u.u_emissiveBoost) gl.uniform1f(p.u.u_emissiveBoost, E.emissiveBoost);
        if (p.u.u_normalStrength) gl.uniform1f(p.u.u_normalStrength, this.q.normals === 0 ? 0 : 1);
        if (p.u.u_mipScale) gl.uniform1f(p.u.u_mipScale, 1);
        if (p.u.u_shadowMat) gl.uniformMatrix4fv(p.u.u_shadowMat, false, this.shadowMat);
        if (p.u.u_shadowTexel) gl.uniform1f(p.u.u_shadowTexel, 1 / (this.shadowSize || 1024));
        this.shadowOffUni(p.u);
        if (layer === 1) gl.disable(gl.CULL_FACE);
        this.mirrorPass = true; this.drawSections(list, layer, p, camPos, this.planesR, false); this.mirrorPass = false;
        gl.enable(gl.CULL_FACE);
      }
      // the props in the mirror (t-smooth2): the palms and the furniture by the water, so a palm on the shore and the loungers
      // at a pool are mirrored as their voxel forms were. Tier 2 (High, Ultra) draws them as in the main pass, tier 1 their
      // far forms; renderer.noReflProps switches them off (the cost test). The main pass's counts are kept for the stats.
      this.stats.reflProps = 0;
      if (!this.noReflProps && (this.q.smoothProps || this.q.smoothFurn)) {
        const nA = this.propNA, nB = this.propNB, nF = this.propNF, dp = this.stats.draws;
        this.drawProps(E, camPos, false, this.q.water >= 2 && !this.q.reflLite ? 2 : 1);   // (F9 · Spiegelung leicht: their far forms)
        this.stats.reflProps = this.stats.draws - dp; this.propNA = nA; this.propNB = nB; this.propNF = nF;
      }
      this.stats.reflSecs = list.length; this.stats.reflDraws = this.stats.draws - dr0;     // (test/water.mjs reports them)
      if (this.q.water >= 2 && F.horizon) F.horizon.draw(this, E);
      this.viewProj = savedVP; this.planes = savedPlanes;
      gl.frontFace(gl.CCW);
      if (rect) gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFB);
      gl.viewport(0, 0, this.w, this.h);
      this.reflOn = true;
      return true;
    }
    // the water's uniforms in the translucent pass (surface waves, reflection, caustics, wind)
    waterUniforms(p, E) {
      const gl = this.gl, u = p.u;
      if (u.u_windDir) { const wd = E.windDir || [1, 0]; gl.uniform2f(u.u_windDir, wd[0], wd[1]); }
      if (u.u_stormK) gl.uniform1f(u.u_stormK, VR.WaterWave.stormK(E.wind));
      if (u.u_waterTier) gl.uniform1f(u.u_waterTier, this.q.water | 0);
      if (u.u_reflOn) gl.uniform1f(u.u_reflOn, this.reflOn ? 1 : 0);
      if (u.u_reflTex) this.tex(8, this.reflOn && this.reflCol ? this.reflCol : this.texNoise, u.u_reflTex);
      // F9 · Spiegelung leicht: the mirror's depth for the edge-aware read (unit 9)
      if (u.u_reflUp) {
        const up = this.q.reflLite && this.reflOn && this.reflDepth ? 1 : 0;
        gl.uniform1f(u.u_reflUp, up);
        if (u.u_reflDepth) this.tex(9, up ? this.reflDepth : this.texNoise, u.u_reflDepth);
        if (u.u_reflSize) gl.uniform2f(u.u_reflSize, this.reflW || 1, this.reflH || 1);
      }
    }

    drawPrecip(F, E) {
      const gl = this.gl, p = this.P.rain, cam = this.cam;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_camPos, cam.x, cam.y, cam.z);
      if (p.u.u_camFrac) gl.uniform3f(p.u.u_camFrac, this.camFrac[0], this.camFrac[1], this.camFrac[2]);
      gl.uniform1f(p.u.u_time, E.time);
      gl.uniform1f(p.u.u_snow, F.precip.snow ? 1 : 0);
      gl.uniform3f(p.u.u_right, this.camRight[0], this.camRight[1], this.camRight[2]);
      gl.uniform3f(p.u.u_ambSky, E.ambSky[0], E.ambSky[1], E.ambSky[2]);
      if (p.u.u_rainWind) { const wd = E.windDir || [1, 0]; gl.uniform3f(p.u.u_rainWind, wd[0], wd[1], E.wind || 1); }   // (t-motion: WXDRAMA's slant and sheets)
      // upload heights
      if (F.precip.heights) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texHeights);
        // re-upload only when the height field was refreshed (a per-frame upload stalls some drivers)
        if (F.precip.dirty || this.precipOrigin !== F.precip.hx + ',' + F.precip.hz) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 128, gl.RED, gl.UNSIGNED_BYTE, F.precip.heights); this.precipOrigin = F.precip.hx + ',' + F.precip.hz; }
        gl.uniform1i(p.u.u_heights, 0); gl.uniform2f(p.u.u_heightOrigin, F.precip.hox, F.precip.hoz);
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(this.rainVAO);
      // the drop budget of the Partikel setting (potato draws about a third of the drops; see game.js)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.floor(this.rainCount * Math.min(1, F.precip.amount) * (F.precip.budget || 1)));
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    drawParticles(P, E) {
      const gl = this.gl, p = this.P.part;
      const n = Math.min(P.count, this.partCap);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, P.data, 0, n * 14);
      gl.useProgram(p.p); this.common(p, E);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_right, this.camRight[0], this.camRight[1], this.camRight[2]);
      gl.uniform3f(p.u.u_up, this.camUp[0], this.camUp[1], this.camUp[2]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texAlbedo); gl.uniform1i(p.u.u_albedo, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(this.partVAO);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    }
    // v-dusk: the Flausellichter — the particle program, its own instance buffer (made the first time: never on Very Low,
    // where dusk.js has nothing to draw), additive blending: a soft halo and a bright core a mote, one instanced draw
    drawMotes(M, E) {
      const gl = this.gl, p = this.P.part, cam = this.cam; if (!p || !cam) return;
      const cp = this._moteCam || (this._moteCam = [0, 0, 0]); cp[0] = cam.x; cp[1] = cam.y; cp[2] = cam.z;
      const q = M.fill(cp, E.fog); if (!q) return;   // (f-dusk2: dusk.js fades them with the fog's distance itself, toward their own colour)
      if (!this.moteVAO) {
        this.moteInst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.moteInst); gl.bufferData(gl.ARRAY_BUFFER, M.data.byteLength, gl.DYNAMIC_DRAW);
        this.moteVAO = gl.createVertexArray(); gl.bindVertexArray(this.moteVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.moteInst);
        const st = 14 * 4;
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, st, 0); gl.vertexAttribDivisor(1, 1);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, st, 16); gl.vertexAttribDivisor(2, 1);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, st, 32); gl.vertexAttribDivisor(3, 1);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, st, 48); gl.vertexAttribDivisor(4, 1);
        gl.bindVertexArray(null);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.moteInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, M.data, 0, q * 14);
      gl.useProgram(p.p); this.common(p, E);
      // f-dusk2: the fog's colour mix off for this one draw (additive: the mix would add the haze's colour — a pale
      // blue-white veil at dusk); the program's text unchanged, the next common() sets the air back
      const u = p.u;
      if (u.u_fog) gl.uniform4f(u.u_fog, 1e7, 2e7, 0, 0);
      if (u.u_l2Fog) gl.uniform4f(u.u_l2Fog, 0, 0.06, 62, 64);
      if (u.u_l2Fog2) gl.uniform4f(u.u_l2Fog2, 0, 0, 0, 0);
      if (u.u_l2Room) gl.uniform4f(u.u_l2Room, 0, 0, 0, 0);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_right, this.camRight[0], this.camRight[1], this.camRight[2]);
      gl.uniform3f(p.u.u_up, this.camUp[0], this.camUp[1], this.camUp[2]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texAlbedo); gl.uniform1i(p.u.u_albedo, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(this.moteVAO);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, q);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    drawOutline(o) {
      const gl = this.gl, p = this.P.line, cam = this.cam;
      const pts = [];
      for (const b of o.boxes) {
        const e = 0.002;
        const x0 = b[0] - e, y0 = b[1] - e, z0 = b[2] - e, x1 = b[3] + e, y1 = b[4] + e, z1 = b[5] + e;
        const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
        for (const [a, bb] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) pts.push(...c[a], ...c[bb]);
      }
      // (W2: plain segments too — the Bauhand's dashed lot and its footprint grid: x y z x y z …, from o.x o.y o.z)
      if (o.lines) { const n = o.lines.length - (o.lines.length % 6); for (let i = 0; i < n && pts.length < 4096 * 3; i++) pts.push(o.lines[i]); }
      if (pts.length > 4096 * 3) pts.length = 4096 * 3;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_offset, o.x - cam.x, o.y - cam.y, o.z - cam.z);
      if (o.xray) gl.disable(gl.DEPTH_TEST);
      gl.uniform4f(p.u.u_color, o.color ? o.color[0] : 0.05, o.color ? o.color[1] : 0.05, o.color ? o.color[2] : 0.08, o.color ? o.color[3] : 0.75);
      gl.bindVertexArray(this.lineVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(pts));
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.LINES, 0, pts.length / 3);
      gl.disable(gl.BLEND);
      if (o.xray) gl.enable(gl.DEPTH_TEST);
    }
    // 🪞 the mirror's axis (mirrorbuild.js): translucent triangles with the outline's line program, in a small buffer of
    // its own that is filled only when the mirror changes (G.ver) — per frame three draws, no upload, no allocation;
    // depth-tested (walls hide it), no depth writes (it never hides anything)
    drawGuide(G) {
      const gl = this.gl, p = this.P.line, cam = this.cam, parts = G.parts;
      if (!this.guideVBO) {
        this.guideVBO = gl.createBuffer(); this.guideVAO = gl.createVertexArray();
        gl.bindVertexArray(this.guideVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.guideVBO); gl.bufferData(gl.ARRAY_BUFFER, G.verts.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
        gl.bindVertexArray(null); this.guideVer = -1;
      }
      gl.bindVertexArray(this.guideVAO);
      if (this.guideVer !== G.ver || this.guideOf !== G) { gl.bindBuffer(gl.ARRAY_BUFFER, this.guideVBO); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.verts); this.guideVer = G.ver; this.guideOf = G; }   // (a new world brings a new guide)
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_offset, G.ox - cam.x, G.oy - cam.y, G.oz - cam.z);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      let n = 0;
      for (let i = 0; i < parts.length; i++) { const q = parts[i]; if (!q.n) continue; gl.uniform4f(p.u.u_color, q.c[0], q.c[1], q.c[2], q.c[3]); gl.drawArrays(gl.TRIANGLES, q.at, q.n); n += q.n; }
      gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
      gl.bindVertexArray(null);
      this.stats.guide = n;   // (test/mirror.mjs: the axis was drawn)
    }
    drawCrack(c) {
      const gl = this.gl, p = this.P.decal, cam = this.cam;
      const verts = [];
      const e = 0.004;
      for (const b of c.boxes) {
        const x0 = b[0] - e, y0 = b[1] - e, z0 = b[2] - e, x1 = b[3] + e, y1 = b[4] + e, z1 = b[5] + e;
        const faces = [
          [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]], [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]],
          [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]],
          [[x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1]], [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]]];
        const uvs = [[0, 0], [0, 1], [1, 1], [1, 0]];
        for (const f of faces) for (const k of [0, 1, 2, 0, 2, 3]) verts.push(f[k][0], f[k][1], f[k][2], uvs[k][0], uvs[k][1]);
      }
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.u.u_viewProj, false, this.viewProj);
      gl.uniform3f(p.u.u_offset, c.x - cam.x, c.y - cam.y, c.z - cam.z);
      gl.uniform1f(p.u.u_layer, c.layer);
      gl.uniform4f(p.u.u_color, 0.0, 0.0, 0.0, 0.7);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texAlbedo); gl.uniform1i(p.u.u_albedo, 0);
      gl.bindVertexArray(this.decalVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.decalVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(verts));
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 5);
      gl.depthMask(true);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND);
    }

    superRes(F) {
      const gl = this.gl, p = this.P.tsr, c = F.cam;
      const src = this.histFlip ? this.histTex1 : this.histTex0, dstFB = this.histFlip ? this.histFB0 : this.histFB1, dst = this.histFlip ? this.histTex0 : this.histTex1;
      const pc = this.prevCam || [c.x, c.y, c.z];
      const d = [c.x - pc[0], c.y - pc[1], c.z - pc[2]];
      const reset = this.tsrReset || Math.hypot(d[0], d[1], d[2]) > 24;
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dstFB);
      gl.viewport(0, 0, this.W, this.H);
      gl.useProgram(p.p);
      this.tex(0, this.sceneCol, p.u.u_cur);
      this.tex(1, this.copyDepth, p.u.u_depth);
      this.tex(2, src, p.u.u_hist);
      gl.uniformMatrix4fv(p.u.u_invVP, false, this.invVPNJ);
      gl.uniformMatrix4fv(p.u.u_prevVP, false, this.prevVP);
      gl.uniform3f(p.u.u_camDelta, d[0], d[1], d[2]);
      gl.uniform2f(p.u.u_jit, this.jit[0], this.jit[1]);
      gl.uniform2f(p.u.u_lowTexel, 1 / this.w, 1 / this.h);
      gl.uniform2f(p.u.u_outTexel, 1 / this.W, 1 / this.H);
      gl.uniform1f(p.u.u_reset, reset ? 1 : 0);
      // fast camera moves converge quicker (less smear), slow looks converge sharper
      const pv = this.prevView || [c.yaw, c.pitch]; const rot = Math.abs(c.yaw - pv[0]) + Math.abs(c.pitch - pv[1]); this.prevView = [c.yaw, c.pitch];
      gl.uniform1f(p.u.u_camSpeed, Math.min(1, Math.hypot(d[0], d[1], d[2]) * 1.5 + rot * 6));
      { const n = this.w * this.h, nW = this.W * this.H, hb = this.hdr ? 8 : 4; this.fsMark('tsr', this.W, this.H, n * this.sceneFmt().bytes + n * 4 + nW * hb, nW * hb); }
      this.fs(p);
      this.histFlip = !this.histFlip;
      this.tsrReset = false;
      this.prevVP.set(this.vpNJ);
      this.prevCam = [c.x, c.y, c.z];
      this.upTex = dst;
    }
    post(F, E) {
      const gl = this.gl;
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      const useBloom = this.q.bloom && this.hdr;
      const lite = !!this.q.postLite, sb = this.sceneFmt().bytes;   // F10 · postLite (the rays from a ¼-res mask); the scene's bytes a pixel
      // bloom
      if (useBloom) {
        let p = this.P.bloomPre; gl.useProgram(p.p);
        const b0 = this.bloom[0];
        gl.bindFramebuffer(gl.FRAMEBUFFER, b0.fb); gl.viewport(0, 0, b0.w, b0.h);
        this.tex(0, this.sceneCol, p.u.u_src);
        gl.uniform2f(p.u.u_texel, 1 / this.w, 1 / this.h);
        gl.uniform1f(p.u.u_threshold, E.bloomThreshold || 1.1);
        if (this.l2Post) this.l2Post(p, E, 'bloom', F);   // (t-light2: the glow's threshold by the hour)
        this.fsMark('bloomPre', b0.w, b0.h, this.w * this.h * sb, b0.w * b0.h * sb);
        this.fs(p);
        p = this.P.down; gl.useProgram(p.p);
        for (let i = 1; i < this.bloom.length; i++) {
          const src = this.bloom[i - 1], dst = this.bloom[i];
          gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h);
          this.tex(0, src.tex, p.u.u_src); gl.uniform2f(p.u.u_texel, 1 / src.w, 1 / src.h);
          this.fsMark('down', dst.w, dst.h, src.w * src.h * sb, dst.w * dst.h * sb);
          this.fs(p);
        }
        p = this.P.up; gl.useProgram(p.p);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = this.bloom.length - 1; i > 0; i--) {
          const src = this.bloom[i], dst = this.bloom[i - 1];
          gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h);
          this.tex(0, src.tex, p.u.u_src); gl.uniform2f(p.u.u_texel, 1 / src.w, 1 / src.h); gl.uniform1f(p.u.u_radius, 1.0);
          this.fsMark('up', dst.w, dst.h, (src.w * src.h + dst.w * dst.h) * sb, dst.w * dst.h * sb);
          this.fs(p);
        }
        gl.disable(gl.BLEND);
      }
      // god rays
      let raysOn = false;
      if (this.q.rays && E.dimId === 0 && !F.underwater && !this.l2VolOn) {   // (t-light2: the volumetric light in their place where it runs)
        const L = E.sunDir[1] > 0 ? E.sunDir : E.moonDir;
        const c = [L[0] * 100, L[1] * 100, L[2] * 100, 1];
        const m = this.viewProj;
        const cx = m[0] * c[0] + m[4] * c[1] + m[8] * c[2] + m[12], cy = m[1] * c[0] + m[5] * c[1] + m[9] * c[2] + m[13], cw = m[3] * c[0] + m[7] * c[1] + m[11] * c[2] + m[15];
        if (cw > 0) {
          const sx = (cx / cw) * 0.5 + 0.5, sy = (cy / cw) * 0.5 + 0.5;
          const fade = Math.max(0, 1 - Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5)) * 1.6) * Math.min(1, L[1] * 4) * (1 - E.rain);
          if (fade > 0.02 && lite && this.q.plRays !== false) { raysOn = true; this.raysLite(sx, sy, fade * (E.sunDir[1] > 0 ? (E.rays !== undefined ? E.rays : 0.55) : 0.2)); }   // (F10 · postLite: from a ¼-res mask)
          else if (fade > 0.02) {
            raysOn = true;
            const p = this.P.rays; gl.useProgram(p.p);
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.raysFB); gl.viewport(0, 0, this.raysW, this.raysH);
            this.tex(0, this.copyDepth, p.u.u_depth); this.tex(1, this.sceneCol, p.u.u_color);
            gl.uniform2f(p.u.u_sunScreen, sx, sy);
            gl.uniform1f(p.u.u_raysStrength, fade * (E.sunDir[1] > 0 ? (E.rays !== undefined ? E.rays : 0.55) : 0.2));
            this.fsMark('rays', this.raysW, this.raysH, this.w * this.h * (4 + sb), this.raysW * this.raysH * sb, this.raysW * this.raysH * 56);
            this.fs(p);
          }
        }
      }
      // composite → ldr (or screen). (F10 · postLite measured two folds and kept neither — FXAA folded in here blended HDR
      // samples where the FXAA pass blends tonemapped ones: every edge differed, ΔE 1.6 at the plaza; the bloom's last
      // upsample read here cost nine more texture reads a full-res pixel than the half-res pass it saved: plan, results)
      const fx = this.q.fxaa && !this.upTex;
      const p = this.P.composite; gl.useProgram(p.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fx ? this.ldrFB : null);
      gl.viewport(0, 0, this.W, this.H);
      this.tex(0, this.upTex || this.sceneCol, p.u.u_scene);
      this.tex(1, useBloom ? this.bloom[0].tex : this.sceneCol, p.u.u_bloom);
      this.tex(2, this.raysTex, p.u.u_rays);
      gl.uniform1f(p.u.u_exposure, E.exposure);
      gl.uniform1f(p.u.u_bloomStrength, useBloom ? (E.bloomStrength || 0.06) : 0);
      gl.uniform1f(p.u.u_useRays, raysOn ? 1 : 0);
      gl.uniform1f(p.u.u_vignette, F.photo ? F.photo.vignette : (E.vignette !== undefined ? E.vignette : 0.55));
      gl.uniform1f(p.u.u_saturation, (F.photo && F.photo.saturation) || E.saturation || 1.12);
      if (p.u.u_contrast) gl.uniform1f(p.u.u_contrast, E.contrast || 0);
      gl.uniform3f(p.u.u_grade, E.grade[0], E.grade[1], E.grade[2]);
      if (p.u.u_vivid) gl.uniform1f(p.u.u_vivid, E.vivid === undefined ? 0 : E.vivid);
      gl.uniform1f(p.u.u_underwaterFx, F.underwater ? 1 : 0);
      if (p.u.u_shafts) {
        const sun = E.sunDir[1] > 0 ? E.sunDir[1] : 0, on = F.underwater && this.q.water >= 2 ? 1 : 0;
        gl.uniform1f(p.u.u_shafts, on * (1 - E.rain) * Math.min(1, sun * 3));
        gl.uniform3f(p.u.u_shaftCol, 0.35 * sun + 0.1, 0.75 * sun + 0.1, 0.9 * sun + 0.1);
        gl.uniformMatrix4fv(p.u.u_invVP, false, this.invVPNJ);
      }
      if (p.u.u_crossing) gl.uniform1f(p.u.u_crossing, F.crossing || 0);
      gl.uniform1f(p.u.u_time, E.time);
      gl.uniform1f(p.u.u_damage, F.damage || 0);
      gl.uniform1f(p.u.u_portal, F.portal || 0);
      gl.uniform2f(p.u.u_screen, this.W, this.H);
      gl.uniform2f(p.u.u_sceneTexel, this.upTex ? 1 / this.W : 1 / this.w, this.upTex ? 1 / this.H : 1 / this.h);
      // sharpen more when the scene was rendered below screen resolution (less after super resolution)
      const up = Math.max(0, 1 - this.w / this.W) * (this.upTex ? 0.5 : 1);
      gl.uniform1f(p.u.u_sharpen, this.q.sharpen === 0 ? 0 : Math.min(1, (this.q.sharpen || 0.35) + up * 1.6));
      if (this.l2Post) this.l2Post(p, E, 'composite', F);   // (t-light2: the grade by the hour, the flare, the volumetric light)
      { const b0 = this.bloom[0], nW = this.W * this.H; this.fsMark('composite', this.W, this.H, (this.upTex ? nW * 8 : this.w * this.h * sb) + (useBloom ? b0.w * b0.h * sb : 0) + (raysOn ? this.raysW * this.raysH * sb : 0), nW * 4); }
      this.fs(p);
      if (fx) {
        const q = this.P.fxaa; gl.useProgram(q.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.W, this.H);
        this.tex(0, this.ldrTex, q.u.u_src);
        gl.uniform2f(q.u.u_texel, 1 / this.W, 1 / this.H);
        this.fsMark('fxaa', this.W, this.H, this.W * this.H * 4, this.W * this.H * 4);
        this.fs(q);
      }
    }
  }
  Renderer.quadIndices = function (nq) {
    const a = new Uint32Array(nq * 6);
    for (let k = 0, i = 0, v = 0; k < nq; k++, i += 6, v += 4) { a[i] = v; a[i + 1] = v + 1; a[i + 2] = v + 2; a[i + 3] = v; a[i + 4] = v + 2; a[i + 5] = v + 3; }
    return a;
  };
  // v0.57 · the water's mirror drawn only where the water can read it (mirrorRect); false draws the whole frame as before
  Renderer.MIRROR_RECT = true;
  Renderer.NEAR = 0.06;   // (the projection's near distance: mat4.perspective in setupCamera)
  VR.Renderer = Renderer;
})(VR);

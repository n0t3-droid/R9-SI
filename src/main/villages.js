// ============================================================================
// Villages (game thread): every generated village becomes a living community.
//  · rosters of families (partners, kids, grandparents) from the village plan
//  · daily rhythm: wake → breakfast together → work → lunch at the plaza →
//    work → evening together → home → sleep (rangers keep watch)
//  · farmers harvest & replant, bakers deliver bread, smiths forge, scholars
//    read, builders raise brand-new homes (a new family moves in!) and repair
//    anything knocked down, rangers shoot monsters, kids play tag
//  · conversations with real village facts, hugs & hearts, speech bubbles
//  · talk to anyone: chat, village lore + map waypoints, help requests, trade,
//    gifts and a reputation that makes the whole village love you
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, F = VR.F, PH = VR.PHYS, Folk = VR.Folk;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const H = Folk.hash;
  // the player's language (lang_de.js / lang_en.js): T a text, TL a list, FS a villager's line (g.folk.<key>)
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k)), TL = (k) => (VR.I18N && VR.I18N.list ? VR.I18N.list(k) : []);
  const FS = (key, h, vars) => Folk.say(key, h, vars), pickL = (key, k) => { const L = TL(key); return L.length ? L[(k >>> 0) % L.length] : ''; };
  const WORK_ROLE = { bakery: 'baker', smithy: 'smith', library: 'scholar', clinic: 'healer', hall: 'mayor', workshop: 'builder', garden: 'gardener', base: 'operator', market: 'cashier', stall: 'trader', barn: 'farmer', school: 'teacher', factory: 'worker', office: 'office', cafe: 'barista' };
  // how many keepers a workplace employs
  const WORK_N = { factory: 4, office: 4, school: 2, market: 1 };
  // t-folk2: the seats' and the tables' tops (blocks over the floor) as the furniture draws them — the café's bentwood
  // chair (its seat at 7.75/16), the park bench, the wooden chair, the bar stool; the café's marble table (12/16, its top
  // 5/16 round), the dining table, the high bar table — [top, radius]
  const SEAT_H = { vm_shop_chair_bentwood: 0.484, vx_bench: 0.49, vx_chair: 0.5, vm_shop_barstool_velvet: 0.84 };
  const TABLE_T = { vm_shop_table_marble: [0.75, 0.3125], vx_table: [0.875, 0.5], vm_shop_bartable_high: [1.125, 0.34] };
  const TICK = () => 0;
  void TICK;

  // ---------------------------------------------------------------- roster
  function makeRoster(vil) {
    const P = vil.plan, st = vil.st;
    const fams = [];
    const usedNames = new Set(), usedSur = new Set();
    // u-worlds: a native village names its people in its own language (WorldEco.names); v0.71 (vgen 25): a village of the
    // overworld's lands in its people's sound (lands.js — the Herzwelt's keep the Herzwelt names)
    const LAND = P.land && VR.Lands ? P.land : null;
    const NM = P.names || (LAND && LAND.k !== 'herz' && VR.Names ? VR.Names.pool(LAND.k) : null);
    // (n-names: the elders get their own names — VR.Names' pools carry elders)
    const nameFor = (seed, kid, old) => { const list = kid ? (NM ? NM.kids : Folk.KIDS) : old && (NM ? NM.elders : Folk.ELDERS) ? (NM ? NM.elders : Folk.ELDERS) : (NM ? NM.first : Folk.FIRST); for (let k = 0; k < 40; k++) { const n = list[H(seed, k, 3) % list.length]; if (!usedNames.has(n)) { usedNames.add(n); return n; } } return list[seed % list.length]; };
    const SUR = NM ? NM.sur : Folk.SUR;
    const surFor = (seed) => { for (let k = 0; k < 40; k++) { const n = SUR[H(seed, k, 5) % SUR.length]; if (!usedSur.has(n)) { usedSur.add(n); return n; } } return SUR[seed % SUR.length]; };
    const homes = P.homes.slice();
    for (const li of st.built || []) if (P.lots[li]) homes.push(Object.assign({}, P.lots[li], { newHome: true }));
    // houses the player built (a roof, a door and a bed near the village): a family moved in
    for (const ch of st.custom || []) homes.push(Object.assign({}, ch, { newHome: true, custom: true }));
    const kindsOf = homes.map((home, hi) => {
      const fs = H(P.seed, hi, 101);
      const nb = Math.max(1, home.beds.length);
      const kinds = [];
      if (nb === 1) kinds.push('adult');
      else if (nb === 2 && fs % 5 === 0) kinds.push('elder', 'elder');
      else { kinds.push('adult', 'adult'); for (let k = 2; k < nb; k++) kinds.push(k === nb - 1 && nb >= 4 && fs % 3 === 0 ? 'elder' : 'child'); }
      if (home.newHome) { kinds.length = 0; kinds.push('adult', 'adult'); }
      if (home.custom) { kinds.length = 0; kinds.push('adult'); if (nb >= 2) kinds.push('adult'); for (let k = 2; k < Math.min(nb, 5); k++) kinds.push('child'); }
      return kinds;
    });
    // a town that carries its villager budget (vgen 9: plan.folkCap — one villager per 9 blocks of walkable street and
    // plaza plus 2 per home): the biggest families shrink, the youngest first, until the town's people fit it
    Folk.fitBudget(kindsOf, P.folkCap && P.folkCap.max);
    homes.forEach((home, hi) => {
      const fs = H(P.seed, hi, 101);
      const fam = { id: hi, surname: surFor(fs), home: hi, members: [], newHome: !!home.newHome };
      const kinds = kindsOf[hi];
      let parentLook = null;
      kinds.forEach((age, k) => {
        const seed = H(fs, k, 7);
        const role = age === 'child' ? 'child' : age === 'elder' ? 'elder' : null;
        const person = {
          id: P.id + ':' + hi + ':' + k, fam: fams.length, home: hi, idx: k, age, role, seed, newHome: !!home.newHome,
          years: age === 'child' ? 5 + H(seed, 4, 9) % 8 : age === 'elder' ? 66 + H(seed, 4, 9) % 18 : 22 + H(seed, 4, 9) % 38,
          name: nameFor(seed, age === 'child', age === 'elder'), bed: home.beds[k] || home.beds[0] || null,
          trait: Folk.TRAITS[H(seed, 1, 9) % Folk.TRAITS.length], likes: Folk.LIKES[H(seed, 2, 9) % Folk.LIKES.length],
          look: null,
        };
        fam.members.push(person);
        if (age === 'adult' && !parentLook) parentLook = Folk.look(seed, 'farmer', 'adult', null, null, LAND);
      });
      fam.members.forEach((m) => { if (m.age === 'child') m.parentLook = parentLook; });
      fams.push(fam);
    });
    // jobs: every workplace gets a keeper, then farms, rangers, builders, pilots
    const adults = [];
    for (const f of fams) for (const m of f.members) if (m.age === 'adult') adults.push(m);
    // newcomers take the jobs that are left, so nobody else changes job (or clothes) when a family moves in
    adults.sort((a, b) => ((a.newHome ? 1 : 0) - (b.newHome ? 1 : 0)) || (a.idx - b.idx) || (a.fam - b.fam));
    let ai = 0;
    const assign = (role) => { while (ai < adults.length && adults[ai].role) ai++; if (ai < adults.length) { adults[ai].role = role; ai++; return true; } return false; };
    for (const w of P.work) { const r = WORK_ROLE[w.kind]; if (r) for (let k = 0; k < (WORK_N[w.kind] || 1); k++) assign(r); if (w.kind === 'base') assign('operator'); if (w.kind === 'market') assign('clerk'); }
    const hasPlots = P.lots.length > (st.built || []).length || (st.repairs && st.repairs.length);
    if (P.lots.length) { assign('builder'); if (adults.length > 12) assign('builder'); }
    assign('ranger');
    if (P.pad) assign('pilot');
    for (let k = 0; k < P.farms.length * 2; k++) assign('farmer');
    if (adults.length > 8) assign('ranger');
    const spare = P.farms.length ? ['farmer', 'crafter', 'gardener'] : ['crafter', 'gardener', 'farmer'];
    let si = 0;
    for (const a of adults) if (!a.role) { a.role = spare[(si + (H(a.seed, 3, 3) & 1)) % spare.length]; si++; }
    void hasPlots;
    for (const f of fams) for (const m of f.members) m.look = Folk.look(m.seed, m.role, m.age === 'adult' ? 'adult' : m.age, m.parentLook, P.style, LAND);   // (v0.71: born in this land: its sunlight in their skin, lands.js)
    // workplace lookup per role
    vil.workOf = {};
    for (const w of P.work) { const r = WORK_ROLE[w.kind]; if (r) (vil.workOf[r] || (vil.workOf[r] = [])).push(w); if (w.kind === 'market') (vil.workOf.clerk || (vil.workOf.clerk = [])).push(w); }
    vil.fams = fams;
    vil.people = [];
    for (const f of fams) for (const m of f.members) vil.people.push(m);
    if (Folk.vary && Folk.VARY !== false) Folk.vary(fams, P.style, P.seed, Folk.seasonNow());   // a-adventure (R56-07): dressed by family, trade, age and season
    if (Folk.unlike) Folk.unlike(vil.people, 3);   // t-folk: no two neighbours dressed alike (villagers.js)
    // ---- u-folk2: a modern or tech town's couples' children (FolkJoy.visitKids; Low and up), appended after everyone
    // else — nobody's name, job or clothes change; they sleep in their parents' flat
    if (VR.FolkJoy && VR.FolkJoy.visitKids) {
      const tier = VR.LifeKit && VR.LifeKit.tierOf && VR.game && VR.game.settings ? VR.LifeKit.tierOf(VR.game.settings) : 2;
      for (const fi of VR.FolkJoy.visitKids(fams, P.style, P.seed, tier)) {
        const f = fams[fi], k = f.members.length, seed = H(H(P.seed, f.home, 101), k, 7), par = f.members[0];
        const m = { id: P.id + ':' + f.home + ':' + k, fam: fi, home: f.home, idx: k, age: 'child', role: 'child', seed, newHome: false, visit: true,
          years: 5 + H(seed, 4, 9) % 8, name: nameFor(seed, true), bed: (homes[f.home] && homes[f.home].beds[0]) || null,
          trait: Folk.TRAITS[H(seed, 1, 9) % Folk.TRAITS.length], likes: Folk.LIKES[H(seed, 2, 9) % Folk.LIKES.length], look: null };
        m.parentLook = par.look; m.look = Folk.look(seed, 'child', 'child', m.parentLook, P.style);
        f.members.push(m); vil.people.push(m);
      }
    }
    // ---- u-folk2 end
    vil.homes = homes;
  }

  // ---------------------------------------------------------------- villager agent
  class Villager {
    constructor(vil, person, pos) {
      this.vil = vil; this.p = person;
      this.kid = person.age === 'child'; this.elder = person.age === 'elder';
      this.pos = pos.slice(); this.vel = [0, 0, 0];
      this.yaw = (H(person.seed, 11, 1) % 628) / 100; this.headYaw = 0; this.headPitch = 0;
      this.w = this.kid ? 0.22 : 0.3; this.h = this.kid ? 1.05 : 1.75;
      this.onGround = false;
      this.act = null; this.path = null; this.pi = 0; this.goal = null; this.pathWait = 0; this.stuckT = 0; this.lastProg = 0; this.fails = 0;
      this.pose = 'stand'; this.walk = 0; this.walkAmt = 0; this.t = Math.random() * 10;
      this.bubble = null; this.talkCool = 2 + Math.random() * 6; this.thinkT = Math.random() * 1.5;
      this.lookAt = null; this.hurt = 0; this.carry = 0; this.cycles = 0;
      this.speed = this.kid ? 2.9 : this.elder ? 1.5 : 2.2;
    }
    get name() { return this.p.name + ' ' + this.vil.fams[this.p.fam].surname; }
    get role() { return this.p.role; }
    hitbox() { return [this.pos[0] - this.w, this.pos[1], this.pos[2] - this.w, this.pos[0] + this.w, this.pos[1] + this.h, this.pos[2] + this.w]; }
    say(text, dur) { this.bubble = { text, t: dur || 3.5 }; this.talkAnim = Math.min(2.4, 0.5 + String(text).length * 0.055); this.vil.mgr.chirp(this); }
    onUse() { this.vil.mgr.openTalk(this); }
    onHit(from) { this.vil.mgr.onHit(this, from); }
  }

  // ---------------------------------------------------------------- manager
  class Villages {
    constructor(game, meta) {
      this.g = game; this.meta = meta;
      this.st = meta.villages || (meta.villages = {});
      this.known = new Map(); this.pending = new Set();
      this.agents = []; this.sites = []; this.siteT = 0.5; this.siteAt = null;
      this.doors = new Map(); this.selfEdit = false;
      this.pathBudget = 0; this.time = 0;
      this.buildDom();
    }
    buildDom() {
      const ui = $('#ui');
      if (!$('#folk')) { const d = document.createElement('div'); d.id = 'folk'; ui.appendChild(d); }
      this.bubRoot = $('#folk');
      this.bubRoot.innerHTML = '';
      this.bubs = [];
      for (let i = 0; i < 12; i++) { const b = document.createElement('div'); b.className = 'vbub'; b.style.display = 'none'; this.bubRoot.appendChild(b); this.bubs.push(b); }
      if (!$('#talk')) {
        const s = document.createElement('div');
        s.id = 'talk'; s.className = 'screen';
        // v0.73 · the talk is a chat that fills the screen (the player's wish: big, all on the conversation, nothing else in
        // the way): the person's face and name at the top, the conversation in the middle, your line at the bottom. What
        // else there is — who they are, the hearts, the buttons (trade, give, fly …), your warmth — waits behind ⋯
        s.innerHTML = `<div class="panel box talkbox"><div class="tkhead"><canvas id="tk_face" width="96" height="96"></canvas><div class="tkwho"><div id="tk_name"></div><div id="tk_sub" class="note"></div></div><button id="tk_more" class="btn small tkmore" type="button" aria-expanded="false" aria-controls="tk_extra">⋯</button><button id="tk_close" class="btn small tkclose" type="button">✕</button></div><div id="tk_extra" class="tkextra" hidden><div id="tk_role" class="note"></div><div id="tk_rep"></div><div id="tk_opts" class="tkopts"></div><div id="tk_warm" class="note tkwarm"></div></div><div id="tk_text" class="tktext" hidden></div><div id="tk_log" class="tklog" role="log" aria-live="polite"></div><div class="tkchat"><input type="text" id="tk_in" maxlength="300" autocomplete="off" enterkeyhint="send"><button id="tk_mic" class="btn small" type="button" style="display:none">🎤</button><button id="tk_send" class="btn small tksend" type="button">➤</button></div></div>`;
        ui.appendChild(s);
        // the long talk: your line (and the microphone, when switched on) — Enter or ➤ sends it
        const ti = s.querySelector('#tk_in'), tm = s.querySelector('#tk_mic'), send = () => { const v = ti.value.trim(); ti.value = ''; if (v && this.talking && VR.SpracheGame) VR.SpracheGame.hear(this.g, v, 'panel'); ti.focus({ preventScroll: true }); };
        if (ti) {
          ti.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') send(); else if (e.key === 'Escape') { ti.blur(); this.closeTalk(); } });
          ti.addEventListener('keyup', (e) => e.stopPropagation());
        }
        const sb = s.querySelector('#tk_send'); if (sb) sb.addEventListener('click', send);
        const cb = s.querySelector('#tk_close'); if (cb) cb.addEventListener('click', () => this.closeTalk());
        const mb = s.querySelector('#tk_more'), ex = s.querySelector('#tk_extra');
        if (mb && ex) mb.addEventListener('click', () => { ex.hidden = !ex.hidden; mb.setAttribute('aria-expanded', String(!ex.hidden)); mb.classList.toggle('on', !ex.hidden); });
        if (tm) tm.addEventListener('click', () => { const SG = VR.SpracheGame; if (!SG) return; tm.classList.add('on'); if (!SG.listen(this.g, (t) => { if (this.talking) SG.hear(this.g, t, 'panel'); }, () => tm.classList.remove('on'))) tm.classList.remove('on'); });
      }
    }
    destroy() { if (this.bubRoot) this.bubRoot.innerHTML = ''; this.agents.length = 0; this.known.clear(); }

    // -------------------------------------------------- discovery
    onColumnLoaded(c) {
      if (!c.spawns) return;
      for (const s of c.spawns) if (s[0] === 'village') this.ensure(s[1]);
    }
    ensure(id) {
      if (this.known.has(id) || this.pending.has(id)) return;
      this.pending.add(id);
      const g = this.g;
      g.pool.direct(0, { type: 'villageplan', dim: g.dim, vid: id }, null, (m) => {
        this.pending.delete(id);
        if (!m.plan || !this.g.world) return;
        this.addVillage(m.plan);
      });
    }
    addVillage(plan) {
      if (this.known.has(plan.id)) return;
      const st = this.st[plan.id] || (this.st[plan.id] = { rep: 0, built: [], proj: null, repairs: [], met: [], stats: { harvest: 0, bread: 0, blocks: 0, repaired: 0 }, quests: {}, founded: 40 + (plan.seed % 300) });
      if (!st.stats) st.stats = { harvest: 0, bread: 0, blocks: 0, repaired: 0 };
      const vil = { id: plan.id, plan, st, mgr: this, active: false, agents: [], name: plan.name, center: [plan.x, plan.y, plan.z] };
      makeRoster(vil);
      this.known.set(plan.id, vil);
    }
    // nearby village sites (names on the map & compass even before you arrive)
    pollSites(dt) {
      const g = this.g, p = g.player;
      this.siteT -= dt;
      if (this.siteT > 0) return;
      this.siteT = 6;
      if (this.siteAt && Math.hypot(p.pos[0] - this.siteAt[0], p.pos[2] - this.siteAt[1]) < 96 && this.sites.length) return;
      this.siteAt = [p.pos[0], p.pos[2]];
      g.pool.direct(0, { type: 'villages', dim: g.dim, x: Math.floor(p.pos[0]), z: Math.floor(p.pos[2]), r: 900 }, null, (m) => { if (m.list) this.sites = m.list; });
    }
    nearestSite(x, z) {
      let best = null, bd = 1e18;
      for (const s of this.sites) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
      return best ? { site: best, dist: Math.sqrt(bd) } : null;
    }

    // -------------------------------------------------- lifecycle per village
    update(dt) {
      const g = this.g, p = g.player, w = g.world;
      if (!p || !w) return;
      this.time += dt;
      this.pollSites(dt);
      // saved worlds load chunks without generator spawns: discover villages from the site list too
      for (const s of this.sites) if (!this.known.has(s.id) && Math.abs(s.x - p.pos[0]) < 170 && Math.abs(s.z - p.pos[2]) < 170) this.ensure(s.id);
      this.pathBudget = g.cpuBound ? 1 : 2;
      const tod = g.env.timeOfDay;
      for (const vil of this.known.values()) {
        const d = Math.hypot(p.pos[0] - vil.plan.x, p.pos[2] - vil.plan.z);
        if (!vil.active && d < 110 && w.isLoaded(vil.plan.x, vil.plan.z)) this.activate(vil, tod);
        else if (vil.active && d > 190) this.deactivate(vil);
        if (vil.active) {
          // who sits and who plays right now: the benches' and the games' budgets read these counts
          let ns = 0, np = 0;
          for (const o of vil.agents) { if (o.pose === 'sit') ns++; if (o.act && o.act.type === 'play') np++; }
          vil.nSeated = ns; vil.nPlay = np;
          this.updateVillage(vil, dt, tod, d);
        }
      }
      // agents: every frame up close, every 2nd / 4th frame further away (with the time they skipped), and
      // half as often again while the main thread is the bottleneck — the far crowd keeps living, cheaper
      const fr = (this.frameN = (this.frameN || 0) + 1), slow = g.cpuBound ? 2 : 1;
      const px = p.pos[0], pz = p.pos[2];
      this._rbT = VR.Robo ? VR.Robo.tier(g) : 0;   // (x-robo: 0 Very Low · 1 avoidance · 2 the body too — folkrobo.js)
      let budget = g.cpuBound ? 40 : 72; // agent updates per frame at most; the rest catch up with the time they skipped
      for (let i = 0; i < this.agents.length; i++) {
        const a = this.agents[i];
        const dx = a.pos[0] - px, dz = a.pos[2] - pz, d2 = dx * dx + dz * dz;
        let every = Math.min(8, (a.pose === 'sleep' ? 6 : d2 < 24 * 24 ? 1 : d2 < 56 * 56 ? 2 : d2 < 100 * 100 ? 3 : 6) * slow);
        // a person nobody sees (not drawn last frame: out of view, beyond the folk distance or past the street's cap) and
        // not right beside the player lives at the far rate: its time accumulates, its walk goes on in longer steps
        if (a.drawn === false && d2 > 16 * 16 && every < 4 * slow) every = Math.min(8, 4 * slow);
        a.dtAcc = (a.dtAcc || 0) + dt;
        if (every > 1 && ((fr + i) % every) !== 0) continue;
        if (budget <= 0 && d2 > 24 * 24 && a.dtAcc < 0.5) continue;
        budget--;
        const adt = Math.min(0.3, a.dtAcc); a.dtAcc = 0;
        this.updateAgent(a, adt, tod);
      }
      if (this.updateBoats) this.updateBoats(dt);
      if (this.separate) this.separate(dt);
      this.updateDoors(dt);
      if (VR.SpracheGame && VR.SpracheGame.tick) VR.SpracheGame.tick(g, dt);   // (v0.72: the talks' questions, the lanterns — sprache_game.js, laternen.js)
      if (this.agents.length) { const e = p.eyePos(), d = p.lookDir(); const hit = this.ray(e, d, 10); this.lookTarget = hit ? hit.ent : null; } else this.lookTarget = null;
      this.updateBubbles();
    }
    activate(vil, tod) {
      const g = this.g;
      vil.active = true;
      vil.agents = [];
      if (!vil.visited) { vil.visited = true; if (g.ui && g.settings.toasts !== false) g.ui.toast(T('g.vil.welcome', { v: vil.name }), T(vil.plan.style === 'hall' ? 'g.vil.hallSub' : 'g.vil.welcomeSub', { n: vil.people.length, f: vil.fams.length }), null); if (g.codex && g.codex.event) g.codex.event('village'); }
      this.catchUp(vil);
      for (const person of vil.people) {
        const pos = this.spawnPos(vil, person, tod);
        const a = new Villager(vil, person, pos);
        if (tod >= 13000 && tod < 23300 && person.bed && person.role !== 'ranger') { a.act = { type: 'sleep', phase: 'in', t: 1e9 }; a.pose = 'sleep'; }
        vil.agents.push(a); this.agents.push(a);
      }
    }
    deactivate(vil) {
      if (vil.outing && this.endOuting) this.endOuting(vil);
      vil.boats = [];
      vil.active = false;
      for (const a of vil.agents) { const i = this.agents.indexOf(a); if (i >= 0) this.agents.splice(i, 1); }
      vil.agents = [];
      vil.st.lastSeen = this.worldTime();
    }
    worldTime() { const e = this.g.env; return (e.day || 0) * 24000 + e.timeOfDay; }
    spawnPos(vil, person, tod) {
      const home = vil.homes[person.home];
      const night = tod >= 13000 && tod < 23300;
      if (night && person.bed) return this.bedPos(person.bed);
      const pz = vil.plan.plaza;
      // (one person in eight starts the day on the plaza's ring; the others at their own door: no crowd at the plaza)
      if (!night && VR.Crowd.plazaPerson(person.seed)) { const a = (H(person.seed, 5, 5) % 628) / 100, r = 1.5 + (H(person.seed, 6, 6) % 3); return [pz.x + 0.5 + Math.cos(a) * r, pz.y, pz.z + 0.5 + Math.sin(a) * r]; }
      const o = home && (home.outside || home.door);
      return o ? [o[0] + 0.5, o[1], o[2] + 0.5] : [pz.x + 0.5, pz.y, pz.z + 0.5];
    }
    bedPos(bed) {
      const f = bed[3];
      return [bed[0] + 0.5 + VR.HF_DX[f] * 0.5, bed[1] + 0.56, bed[2] + 0.5 + VR.HF_DZ[f] * 0.5];
    }
    // builders kept working while you were away
    catchUp(vil) {
      const st = vil.st, now = this.worldTime();
      if (st.lastSeen === undefined) { st.lastSeen = now; return; }
      const elapsed = Math.max(0, now - st.lastSeen);
      st.lastSeen = now;
      const secs = elapsed / 20 * 0.4;
      let n = Math.min(4000, Math.floor(secs / 0.9) * this.builders(vil));
      while (n > 0) { const r = this.buildStep(vil, true); if (!r) break; n--; }
    }
    builders(vil) { return Math.max(1, vil.people.filter(p => p.role === 'builder').length); }

    // -------------------------------------------------- village-level systems
    updateVillage(vil, dt, tod) {
      const g = this.g;
      vil.fx = (vil.fx || 0) - dt;
      if (vil.fx <= 0) {
        vil.fx = 0.25;
        const pl = g.player.pos;
        // chimney smoke (visible from afar) & lamp glints
        for (const c of vil.plan.chimneys) {
          if (!c) continue;
          const dd = (c[0] - pl[0]) ** 2 + (c[2] - pl[2]) ** 2;
          if (dd > 200 * 200) continue;
          if (Math.random() < 0.55) g.particles.spawn(c[0] + 0.5 + (Math.random() - 0.5) * 0.2, c[1] + 1.05, c[2] + 0.5 + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.25 + 0.15, 0.8 + Math.random() * 0.35, (Math.random() - 0.5) * 0.25, { life: 3 + Math.random() * 1.5, size: 0.1 + Math.random() * 0.08, grav: -0.12, col: [0.86, 0.86, 0.9], drag: 0.35, collide: false, grow: 0.16, wind: 0.45 });   // (t-motion: wind — the smoke bends downwind as it rises)
        }
        if (vil.plan.pad && vil.plan.pad.x !== undefined && tod > 12500 && tod < 23500 && Math.random() < 0.2) { const pd = vil.plan.pad; g.particles.glow(pd.x + (Math.random() - 0.5) * 11, pd.y + 0.2, pd.z + (Math.random() - 0.5) * 11, [0.3, 1, 1], 1.5, 0.06, 0.4); }
      }
      if (this.maybeOuting) this.maybeOuting(vil, dt, tod);
      // noon bell
      const day = g.env.day || 0;
      if (tod > 6000 && tod < 6300 && vil.bellDay !== day) { vil.bellDay = day; if (vil.plan.bell) this.bell(vil); }
    }
    bell(vil) {
      const g = this.g, b = vil.plan.bell;
      const d = Math.hypot(g.player.pos[0] - b[0], g.player.pos[2] - b[2]);
      if (d < 80 && g.audio && g.audio.ctx) { const a = g.audio, t = a.ctx.currentTime; const vol = Math.max(0.05, 0.3 * (1 - d / 80)); for (let k = 0; k < 3; k++) for (const f of [523, 1046, 1568]) a.tone(f, vol * (f === 523 ? 1 : 0.4), 2.2, 'sine', true, t + k * 0.9); }
      const mayor = vil.agents.find(a => a.role === 'mayor');
      if (mayor) mayor.say(T('g.folk.lunch'), 4);
    }

    // -------------------------------------------------- construction & repairs
    // returns true when a block was placed (or a step consumed)
    buildStep(vil, instant) {
      const st = vil.st, P = vil.plan, w = this.g.world;
      if (st.repairs && st.repairs.length) {
        const r = st.repairs[0];
        if (!w.isLoaded(r[0], r[2])) return false;
        // never build a block into someone (the player standing in the hole they dug, a neighbour walking by)
        if (this.occupied(r[0], r[1], r[2])) { st.repairs.push(st.repairs.shift()); return { pos: r, wait: true }; }
        st.repairs.shift();
        const cur = w.getBlock(r[0], r[1], r[2]);
        if (cur === 0 || (R.T.flags[cur] & F.REPLACE)) { this.setBlock(r[0], r[1], r[2], r[3]); st.stats.repaired++; return { pos: r, repair: true }; }
        return { pos: r, repair: true, skip: true };
      }
      if (!st.proj) {
        const next = P.lots.findIndex((l, i) => !(st.built || []).includes(i));
        if (next < 0) return false;
        st.proj = { lot: next, i: 0 };
      }
      const lot = P.lots[st.proj.lot];
      if (!lot || !lot.ops) { st.proj = null; return false; }
      const ops = lot.ops;
      // skip ops that already match (fast-forward), place the next real change
      let guard = 0;
      while (st.proj.i < ops.length && guard++ < 64) {
        const i = st.proj.i, x = ops[i], y = ops[i + 1], z = ops[i + 2], s = ops[i + 3];
        if (!w.isLoaded(x, z)) return false;
        if (w.getBlock(x, y, z) === s) { st.proj.i += 4; continue; }
        if (s && (R.T.flags[s] & F.SOLID) && this.occupied(x, y, z)) return { pos: [x, y, z], wait: true };
        st.proj.i += 4;
        this.setBlock(x, y, z, s);
        st.stats.blocks++;
        return { pos: [x, y, z], state: s };
      }
      if (st.proj.i >= ops.length) {
        const li = st.proj.lot;
        st.built = st.built || []; st.built.push(li);
        st.proj = null;
        this.onHouseDone(vil, li, instant);
        return { done: true };
      }
      return false;
    }
    onHouseDone(vil, li, quiet) {
      const g = this.g;
      const oldCount = vil.people.length;
      makeRoster(vil);
      if (vil.active) {
        const tod = g.env.timeOfDay;
        const had = new Set(vil.agents.map(a => a.p.id)); let nk = 0;   // (u-folk2: the new ones by id — a town's visiting children stay last)
        for (const person of vil.people) { if (had.has(person.id)) continue; const k = oldCount + nk++; const a = new Villager(vil, person, this.spawnPos(vil, person, tod)); vil.agents.push(a); this.agents.push(a); a.say(TL('g.folk.newHome')[k === oldCount ? 0 : 1] || '', 5); }
        // re-link existing agents to (possibly re-ordered) roster entries
        for (const a of vil.agents) { const np = vil.people.find(pp => pp.id === a.p.id); if (np) a.p = np; }
      }
      const fam = vil.fams[vil.fams.length - 1];
      if (!quiet && g.ui) { g.ui.toast(T('g.vil.growing', { v: vil.name }), T('g.vil.movedIn', { fam: fam ? fam.surname : T('g.vil.newFam') }), null); if (g.audio) g.audio.play('achievement'); }
    }
    // a family moves into a house the player built
    onCustomHome(vil) {
      const g = this.g, oldCount = vil.people.length;
      makeRoster(vil);
      if (vil.active) {
        const tod = g.env.timeOfDay, home = vil.homes[vil.homes.length - 1];
        for (let k = oldCount; k < vil.people.length; k++) {
          const person = vil.people[k];
          const o = home && home.outside;
          const pos = o ? [o[0] + 0.5 + (k - oldCount) * 0.6, o[1], o[2] + 0.5] : this.spawnPos(vil, person, tod);
          const a = new Villager(vil, person, pos); vil.agents.push(a); this.agents.push(a);
          a.say(FS(k === oldCount ? 'builtFirst' : 'builtKids', person.seed), 5);
        }
        for (const a of vil.agents) { const np = vil.people.find(pp => pp.id === a.p.id); if (np) a.p = np; }
      }
      const fam = vil.fams[vil.fams.length - 1];
      vil.st.rep = (vil.st.rep || 0) + 6;
      if (g.ui) { g.ui.toast(T('g.vil.movedTitle'), T('g.vil.movedYours', { fam: fam ? fam.surname : T('g.vil.newFam'), v: vil.name }), null); if (g.audio) g.audio.play('achievement'); }
      if (g.codex && g.codex.event) g.codex.event('home');
    }
    setBlock(x, y, z, s) {
      // in a friend's world the host's villagers do the building; ours only live their lives
      if (this.g.mp && this.g.mp.isClient) return;
      this.selfEdit = true; try { this.g.world.setBlock(x, y, z, s, 0); } finally { this.selfEdit = false; }
    }
    // is a person (the player or a villager) standing in / touching block cell (x,y,z)?
    occupied(x, y, z) {
      const hit = (px, py, pz, hw, h) => px + hw > x - 0.05 && px - hw < x + 1.05 && pz + hw > z - 0.05 && pz - hw < z + 1.05 && py + h > y && py < y + 1.02;
      const p = this.g.player;
      if (p && !p.dead && hit(p.pos[0], p.pos[1], p.pos[2], 0.3, 1.8)) return true;
      for (const a of this.agents) if (hit(a.pos[0], a.pos[1], a.pos[2], 0.3, a.kid ? 1.2 : 1.8)) return true;
      return false;
    }
    onBlockChanged(x, y, z, old, s) {
      if (this.selfEdit || !old || s === old) return;
      if (s !== 0 && !(R.T.flags[s] & F.REPLACE)) return;
      for (const vil of this.known.values()) {
        if (Math.abs(x - vil.plan.x) > 70 || Math.abs(z - vil.plan.z) > 70) continue;
        const inBox = (b) => b && x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && y >= b[1] - 1 && y <= b[4] + 1;
        if (vil.homes.some(h => inBox(h.box)) || vil.plan.work.some(wk => inBox(wk.box))) {
          const t = R.types[R.T.type[old]];
          if (t && /wheat|carrot|potato|beetroot/.test(t.name)) return;
          const rep = vil.st.repairs || (vil.st.repairs = []);
          if (rep.length < 300) rep.push([x, y, z, old]);
          // someone saw that…
          if (vil.active && vil.agents.length) { const a = this.closest(vil, x, z, 18); if (a && Math.random() < 0.35) a.say(FS('vandal', Math.random() < 0.5 ? 0 : 1, { s: this.houseName(vil, x, z) }), 3.5); }
          return;
        }
      }
    }
    houseName(vil, x, z) {
      for (let i = 0; i < vil.homes.length; i++) { const b = vil.homes[i].box; if (b && x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5]) { const f = vil.fams.find(ff => ff.home === i); if (f) return f.surname; } }
      return T('g.vil.houseVillage');
    }
    closest(vil, x, z, maxD) { let best = null, bd = maxD * maxD; for (const a of vil.agents) { const d = (a.pos[0] - x) ** 2 + (a.pos[2] - z) ** 2; if (d < bd && a.act && a.act.type !== 'sleep') { bd = d; best = a; } } return best; }

    // -------------------------------------------------- doors
    tryOpenDoor(x, y, z) {
      const w = this.g.world;
      const s = w.getBlock(x, y, z);
      const t = R.types[R.T.type[s]];
      if (!t || t.o.kind !== 'door' && t.o.kind !== 'gate') return;
      const key = x + ',' + y + ',' + z;
      if (t.get(s, 'open') === 0) {
        this.setBlock(x, y, z, t.with(s, 'open', 1));
        if (t.o.kind === 'door') { const h = t.get(s, 'half'); const oy = h ? y - 1 : y + 1; const s2 = w.getBlock(x, oy, z); if (R.T.type[s2] === t.id) this.setBlock(x, oy, z, t.with(s2, 'open', 1)); }
        const d = Math.hypot(this.g.player.pos[0] - x, this.g.player.pos[2] - z);
        if (d < 18 && this.g.audio) this.g.audio.play('door', { at: [x + 0.5, y + 0.5, z + 0.5] });
      }
      this.doors.set(key, { x, y, z, t: 2.2 });
    }
    updateDoors(dt) {
      const w = this.g.world;
      for (const [key, d] of this.doors) {
        d.t -= dt;
        if (d.t > 0) continue;
        let busy = false;
        for (const a of this.agents) if (Math.abs(a.pos[0] - d.x - 0.5) < 1.3 && Math.abs(a.pos[2] - d.z - 0.5) < 1.3 && Math.abs(a.pos[1] - d.y) < 2.5) { busy = true; break; }
        const pp = this.g.player.pos;
        if (Math.abs(pp[0] - d.x - 0.5) < 1.2 && Math.abs(pp[2] - d.z - 0.5) < 1.2) busy = true;
        if (busy) { d.t = 0.8; continue; }
        this.doors.delete(key);
        const s = w.getBlock(d.x, d.y, d.z), t = R.types[R.T.type[s]];
        if (!t || (t.o.kind !== 'door' && t.o.kind !== 'gate') || !t.get(s, 'open')) continue;
        this.setBlock(d.x, d.y, d.z, t.with(s, 'open', 0));
        if (t.o.kind === 'door') { const h = t.get(s, 'half'); const oy = h ? d.y - 1 : d.y + 1; const s2 = w.getBlock(d.x, oy, d.z); if (R.T.type[s2] === t.id) this.setBlock(d.x, oy, d.z, t.with(s2, 'open', 0)); }
      }
    }

    // -------------------------------------------------- agent brain
    updateAgent(a, dt, tod) {
      const g = this.g, w = g.world;
      a.t += dt; a.talkCool -= dt; a.hurt = Math.max(0, a.hurt - dt);
      if (a.bubble) { a.bubble.t -= dt; if (a.bubble.t <= 0) a.bubble = null; }
      const cx = Math.floor(a.pos[0]), cz = Math.floor(a.pos[2]);
      if (!w.isLoaded(cx, cz)) return;
      a.thinkT -= dt;
      if (a.thinkT <= 0 || !a.act) { a.thinkT = 1.2 + Math.random() * 0.8; if (VR.Drives) this.drives(a, tod); this.think(a, tod); if (VR.Purpose && a.dr) this.careCheck(a); }   // (v0.63: everyone's needs tick, also those whose day other modules run — the crafters, the traders) (v0.70: and they see who needs them)
      a.eyesClosed = false; a.steer = null;
      this.runAct(a, dt, tod);
      if (!a.inBoat) this.move(a, dt);
      this.social(a, dt, tod);
      if (a.dr) this.needWords(a, dt);
      // (v0.61: a thunderclap startles — the face, a little of the mood, more in one whose soul fears storms)
      const thN = this.g.thunderN | 0;
      if (a.thSeen === undefined) a.thSeen = thN;
      if (thN !== a.thSeen) {
        a.thSeen = thN;
        if (a.pose !== 'sleep') { if (!a.expr) { a.expr = 'wow'; a.exprT = 1.2; } if (a.dr) { let fear = 0.03; try { const m = a.seM; if (m && VR.Seelen && VR.Seelen.has(m, 'fearStorm')) fear = 0.09; } catch (e) { /* no soul */ } a.dr.m = Math.max(0, a.dr.m - fear); } }
      }
    }
    danger(a) {
      const E = this.g.entities; if (!E) return null;
      let best = null, bd = 14 * 14;
      for (const m of E.mobs) { if (!m.def.hostile || m.dead) continue; const d = (m.pos[0] - a.pos[0]) ** 2 + (m.pos[2] - a.pos[2]) ** 2; if (d < bd && Math.abs(m.pos[1] - a.pos[1]) < 8) { bd = d; best = m; } }
      return best;
    }
    // choose what to do (keeps the current activity if it is still right)
    think(a, tod) {
      const vil = a.vil, P = vil.plan;
      let want = this.schedule(a, tod);
      // (v0.61: in a heavy rain nobody strolls, sits at the square or plays in the park — they wait it out at home, the
      // ranger keeps his round, one child in four plays on: kidGames)
      const wet = this.g.env && this.g.env.rain > 0.5;
      if (want === 'work' && a.act && a.act.type === 'stroll') a.workStrolls = true;   // (a work that is a walk: work() turns it into one)
      if (wet && a.role !== 'ranger' && (/^(stroll|plaza|park|garden)$/.test(want) || (want === 'work' && a.workStrolls))) want = 'home';
      const threat = this.danger(a);
      if (threat) {
        if (a.role === 'ranger') { if (!a.act || a.act.type !== 'fight') this.setAct(a, { type: 'fight', mob: threat }); else a.act.mob = threat; return; }
        if (a.act && a.act.type === 'outing') this.endOuting(vil);
        if (!a.act || a.act.type !== 'hide') { this.setAct(a, { type: 'hide' }); if (Math.random() < 0.6) a.say(Folk.say('danger', H(a.p.seed, this.time | 0, 1)), 3); }
        return;
      }
      // (v0.72: with you, or stepping back from you, they stay at it; showing you their work, they keep working —
      // sprache_game.js; one who keeps away after rudeness steps back when you come within 4 blocks)
      if (a.act && a.act.type === 'withYou' && want === 'sleep') this.endWith(a, true);   // (tired at night: home to bed)
      if (a.act && (a.act.type === 'withYou' || a.act.type === 'away')) return;
      if ((a.avoidT || 0) > this.time && this.near(a, 4)) { this.setAct(a, { type: 'away', len: 5 }); return; }
      if (a.showing) { if (!a.act || a.act.type !== 'work') this.setAct(a, { type: 'work' }); return; }
      if (a.act && a.act.type === 'care' && !a.act.done) return;   // (v0.70: on the way to someone who needs them)
      if (a.act && a.act.type === 'outing' && vil.outing === a.act.o) return;
      if (a.act && a.act.type === 'hide') { a.act = null; }
      if (a.act && a.act.type === 'fight') a.act = null;
      if (a.act && a.act.type === 'talk' && a.act.t > 0) return;
      if (a.act && a.act.type === want && !a.act.done) return;
      this.setAct(a, { type: want });
      void P;
    }
    // v0.61 · Bedürfnisse (drives.js): the person's needs, ticked with the time they spent at what they did and the people
    // near them (6 blocks, their own village — Hebb: liking grows from time together in a good mood); kept in their soul
    // (seelen.js mind.dr) so they survive a save. A jump of the clock (a night slept through) wakes them rested and hungry
    drives(a, tod) {
      const D = VR.Drives; if (!D) return null;
      let d = a.dr;
      if (!d) {
        let m = null; try { m = VR.SeelenGame && VR.SeelenGame.mind && a.vil ? VR.SeelenGame.mind(this.g, a) : null; } catch (e) { m = null; }
        d = m ? (m.dr || (m.dr = D.fresh(a.p.seed | 0))) : D.fresh(a.p.seed | 0);
        if (d.ext === undefined) { const f = D.fresh(a.p.seed | 0); d.ext = f.ext; d.open = f.open; }   // (a soul from v0.61: its kind)
        if (VR.Purpose) VR.Purpose.init(d, a.role, a.p.seed | 0, !!a.kid, a.p.trait);   // (v0.70: what they live for — purpose.js; v0.71: their trait is who they are)
        a.dr = d; a.drTod = tod; a.drDay = this.g.env ? this.g.env.day | 0 : 0; return d;
      }
      // (v0.70: a new day — at night each looks back on the day that was: purpose.js reflect)
      const day = this.g.env ? this.g.env.day | 0 : 0;
      if (VR.Purpose && a.drDay !== day) { a.drDay = day; a.resolved = VR.Purpose.reflect(d); }
      let dtk = tod - a.drTod; if (dtk < 0) dtk += 24000;
      a.drTod = tod;
      if (dtk > 2000) { d.e = Math.max(d.e, 0.85); d.f = Math.max(0, d.f - 0.25); return d; }
      const min = dtk / (24000 / 1440);
      if (min <= 0) return d;
      const t = a.act ? a.act.type : '';
      const kind = t === 'sleep' ? 'sleep' : t === 'work' || t === 'school' || t === 'patrol' ? 'work' : t === 'breakfast' ? 'breakfast' : D.EFF[t] ? t : t === 'talk' ? 'plaza' : '';
      const ids = [], PU = VR.Purpose;
      for (const b of this.agents) {
        if (b === a || b.vil !== a.vil || b.pose === 'sleep') continue;
        if ((b.pos[0] - a.pos[0]) ** 2 + (b.pos[2] - a.pos[2]) ** 2 < 36) {
          const bid = b.p.home + ':' + b.p.idx; ids.push(bid);
          // (v0.70: a child near a grown-up learns what that grown-up lives for, the more the dearer they are: their dream)
          if (PU && a.kid && !b.kid && b.dr && b.dr.p) PU.learnFrom(d, b.dr.p, min, d.W[bid] || 0);
        }
      }
      // (you count as company too, and are liked the same way — W.you: the eyes and the greetings follow it)
      const pp = this.g.player && this.g.player.pos;
      if (pp && (pp[0] - a.pos[0]) ** 2 + (pp[2] - a.pos[2]) ** 2 < 36 && Math.abs(pp[1] - a.pos[1]) < 4) ids.push('you');
      // (meaning from living one's purpose; a work counts as what it is — the teacher teaches, the ranger keeps watch, the
      // barista brings joy)
      const pt = t === 'work' ? (a.role === 'teacher' ? 'teach' : a.role === 'ranger' ? 'patrol' : a.role === 'barista' || a.role === 'cashier' ? 'joy' : a.role === 'gardener' ? 'garden' : 'work') : t;
      if (PU) PU.tick(d, min, pt);
      D.tick(d, min, kind, ids.length, D.liking(d, ids));
      if (ids.length) D.near(d, ids, min);
      a.drNear = ids;
      return d;
    }
    // v0.61: a free hour's choice by the needs (drives.js), kept for the window and at least a game hour (1000 ticks); when it
    // changes, what the last one left in the mood is learned. Without the drives: the old seeded choice (fb)
    freeChoice(a, tod, win, opts, fb) {
      const D = VR.Drives, d = a.dr;
      // (v0.61: in the rain the free hour is spent under a roof — the café or home — and chosen anew when it starts or
      // stops: the streets empty with the first heavy drops and fill again after)
      const wet = this.g.env && this.g.env.rain > 0.5;
      if (wet) { opts = opts.filter((o) => o === 'cafe' || o === 'home'); if (!opts.length) opts = ['home']; win += ':rain'; fb = opts.indexOf(fb) >= 0 ? fb : opts[0]; }
      if (!D || !d || !opts.length) return fb;
      const c = a.drCh;
      if (c && c.win === win && opts.indexOf(c.ch) >= 0) { let el = tod - c.at; if (el < 0) el += 24000; if (el < 1000) return c.ch; }
      if (c) D.learn(d, c.ch, c.m0, c.x);
      // (v0.68: the person's little brain — brain.js — weighs the choice in this moment and learns from how it went)
      let x = null;
      if (VR.Brain) { if (!d.B || d.B.length !== VR.Brain.SIZE) d.B = VR.Brain.fresh(a.p.seed | 0); x = VR.Brain.input(d, tod, this.g.env ? this.g.env.rain : 0); }
      // (a plan made in a talk — dialog.js: "Komm, wir gehen zusammen essen" — is kept when its hour comes)
      const pl = a.drPlan;
      if (pl) { a.drPlan = null; if (tod <= pl.until && opts.indexOf(pl.ch) >= 0) { a.drCh = { win, ch: pl.ch, at: tod, m0: d.m, x }; return pl.ch; } }
      const r = ((Math.imul((a.p.seed | 0) ^ (tod | 0), 2654435761) >>> 0) % 10007) / 10007;
      let ch = D.choose(d, opts, r, x);
      // (friends go together: if the one this person likes most has chosen this hour already, they join them as often as
      // they like them — "Kommst du mit?")
      for (const b of a.vil.agents || []) {
        if (b === a || !b.drCh || b.drCh.win !== win || opts.indexOf(b.drCh.ch) < 0) continue;
        const w = d.W[b.p.home + ':' + b.p.idx] || 0;
        if (w > 0.25 && r < w && (b.pos[0] - a.pos[0]) ** 2 + (b.pos[2] - a.pos[2]) ** 2 < 900) { ch = b.drCh.ch; a.drWith = b; break; }
      }
      a.drCh = { win, ch, at: tod, m0: d.m, x };
      return ch;
    }
    // v0.67 · "How are you?" answered from the person's own state (drives.js): what they lack or how glad they are, and the
    // friend they spend their time with (the strongest liking, if it is strong)
    howLine(a) {
      const d = a.dr, D = VR.Drives, h = H(a.p.seed, this.time | 0, 51);
      const one = (k, v) => { const L = TL(k); return L.length ? L[h % L.length].replace(/\{n\}/g, (v && v.n) || '') : ''; };
      const lk = D.lack(d);
      let s = lk ? one('g.dr.ask.' + lk) : d.m > 0.72 ? one('g.dr.good') : d.m < 0.4 ? one('g.dr.howLow') : one('g.dr.howOk');
      let best = null, bw = 0.3;
      for (const id in d.W) { if (id === 'you') continue; if (d.W[id] > bw) { bw = d.W[id]; best = id; } }
      if (best) { const p = a.vil.people.find((q) => q.home + ':' + q.idx === best); if (p) s += ' ' + one('g.dr.howFriend', { n: p.name }); }
      // (v0.70: a child tells what they want to be, a grown-up how full their days are of what they live for)
      if (VR.Purpose && d.p) {
        if (a.kid) s += ' ' + this.dreamLine(a);
        else if (d.u > 0.65) s += ' ' + one('g.pp.glad.' + d.p);
        else if (d.u < 0.35) s += ' ' + one('g.pp.want.' + d.p);
      }
      return s.trim() || this.chatLine(a);
    }
    // v0.70: a child's dream (purpose.js dream) and the grown-up it comes from — the one they love most who lives for it
    dreamLine(a) {
      const PU = VR.Purpose, d = a.dr, dr = PU.dream(d), what = T('g.pp.do.' + dr);
      let who = null, bw = 0.05;
      for (const b of a.vil.agents || []) { if (b === a || b.kid || !b.dr || b.dr.p !== dr) continue; const w = d.W[b.p.home + ':' + b.p.idx] || 0; if (w > bw) { bw = w; who = b; } }
      const L = TL(who ? 'g.pp.dream' : 'g.pp.dreamSolo');
      return L.length ? L[H(a.p.seed, this.time | 0, 61) % L.length].replace(/\{what\}/g, what).replace(/\{n\}/g, who ? who.p.name : '') : '';
    }
    // v0.70 · Fürsorge: every few seconds a person who is free looks round (their own village, 14 blocks): is someone hungry,
    // lonely, sad or worn out? The one they most want to go to (purpose.js score: the need, their kindness, how dear the
    // other is, a carer's calling; nearer first) — and they go, as likely as that wish is strong. A child comforts but has no
    // bread to give. One helper at a time for each (two minutes), a helper helps again after a minute
    careCheck(a) {
      const PU = VR.Purpose, d = a.dr;
      if (!PU || !d || a.pose === 'sleep' || !a.act || a.inBoat) return;
      const t = a.act.type;
      if (!/^(stroll|plaza|park|garden|home|lunch|cafe|play|learn|work|breakfast)$/.test(t)) return;
      if (t === 'work' && Math.random() > 0.3) return;
      if ((a.careT || 0) > this.time) return;
      a.careT = this.time + 8;
      let best = null, bs = 0;
      for (const b of a.vil.agents || []) {
        if (b === a || !b.dr || b.pose === 'sleep' || !b.act || /^(care|talk|fight|hide|outing|sleep)$/.test(b.act.type) || (b.caredT || 0) > this.time || b.inBoat) continue;
        const d2 = (b.pos[0] - a.pos[0]) ** 2 + (b.pos[2] - a.pos[2]) ** 2;
        if (d2 > 196 || Math.abs(b.pos[1] - a.pos[1]) > 4) continue;
        let sc = PU.score(d, b.dr, d.W[b.p.home + ':' + b.p.idx] || 0);
        if (a.kid) { const n = PU.need(b.dr); if (n && n.k === 'f') sc = 0; }
        sc *= 1 - Math.sqrt(d2) / 28;
        if (sc > bs) { bs = sc; best = b; }
      }
      if (!best || Math.random() > Math.min(1, bs * 1.5)) return;
      const n = PU.need(best.dr);
      a.act = { type: 'care', who: best, k: n.k, t: 0, phase: 'go' }; a.path = null; a.goal = null; a.steer = null;
      if (a.pose === 'sit' || a.pose === 'sitground') a.pose = 'stand';
      best.caredT = this.time + 120; a.careT = this.time + 60;
      this.careN = (this.careN | 0) + 1;
    }
    // what the helper says and the helped answers (g.care.<k>.give / .thanks), when you are near; the helper's heart glows
    careWords(a, b, k) {
      if (!this.near(a, 22)) return;
      const one = (key, n) => { const L = TL(key); return L.length ? L[Math.floor(Math.random() * L.length)].replace(/\{n\}/g, n || '') : ''; };
      const s1 = one('g.care.' + k + '.give', b.p.name), s2 = one('g.care.' + k + '.thanks', a.p.name);
      if (s1) a.say(s1, 2.6);
      if (s2) setTimeout(() => { if (b.act && b.act.type === 'talk') b.say(s2, 2.6); }, 1800);
      for (let i = 0; i < 4; i++) this.g.particles.glow((a.pos[0] + b.pos[0]) / 2 + (Math.random() - 0.5) * 0.6, a.pos[1] + 1.7 + Math.random() * 0.4, (a.pos[2] + b.pos[2]) / 2 + (Math.random() - 0.5) * 0.6, [1, 0.8, 0.45], 1.6, 0.07, 0.4);
    }
    // v0.65: water (a river, a lake, the sea) within 6 blocks of a spot: eight points round it, a block up and down
    waterNear(at) {
      const w = this.g.world, T = R.T;
      for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4, x = Math.floor(at[0] + Math.cos(an) * 5), z = Math.floor(at[2] + Math.sin(an) * 5); for (let y = at[1] - 2; y <= at[1] + 1; y++) { const b = w.getBlock(x, y, z); if (b && (T.flags[b] & F.WATER)) return [x + 0.5, y + 0.5, z + 0.5]; } }
      return null;
    }
    // v0.61: the person this one likes most (drives.js W), awake and out in the village within 40 blocks, or null
    favOut(a) {
      const D = VR.Drives, d = a.dr; if (!D || !d) return null;
      let best = null, bw = 0.08;
      for (const b of a.vil.agents || this.agents) {
        if (b === a || b.pose === 'sleep' || !b.act || !/stroll|plaza|park|cafe/.test(b.act.type)) continue;
        const w = d.W[b.p.home + ':' + b.p.idx] || 0;
        if (w > bw && (b.pos[0] - a.pos[0]) ** 2 + (b.pos[2] - a.pos[2]) ** 2 < 1600) { bw = w; best = b; }
      }
      return best;
    }
    // v0.61: now and then, when you are near, a person says how they are (their strongest need, or that all is well)
    needWords(a, dt) {
      const d = a.dr; if (!d || a.bubble || a.pose === 'sleep') return;
      // (one who has grown fond of you greets you when you come back after a while: a wave and a warm word)
      const nearYou = this.near(a, 7);
      if (nearYou && !a.youNear && (d.W.you || 0) > 0.35 && this.time - (a.youSeen || -1e9) > 240 && !((a.avoidT || 0) > this.time)) {
        const L = TL ? TL('g.dr.you') : [], quiet = VR.SpracheGame && VR.SpracheGame.quiet(this.g);   // (v0.72: you asked for space — only the wave)
        if (L.length && !quiet) a.say(L[Math.floor(Math.random() * L.length)], 3.5);
        a.waveT = Math.max(a.waveT || 0, 1.4); a.talkCool = Math.max(a.talkCool || 0, 15);
      }
      if (nearYou) a.youSeen = this.time;
      a.youNear = nearYou;
      // (v0.70: the morning after an empty day, one says what they mean to do today — purpose.js reflect)
      if (a.resolved && d.p && !a.kid && this.near(a, 12) && !a.bubble && Math.random() < 0.3) { const L = TL('g.pp.resolve.' + d.p); if (L.length) { a.say(L[0], 3); a.resolved = false; } }
      if (a.talkCool > 0 || !this.near(a, 10)) return;
      if (Math.random() > dt * 0.012) return;
      const k = VR.Drives.lack(d) || (d.m > 0.78 ? 'good' : '');
      if (!k) return;
      const L = TL ? TL('g.dr.' + k) : [];
      if (L.length) { a.say(L[Math.floor(Math.random() * L.length)], 3.2); a.talkCool = Math.max(a.talkCool || 0, 20); }
    }
    schedule(a, tod) {
      const role = a.role, vil = a.vil;
      const d = this.drives(a, tod);
      const school = (vil.workOf.teacher || [])[0], cafe = (vil.workOf.barista || [])[0], park = (vil.workOf.gardener || []).find(w => w.seats && w.seats.length);
      // (v0.66: each wakes at their own hour — early birds from 22 700, late sleepers to 600, and one still tired sleeps 400
      // longer — then breakfast; the night counted from 13 000)
      const t2 = (tod - 13000 + 24000) % 24000;
      let wake = 10300;
      if (d) { const ch = (((a.p.seed | 0) >>> 9) % 15) * 100 - 600; wake += ch + (d.e < 0.6 ? 400 : 0); }
      // (a late sleeper stays up at home a while after 13 000, as long as their wake is late — a night owl)
      const owl = d ? Math.max(0, wake - 10300) : 0;
      if (t2 < owl && !(role === 'ranger' && (a.p.idx === 0 || a.p.fam % 2 === 0))) return 'home';
      if (t2 < wake) return role === 'ranger' && (a.p.idx === 0 || a.p.fam % 2 === 0) ? 'patrol' : 'sleep';
      if (t2 < Math.max(wake + 700, 11900)) return 'breakfast';
      if (tod >= 5600 && tod < 6900) { const fb = (a.p.seed & 1) ? (cafe && !a.kid && ((a.p.seed >> 4) & 1) ? 'cafe' : 'plaza') : 'lunch'; return a.kid ? fb : this.freeChoice(a, tod, 'lunch', cafe ? ['lunch', 'cafe', 'plaza'] : ['lunch', 'plaza'], fb); }
      // dusk (the street's budget, src/shared/folkcrowd.js): each person walks home at its own time, so the streets empty
      // gradually; the adults who are out roam the village roads, a few sit at the plaza's benches, the children run
      if (tod >= 10600 && tod < 12300) {
        // (v0.61: a tired person goes home early, a rested one who enjoys the evening stays out a little longer)
        const late = d ? (d.e < 0.25 ? -800 : d.e > 0.7 && d.m > 0.6 ? 300 : 0) : 0;
        if (tod >= Math.min(12250, VR.Crowd.homeAt(a.p.seed) + late)) return 'home';
        if (a.kid) return this.kidGames(a, vil);
        let fb = 'stroll';
        if ((a.p.seed >> 1) & 1) { if (park && (a.elder || ((a.p.seed >> 5) & 1))) fb = 'park'; else if (VR.Crowd.plazaPerson(a.p.seed)) fb = 'plaza'; }
        return this.freeChoice(a, tod, 'eve', park ? ['stroll', 'plaza', 'park', 'home'] : ['stroll', 'plaza', 'home'], fb);
      }
      if (tod >= 12300) return 'home';
      // school hours: every kid sits in class while the teacher teaches (the small ones go a little later)
      if (a.kid) { if (school && tod >= 1200 + (a.p.years < 7 ? 600 : 0) && tod < 5600) return 'school'; return (a.p.seed >> 2) & 1 && tod > 3000 && !school ? 'learn' : this.kidGames(a, vil); }
      if (a.elder) { const fb = (a.p.seed >> 3) & 1 ? 'garden' : park && tod > 2500 ? 'park' : 'stroll'; return this.freeChoice(a, tod, 'elder', park ? ['garden', 'park', 'stroll', 'plaza', 'home'] : ['garden', 'stroll', 'plaza', 'home'], fb); }
      return 'work';
    }
    setAct(a, act) {
      a.act = Object.assign({ phase: 'go', t: 0 }, act);
      a.path = null; a.goal = null; a.steer = null;
      if (act.type !== 'outing') a.inBoat = null;
      if (a.pose === 'sitground') a.pose = 'stand';
      if (a.pose === 'sleep' && act.type !== 'sleep') this.wake(a);
      if (a.pose === 'sit') a.pose = 'stand';
    }
    wake(a) {
      a.pose = 'stand';
      const home = a.vil.homes[a.p.home];
      if (a.p.bed) { const b = a.p.bed; const f = b[3]; a.pos = [b[0] + 0.5 - VR.HF_DX[f] * 0.9, b[1], b[2] + 0.5 - VR.HF_DZ[f] * 0.9]; }
      else if (home && home.inside) a.pos = [home.inside[0] + 0.5, home.inside[1], home.inside[2] + 0.5];
      a.vel = [0, 0, 0];
    }
    // navigate toward a block cell; returns true when arrived
    goTo(a, x, y, z, near) {
      const gx = Math.floor(x), gy = Math.floor(y), gz = Math.floor(z);
      const dx = a.pos[0] - (gx + 0.5), dz = a.pos[2] - (gz + 0.5);
      const nr = near || 0.6;
      if (dx * dx + dz * dz < nr * nr && Math.abs(a.pos[1] - gy) < 1.6) { a.path = null; a.offT = 0; return true; }
      if (!a.goal || a.goal[0] !== gx || a.goal[1] !== gy || a.goal[2] !== gz) { a.goal = [gx, gy, gz]; a.path = null; a.fails = 0; a.offT = 0; }
      // a walk nobody sees (t-town: a hall city's 149 people searched three times the paths of a village's 38): a person
      // not drawn (pick) and away from the player, whose goal no one sees either, searches no path — it arrives when the
      // walk would be done (the straight distance at its pace, a third more for the bends) and stands at the goal, unseen.
      // Drawn on the way (the player turned), it searches its path from where it stands, as before.
      if (!a.path && a.drawn === false && this.unseenWalk(a, gx, gy, gz)) {
        if (!a.offT) a.offT = this.time + Math.hypot(dx, dz) / Math.max(0.5, a.speed || 1) * 1.35 + 0.5;
        if (this.time < a.offT) return false;
        a.offT = 0; a.pos = [gx + 0.5, gy, gz + 0.5]; a.vel = [0, 0, 0]; a.fails = 0;
        return true;
      }
      a.offT = 0;
      if (!a.path) {
        a.pathWait -= 1;
        if (a.pathWait > 0 || this.pathBudget <= 0) return false;
        this.pathBudget--;
        const from = [Math.floor(a.pos[0]), Math.floor(a.pos[1] + 0.05), Math.floor(a.pos[2])];
        const res = Folk.findPath(this.g.world, from, a.goal, { kid: a.kid, farmer: a.role === 'farmer', near: near && near > 1 ? Math.floor(near) : 0, partial: true, max: this.g.cpuBound ? 1200 : 1800 });
        if (!res || res.path.length < 1) { a.fails++; a.pathWait = 20; if (a.fails > 3) { this.teleportTo(a, gx, gy, gz); } return false; }
        a.path = res.path; a.pi = 1; a.stuckT = 0; a.lastProg = 1e9;
        if (!res.complete) {
          // a partial path is fine on long walks as long as it brings us closer
          const last = res.path[res.path.length - 1];
          const before = Math.hypot(from[0] - gx, from[2] - gz), after = Math.hypot(last[0] - gx, last[2] - gz);
          if (after > before - 3) { a.fails++; if (a.fails > 4) this.teleportTo(a, gx, gy, gz); }
        }
      }
      return false;
    }
    // may a person walk unseen to (gx, gy, gz)? It and its goal away from the player, and the goal out of the last frame's
    // view or beyond the folk distance (so nobody sees it appear there)
    unseenWalk(a, gx, gy, gz) {
      const p = this.g.player.pos, c = this._pickCam, R = 24 * 24;
      if ((a.pos[0] - p[0]) ** 2 + (a.pos[2] - p[2]) ** 2 < R || (gx + 0.5 - p[0]) ** 2 + (gz + 0.5 - p[2]) ** 2 < R || !c) return false;
      const dx = gx + 0.5 - c.x, dy = gy - c.y, dz = gz + 0.5 - c.z;
      return dx * dx + dz * dz > c.FD * c.FD || !VR.mat4.boxInFrustum(this._pickPlanes, dx - 2, dy - 1, dz - 2, dx + 2, dy + 3, dz + 2);
    }
    teleportTo(a, x, y, z) {
      // unseen shortcut so nobody stays stuck forever
      const p = this.g.player.pos;
      const d = Math.hypot(p[0] - a.pos[0], p[2] - a.pos[2]);
      if (d < 18) { a.pathWait = 40; a.fails = 1; return; }
      a.pos = [x + 0.5, y, z + 0.5]; a.vel = [0, 0, 0]; a.path = null; a.fails = 0;
    }
    move(a, dt) {
      const g = this.g, w = g.world;
      // a guest's villagers can't open doors (the host's world owns them): they slip through
      const get = g.mp && g.mp.isClient ? (x, y, z) => { const s = w.getBlock(x, y, z); if (s) { const t = R.types[R.T.type[s]]; if (t && t.o.kind === 'door') return 0; } return s; } : (x, y, z) => w.getBlock(x, y, z), nb = w.nbFn();
      let tx = null, tz = null, ty = 0;
      if (a.path && a.pi < a.path.length && a.pose !== 'sleep' && a.pose !== 'sit') {
        const wp = a.path[a.pi];
        tx = wp[0] + 0.5; tz = wp[2] + 0.5; ty = wp[1];
        const dx = tx - a.pos[0], dz = tz - a.pos[2], dist = Math.hypot(dx, dz);
        // doors on the way open by themselves
        const s = get(wp[0], wp[1], wp[2]);
        if (Folk.passable(s) === 2) this.tryOpenDoor(wp[0], wp[1], wp[2]);
        const s2 = get(wp[0], wp[1] + 1, wp[2]); if (Folk.passable(s2) === 2) this.tryOpenDoor(wp[0], wp[1] + 1, wp[2]);
        if (dist < 0.3 && Math.abs(a.pos[1] - ty) < 1.2) { a.pi++; if (a.pi >= a.path.length) a.path = null; }
        // stuck detection
        a.stuckT += dt;
        if (a.stuckT > 1.5) { a.stuckT = 0; const prog = dist; if (prog > a.lastProg - 0.2) { a.path = null; a.pathWait = 0; a.fails++; if (a.fails > 5) { const gl = a.goal; if (gl) this.teleportTo(a, gl[0], gl[1], gl[2]); } } a.lastProg = prog; }
      }
      if (tx === null && a.steer) {
        // direct steering (plaza games, following the family on a hike): no path search, but never off a cliff or into water
        const dx = a.steer[0] - a.pos[0], dz = a.steer[1] - a.pos[2], d = Math.hypot(dx, dz);
        if (d > 0.25) {
          const fx = Math.floor(a.pos[0] + dx / d * 0.7), fz = Math.floor(a.pos[2] + dz / d * 0.7), fy = Math.floor(a.pos[1] + 0.05);
          if (this.safeCell(fx, fy, fz) || this.safeCell(fx, fy + 1, fz)) { tx = a.steer[0]; tz = a.steer[1]; ty = fy; }
          else a.steerBlocked = this.time;
        }
      }
      if (a.pose === 'sleep' || a.pose === 'sit' || a.pose === 'sitground') { a.vel[0] = 0; a.vel[2] = 0; a.walkAmt += (0 - a.walkAmt) * Math.min(1, dt * 6); return; }
      if (tx !== null) {
        const dx = tx - a.pos[0], dz = tz - a.pos[2], d = Math.hypot(dx, dz) || 1;
        const sp = (a.act && a.act.run ? a.speed * 1.5 : a.speed) * (a.dr ? 0.84 + 0.16 * a.dr.e + 0.08 * (a.dr.m - 0.5) : 1);   // (v0.61: tired feet are slower, a glad heart a little quicker — drives.js)
        // x-robo: the wanted velocity through ORCA (folkrobo.js Robo.avoid) — people pass each other and the player
        // politely instead of meeting nose to nose; within 40 b of the player, not on a stair's climb
        let wvx = dx / d * sp, wvz = dz / d * sp;
        if (this._rbT && a.onGround && !a.inBoat && Math.abs(ty - a.pos[1]) < 0.6 && (a.pos[0] - g.player.pos[0]) ** 2 + (a.pos[2] - g.player.pos[2]) ** 2 < 1600) { const o = VR.Robo.avoid(this, a, wvx, wvz, dt, this._rbO || (this._rbO = [0, 0])); wvx = o[0]; wvz = o[1]; }
        a.vel[0] += (wvx - a.vel[0]) * Math.min(1, dt * 8);
        a.vel[2] += (wvz - a.vel[2]) * Math.min(1, dt * 8);
        const ty2 = Math.atan2(-dx, -dz);
        let dy = ty2 - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        a.yaw += dy * Math.min(1, dt * 8);
        if (ty > a.pos[1] + 0.55 && a.onGround && d < 1.3) a.vel[1] = 8.4;
      } else {
        // x-robo: a person standing makes way for a walker or the player coming at it (a step aside)
        const mw = this._rbT && a.pose === 'stand' && a.onGround && !a.inBoat && !(a.act && a.act.type === 'talk' && a.act.hug) && (a.pos[0] - g.player.pos[0]) ** 2 + (a.pos[2] - g.player.pos[2]) ** 2 < 576 ? VR.Robo.makeWay(this, a, dt, this._rbO || (this._rbO = [0, 0])) : null;
        if (mw) { const k = Math.min(1, dt * 6); a.vel[0] += (mw[0] - a.vel[0]) * k; a.vel[2] += (mw[1] - a.vel[2]) * k; }
        else { a.vel[0] *= Math.exp(-dt * 10); a.vel[2] *= Math.exp(-dt * 10); }
      }
      // face whatever we are looking at when standing
      if (tx === null && a.lookAt) { const dx = a.lookAt[0] - a.pos[0], dz = a.lookAt[2] - a.pos[2]; const ty2 = Math.atan2(-dx, -dz); let dy = ty2 - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; a.yaw += dy * Math.min(1, dt * 5); }
      // standing still on solid ground with nowhere to go: nothing moves this step, so no collision query — a town's most
      // common case (t-town: the hall city's 149 people); a person whose ground went away falls as before
      if (tx === null && a.onGround && a.vel[1] <= 0 && a.vel[0] * a.vel[0] + a.vel[2] * a.vel[2] < 1e-4 && (R.T.flags[get(Math.floor(a.pos[0]), Math.floor(a.pos[1] - 0.05), Math.floor(a.pos[2]))] & F.SOLID)) {
        a.vel[0] = 0; a.vel[1] = 0; a.vel[2] = 0;
        a.walkAmt += (0 - a.walkAmt) * Math.min(1, dt * 6);
        return;
      }
      const inFluid = R.T.flags[get(Math.floor(a.pos[0]), Math.floor(a.pos[1] + 0.3), Math.floor(a.pos[2]))] & F.FLUID;
      if (inFluid) { a.vel[1] = Math.min(a.vel[1] + 22 * dt, 2.6); } else a.vel[1] -= 28 * dt;
      let my = a.vel[1] * dt, follow = null;
      if (a.onGround && a.vel[1] <= 0 && !inFluid) { follow = PH.walkSmooth(get, a.pos, a.vel[0] * dt, a.vel[2] * dt); if (follow !== null) { my = follow; a.vel[1] = 0; } }
      const res = PH.move(get, a.pos, a.w, a.h, a.vel[0] * dt, my, a.vel[2] * dt, 0.6, nb, a.onGround);
      if (follow !== null) { res.onGround = true; res.hitY = true; }
      else if (a.vel[1] <= 0 && PH.snapSmooth(get, a.pos)) { res.onGround = true; res.hitY = true; }
      if (res.hitY) a.vel[1] = 0;
      a.onGround = res.onGround || (res.hitY && a.vel[1] === 0);
      if ((res.hitX || res.hitZ) && a.onGround && tx !== null) a.vel[1] = 8.4;
      if (res.hitX) a.vel[0] = 0; if (res.hitZ) a.vel[2] = 0;
      if (a.pos[1] < -10) { const h = a.vil.homes[a.p.home]; const o = h && h.outside; if (o) a.pos = [o[0] + 0.5, o[1] + 0.2, o[2] + 0.5]; a.vel = [0, 0, 0]; }
      const hs = Math.hypot(a.vel[0], a.vel[2]);
      a.walk += hs * dt * 2.3; a.walkAmt += ((hs > 0.3 ? 1 : 0) - a.walkAmt) * Math.min(1, dt * 6);
      if (hs > 0.3 && a.pose !== 'work') a.pose = 'stand';
    }
    // (see folklife.js for games, outings, boats and personal space)
    // -------------------------------------------------- activities
    runAct(a, dt, tod) {
      const act = a.act; if (!act) return;
      const vil = a.vil, P = vil.plan, g = this.g, w = g.world;
      act.t += dt;
      const home = vil.homes[a.p.home];
      const plaza = P.plaza;
      const H2 = (k) => H(a.p.seed, k, (this.time / 7) | 0);
      switch (act.type) {
        case 'sleep': {
          if (a.pose === 'sleep') { if (Math.random() < dt * 0.02 && this.near(a, 10)) a.say(Folk.say('sleep', H2(1)), 2.5); return; }
          if (!a.p.bed) { this.goHome(a); return; }
          const b = a.p.bed, f = b[3];
          const sx = b[0] - VR.HF_DX[f], sz = b[2] - VR.HF_DZ[f];
          // walk to the side of the bed's foot, then lie down
          if (this.goTo(a, sx + VR.HF_DX[(f + 1) & 3] * 0, b[1], sz, 1.3) || act.t > 70) {
            a.pose = 'sleep'; a.pos = this.bedPos(b); a.vel = [0, 0, 0];
            a.yaw = Math.atan2(VR.HF_DX[f], VR.HF_DZ[f]);
          }
          return;
        }
        case 'home': case 'hide': {
          if (!home) return;
          const tgt = home.table ? [home.table[0], home.table[1], home.table[2]] : home.inside;
          if (this.goTo(a, tgt[0], tgt[1], tgt[2], act.type === 'hide' ? 1.5 : 2.2)) { a.pose = 'stand'; if (Math.random() < dt * 0.1) a.yaw += (Math.random() - 0.5) * 2; }
          if (act.type === 'hide') act.run = true;
          return;
        }
        case 'breakfast': case 'lunch': {
          if (!home) return;
          const seat = home.seats && home.seats.length ? home.seats[a.p.idx % home.seats.length] : null;
          if (seat) {
            if (a.pose === 'sit') { if (Math.random() < dt * 0.08 && this.near(a, 12)) a.say(Folk.say(act.type === 'breakfast' && Math.random() < 0.5 ? 'morning' : 'eat', H2(2), { n: this.famName(a) }), 3); return; }
            if (this.goTo(a, seat[0], seat[1], seat[2], 0.8)) this.sit(a, seat);
          } else if (home.inside) this.goTo(a, home.inside[0], home.inside[1], home.inside[2], 1.2);
          return;
        }
        case 'plaza': case 'stroll': {
          if (act.type === 'plaza') {
            const seats = plaza.seats || [];
            if (!act.spot) {
              const k = H2(3) % (seats.length + 6);
              // (at most a few sit on the benches at a time: the street's budget; the others stand around the ring)
              if (k < seats.length && (vil.nSeated || 0) < VR.Crowd.STREET.seats) act.spot = seats[k].slice(); else { const an = (H2(4) % 628) / 100, r = 1.8 + (H2(5) % 30) / 10; act.spot = [Math.floor(plaza.x + Math.cos(an) * r), plaza.y, Math.floor(plaza.z + Math.sin(an) * r)]; }
            }
            if (a.pose === 'sit') { if (act.t > 40) { a.pose = 'stand'; act.spot = null; act.t = 0; } return; }
            if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 1.1)) {
              if (act.spot.length > 3) this.sit(a, act.spot); else { a.lookAt = [plaza.x + 0.5, plaza.y, plaza.z + 0.5]; if (act.t > 25) { act.spot = null; act.t = 0; } }
            }
          } else {
            // a purposeful walk along the village roads (the light-line paths): a far point, a short pause there, the next
            if (!act.spot) {
              // (v0.61: half the time a walk goes to the one the person likes most, if they are out — drives.js, Hebb)
              const f = (H2(31 + (act.legs = (act.legs | 0) + 1)) & 1) ? this.favOut(a) : null;
              const fp = !f && a.dr && VR.Drives.pickPlace && (H2(41 + act.legs) % 10) < 4 ? VR.Drives.pickPlace(a.dr, (H2(43 + act.legs) % 1000) / 1000) : null;   // (v0.65: or to a place they love)
              if (fp) act.spot = [fp[0], fp[1], fp[2]];
              else if (f) { act.spot = [Math.floor(f.pos[0] + 1.5), Math.floor(f.pos[1]), Math.floor(f.pos[2] + 1)]; if (this.near(a, 12) && !a.bubble && Math.random() < 0.5) { const L = TL ? TL('g.dr.fav') : []; if (L.length) a.say(L[H2(33) % L.length].replace('{n}', f.p.name), 3); } }
              else this.pickRoute(a, act, H2);
            }
            if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 1.6)) {
              a.lookAt = null; act.rest = (act.rest || 0) + dt;
              // (v0.65: a place is felt — water near it, a river's or a lake's, gladdens; the mood on arrival is kept to learn
              // what the place was worth when the walk goes on: drives.js place)
              if (a.dr && act.m0 === undefined) { act.m0 = a.dr.m; act.wet = this.waterNear(act.spot); if (act.wet) a.dr.m = Math.min(1, a.dr.m + 0.03); }
              if (act.wet) a.lookAt = act.wet;   // (v0.69: by the water they watch it run)
              // (v0.64: a tired walker sits down on the ground for a while before going on — drives.js)
              const tired = a.dr && a.dr.e < 0.3 && !a.kid;
              if (tired && a.pose === 'stand') a.pose = 'sitground';
              // Sample only at a new stop. Updates never interrupt an existing rest.
              if (act.rest === dt) act.restScale = globalThis.NineAI?.value ?? 1;
              if (act.rest > (act.restScale || 1) * (tired ? 9 + (H2(9) % 60) / 10 : 2 + (H2(9) % 20) / 10)) {
                // (what the place was worth: the mood it brought, water by it, people about it, and how glad the person is there)
                if (a.dr && act.m0 !== undefined && VR.Drives.place) VR.Drives.place(a.dr, act.spot, (a.dr.m - act.m0) + (act.wet ? 0.02 : 0) + ((a.drNear || []).length >= 2 ? 0.01 : 0) + (a.dr.m - 0.55) * 0.02);
                act.spot = null; act.rest = 0; act.m0 = undefined; if (a.pose === 'sitground') a.pose = 'stand';
              }
            }
          }
          return;
        }
        case 'outing': this.runOuting(a, act, dt, tod); return;
        case 'play': { this.play(a, act, dt); return; }
        case 'play_old': {
          // tag with the other kids around the plaza
          const kids = vil.agents.filter(o => o !== a && o.kid && o.act && o.act.type === 'play');
          act.run = true;
          if (!act.target || act.t > 6) {
            act.t = 0;
            const it = kids[H2(8) % Math.max(1, kids.length)];
            if (it && Math.random() < 0.6) act.target = it; else { const an = Math.random() * 6.28, r = 2 + Math.random() * (plaza.r + 3); act.target = [Math.floor(plaza.x + Math.cos(an) * r), plaza.y, Math.floor(plaza.z + Math.sin(an) * r)]; }
            if (Math.random() < 0.3 && this.near(a, 16)) a.say(Folk.say('play', H2(9)), 2);
          }
          const tg = act.target.pos ? [Math.floor(act.target.pos[0]), Math.floor(act.target.pos[1] + 0.05), Math.floor(act.target.pos[2])] : act.target;
          if (this.goTo(a, tg[0], tg[1], tg[2], 1.2)) { if (a.onGround && Math.random() < dt * 1.5) a.vel[1] = 6.5; act.target = null; }
          return;
        }
        case 'school': {
          // find a free desk in the classroom, sit facing the board, listen, answer now and then
          const school = (vil.workOf.teacher || [])[0];
          const desks = school && school.desks || [];
          if (!desks.length) { act.type = 'learn'; return; }
          if (!act.spot) { const mine = desks.filter((d, i) => !vil.agents.some(o => o !== a && o.act && o.act.type === 'school' && o.act.spot && o.act.spot[0] === d[0] && o.act.spot[2] === d[2])); if (!mine.length) { act.type = 'play'; act.recess = true; return; } act.spot = mine[H2(14) % mine.length].slice(); }
          if (a.pose === 'sit') {
            if (Math.random() < dt * 0.03 && this.near(a, 14)) a.say(FS('school', H2(15), { a: 2 + (a.p.years % 5), b: 3 + (a.p.years % 4), c: 5 + (a.p.years % 5) + (a.p.years % 4) }), 2.5);
            if (act.t > 90 + (H2(16) % 60)) { a.pose = 'stand'; a.stretchT = 2.4; act.t = 0; act.spot = null; }   // a quick stretch, then back to the desk
            return;
          }
          if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 0.8)) { this.sit(a, act.spot); a.lookAt = school.work && school.work[0] ? [school.work[0][1] + 0.5, school.work[0][2] + 1.4, school.work[0][3] + 0.5] : null; }
          return;
        }
        case 'cafe': {
          const cafe = (vil.workOf.barista || [])[0];
          const seats = cafe && cafe.seats || [];
          if (!seats.length) { act.type = 'plaza'; return; }
          if (!act.spot) act.spot = seats[H2(17) % seats.length].slice();
          if (a.pose === 'sit') { if (Math.random() < dt * 0.05 && this.near(a, 12)) a.say(FS('cafe', H2(18), { v: vil.name }), 3); if (act.t > 60) act.done = true; return; }
          if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 0.8)) this.sit(a, act.spot);
          return;
        }
        case 'park': {
          const park = (vil.workOf.gardener || []).find(w => w.seats && w.seats.length);
          if (!park) { act.type = 'stroll'; return; }
          if (!act.spot) act.spot = park.seats[H2(19) % park.seats.length].slice();
          if (a.pose === 'sit') { if (Math.random() < dt * 0.03 && this.near(a, 12)) a.say(FS(a.elder ? 'parkElder' : 'park', H2(21)), 3); if (act.t > 50) { act.done = true; } return; }
          if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 0.8)) this.sit(a, act.spot);
          return;
        }
        case 'learn': {
          // kids gather by the scholar / at the library, or near a parent at work
          const lib = (vil.workOf.scholar || [])[0];
          const spot = lib && lib.work && lib.work[0] ? lib.work[0].slice(1) : (home && home.outside);
          if (!spot) { act.type = 'play'; return; }
          if (this.goTo(a, spot[0], spot[1], spot[2], 2.5)) { a.pose = 'stand'; if (Math.random() < dt * 0.05 && this.near(a, 10)) a.say(FS('library', H2(10)), 2.5); }
          return;
        }
        case 'garden': {
          const gardens = vil.workOf.gardener || [];
          const gd = gardens[a.p.fam % Math.max(1, gardens.length)];
          const spot = gd && gd.spot ? gd.spot : (P.plaza ? [P.plaza.x + 2, P.plaza.y, P.plaza.z + 2] : null);
          if (!spot) return;
          if (this.goTo(a, spot[0], spot[1], spot[2], 1.6)) {
            a.pose = 'crouch';
            if (Math.random() < dt * 1.5) g.particles.spawn(a.pos[0] + (Math.random() - 0.5), a.pos[1] + 0.8, a.pos[2] + (Math.random() - 0.5), 0, -1, 0, { life: 0.6, size: 0.05, grav: 8, col: [0.5, 0.7, 1] });
            if (act.t > 20) { act.done = true; }
          }
          return;
        }
        case 'patrol': {
          // walk between the plaza lamps and the lane ends; shoot at trouble
          if (!act.spot || act.t > 18) { act.t = 0; const lamps = P.lamps; const l = lamps[H2(11) % Math.max(1, lamps.length)] || [plaza.x, plaza.y, plaza.z]; act.spot = [l[0] + 1, l[1] - 1, l[2]]; if (Math.random() < 0.2 && this.near(a, 14)) a.say(Folk.say('patrol', H2(12)), 2.5); }
          this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 2);
          return;
        }
        case 'fight': {
          const m = act.mob;
          if (!m || m.dead) { a.act = null; return; }
          const d = Math.hypot(m.pos[0] - a.pos[0], m.pos[2] - a.pos[2]);
          a.lookAt = m.pos;
          if (d > 11) this.goTo(a, Math.floor(m.pos[0]), Math.floor(m.pos[1]), Math.floor(m.pos[2]), 8);
          else { a.path = null; a.pose = 'aim'; }
          act.cool = (act.cool || 0) - dt;
          if (d < 20 && act.cool <= 0) {
            act.cool = 0.9;
            const o = [a.pos[0], a.pos[1] + 1.3, a.pos[2]], tg = [m.pos[0], m.pos[1] + m.h * 0.5, m.pos[2]];
            const dir = [tg[0] - o[0], tg[1] - o[1], tg[2] - o[2]], l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
            g.entities.bolts.push({ pos: o, vel: [dir[0] / l * 42, dir[1] / l * 42, dir[2] / l * 42], dmg: 6, owner: a, life: 2, col: [0.4, 1, 0.6], friendly: true });
            if (this.near(a, 30)) g.audio.play('laser');
          }
          return;
        }
        case 'work': this.work(a, dt, tod); return;
        case 'care': {
          // v0.70 · going to someone who needs them (careCheck): there, the need is eased (purpose.js give) and they speak
          const b = act.who;
          if (!b || !b.dr || b.pose === 'sleep' || act.t > 40 || this.agents.indexOf(b) < 0) { a.act = null; a.pose = 'stand'; return; }
          if (!act.there) {
            if (this.goTo(a, Math.floor(b.pos[0]), Math.floor(b.pos[1]), Math.floor(b.pos[2]), 1.5)) {
              act.there = true; act.t0 = act.t; a.path = null;
              if (!b.act || b.act.type !== 'talk') { b.act = { type: 'talk', with: a, t: 0, len: 5.4, resume: b.act, care: 0 }; b.path = null; }
              const ia = a.p.home + ':' + a.p.idx, ib = b.p.home + ':' + b.p.idx;
              VR.Purpose.give(a.dr, b.dr, act.k, ia, ib);
              if (act.k === 'e') b.drPlan = { ch: 'home', until: (g.env.timeOfDay % 24000) + 2000 };
              this.careWords(a, b, act.k);
              a.talkCool = Math.max(a.talkCool || 0, 12); b.talkCool = Math.max(b.talkCool || 0, 12);
            }
            return;
          }
          a.lookAt = [b.pos[0], b.pos[1] + 1.5, b.pos[2]]; a.pose = 'talk';
          if (act.t - act.t0 > 5) { act.done = true; a.act = null; a.pose = 'stand'; a.lookAt = null; }
          return;
        }
        case 'withYou': {
          // v0.72 · with you (sprache_game.js startWith): to the place first (act.to) with you following — they wait and look
          // back when you fall behind — and stay there a while; then near you wherever you go, till you part (40 blocks),
          // say goodbye, or ten minutes have passed
          const pl = g.player.pos, dd = Math.hypot(pl[0] - a.pos[0], pl[2] - a.pos[2]);
          if (act.t > act.len || dd > 40) { this.endWith(a, dd <= 40); return; }
          if (act.m0 === undefined && a.dr) { act.m0 = a.dr.m; act.s0 = a.dr.s; }
          if (act.to) {
            if (dd > 14) { a.path = null; a.pose = 'stand'; a.lookAt = [pl[0], pl[1] + 1.5, pl[2]]; if (!act.called && !a.bubble) { act.called = true; a.say(this.spLine('g.sp.comeOn'), 2.5); } return; }
            act.called = false;
            if (this.goTo(a, act.to[0], act.to[1], act.to[2], 2.2) || act.t > 150) {
              act.wet = this.waterNear(act.to); act.to = null; act.atT = act.t;
              a.say(this.spLine(act.wet ? 'g.sp.placeHereWater' : 'g.sp.placeHere'), 4.5);
              if (a.dr) a.dr.m = Math.min(1, a.dr.m + 0.04);
            }
            return;
          }
          if (act.atT !== undefined && act.t - act.atT < 30 && dd < 10) { a.pose = 'stand'; a.path = null; a.lookAt = act.wet ? act.wet.slice() : [pl[0], pl[1] + 1.5, pl[2]]; return; }
          if (dd > 3.2) {
            if (!act.goal || Math.hypot(act.goal[0] - pl[0], act.goal[2] - pl[2]) > 2.5) act.goal = [Math.floor(pl[0]), Math.floor(pl[1]), Math.floor(pl[2])];
            this.goTo(a, act.goal[0], act.goal[1], act.goal[2], 2.4);
            act.run = dd > 9 ? true : dd < 5 ? false : act.run;
          } else { a.path = null; a.pose = 'stand'; if (Math.random() < dt * 0.4) a.lookAt = [pl[0], pl[1] + 1.5, pl[2]]; }
          return;
        }
        case 'away': {
          // v0.72 · a step back from you (a calm boundary, a wish to be alone): 7 blocks off, then their day goes on
          const pl = g.player.pos;
          if (!act.spot) { const dx = a.pos[0] - pl[0], dz = a.pos[2] - pl[2], l = Math.hypot(dx, dz) || 1; act.spot = [Math.floor(a.pos[0] + dx / l * 7), Math.floor(a.pos[1]), Math.floor(a.pos[2] + dz / l * 7)]; }
          if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 1.6) || act.t > (act.len || 5) + 6) { a.act = null; a.pose = 'stand'; a.lookAt = null; }
          return;
        }
        case 'talk': {
          if (act.t > act.len) { a.act = null; a.lookAt = null; a.pose = 'stand'; return; }
          if (act.with) a.lookAt = act.with.pos;
          a.pose = act.hug && act.t < 1.6 ? 'hug' : 'talk';
          return;
        }
      }
    }
    // v0.72 · the end of a walk with you: the warmth of the time together (mood and company it gave — waerme.js) and a word
    endWith(a, near) {
      const act = a.act, W = VR.Waerme;
      if (W && a.dr && act && act.m0 !== undefined) { const dw = 0.6 * (a.dr.m - act.m0) + 0.1 * (a.dr.s - act.s0); if (dw > 0.004) W.award(this.g, Math.max(1, Math.round(dw * W.K)), 'walk', a); }
      a.act = null; a.pose = 'stand'; a.lookAt = null;
      if (near && !a.bubble) a.say(this.spLine('g.sp.walkEnd'), 3);
    }
    spLine(key) { const L = TL(key), pn = (this.g.settings && this.g.settings.playerName) || T('g.talk.traveler'); return L.length ? L[Math.floor(Math.random() * L.length)].replace(/\{p\}/g, pn) : ''; }
    // a route for a stroller: a point of a village road (the light-line paths) at least 12 blocks away (the first of six
    // tries that is that far); the children roam running, an adult now and then walks with a neighbour (a pair)
    pickRoute(a, act, H2) {
      const P = a.vil.plan, roads = P.roads || [];
      let pt = null;
      for (let k = 0; k < 6 && roads.length; k++) {
        const rd = roads[H2(6 + 3 * k) % roads.length] || [];
        const c = rd.length ? rd[H2(7 + 3 * k) % rd.length] : null;
        if (!c) continue;
        pt = c;
        if (Math.hypot(c[0] - a.pos[0], c[2] - a.pos[2]) > 12) break;
      }
      if (!pt) pt = [P.plaza.x, P.plaza.y, P.plaza.z];
      act.spot = pt.slice(); act.pal = false;
      if (a.kid) act.run = true;
      else if (Math.random() < VR.Crowd.STREET.pairShare) this.pairWith(a, act);
    }
    // a neighbouring stroller (an adult within 12 blocks that is not paired yet) walks to the same point: a pair
    pairWith(a, act) {
      let best = null, bd = 144;
      for (const o of a.vil.agents) {
        if (o === a || o.kid || !o.act || o.act.type !== 'stroll' || o.act.pal) continue;
        const d = (o.pos[0] - a.pos[0]) ** 2 + (o.pos[2] - a.pos[2]) ** 2;
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) return;
      act.pal = true; best.act.pal = true; best.act.spot = act.spot.slice(); best.act.rest = 0;
    }
    // the children's games: at most VR.Crowd.STREET.kids play at a time (a child who plays keeps on playing)
    kidGames(a, vil) {
      if (this.g.env && this.g.env.rain > 0.5 && ((a.p.seed >> 6) & 3) !== 0) return 'home';   // (v0.61: most children go in when it pours — one in four plays on in the rain)
      if (a.act && a.act.type === 'play') return 'play';
      return (vil.nPlay || 0) < VR.Crowd.STREET.kids ? 'play' : 'stroll';
    }
    sit(a, seat) {
      a.pose = 'sit'; a.path = null; a.vel = [0, 0, 0];
      a.pos = [seat[0] + 0.5, seat[1] + 0.05, seat[2] + 0.5];
      const f = seat[3] || 0;
      a.yaw = [0, -Math.PI / 2, Math.PI, Math.PI / 2][f];
      a.sitO = this.seatInfo(seat, a);
    }
    // t-folk2: what the sit pose is solved for (folkanim.js FA.sitPose): the seat's height (the furniture's own: a café
    // chair, a bench, a stool — the blocks' collision boxes are their outlines, a chair's reaches its back) and a table
    // straight ahead within two blocks (its top and its radius), the arm that rests on it (the person's own side)
    seatInfo(seat, a) {
      const w = this.g.world, T = R.T;
      const nameAt = (x, y, z) => { const s = w.getBlock(x, y, z); const t = s ? R.types[T.type[s]] : null; return t ? t.name : ''; };
      const n0 = nameAt(seat[0], seat[1], seat[2]);
      const h = SEAT_H[n0] || (/sofa|couch/.test(n0) ? 0.5 : /stool/.test(n0) ? 0.75 : VR.FolkAnim.SEAT);
      const dx = -Math.round(Math.sin(a.yaw)), dz = -Math.round(Math.cos(a.yaw));
      let table = null;
      for (let k = 1; k <= 2 && !table; k++) { const n = nameAt(seat[0] + dx * k, seat[1], seat[2] + dz * k); const t = TABLE_T[n] || (/table|desk/.test(n) && !/coffee|side|night/.test(n) ? [0.8, 0.45] : null); if (t) table = { d: k, h: t[0], r: t[1] }; }
      return { seat: h, table, side: (a.p && a.p.seed & 1) ? 'r' : 'l' };
    }
    goHome(a) { const h = a.vil.homes[a.p.home]; if (h && h.inside) this.goTo(a, h.inside[0], h.inside[1], h.inside[2], 1.2); }
    near(a, d) { const p = this.g.player.pos; return (p[0] - a.pos[0]) ** 2 + (p[2] - a.pos[2]) ** 2 < d * d; }
    famName(a) {
      const fam = a.vil.fams[a.p.fam];
      const others = fam.members.filter(m => m !== a.p);
      return others.length ? others[H(a.p.seed, (this.time / 5) | 0, 2) % others.length].name : T('g.talk.friend');
    }
    // role work
    work(a, dt, tod) {
      const act = a.act, vil = a.vil, P = vil.plan, g = this.g, w = g.world;
      const H2 = (k) => H(a.p.seed, k, (this.time / 9) | 0);
      const role = a.role;
      const spotOf = (r) => { const list = vil.workOf[r] || []; const wk = list[a.p.fam % Math.max(1, list.length)]; return wk && wk.work && wk.work.length ? wk.work[0].slice(1) : (wk && wk.inside) || null; };
      if (role === 'farmer' && P.farms.length) {
        const farm = P.farms[(a.p.fam + a.p.idx) % P.farms.length];
        if (!act.cell) {
          // look for a ripe crop (or an empty farmland to replant)
          let pick = null;
          for (let k = 0; k < 10 && !pick; k++) {
            const c = farm.cells[H2(20 + k) % farm.cells.length];
            const s = w.getBlock(c[0], c[1], c[2]); const t = R.types[R.T.type[s]];
            if (!s) { pick = { c, plant: true }; break; }
            if (t && t.has('age')) { const max = t.props[t.propIndex.age].n - 1; if (t.get(s, 'age') >= max) pick = { c, ripe: true }; }
          }
          act.cell = pick || { c: farm.cells[H2(31) % farm.cells.length], tend: true };
          act.t = 0;
        }
        const c = act.cell.c;
        if (this.goTo(a, c[0], c[1], c[2], 1.4)) {
          a.pose = 'crouch'; a.lookAt = [c[0] + 0.5, c[1], c[2] + 0.5];
          if (act.t > 2.2) {
            const s = w.getBlock(c[0], c[1], c[2]); const t = R.types[R.T.type[s]];
            if (act.cell.ripe && t && t.has('age')) { this.setBlock(c[0], c[1], c[2], t.with(s, 'age', 0)); vil.st.stats.harvest++; a.carry++; g.particles.spark(c[0] + 0.5, c[1] + 0.4, c[2] + 0.5, [0.95, 0.8, 0.3], 8, 1.5); if (this.near(a, 20) && Math.random() < 0.3) a.say(Folk.say('farm', H2(33)), 3); }
            else if (act.cell.plant && !s) { const below = w.getBlock(c[0], c[1] - 1, c[2]); const bt = R.types[R.T.type[below]]; if (bt && bt.name === 'farmland') { const ct = R.byName[farm.crop]; if (ct) this.setBlock(c[0], c[1], c[2], ct.state({ age: 0 })); } }
            else if (Math.random() < 0.5) g.particles.spawn(c[0] + 0.5, c[1] + 0.9, c[2] + 0.5, 0, -1, 0, { life: 0.6, size: 0.05, grav: 8, col: [0.5, 0.7, 1] });
            act.cell = null;
            if (a.carry >= 6) { a.carry = 0; act.deliver = true; }
          }
        }
        if (act.deliver) {
          const bake = spotOf('baker') || (vil.homes[a.p.home] && vil.homes[a.p.home].outside);
          act.cell = { c: bake, deliver: true };
          if (bake && this.goTo(a, bake[0], bake[1], bake[2], 2)) { act.deliver = false; act.cell = null; if (this.near(a, 20)) a.say(T('g.folk.basket', { crop: farm.crop === 'wheat' ? 'wheat' : farm.crop }), 3); }
        }
        return;
      }
      if (role === 'builder' || role === 'crafter') {
        const st = vil.st;
        const hasJob = (st.repairs && st.repairs.length) || st.proj || P.lots.some((l, i) => !(st.built || []).includes(i));
        if (hasJob && role === 'builder') {
          let site = null;
          if (st.repairs && st.repairs.length) site = st.repairs[0];
          else { if (!st.proj) this.buildStep(vil, false); const lot = st.proj && P.lots[st.proj.lot]; if (lot) site = lot.outside || lot.door; }
          if (site && this.goTo(a, site[0], site[1], site[2], 3.2)) {
            a.pose = 'work';
            act.acc = (act.acc || 0) + dt;
            if (act.acc > 0.85) {
              act.acc = 0;
              const r = this.buildStep(vil, false);
              if (r && r.pos) { a.lookAt = [r.pos[0] + 0.5, r.pos[1], r.pos[2] + 0.5]; g.particles.spark(r.pos[0] + 0.5, r.pos[1] + 0.5, r.pos[2] + 0.5, [1, 0.9, 0.6], 5, 1.5); if (r.state && this.near(a, 24)) g.audio.place(r.state); }
              if (r && r.repair && !r.skip && this.near(a, 20) && Math.random() < 0.4) a.say(Folk.say('repair', H2(40), { s: this.houseName(vil, r.pos[0], r.pos[2]) }), 3);
              if (r && r.done) a.say(Folk.say('build_done', H2(41), { s: vil.fams[vil.fams.length - 1].surname }), 5);
              if (!r) act.acc = -3;
              if (Math.random() < 0.02 && this.near(a, 16)) { const lot = st.proj && P.lots[st.proj.lot]; const pct = lot ? Math.round(100 * st.proj.i / lot.ops.length) : 0; a.say(pct ? T('g.folk.progress', { pct }) : Folk.say('build', H2(42), { s: T('g.vil.newHouse') }), 3); }
            }
          }
          return;
        }
        const spot = spotOf('builder') || spotOf('crafter') || (vil.homes[a.p.home] && vil.homes[a.p.home].outside);
        if (spot && this.goTo(a, spot[0], spot[1], spot[2], 1.8)) { a.pose = 'work'; if (Math.random() < dt * 0.6 && this.near(a, 20)) g.particles.spark(a.pos[0], a.pos[1] + 1, a.pos[2], [1, 0.8, 0.5], 3, 1); }
        return;
      }
      if (role === 'baker') {
        const spot = spotOf('baker');
        if (act.deliver) {
          const target = vil.homes[act.deliver - 1];
          const o = target && target.outside;
          if (!o) { act.deliver = 0; return; }
          if (this.goTo(a, o[0], o[1], o[2], 1.6)) { const fam = vil.fams.find(f => f.home === act.deliver - 1); if (this.near(a, 24)) a.say(T('g.folk.bread', { s: fam ? fam.surname : T('g.vil.neighbours') }), 3.5); vil.st.stats.bread++; act.deliver = 0; if (this.near(a, 14) && g.audio) g.audio.play('door', { at: a.pos }); }
          return;
        }
        if (spot && this.goTo(a, spot[0], spot[1], spot[2], 1.5)) {
          a.pose = 'work';
          if (Math.random() < dt * 2) g.particles.smoke(a.pos[0] + (Math.random() - 0.5), a.pos[1] + 1.4, a.pos[2] + (Math.random() - 0.5), 1);
          if (act.t > 14) { act.t = 0; act.deliver = 1 + (H2(50) % vil.homes.length); if (Math.random() < 0.4 && this.near(a, 18)) a.say(Folk.say('bake', H2(51)), 3); }
        }
        return;
      }
      if (role === 'smith') {
        const spot = spotOf('smith');
        if (spot && this.goTo(a, spot[0], spot[1], spot[2], 1.5)) {
          a.pose = 'work';
          act.acc = (act.acc || 0) + dt;
          if (act.acc > 0.55) { act.acc = 0; g.particles.spark(a.pos[0] - Math.sin(a.yaw) * 0.7, a.pos[1] + 0.9, a.pos[2] - Math.cos(a.yaw) * 0.7, [1, 0.7, 0.3], 6, 2.5, 1); if (this.near(a, 22) && g.audio.ctx) g.audio.tone(900 + Math.random() * 200, 0.05, 0.25, 'triangle', true); }
          if (Math.random() < dt * 0.04 && this.near(a, 14)) a.say(Folk.say('forge', H2(60)), 2.5);
        }
        return;
      }
      if (role === 'pilot' && P.pad) {
        const pd = P.pad;
        if (!act.spot || act.t > 14) { act.t = 0; const an = Math.random() * 6.28; act.spot = [Math.floor(pd.x + Math.cos(an) * 5), pd.y, Math.floor(pd.z + Math.sin(an) * 5)]; }
        if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 1.5)) { a.lookAt = [pd.x, pd.y + 2, pd.z]; a.pose = 'stand'; if (Math.random() < dt * 0.03 && this.near(a, 14)) a.say(FS('pilot', H2(70)), 3); }
        return;
      }
      if (role === 'ranger') { act.type = 'patrol'; return; }
      if (role === 'gardener') { act.type = 'garden'; return; }
      if (role === 'teacher') {
        // at the front of the class: point at the board, walk the rows now and then, call on pupils by name
        const school = (vil.workOf.teacher || [])[0];
        if (school && school.work && school.work.length) {
          const wk = school.work[a.p.idx % school.work.length], spot = wk.slice(1);
          const pupils = vil.agents.filter(o => o.kid && o.act && o.act.type === 'school' && o.pose === 'sit');
          if (!act.spot || act.t > 26) { act.t = 0; act.spot = (H2(22) % 4 === 0 && pupils.length) ? [Math.floor(pupils[H2(23) % pupils.length].pos[0]), spot[1], Math.floor(pupils[H2(23) % pupils.length].pos[2]) + 1] : spot.slice(); }
          if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 1.0)) {
            a.pose = 'talk'; const lookP = pupils[H2(24) % Math.max(1, pupils.length)]; a.lookAt = lookP ? lookP.pos : null;
            if (Math.random() < dt * 0.04 && this.near(a, 16)) a.say(pupils.length ? FS('teach', H2(29), { n: pupils[H2(25) % pupils.length].p.name, a: 3 + H2(26) % 6, b: 2 + H2(27) % 4, p: 4 + H2(28) % 30 }) : FS('teachIdle', H2(29)), 3);
          }
          return;
        }
      }
      if (role === 'worker') {
        const fac = (vil.workOf.worker || [])[0];
        if (fac && fac.work && fac.work.length) {
          const wk = fac.work[(a.p.idx + a.p.fam * 3) % fac.work.length], spot = wk.slice(1);
          if (this.goTo(a, spot[0], spot[1], spot[2], 1.1)) {
            a.pose = 'work'; act.acc = (act.acc || 0) + dt;
            if (act.acc > 0.7) { act.acc = 0; if (this.near(a, 30)) { g.particles.spark(a.pos[0] - Math.sin(a.yaw) * 0.8, a.pos[1] + 1.1, a.pos[2] - Math.cos(a.yaw) * 0.8, [0.5, 0.9, 1], 4, 2, 1); if (g.audio.ctx && Math.random() < 0.3) g.audio.tone(220 + Math.random() * 80, 0.06, 0.12, 'square', true); } }
            if (Math.random() < dt * 0.03 && this.near(a, 14)) a.say(FS('factory', H2(60)), 3);
          }
          return;
        }
      }
      if (role === 'office') {
        const off = (vil.workOf.office || [])[0];
        if (off && off.work && off.work.length) {
          const wk = off.work[(a.p.idx + a.p.fam * 2) % off.work.length], spot = wk.slice(1);
          const seat = off.seats && off.seats.find(sx => Math.abs(sx[0] - spot[0]) <= 1 && Math.abs(sx[2] - spot[2]) <= 1 && sx[1] === spot[1]);
          if (a.pose === 'sit') { if (Math.random() < dt * 0.02 && this.near(a, 12)) a.say(FS('office', H2(61)), 3); if (act.t > 120) { act.t = 0; a.pose = 'stand'; } return; }
          if (this.goTo(a, spot[0], spot[1], spot[2], 0.9)) { if (seat) this.sit(a, seat); else a.pose = 'work'; }
          return;
        }
      }
      if (role === 'barista') {
        const cafe = (vil.workOf.barista || [])[0];
        if (cafe && cafe.work && cafe.work.length) {
          const spot = cafe.work[0].slice(1);
          if (this.goTo(a, spot[0], spot[1], spot[2], 1.0)) { a.pose = 'work'; if (Math.random() < dt * 1.2 && this.near(a, 20)) g.particles.smoke(a.pos[0] + (Math.random() - 0.5) * 0.6, a.pos[1] + 1.3, a.pos[2] + (Math.random() - 0.5) * 0.6, 0.6); if (Math.random() < dt * 0.03 && this.near(a, 12)) a.say(FS('barista', H2(62)), 3); }
          return;
        }
      }
      if (role === 'operator') {
        // flight controllers work the consoles in the Starbase, glance at the holo wall, call out ship traffic
        const base = (vil.workOf.operator || [])[0], b = base && base.base;
        if (b) {
          const wk = base.work[a.p.idx % base.work.length];
          const spot = wk ? wk.slice(1) : b.inside;
          if (this.goTo(a, spot[0], spot[1], spot[2], 1.1)) {
            a.pose = 'work'; a.lookAt = [spot[0] + 0.5 - Math.sin(b.yaw + Math.PI) * 3, spot[1] + 1.8, spot[2] + 0.5 - Math.cos(b.yaw + Math.PI) * 3];
            if (Math.random() < dt * 0.03 && this.near(a, 14)) a.say(FS('control', H2(90)), 3);
          }
          return;
        }
      }
      if (role === 'cashier' || role === 'clerk') {
        const shop = (vil.workOf.cashier || [])[0], sh = shop && shop.shop;
        if (sh) {
          if (role === 'cashier') {
            const till = sh.tills[a.p.idx % sh.tills.length];
            if (this.goTo(a, till.cashier[0], till.cashier[1], till.cashier[2], 0.8)) { a.pose = 'stand'; a.lookAt = [till.lane[0] + 0.5, till.lane[1] + 1.5, till.lane[2] + 0.5]; if (Math.random() < dt * 0.02 && this.near(a, 12)) a.say(FS('cashier', H2(91)), 3); }
            if (VR.Shop && VR.Shop.till) VR.Shop.till(this, a, till, dt);   // a-quests: in an Abenteuer world the cashier invites you to the till once (shop.js)
          } else {
            if (!act.spot || act.t > 22) { act.t = 0; const c = sh.box; act.spot = [c[0] + 1 + (H2(92) % Math.max(1, c[3] - c[0] - 2)), c[1], c[2] + 1 + (H2(93) % Math.max(1, c[5] - c[2] - 2))]; }
            if (this.goTo(a, act.spot[0], act.spot[1], act.spot[2], 1.4)) { a.pose = 'work'; if (Math.random() < dt * 0.02 && this.near(a, 12)) a.say(FS('clerk', H2(94)), 3); }
          }
          return;
        }
      }
      // scholar, healer, mayor… stand at their workplace, sometimes visit the plaza
      const spot = spotOf(role);
      const tgt = spot && (H2(80) % 3) ? spot : [P.plaza.x + 1, P.plaza.y, P.plaza.z - 2];
      if (this.goTo(a, tgt[0], tgt[1], tgt[2], 1.8)) {
        a.pose = role === 'scholar' ? 'read' : 'stand';
        if (act.t > 30) act.done = true;
        if (role === 'healer' && g.player.health < 12 && this.near(a, 8) && !act.healed) { act.healed = true; a.say(T('g.folk.heal'), 4); g.player.heal(8); g.particles.spark(g.player.pos[0], g.player.pos[1] + 1, g.player.pos[2], [0.4, 1, 0.5], 16, 2, 1); }
        if (Math.random() < dt * 0.03 && this.near(a, 14)) a.say(Folk.say(role === 'scholar' ? 'read' : 'friends', H2(81), { n: this.g.playerName || T('g.talk.friend'), fact: this.fact(vil) }), 3);
      }
    }
    fact(vil) {
      const s = vil.st.stats, P = vil.plan;
      const facts = [];
      if (s.harvest) facts.push(T('g.fact.harvest', { n: s.harvest }));
      if (s.bread) facts.push(T('g.fact.bread', { n: s.bread }));
      if (vil.st.proj) { const lot = P.lots[vil.st.proj.lot]; if (lot) facts.push(T('g.fact.house', { pct: Math.round(100 * vil.st.proj.i / lot.ops.length) })); }
      if (vil.st.rep > 4) facts.push(T('g.fact.traveler'));
      facts.push(...TL('g.fact.more'));
      return facts[(this.time | 0) % facts.length];
    }
    // chance meetings: family hugs, friends chatting
    social(a, dt, tod) {
      if (a.talkCool > 0 || !a.act || a.pose === 'sleep' || a.act.type === 'care') return;
      if (tod >= 13600 && tod < 22700 && a.role !== 'ranger') { a.talkCool = 30; return; }   // (v0.66: deep in the night the houses are quiet — no talks; since v0.63 they really talk)
      const t = a.act.type;
      if (t === 'fight' || t === 'hide' || t === 'talk' || t === 'sleep' || t === 'outing' || a.inBoat || (t === 'play' && Math.random() < 0.9) || (t === 'work' && a.role !== 'farmer' && Math.random() < 0.7)) { a.talkCool = 3; return; }
      a.talkCool = 2 + Math.random() * 3;
      // (v0.63: a partner is anyone not in a talk lately — over 5 s of cool-down left. Every try sets 2–5 s, so the old rule
      // "no cool-down at all" found nobody: two people's tries almost never fell on the same frame, and no one ever talked)
      let best = null, bd = 3.2 * 3.2;
      for (const o of a.vil.agents) {
        if (o === a || o.talkCool > 5 || !o.act || o.pose === 'sleep' || o.act.type === 'talk' || o.act.type === 'outing' || o.inBoat) continue;
        const d = (o.pos[0] - a.pos[0]) ** 2 + (o.pos[2] - a.pos[2]) ** 2;
        if (d < bd && Math.abs(o.pos[1] - a.pos[1]) < 1.5) { bd = d; best = o; }
      }
      if (!best || Math.random() < 0.45) return;
      const fam = best.p.fam === a.p.fam;
      const len = 4 + Math.random() * 3;
      const hug = fam && Math.random() < 0.5;
      const saved = [a.act, best.act];
      a.act = { type: 'talk', with: best, t: 0, len, hug, resume: saved[0] };
      best.act = { type: 'talk', with: a, t: 0, len, hug, resume: saved[1] };
      a.path = null; best.path = null;
      a.talkCool = best.talkCool = 18 + Math.random() * 20;
      const vars = { n: best.p.name, fact: this.fact(a.vil) };
      let l1, l2;
      if (fam && a.kid && !best.kid) { l1 = Folk.say('kidParent', H(a.p.seed, this.time | 0, 1)); l2 = Folk.say('parentKid', H(best.p.seed, this.time | 0, 2), { n: a.p.name }); }
      else if (fam && !a.kid && best.kid) { l1 = Folk.say('parentKid', H(a.p.seed, this.time | 0, 3), { n: best.p.name }); l2 = Folk.say('kidParent', H(best.p.seed, this.time | 0, 4)); }
      else if (a.dr && best.dr && VR.Dialog && !a.kid && !best.kid && Math.random() < 0.7) {
        // v0.63 · a talk from how they are (dialog.js): turn by turn, and a plan they both keep
        const id = (o) => o.p.home + ':' + o.p.idx, D = VR.Drives;
        const pn = this.g.playerName || T('g.talk.traveler');
        const me = (o, other) => ({ name: o.p.name, lack: D.lack(o.dr), m: o.dr.m, last: o.drCh ? o.drCh.ch : o.dr.last, w: o.dr.W[id(other)] || 0, you: o.dr.W.you || 0, pname: pn, p: o.kid ? '' : o.dr.p, u: o.dr.u });
        const tk = VR.Dialog.talk(me(a, best), me(best, a), Math.random);
        const dur = 1.6 * tk.lines.length + 1;
        a.act.len = best.act.len = dur;
        D.near(a.dr, [id(best)], 10); D.near(best.dr, [id(a)], 10);   // (a good talk is time together)
        if (D.catchMood) D.catchMood(a.dr, best.dr, a.dr.W[id(best)] || 0, best.dr.W[id(a)] || 0);   // (v0.69: and moods are catching)
        // (v0.69: and word gets round — each tells what their last free hour was worth to them, the other's brain listens as far
        // as it trusts the teller: drives.js hear. So a lovely place or a good café spreads through the village)
        if (D.hear && VR.Brain) {
          const tod0 = this.g.env.timeOfDay % 24000, rain = this.g.env.rain || 0;
          const tell = (sp, li) => { const act = sp.drCh ? sp.drCh.ch : sp.dr.last; if (!act || !D.EFF[act]) return; const xs = sp.dr.B ? VR.Brain.input(sp.dr, tod0, rain) : null, val = xs ? VR.Brain.q(sp.dr.B, xs, act) : (sp.dr.V[act] || 0); D.hear(li.dr, act, val, li.dr.W[id(sp)] || 0, li.dr.B ? VR.Brain.input(li.dr, tod0, rain) : null); };
          tell(a, best); tell(best, a);
        }
        if (tk.plan) { const ch = tk.plan === 'eat' ? ((a.vil.workOf.barista || [])[0] ? 'cafe' : 'lunch') : tk.plan === 'walk' ? 'stroll' : 'plaza'; const until = (this.g.env.timeOfDay % 24000) + 2500; a.drPlan = { ch, until }; best.drPlan = { ch, until }; }
        if (this.near(a, 22)) {
          tk.lines.forEach((ln, i) => {
            const who = ln.who ? best : a, L = TL ? TL(ln.k) : [];
            if (!L.length) return;
            const text = L[Math.floor(Math.random() * L.length)].replace(/\{n\}/g, ln.v.n || '').replace(/\{p\}/g, ln.v.p || '');
            setTimeout(() => { if (who.act && who.act.type === 'talk') who.say(text, 1.9); }, i * 1600);
          });
        }
        return;
      }
      else if (fam) { l1 = Folk.say(tod < 2000 || tod > 23000 ? 'morning' : 'family', H(a.p.seed, this.time | 0, 5), vars); l2 = Folk.say('family', H(best.p.seed, this.time | 0, 6), { n: a.p.name }); }
      else if (this.g.env.rain > 0.3) { l1 = Folk.say('rain', H(a.p.seed, this.time | 0, 7)); l2 = Folk.say('friends', H(best.p.seed, this.time | 0, 8), { n: a.p.name, fact: vars.fact }); }
      else { l1 = Folk.say('friends', H(a.p.seed, this.time | 0, 9), vars); l2 = Folk.say('friends', H(best.p.seed, this.time | 0, 10), { n: a.p.name, fact: vars.fact }); }
      if (this.near(a, 22)) {
        a.say(l1, 3);
        setTimeout(() => { if (best.act && best.act.type === 'talk') best.say(l2, 3); }, 1400);
        if (hug) for (let k = 0; k < 5; k++) this.g.particles.glow((a.pos[0] + best.pos[0]) / 2 + (Math.random() - 0.5) * 0.6, a.pos[1] + 1.6 + Math.random() * 0.5, (a.pos[2] + best.pos[2]) / 2 + (Math.random() - 0.5) * 0.6, [1, 0.35, 0.55], 1.6, 0.09, 0.6);
      }
    }

    // -------------------------------------------------- player interaction
    ray(o, d, maxD) {
      let best = null, bt = maxD;
      const b = this._rayBox || (this._rayBox = [0, 0, 0, 0, 0, 0]), M2 = (maxD + 2) * (maxD + 2);
      for (const a of this.agents) {
        if ((a.pos[0] - o[0]) ** 2 + (a.pos[2] - o[2]) ** 2 > M2) continue;   // (out of the ray's reach: no box test, no box made)
        b[0] = -a.w - 0.08; b[1] = 0; b[2] = -a.w - 0.08; b[3] = a.w + 0.08; b[4] = a.h + 0.1; b[5] = a.w + 0.08;
        const r = PH.rayBox(o[0], o[1], o[2], d[0], d[1], d[2], b, a.pos[0], a.pos[1], a.pos[2]);
        if (r && r[0] < bt) { bt = r[0]; best = a; }
      }
      return best ? { ent: best, dist: bt } : null;
    }
    blocks(x, y, z) {
      for (const a of this.agents) if (a.pos[0] + a.w > x && a.pos[0] - a.w < x + 1 && a.pos[2] + a.w > z && a.pos[2] - a.w < z + 1 && a.pos[1] + a.h > y && a.pos[1] < y + 1) return true;
      return false;
    }
    onHit(a, from) {
      const g = this.g;
      a.hurt = 0.3;
      // v0.72 · not here: a blow flings nobody. They step back, say calmly that here we do not hurt each other, and keep
      // away from you a while (sprache_game.js boundary; a sorry mends it)
      if (from) { const dx = a.pos[0] - from[0], dz = a.pos[2] - from[2], l = Math.hypot(dx, dz) || 1; a.vel[0] += dx / l * 1.2; a.vel[2] += dz / l * 1.2; }
      if (a.pose === 'sleep' || a.pose === 'sit') this.wake(a);
      const SG = VR.SpracheGame;
      a.say(SG && SG.boundary ? SG.boundary(g, a, 'hit') : Folk.say('hurt', H(a.p.seed, this.time | 0, 13)), 3.5);
      g.audio.play('hurt', { at: a.pos });
      a.vil.st.rep = Math.max(-20, (a.vil.st.rep || 0) - 2);
      const fam = a.vil.agents.find(o => o !== a && o.p.fam === a.p.fam && !o.kid && Math.hypot(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]) < 16);
      if (fam) setTimeout(() => fam.say(T('g.folk.leaveAlone', { n: a.p.name }), 3), 900);
    }
    chirp(a) {
      const g = this.g;
      if (!g.audio || !g.audio.ctx || !this.near(a, 16)) return;
      const au = g.audio, t = au.ctx.currentTime;
      const base = a.kid ? 620 : a.elder ? 260 : 360 + (a.p.seed % 7) * 30;
      const n = 2 + (a.p.seed % 3);
      for (let k = 0; k < n; k++) au.tone(base * (1 + ((a.p.seed >> k) & 3) * 0.12), 0.035, 0.07, 'triangle', false, t + k * 0.075, au.vox);   // (e-music: the Stimmen bus)
    }

    // -------------------------------------------------- talk panel
    openTalk(a) {
      const g = this.g, ui = g.ui;
      this.talking = a;
      const vil = a.vil, st = vil.st;
      a.lookAt = g.player.pos; a.path = null;
      if (a.pose === 'sleep') { this.wake(a); a.act = null; }
      const met = st.met || (st.met = []);
      const first = !met.includes(a.p.id);
      if (first) { met.push(a.p.id); st.rep = (st.rep || 0) + 1; if (g.codex && g.codex.event) g.codex.event('villager'); }
      ui.show('talk');
      // v0.73 · the chat starts fresh: an empty conversation, what else there is folded away behind ⋯, your line ready
      { const lg = $('#tk_log'); if (lg) lg.innerHTML = ''; const ex = $('#tk_extra'), mb = $('#tk_more'); if (ex) ex.hidden = true; if (mb) { mb.setAttribute('aria-expanded', 'false'); mb.classList.remove('on'); mb.title = T('g.talk.more'); mb.setAttribute('aria-label', T('g.talk.more')); }
        const cb = $('#tk_close'); if (cb) { cb.title = T('g.btn.close'); cb.setAttribute('aria-label', T('g.btn.close')); } const sb = $('#tk_send'); if (sb) { sb.title = T('g.talk.send'); sb.setAttribute('aria-label', T('g.talk.send')); }
        const ti = $('#tk_in'); if (ti) { ti.value = ''; ti.placeholder = T('g.sp.inPh', { n: a.p.name }); } const tm = $('#tk_mic'); if (tm) { tm.style.display = VR.SpracheGame && VR.SpracheGame.micOK(g) ? '' : 'none'; tm.title = T('g.sp.mic'); }
        const sub = $('#tk_sub'); if (sub) sub.textContent = Folk.roleTitle(a.role) + ' · ' + (VR.Names && VR.Names.shown ? VR.Names.shown(vil.name) : vil.name); }
      this.drawFace($('#tk_face'), a.p.look);
      const fam = vil.fams[a.p.fam];
      $('#tk_name').innerHTML = `<b>${esc(a.name)}</b>${a.p.years ? ` <span class="note">· ${esc(T('g.talk.years', { n: a.p.years }))}</span>` : ''}`;
      const rel = fam.members.filter(m => m !== a.p).map(m => `${esc(m.name)} <span class="note">(${esc(T('g.rel.' + this.relation(a.p, m)))})</span>`).join(', ');
      $('#tk_role').innerHTML = esc(T('g.talk.role', { role: Folk.roleTitle(a.role), v: vil.name, trait: T('g.trait.' + a.p.trait, null, a.p.trait), likes: T('g.likes.' + a.p.likes, null, a.p.likes) })) + (rel ? '<br>' + T('g.talk.family', { list: rel }) : '');
      // v0.64: how close this person feels to you (drives.js W.you, grown from time together and gifts): five dots
      if (a.dr && VR.Drives) { const b = Math.round(5 * Math.min(1, a.dr.W.you || 0)); $('#tk_role').innerHTML += '<br><span class="note">' + esc(T('g.dr.bond', { h: '●'.repeat(b) + '○'.repeat(5 - b) })) + '</span>'; }
      // v0.71: where they are from — their people and land (lands.js, vgen 25)
      const LD = a.vil && a.vil.plan && a.vil.plan.land;
      if (LD && VR.Names && VR.Names.PEOPLES[LD.k]) { const PE = VR.Names.PEOPLES[LD.k], de = VR.I18N && VR.I18N.lang === 'de'; $('#tk_role').innerHTML += '<br><span class="note">' + esc(LD.name ? T('g.land.fromIn', { p: de ? PE.de : PE.en, l: LD.name }) : T('g.land.from', { p: de ? PE.de : PE.en })) + '</span>'; }
      // v0.70: what this person lives for (a child: what they want to be one day)
      if (a.dr && a.dr.p && VR.Purpose) $('#tk_role').innerHTML += '<br><span class="note">' + esc(a.kid ? T('g.pp.kidLine', { p: T('g.pp.do.' + VR.Purpose.dream(a.dr)) }) : T('g.pp.line', { p: T('g.pp.' + a.dr.p) })) + '</span>';
      this.renderRep();
      // (v0.73: the greeting in the language of your talks with them — sprache_game.js; the rest of the window is the game's)
      const SGL = VR.SpracheGame, inL = (fn) => (SGL && SGL.inLang ? SGL.inLang(SGL.myLang(), fn) : fn());
      inL(() => {
      const pname = g.playerName || T('g.talk.traveler');
      const tod = g.env.timeOfDay;
      let hello;
      if (st.rep < -4) hello = T('g.talk.grumpy');
      else if (first) hello = T(a.kid ? 'g.talk.firstKid' : 'g.talk.first', { n: a.p.name, v: vil.name });
      else hello = Folk.say('helloBack', H(a.p.seed, this.time | 0, 20), { p: pname });
      if (tod >= 13000 && tod < 23300 && !first) hello = T('g.talk.sleepy', { s: hello });
      // v0.64 · how they are with you (drives.js): one fond of you greets you as a friend, one who lacks something says so
      // and may ask you for it — bring food to a hungry one; talking with you is time together
      const d = a.dr;
      if (d && VR.Drives && !first && st.rep >= -4) {
        const pick = (k) => { const L = TL(k); return L.length ? L[H(a.p.seed, this.time | 0, 23) % L.length] : ''; };
        if ((d.W.you || 0) > 0.5) hello = pick('g.dl.hiFond').replace(/\{n\}/g, pname) || hello;
        const lk = VR.Drives.lack(d);
        if (lk) { const ask = pick('g.dr.ask.' + lk); if (ask) hello += ' ' + ask; }
        VR.Drives.near(d, ['you'], 5);
      }
      this.talkText(hello);
      });
      this.talkOptions(a);
      this.chirp(a);
      this.renderWarm();
      // (your line takes the keys at once — a moment later, so the key that opened the talk is not written into it)
      setTimeout(() => { const ti = $('#tk_in'); if (ti && this.talking === a && ui.screen === 'talk') { try { ti.focus({ preventScroll: true }); } catch (e) { /* */ } } }, 80);
    }
    renderWarm() { const el = $('#tk_warm'); if (el) el.textContent = VR.Waerme ? T('g.warm.have', { n: VR.Waerme.have(this.g) }) : ''; }
    // v0.73 · a line in the talk's conversation: theirs on the left, yours on the right (its own direction: Arabic reads
    // right to left), the last 80 kept, the newest in view
    chatAdd(mine, s) {
      if (typeof document === 'undefined' || !s) return;
      const lg = $('#tk_log'); if (!lg) return;
      const d = document.createElement('div'); d.className = 'msg ' + (mine ? 'me' : 'them'); d.dir = 'auto'; d.textContent = s;
      lg.appendChild(d); while (lg.children.length > 80) lg.firstChild.remove();
      lg.scrollTop = lg.scrollHeight;
    }
    relation(me, other) {
      if (me.age === 'child' && other.age === 'adult') return 'parent';
      if (me.age === 'child' && other.age === 'child') return 'sibling';
      if (me.age === 'child' && other.age === 'elder') return 'grandparent';
      if (me.age === 'adult' && other.age === 'adult') return 'partner';
      if (me.age === 'adult' && other.age === 'child') return 'child';
      if (me.age === 'adult' && other.age === 'elder') return 'parent';
      if (me.age === 'elder' && other.age === 'elder') return 'partner';
      if (me.age === 'elder') return other.age === 'child' ? 'grandchild' : 'child';
      return 'family';
    }
    renderRep() {
      const a = this.talking; if (!a) return;
      const r = a.vil.st.rep || 0;
      const hearts = Math.max(0, Math.min(10, Math.round(r / 2)));
      $('#tk_rep').innerHTML = `<span style="color:#ff6a8a">${'♥'.repeat(hearts)}</span><span style="color:#44303a">${'♥'.repeat(10 - hearts)}</span> <span class="note">${esc(T('g.talk.rep'))}</span>`;
      this.renderWarm();
    }
    // v0.74 · a card in the talk (the house market's offers, wohnen.js): a ready element, theirs, the newest in view
    chatCard(node) { const lg = $('#tk_log'); if (!lg || !node) return; lg.appendChild(node); while (lg.children.length > 80) lg.firstChild.remove(); lg.scrollTop = lg.scrollHeight; }
    // their words in the talk: a line in the conversation (v0.73; #tk_text keeps the newest — quests.js, tales.js read it)
    talkText(s) { const el = $('#tk_text'); if (el) el.textContent = s; this.chatAdd(false, s); }
    talkOptions(a) {
      const box = $('#tk_opts'); box.innerHTML = '';
      const add = (label, fn) => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = label; b.onclick = () => { this.chirp(a); fn(); }; box.appendChild(b); };
      add(T('g.talk.how'), () => this.talkText(a.dr && VR.Drives && Math.random() < 0.6 ? this.howLine(a) : this.chatLine(a)));   // (v0.67: mostly the truth, from their needs and friends)
      add(T('g.talk.about', { v: a.vil.name }), () => this.talkText(this.aboutVillage(a)));
      add(T('g.talk.help'), () => this.talkText(this.quest(a)));
      if (!a.kid) add(T('g.talk.trade'), () => this.showTrade(a));
      add(T('g.talk.give'), () => this.gift(a));
      if (a.role === 'pilot' && a.vil.plan.pad && this.g.starships) add(T('g.talk.fly'), () => this.rideMenu(a));
      if (VR.Wunschfest && a.vil.plan.plaza && !a.kid) add('🏮 ' + T('g.wfest.opt', { c: VR.Wunschfest.COST }), () => { this.talkText(VR.SpracheGame ? VR.SpracheGame.fest(this.g, a) : ''); this.renderWarm(); });   // (v0.72: warmth buys a festival for you — wunschfest.js)
      add(T('g.talk.bye'), () => this.closeTalk());
    }
    // the village pilot lends you the shuttle, with the autopilot set for another village
    padShip(vil) {
      const pd = vil.plan.pad, S = this.g.starships; if (!pd || !S) return null;
      return S.ships.find(s => s.state === 'parked' && s.d.meta && Math.hypot(s.pos[0] - pd.x, s.pos[2] - pd.z) < 9 && Math.abs(s.pos[1] - pd.y) < 6) || null;
    }
    rideMenu(a) {
      const vil = a.vil, g = this.g, box = $('#tk_opts');
      const ship = this.padShip(vil);
      if (!ship) { this.talkText(T('g.talk.shuttleOut')); return; }
      const p = g.player.pos;
      const list = this.sites.filter(s2 => s2.id !== vil.id && Math.hypot(s2.x - p[0], s2.z - p[2]) > 140).sort((x, y) => Math.hypot(x.x - p[0], x.z - p[2]) - Math.hypot(y.x - p[0], y.z - p[2])).slice(0, 4);
      if (!list.length) { this.talkText(T('g.talk.noVillage')); return; }
      this.talkText(T('g.talk.whereTo', { ship: ship.d.meta.name }));
      box.innerHTML = '';
      const add = (label, fn) => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = label; b.onclick = () => { this.chirp(a); fn(); }; box.appendChild(b); };
      for (const site of list) {
        const d = Math.hypot(site.x - p[0], site.z - p[2]);
        add(`${(VR.Names && VR.Names.shown ? VR.Names.shown(site.name) : site.name)} · ${(d / 1000).toFixed(1)} km ${this.compass(site.x - p[0], site.z - p[2])}`, () => {
          const S = g.starships;
          this.closeTalk();
          a.say(T('g.folk.hopIn', { s: site.name }), 4);
          if (!ship.d.meta || S.pilot || (g.gadgets && g.gadgets.riding)) return;
          S.board(ship, g.player);
          if (S.pilot === ship) { g.camMode = 0; S.startAuto(site); }
        });
      }
      add(T('g.btn.back'), () => this.talkOptions(a));
    }
    // v0.60 · Aufmerksamkeit (attention.js): the person's field, stepped ten times a second with what can catch the eye now —
    // you (within 12 blocks: nearer, closing in, looking at them, known to them by their soul), a neighbour who speaks within
    // 6 blocks, a thunderclap (the sky above, 1.5 s), the way ahead while walking. Returns the point to look at, or null
    attend(a, dt, dP, pl) {
      const st = a.att || (a.att = { t: 0, look: null, pd: -1 });
      st.t += dt;
      if (st.t < 0.1) return st.look;
      const step = st.t; st.t = 0;
      const g = this.g, c = [];
      const d = Math.sqrt(dP);
      if (d < 12) {
        const close = st.pd >= 0 ? Math.max(0, (st.pd - d) / step) : 0;   // blocks a second you come nearer
        let s = 0.42 * (1 - d / 12) + Math.min(0.35, close * 0.09) + (this.lookTarget === a ? 0.22 : 0);
        // (their soul's belief about you, seelen.js — read every 5 s: one who likes you looks a little more, a wary one
        // keeps an eye on you)
        if (!(st.kT > 0)) { st.kT = 5; st.know = 0; const SG = VR.SeelenGame, S = VR.Seelen; if (SG && SG.mind && S && S.has && a.vil) { try { const m = SG.mind(g, a); st.know = S.has(m, 'waryWanderer') ? 0.12 : S.has(m, 'likesWanderer') ? 0.08 : 0; } catch (e) { st.know = 0; } } }
        st.kT -= step; s += st.know + (a.dr && a.dr.W.you ? 0.15 * a.dr.W.you : 0);   // (v0.61: and the liking they grew for you, drives.js)
        c.push({ id: 'you', s });
      }
      st.pd = d < 12 ? d : -1;
      const thN = g.thunderN | 0;
      if (st.thN === undefined) st.thN = thN;
      if (thN !== st.thN) { st.thN = thN; st.thT = 1.5; }
      if (st.thT > 0) { st.thT -= step; c.push({ id: 'thunder', s: 1 }); }
      let fr = null, fd = 36;
      if (this.agents.length < 160) for (const b of this.agents) {
        if (b === a || !b.bubble) continue;
        const e = (b.pos[0] - a.pos[0]) ** 2 + (b.pos[2] - a.pos[2]) ** 2;
        if (e < fd) { fd = e; fr = b; }
      }
      if (fr) c.push({ id: 'friend', s: 0.5 });
      const sp = Math.hypot(a.vel[0], a.vel[2]);
      if (sp > 0.6) c.push({ id: 'ahead', s: 0.3 });
      const shy = a.shy || (a.shy = 0.6 + ((((a.p && a.p.seed) | 0) >>> 3) % 120) / 100);   // 0.6 … 1.8, the person's own
      const w = VR.Attention.step(st, c, step, shy);
      if (w === 'you') st.look = [pl[0], pl[1] + 1.5, pl[2]];
      else if (w === 'thunder') st.look = [a.pos[0] - Math.sin(a.yaw) * 3, a.pos[1] + 9, a.pos[2] - Math.cos(a.yaw) * 3];
      else if (w === 'friend') st.look = [fr.pos[0], fr.pos[1] + 1.5, fr.pos[2]];
      else if (w === 'ahead') st.look = [a.pos[0] + a.vel[0] / sp * 6, a.pos[1] + 1.2, a.pos[2] + a.vel[2] / sp * 6];
      else st.look = null;
      return st.look;
    }
    closeTalk() { const a = this.talking; this.talking = null; if (a) { a.lookAt = null; a.say(FS('bye', a.p.seed), 2.5); } this.g.ui.resume(); }
    chatLine(a) {
      const vil = a.vil, fam = vil.fams[a.p.fam], g = this.g;
      const kids = fam.members.filter(m => m.age === 'child' && m !== a.p);
      const partner = fam.members.find(m => m !== a.p && this.relation(a.p, m) === 'partner');
      const h = H(a.p.seed, (this.time / 3) | 0, 30);
      const opts = [];
      if (kids.length) opts.push(T('g.talk.kidNews', { kid: kids[h % kids.length].name, what: pickL('g.talk.kidDoing', h) }));
      if (partner) opts.push(T('g.talk.partnerNews', { p: partner.name, what: pickL('g.talk.partnerDoing', h) }));
      if (a.kid) { const ks = TL('g.talk.kidSays'), last = vil.workOf.teacher ? T('g.talk.kidTeacher', { who: pickL('g.talk.who', vil.workOf.teacher[0] ? 0 : 1), what: pickL('g.talk.moons', h) }) : T('g.talk.kidAge', { y: a.p.years }); opts.push([...ks, last][h % (ks.length + 1)]); }
      if (a.elder) opts.push(pickL('g.talk.elderSays', h).replace('{y}', a.p.years));
      const R = TL('g.talk.r.' + a.role);
      if (R.length) opts.push(R[h % R.length]);
      const tod = g.env.timeOfDay;
      opts.push(T(tod < 900 || tod >= 23300 ? 'g.talk.early' : tod < 5600 ? (a.kid ? 'g.talk.morningKid' : 'g.talk.morning') : tod < 6900 ? 'g.talk.lunch' : tod < 10600 ? 'g.talk.afternoon' : 'g.talk.evening'));
      if (g.env.rain > 0.3) opts.push(Folk.say('rain', h));
      opts.push(T('g.talk.mood', { mood: pickL('g.talk.moods', h), more: T(a.p.likes === 'stars' ? 'g.talk.likeStars' : a.p.likes === 'starships' ? 'g.talk.likeShips' : a.p.likes === 'bread' ? 'g.talk.likeBread' : 'g.talk.likeLife') }));
      if (vil.st.proj) { const lot = vil.plan.lots[vil.st.proj.lot]; if (lot) opts.push(T('g.talk.builders', { pct: Math.round(100 * vil.st.proj.i / lot.ops.length) })); }
      vil.st.rep = (vil.st.rep || 0) + (Math.random() < 0.25 ? 1 : 0);
      this.renderRep();
      return opts[h % opts.length];
    }
    aboutVillage(a) {
      const vil = a.vil, g = this.g;
      const pop = vil.people.length;
      let s = T('g.talk.aboutHome', { v: vil.name, pop, fams: vil.fams.length, years: vil.st.founded });
      s += vil.st.built && vil.st.built.length ? (vil.st.built.length > 1 ? T('g.talk.aboutBuiltN', { n: vil.st.built.length }) : T('g.talk.aboutBuilt1')) : T('g.talk.aboutEnd', null, '.');   // (v0.73: 。 in Chinese and Japanese)
      // point the traveler somewhere interesting (outpost / another village) and mark it
      const p = g.player.pos;
      const other = this.sites.filter(s2 => s2.id !== vil.id).sort((x, y) => ((x.x - p[0]) ** 2 + (x.z - p[2]) ** 2) - ((y.x - p[0]) ** 2 + (y.z - p[2]) ** 2))[0];
      if (other) {
        const d = Math.round(Math.hypot(other.x - p[0], other.z - p[2]));
        const dir = this.compass(other.x - p[0], other.z - p[2]);
        s += T('g.talk.cousins', { name: other.name, d, dir });
        if (g.gadgets && g.gadgets.addWaypoint) { try { g.gadgets.addWaypoint(other.x, other.y + 2, other.z, other.name); } catch (e) { void e; } }   // (v0.74: x, y, z, name — it was given the name first)
      }
      return s;
    }
    compass(dx, dz) { const a = Math.atan2(dx, -dz); const names = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']; return T('g.dir.' + names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]); }
    // quests: small, role-flavoured requests
    quest(a) {
      { const s = VR.Quests && VR.Quests.talk(this, a); if (s !== null && s !== undefined) return s; }   // a-quests: in an Abenteuer world the quests of A§8 answer (quests.js)
      const st = a.vil.st, q = st.quests || (st.quests = {});
      const cur = q[a.p.id];
      if (cur && !cur.done) return T('g.quest.still', { n: cur.n, item: VR.itemName ? VR.itemName(cur.id) : cur.id });
      // the requests: [item, count]; the words are g.quest.<role>
      const Q = {
        farmer: ['bone_meal', 8], baker: ['wheat', 12], smith: ['iron_ingot', 6], builder: ['oak_planks', 32], scholar: ['paper', 6], healer: ['honey_bottle', 2], mayor: ['lantern', 4],
        ranger: ['energy_cell', 2], pilot: ['energy_cell', 3], gardener: ['poppy', 6], child: ['cookie', 3], elder: ['book', 1], crafter: ['string', 8],
      };
      const role = Q[a.role] ? a.role : 'gardener', d = Q[role];
      if (!VR.itemDef(d[0]) && !R.byName[d[0]]) return T('g.quest.fine');
      q[a.p.id] = { id: d[0], n: d[1], done: false };
      return T('g.quest.' + role) + T('g.quest.hold');
    }
    gift(a) { const s = this.giveHeld(a); if (s) this.talkText(s); }
    // the held thing given (the talk window's button, or said in words — sprache_game.js 'give'): → the person's words, or
    // null when quests.js handled it. v0.72: the good it does is warmth (waerme.js) — a request done 12 on top
    giveHeld(a) {
      if (VR.Quests && VR.Quests.gift(this, a)) return null;   // a-quests: the held thing hands in an open Bringen quest (quests.js)
      const g = this.g, p = g.player, h = p.inv.held, WM = VR.Waerme, wb0 = WM ? WM.wb(a.dr) : 0;
      const st = a.vil.st;
      if (!h) return T('g.gift.empty');
      const q = st.quests && st.quests[a.p.id];
      const name = VR.itemName ? VR.itemName(h.id) : h.id;
      if (q && !q.done && h.id === q.id) {
        const have = p.inv.count(q.id);
        if (have < q.n) return T('g.gift.short', { have, n: q.n });
        p.inv.remove(q.id, q.n); q.done = true;
        st.rep = (st.rep || 0) + 4;
        const rewards = [['emerald', 6], ['cake', 1], ['vx_crystal_violet', 2], ['golden_apple', 1], ['vx_window_shutter_green', 8], ['vx_lamppost', 4], ['shuttle_beacon', 1]];
        const rw = rewards[H(a.p.seed, 77, 1) % rewards.length];
        const ok = VR.itemDef(rw[0]) || R.byName[rw[0]];
        if (ok) p.inv.add(rw[0], rw[1]); else p.inv.add('emerald', 5);
        g.audio.play('levelup'); this.hearts(a); this.renderRep();
        if (g.codex && g.codex.event) g.codex.event('quest');
        if (VR.Adventure) VR.Adventure.award('quest', { size: 'S', id: a.p.id });   // a-core: a request done is a small quest of the Abenteuer (20 XP, 15 Heliataler; adventure.js)
        if (WM) WM.award(g, WM.QUEST, 'quest', a);
        return T('g.gift.done', { n: rw[1], item: VR.itemName ? VR.itemName(rw[0]) : rw[0] });
      }
      p.inv.consumeHeld(1);
      const def = VR.itemDef(h.id);
      const loved = (a.p.likes === 'bread' && /bread|cake|cookie|pie/.test(h.id)) || (a.p.likes === 'flowers' && /poppy|dandelion|tulip|orchid|allium|bluet|daisy|rose|lily|flower/.test(h.id)) || (a.p.likes === 'crystals' && /crystal|shard|amethyst|lantern|glow_berr/.test(h.id)) || (a.p.likes === 'books' && /book|paper/.test(h.id)) || (a.p.likes === 'stars' && /star|glow/.test(h.id));
      const food = def && def.food;
      st.rep = (st.rep || 0) + (loved ? 3 : food ? 2 : 1);
      // v0.64 · a gift reaches the person's needs (drives.js): food fills a hungry one — and is remembered far more than
      // a present they did not need; every gift lifts the mood and grows their liking for you
      const d = a.dr, D = VR.Drives;
      let fed = false;
      if (d && D) {
        if (food && d.f < 0.45) { d.f = Math.min(1, d.f + 0.55); fed = true; }
        d.m = Math.min(1, d.m + (fed ? 0.15 : loved ? 0.1 : 0.05));
        d.W.you = Math.min(1, (d.W.you || 0) + (fed ? 0.25 : loved ? 0.15 : 0.08));
      }
      this.hearts(a); this.renderRep();
      g.audio.play('pop');
      if (WM) WM.gain(g, a, wb0, 'gift');
      if (fed) { const L = TL('g.dr.fed'); return L.length ? L[H(a.p.seed, this.time | 0, 42) % L.length] : Folk.say('thanks', H(a.p.seed, this.time | 0, 41)); }
      return loved ? T('g.gift.love', { item: name, likes: T('g.likes.' + a.p.likes, null, a.p.likes) }) : Folk.say('thanks', H(a.p.seed, this.time | 0, 41));
    }
    hearts(a) { for (let k = 0; k < 10; k++) this.g.particles.glow(a.pos[0] + (Math.random() - 0.5) * 0.8, a.pos[1] + a.h + Math.random() * 0.6, a.pos[2] + (Math.random() - 0.5) * 0.8, [1, 0.35, 0.55], 1.8, 0.1, 0.8); }
    showTrade(a) {
      const g = this.g, p = g.player;
      const T = {
        farmer: [[['wheat', 20], ['emerald', 1]], [['emerald', 1], ['bread', 4]], [['emerald', 1], ['carrot', 6]], [['emerald', 2], ['pumpkin_pie', 3]]],
        baker: [[['emerald', 1], ['bread', 5]], [['emerald', 3], ['cake', 1]], [['emerald', 1], ['cookie', 8]], [['wheat', 15], ['emerald', 1]]],
        smith: [[['iron_ingot', 4], ['emerald', 1]], [['emerald', 4], ['iron_pickaxe', 1]], [['emerald', 10], ['diamond_pickaxe', 1]], [['coal', 15], ['emerald', 1]]],
        builder: [[['emerald', 1], ['vx_plaster_white', 16]], [['emerald', 1], ['vx_roof_red', 16]], [['emerald', 1], ['vx_window_shutter_green', 6]], [['emerald', 2], ['vx_lamppost', 4]], [['emerald', 3], ['builder_wand', 1]]],
        scholar: [[['emerald', 1], ['book', 2]], [['paper', 12], ['emerald', 1]], [['emerald', 2], ['compass', 1]], [['emerald', 3], ['spyglass', 1]]],
        healer: [[['emerald', 1], ['golden_apple', 1]], [['emerald', 1], ['honey_bottle', 2]], [['sweet_berries', 12], ['emerald', 1]]],
        ranger: [[['emerald', 2], ['energy_cell', 3]], [['emerald', 8], ['laser_blaster', 1]], [['emerald', 5], ['jetpack', 1]]],
        pilot: [[['emerald', 6], ['hoverbike', 1]], [['emerald', 12], ['shuttle_beacon', 1]], [['energy_cell', 4], ['emerald', 2]]],
        gardener: [[['emerald', 1], ['vx_planter', 4]], [['emerald', 1], ['vx_potplant', 4]], [['emerald', 1], ['cherry_sapling', 2]], [['emerald', 2], ['vx_crystal_azure', 2]]],
        mayor: [[['emerald', 4], ['vx_lamppost_crystal', 4]], [['emerald', 2], ['vx_bench', 4]], [['emerald', 3], ['vx_well', 1]]],
        crafter: [[['emerald', 1], ['vx_bed_red', 1]], [['emerald', 1], ['vx_table', 2]], [['emerald', 1], ['vx_chair', 4]], [['emerald', 1], ['vx_shelf', 2]], [['emerald', 1], ['vx_rug_blue', 4]]],
        elder: [[['emerald', 1], ['vx_hay', 4]], [['emerald', 2], ['vx_barrel', 4]]],
      };
      const offers = (T[a.role] || T.farmer).filter(o => (VR.itemDef(o[0][0]) || R.byName[o[0][0]]) && (VR.itemDef(o[1][0]) || R.byName[o[1][0]]));
      const box = $('#tk_opts'); box.innerHTML = '';
      const nm = (id) => VR.itemName ? VR.itemName(id) : id;
      this.talkText(T('g.trade.offer', { n: p.inv.count('emerald'), emeralds: T(p.inv.count('emerald') === 1 ? 'g.trade.emerald1' : 'g.trade.emeraldN') }));
      for (const [give, get] of offers) {
        const b = document.createElement('button'); b.className = 'btn small tktrade';
        const can = p.inv.count(give[0]) >= give[1] || p.mode !== 'survival';
        b.innerHTML = `<canvas width="32" height="32"></canvas> ${give[1]} × ${esc(nm(give[0]))} → <canvas width="32" height="32"></canvas> ${get[1]} × ${esc(nm(get[0]))}`;
        const cvs = b.querySelectorAll('canvas');
        try { g.icons.paint(cvs[0], give[0], 32); g.icons.paint(cvs[1], get[0], 32); } catch (e) { void e; }
        b.disabled = !can;
        b.onclick = () => {
          if (p.mode === 'survival') { if (p.inv.count(give[0]) < give[1]) return; p.inv.remove(give[0], give[1]); }
          const got = p.inv.add(get[0], get[1]);
          if (got < get[1]) g.dropStack({ id: get[0], n: get[1] - got }, false, [p.pos[0], p.pos[1] + 1, p.pos[2]]);
          a.vil.st.rep = (a.vil.st.rep || 0) + 1;
          g.audio.play('pop'); this.renderRep();
          this.talkText(pickL('g.trade.thanks', H(a.p.seed, this.time | 0, 9)));
          this.showTrade(a);
        };
        box.appendChild(b);
      }
      const back = document.createElement('button'); back.className = 'btn small'; back.textContent = T('g.btn.back'); back.onclick = () => this.talkOptions(a); box.appendChild(back);
    }
    drawFace(cv, L) {
      const x = cv.getContext('2d'); const s = 10;
      x.clearRect(0, 0, cv.width, cv.height);
      const hex = (c) => '#' + ('000000' + c.toString(16)).slice(-6);
      const px = (i, j, c) => { x.fillStyle = hex(c); x.fillRect(8 + i * s, 8 + j * s, s, s); };
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) px(i, j, L.skin);
      const hc = L.hair;
      if (L.hs !== 'bald') { for (let i = 0; i < 8; i++) { px(i, 0, hc); if (i < 2 || i > 5 || (i & 1)) px(i, 1, hc); } px(0, 2, hc); px(7, 2, hc); if (L.hs === 'long' || L.hs === 'bob' || L.hs === 'braids') for (let j = 2; j < 7; j++) { px(0, j, hc); px(7, j, hc); } }
      const dk = (c, k) => ((Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k)) >>> 0;
      px(1, 4, 0xffffff); px(2, 4, L.eye); px(5, 4, L.eye); px(6, 4, 0xffffff);
      px(1, 3, dk(hc, 0.85)); px(2, 3, dk(hc, 0.85)); px(5, 3, dk(hc, 0.85)); px(6, 3, dk(hc, 0.85));
      px(3, 5, dk(L.skin, 0.88)); px(4, 5, dk(L.skin, 0.88));
      px(3, 6, 0xB0485A); px(4, 6, 0xB0485A); px(2, 6, dk(L.skin, 0.85)); px(5, 6, dk(L.skin, 0.85));
      if (L.age === 'child' || L.freckles) { px(1, 5, 0xF09A9A); px(6, 5, 0xF09A9A); }
      if (L.beard) for (let i = 1; i < 7; i++) px(i, 7, hc);
      x.strokeStyle = 'rgba(255,255,255,.25)'; x.strokeRect(7.5, 7.5, 81, 81);
    }

    // -------------------------------------------------- rendering
    // who is drawn this frame — the street's budget (src/shared/folkcrowd.js): of the people within the folk distance and
    // in view, the nearest streetCap of those on the street (on the way in counts), and whoever has arrived indoors; the
    // others wait out of sight (they keep walking, so nobody pops in on the spot). Marks a.vis, a.street, a.d2v and
    // a.drawn: update() and separate() simulate a person nobody sees at the far rate (t-town: a hall city's 149 people)
    pick(planes, cam, cap, FD) {
      const C = VR.Crowd, near = this._near || (this._near = new Float64Array(16));
      const pc = this._pickCam || (this._pickCam = { x: 0, y: 0, z: 0, FD: 0 });
      pc.x = cam.x; pc.y = cam.y; pc.z = cam.z; pc.FD = FD; this._pickPlanes = planes;
      let nn = 0;
      for (const a of this.agents) {
        const dx = a.pos[0] - cam.x, dy = a.pos[1] - cam.y, dz = a.pos[2] - cam.z;
        const d2 = dx * dx + dz * dz;
        a.vis = false; a.drawn = false;
        if (d2 > FD * FD) continue;
        if (!VR.mat4.boxInFrustum(planes, dx - 2, dy - 1, dz - 2, dx + 2, dy + 3, dz + 2)) continue;
        a.vis = true; a.d2v = d2;
        a.street = C.onStreet(a);
        if (a.street) nn = C.keepNearest(near, nn, cap, d2);
      }
      const thr = nn >= cap ? near[cap - 1] : Infinity;
      for (const a of this.agents) if (a.vis) a.drawn = !(a.street && a.d2v > thr);
    }
    draw(r, E, cam) {
      if (!this.agents.length) return;
      const g = this.g, gl = r.gl, ent = g.entities;
      if (!ent) return;
      const p = ent.beginVox(r, E);
      const t = g.time;
      const C = VR.Crowd, FD = g.folkDist || g.folkBase || 100, cap = C.streetCap(g.settings && g.settings.preset);
      // t-folk: Echte Menschen (folkgpu.js) — within FG.NEAR blocks the smooth body, once the worker has made it; until
      // then (and beyond) the voxel self: with the switch on the half-resolution one, so the full voxel model is never
      // built only to be shown for a moment. A mesh is asked for from FG.ASK blocks, also for the people behind the eye
      const FG = VR.FolkGPU, smooth = !!(FG && FG.on(g)), N2 = smooth ? FG.NEAR * FG.NEAR : 0;
      // (t-folk2: the people's shadows — FG.shadowMode: 'map' the shadow map's (Balanced and up), 'ellipse' the soft blot
      // stretched from the sun (Low), 'none' (Very Low))
      const shMode = FG ? FG.shadowMode(g.settings, r.q) : 'none';
      if (FG) FG.game = g;
      if (smooth && (g.frame & 15) === 0) for (const a of this.agents) { const rec = a.fg || (a.fg = FG.recFor(a.p.look)); if (rec.state === 0) FG.want(g, rec, (a.pos[0] - cam.x) ** 2 + (a.pos[2] - cam.z) ** 2); }
      this.pick(r.planes, cam, cap, FD);
      for (const a of this.agents) {
        if (!a.drawn) continue;
        const d2 = a.d2v, dy = a.pos[1] - cam.y;
        const far = d2 > (FD < 100 ? 16 : 24) * (FD < 100 ? 16 : 24);
        let rec = null;
        if (smooth) { rec = a.fg || (a.fg = FG.recFor(a.p.look)); if (rec.state === 0) FG.want(g, rec, d2); }
        const sm = smooth && d2 < N2 && rec.state === 2;
        // the model is looked up once per agent and LOD (the key is built from the look only once)
        const mk = far || (smooth && !sm && rec.state !== 3) ? 1 : 0;
        const model = sm ? null : a.mdl && a.mdl[mk] ? a.mdl[mk] : ((a.mdl = a.mdl || [null, null])[mk] = Folk.model(gl, a.p.look, mk === 1));
        if (!model && !sm) continue;
        const light = ent.lightAt(a.pos[0], a.pos[1] + 1.2, a.pos[2]);
        // the budget (src/shared/folkcrowd.js): a villager far from the eye is posed every 2nd, 4th or 8th frame; between two its last pose holds
        if (a.gait) a.gait.hands = sm;   // (t-folk2: the smooth people's wrists bend — a hand on the hip; folkanim.js hipClock)
        const pose = (!VR.Crowd || VR.Crowd.due(a, d2) || !a.poseOut) ? this.pose(a, t) : a.poseOut;
        const sleeping = a.pose === 'sleep';
        if (a.shadeT === undefined || t - a.shadeT > 0.25) { a.shade = ent.sunShade(a.pos, 1.2); a.shadeT = t; }   // terrain-shadow ray only 4× a second per villager
        const opts = { flash: a.hurt > 0.2 ? 1 : 0, scale: (a.kid ? 0.82 : 1) * (a.p.look && a.p.look.species && Folk.SPECIES_BODY && Folk.SPECIES_BODY[a.p.look.species] ? Folk.SPECIES_BODY[a.p.look.species].scale : 1), shade: a.shade, expr: far ? null : a.expr || null, hide: { lids: far || !(a.blinkOn || sleeping || a.eyesClosed), mouth: far || !a.mouthOn || !!a.expr, item_r: a.pose === 'sit' || sleeping, item_l: a.pose === 'sit' || sleeping } };   // (t-folk2: a guest puts the bag down)
        if (a.pose === 'sit' && VR.FolkAnim.sitHides && VR.FolkAnim.sitHides(a.gait)) for (const k of VR.FolkAnim.SIT_HIDE) opts.hide[k] = true;   // (a robe's lap hides the legs)
        let pos = a.pos;
        if (sleeping) { opts.pitch = Math.PI / 2; pos = [a.pos[0] - VR.HF_DX[a.p.bed ? a.p.bed[3] : 0] * 0.85, a.pos[1] + 0.12, a.pos[2] - VR.HF_DZ[a.p.bed ? a.p.bed[3] : 0] * 0.85]; }
        // (t-folk: the seat from the rig — the thighs' underside, some four units under the hip joint as they lie, on the
        // seat's top half a block up; on the ground the same underside on the ground)
        // (t-folk2: the seat solved — folkanim.js FA.sitPose: the hip joint over the seat, the feet on the floor; at a table the
        // guest sits forward on the chair)
        else if (a.pose === 'sit') { const G = a.gait, sp = G && a.sitP && a.sitO ? a.sitP.info : null; pos = sp ? [a.pos[0] - Math.sin(a.yaw) * sp.fwd, a.pos[1] - 0.05 + sp.rootY, a.pos[2] - Math.cos(a.yaw) * sp.fwd] : [a.pos[0], a.pos[1] + (G ? 0.45 - (G.hip - 4) * G.bpu : -(a.kid ? 0.2 : 0.3)), a.pos[2]]; }
        else if (a.pose === 'sitground') { const G = a.gait; pos = [a.pos[0], a.pos[1] + (G ? -0.05 - (G.hip - 4) * G.bpu : -(a.kid ? 0.26 : 0.6)), a.pos[2]]; }
        else if (a.pose === 'crouch') pos = [a.pos[0], a.pos[1] - (a.kid ? 0.14 : 0.24), a.pos[2]];
        if (a.drawOffY) pos = [pos[0], pos[1] + a.drawOffY, pos[2]];
        if (a.rb && !sleeping && a.pose !== 'sit' && a.pose !== 'sitground') pos = [pos[0], pos[1] + (a.rb.y - a.pos[1]), pos[2]];   // (x-robo: the root soft on stairs)
        // (t-folk: the person's soft shadow on the ground — deeper in the open sun, faint in the terrain's shade and at night)
        // (in the 'map' mode a round contact shadow under the soles stays — the ground's occlusion, not the sun's: the people
        // stand on the floor indoors too, where the hall's roof keeps the sun off; the sun's shadow is the map's. Run 2's
        // 0.21 blocks hid under the shoes and the hems: the figures stood on the hall's floor without a shadow — now the
        // ellipse's own size, round, a little lighter)
        if (shMode !== 'none' && !sleeping && d2 < FG.SH_D * FG.SH_D) {
          if (shMode === 'ellipse') FG.shadow(a.pos, cam, a.kid ? 0.24 : 0.32, (0.16 + 0.34 * light.sky * light.sky * (1 - 0.7 * (a.shade || 0))) * (a.pose === 'sit' ? 0.7 : 1));
          else if (a.pose !== 'sit') FG.shadow(a.pos, cam, -(a.kid ? 0.24 : 0.31), 0.34 + 0.12 * light.sky);
        }
        if (sm) { if (VR.Folk3) VR.Folk3.drawOpts(a, opts, d2); FG.queue(rec, pos, a.yaw, pose, light, opts); continue; }   // (u-folk3: the far face, a mood's lids)
        if (VR.Folk5 && VR.Folk5.squintVox) VR.Folk5.squintVox(this, a, pose, opts, far);   // f-folk5: the happy squint on the voxel people (Very Low too): the lids part, lowered half an eye
        ent.drawModel(r, p, model, pos, cam, a.yaw, pose, light, opts);
      }
      if (shMode !== 'none') FG.drawShadows(r, E);
      if (smooth) FG.flush(r, E, cam);
      if (this.drawBoats) this.drawBoats(r, E, cam);
    }
    // the body pose: FolkAnim clips (crossfaded) under the parametric walk cycle, then the head look-at, blinking and
    // the talking mouth layered on top. [rx, ry, rz, ox, oy, oz] per joint; +X swings a limb forward (models face -z)
    pose(a, t) {
      const dt = Math.min(0.5, t - (a.poseT || t)); a.poseT = t;   // (0.5: a far villager waits a few frames for its pose, see folkcrowd.js)
      const FA = VR.FolkAnim;
      const run = !!(a.act && a.act.run) || (a.kid && a.act && a.act.type === 'play');
      const wa = a.walkAmt, ph = a.walk * 3;
      let state = 'idle';
      switch (a.pose) { case 'sit': case 'sitground': case 'sleep': case 'work': case 'crouch': case 'read': case 'aim': case 'hug': case 'talk': state = a.pose; break; }
      if (a.act && a.act.type === 'play' && a.pose !== 'sit' && (wa > 0.4 || a.act.game === 'hop')) state = 'cheer';   // children at play cheer while they run and hop
      if (a.stretchT > 0) { a.stretchT -= dt; state = 'stretch'; }
      if (a.waveT > 0) { a.waveT -= dt; state = 'wave'; }                                                               // wave when the player comes close
      if (a.dance) state = 'dance';
      if (a.joyClip) state = a.joyClip;   // u-folk2: the moments' clips (folkjoy.js: clap, gasp, give, cheer)
      // t-folk: a person walks on its own legs (folkanim.js FA.walkPerson: the phase by the distance walked, the step by the
      // pace and the clothes) and shifts its weight standing; the gait is the look's, kept on the agent
      const G = a.gait !== undefined ? a.gait : (a.gait = Folk.gaitFor && a.p.look && a.p.look.role !== 'hero' ? Folk.gaitFor(a.p.look) : null);
      if (G) FA.stride(G, Math.hypot(a.vel[0], a.vel[2]), dt, run);
      const P = FA.pose(a, state, dt, ph, wa, run, a.poseOut || (a.poseOut = {}), undefined, G);
      // x-robo (folkrobo.js, Balanced and up, a person posed every frame within 24 b): feet planted on the ground under
      // them, the drawn root soft on stairs, the torso leaning into starts, stops and turns, hems and lanterns swinging
      const rbNear = this._rbT === 2 && G && !a.inBoat && (a.d2v === undefined || a.d2v < 576) && !(FA.clips[a.anim && a.anim.cur] || {}).still && a.pose !== 'sleep';
      if (rbNear) VR.Robo.body(this, a, P, G, dt); else if (a.rb) a.rb = null;
      // head: look at the target (or the player close by), otherwise glance around now and then
      let hy = 0, hp = 0;
      const pl = this.g.player.pos;
      const dP = (pl[0] - a.pos[0]) ** 2 + (pl[2] - a.pos[2]) ** 2;
      // v0.60 · Aufmerksamkeit: with nothing of their own to look at, a person's eyes go where a small field of neurons sends
      // them (attention.js — you as you come and look, a friend who speaks, a thunderclap, the way ahead; tiring of a thing,
      // glancing back); the old rule (you within 6 blocks, always) where the field is missing
      const look = a.lookAt || (a.pose === 'sleep' ? null : VR.Attention ? this.attend(a, dt, dP, pl) : dP < 36 ? [pl[0], pl[1] + 1.5, pl[2]] : null);
      if (look) {
        const dx = look[0] - a.pos[0], dz = look[2] - a.pos[2];
        let yy = Math.atan2(-dx, -dz) - a.yaw; while (yy > Math.PI) yy -= Math.PI * 2; while (yy < -Math.PI) yy += Math.PI * 2;
        hy = Math.max(-1.1, Math.min(1.1, yy));
        hp = Math.max(-0.5, Math.min(0.5, Math.atan2((look[1] || a.pos[1] + 1.5) - (a.pos[1] + (a.kid ? 1 : 1.55)), Math.hypot(dx, dz)) * 0.8));
      } else {
        a.glanceT = (a.glanceT || 0) - dt;
        if (a.glanceT <= 0) { a.glanceT = 2 + Math.random() * 4; a.glance = wa > 0.5 ? 0 : (Math.random() - 0.5) * 1.1; a.glanceP = (Math.random() - 0.4) * 0.3; }
        hy = a.glance || 0; hp = a.glanceP || 0;
      }
      // x-robo: the head jumps between fixations and pursues slowly, blinks come with big gaze shifts (Robo.gaze)
      if (rbNear && VR.Robo.sw.gaze) { const R = a.rbG || (a.rbG = {}); VR.Robo.gaze(R, hy, hp, dt, Math.random); a.headYaw = R.hy; a.headPitch = R.hp; }
      else { const k = Math.min(1, dt * 7); a.headYaw += (hy - a.headYaw) * k; a.headPitch += (hp - a.headPitch) * k; }
      // (t-folk: the head turns up to 40° toward what the person looks at, the shoulders take the rest — up to 23°)
      const hyH = G ? Math.max(-0.7, Math.min(0.7, a.headYaw)) : a.headYaw, hyB = G ? Math.max(-0.4, Math.min(0.4, a.headYaw - hyH)) : 0;
      P.head[0] += a.headPitch + (a.bubble ? Math.sin(t * 7) * 0.04 : 0); P.head[1] += hyH; if (hyB) P.body[1] += hyB;
      // blinking and a talking mouth (the lids and mouth parts hang on the head: no pose of their own)
      a.blinkT = (a.blinkT === undefined ? Math.random() * 4 : a.blinkT) - dt;
      if (rbNear && a.rbG && VR.Robo.sw.gaze) { a.blinkOn = !!a.rbG.blink; a.blinkT = 9; }   // (x-robo: the gaze's own blinks)
      else if (a.blinkT < 0) { a.blinkOn = true; if (a.blinkT < -0.14) { a.blinkOn = false; a.blinkT = 2.2 + Math.random() * 4; } }
      if (a.talkAnim > 0) { a.talkAnim -= dt; a.mouthOn = Math.sin(t * 21 + a.p.seed) > 0.1; } else a.mouthOn = false;
      a.speaking = a.talkAnim > 0;   // (t-folk2: the speaker gestures, the listener's hands rest — folkanim.js FA.gesture)
      P.lids = null; P.mouth = null;
      if (a.p.look && a.p.look.species && VR.WorldLife && VR.WorldLife.idle) VR.WorldLife.idle(P, a.p.look.species, t + (a.p.seed || 0) * 0.37, wa, state, a);   // u-worlds2: the natives' own idle and gestures
      return P;
    }
    // speech bubbles & name tags (DOM, projected each frame)
    updateBubbles() {
      const g = this.g, r = g.renderer, cam = g.camPos || null;
      const list = [];
      const pl = g.player.pos;
      for (const a of this.agents) {
        const d2 = (a.pos[0] - pl[0]) ** 2 + (a.pos[2] - pl[2]) ** 2;
        if (d2 > 26 * 26 || a.drawn === false) continue;   // (no bubble floats where the street's budget drew nobody)
        const looked = this.lookTarget === a;
        if (!a.bubble && !(looked && d2 < 12 * 12)) continue;
        if (a.bubble && a.bubble.icon && d2 > 14 * 14) continue;   // (u-folk2: an icon bubble only near — the calm screen)
        // greet the player the first time they come close
        list.push([d2, a, looked]);
      }
      // greetings
      for (const a of this.agents) {
        const d2 = (a.pos[0] - pl[0]) ** 2 + (a.pos[2] - pl[2]) ** 2;
        if (d2 < 5 * 5 && !a.greeted && a.pose !== 'sleep' && a.act && a.act.type !== 'talk' && a.act.type !== 'hide') {
          if ((a.avoidT || 0) > this.time) { a.greeted = true; continue; }   // (v0.72: keeping away after rudeness — no hello)
          if (VR.SpracheGame && VR.SpracheGame.quiet(g)) { a.greeted = true; a.waveT = 1.2; continue; }   // (v0.72: you asked for space — a wave)
          if (VR.Gossip && VR.Gossip.hello && VR.Gossip.hello(this, a)) continue;   // f-ux2: the deed greeting is their first word (u-gossip)
          a.greeted = true; a.waveT = 1.2;
          const st = a.vil.st;
          const known = (st.met || []).includes(a.p.id);
          a.say(known ? Folk.say('helloBack', H(a.p.seed, this.time | 0, 3), { p: g.playerName || 'friend' }) : Folk.say('hello', H(a.p.seed, this.time | 0, 4)), 3);
        } else if (d2 > 14 * 14) a.greeted = false;
      }
      list.sort((x, y) => x[0] - y[0]);
      if (VR.Quiet && VR.Quiet.bubbleCap) { try { VR.Quiet.bubbleCap(list, this.talking || null); } catch (e) { /* as sorted */ } }   // f-quiet2: two text bubbles at most, the rest a small 💬
      const vp = r.viewProj, W = r.canvas ? r.canvas.clientWidth : window.innerWidth, Hh = r.canvas ? r.canvas.clientHeight : window.innerHeight;
      const c = g.cam || cam;
      for (let i = 0; i < this.bubs.length; i++) {
        const el = this.bubs[i];
        const it = list[i];
        if (!it || !vp || !c || g.ui.blocking || g.hideHud) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
        const a = it[1];
        const x = a.pos[0] - c.x, y = a.pos[1] + a.h + (a.pose === 'sleep' ? -0.9 : 0.35) - c.y, z = a.pos[2] - c.z;
        const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
        if (cw <= 0.1) { el.style.display = 'none'; continue; }
        const cx = (vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / cw, cy = (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / cw;
        if (cx < -1.2 || cx > 1.2 || cy < -1.2 || cy > 1.2) { el.style.display = 'none'; continue; }
        const sx = (cx * 0.5 + 0.5) * W, sy = (1 - (cy * 0.5 + 0.5)) * Hh;
        const dem = !!it[3], ico = dem || !!(a.bubble && a.bubble.icon);   // (u-folk2: ♪ ♥ ! ☆ — a small round bubble, no name; f-quiet2: dem — a third speaker's 💬)
        const html = ico ? `<i>${dem ? '💬' : esc(a.bubble.text)}</i>` : (it[2] || a.bubble ? `<b>${esc(a.p.name)}</b>` : '') + (a.bubble ? `<span dir="auto">${esc(a.bubble.text)}</span>` : `<span class="role">${esc(Folk.ROLES[a.role] ? Folk.ROLES[a.role].title : '')}</span>`);
        if (el._ico !== ico) { el._ico = ico; el.classList.toggle('ico', ico); }
        if (el._html !== html) { el.innerHTML = html; el._html = html; }
        el.style.display = 'block';
        const sc = Math.max(0.65, Math.min(1.1, 9 / Math.sqrt(it[0] + 1)));
        el.style.transform = `translate(${sx | 0}px, ${sy | 0}px) translate(-50%, -100%) scale(${sc.toFixed(2)})`;
        el.style.opacity = a.bubble ? Math.min(1, a.bubble.t * 2).toFixed(2) : '0.85';
      }
    }
    // -------------------------------------------------- saving
    beforeSave(meta) { meta.villages = this.st; for (const vil of this.known.values()) if (vil.active) vil.st.lastSeen = this.worldTime(); }
    // for the map / compass
    list() { return this.sites; }
  }
  VR.Villages = Villages;
  Villages.makeRoster = makeRoster;   // (the families and jobs of a village record: test/town_folk.js)
})(VR);

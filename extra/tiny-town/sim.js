/* Tiny Town simulation. No DOM in this file. */
var TT = (function () {
  'use strict';
  var W = 60, H = 44, DAY = 60, YEAR_DAYS = 32, CX = 30, CY = 22;
  var SEAS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  var S = null;
  var R = Math.random;
  var ri = function (a, b) { return a + Math.floor(R() * (b - a + 1)); };
  var pick = function (a) { return a[Math.floor(R() * a.length)]; };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var idx = function (x, y) { return y * W + x; };
  var inb = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H; };

  var MALE = 'Ben,Caleb,Dario,Eli,Finn,Gus,Hugo,Ivan,Jonah,Kai,Leo,Milo,Nico,Omar,Pablo,Quinn,Rafi,Sam,Theo,Uri,Vic,Wes,Yan,Zed,Arlo,Bram,Cass,Dev,Emil,Ford,Gabe,Hank,Ira,Jude,Kip,Lars,Mateo,Noel,Owen,Pete'.split(',');
  var FEMALE = 'Ada,Bea,Cleo,Dani,Esme,Faye,Gia,Hana,Isla,Jade,Kira,Lena,Mara,Nina,Opal,Pia,Rae,Sia,Tess,Uma,Vera,Wren,Yara,Zoe,Anya,Bree,Cora,Dina,Elia,Flo,Greta,Hope,Ines,Joy,Kai,Lila,Mina,Nell,Orla,Posy'.split(',');
  var TRAITS = ['brave', 'lazy', 'kind', 'grumpy', 'curious', 'shy', 'funny', 'greedy', 'gloomy', 'romantic'];
  var HAIR = ['#2b1d14', '#4a2c17', '#8a5a2b', '#c99a4a', '#d8d2c4', '#a33a22', '#1c1c24'];
  var SKIN = ['#f1c9a1', '#e0ac7e', '#c58b5c', '#9a6440', '#6e4630'];
  var JOBC = { farmer: '#6aa84f', forager: '#a4c639', woodcutter: '#8a5a2b', miner: '#7a7f88', builder: '#d9822b', fisher: '#3d85c6', healer: '#f3f3f3', crafter: '#8e5fbf', idle: '#c0b090', child: '#e06c9f' };

  var BT = {
    campfire: { w: 1, h: 1, cost: {}, bt: 10, cap: 0 },
    tent: { w: 2, h: 2, cost: { wood: 4 }, bt: 14, cap: 2 },
    house: { w: 3, h: 3, cost: { wood: 12, stone: 3 }, bt: 40, cap: 4 },
    farm: { w: 3, h: 3, cost: { wood: 3 }, bt: 16, cap: 0 },
    storehouse: { w: 3, h: 2, cost: { wood: 10 }, bt: 30, cap: 0 },
    well: { w: 1, h: 1, cost: { stone: 5 }, bt: 18, cap: 0 },
    healer: { w: 2, h: 2, cost: { wood: 8, herbs: 1 }, bt: 30, cap: 0 },
    workshop: { w: 3, h: 2, cost: { wood: 12, stone: 5 }, bt: 40, cap: 0 },
    shrine: { w: 2, h: 2, cost: { stone: 10 }, bt: 36, cap: 0 },
    hall: { w: 4, h: 3, cost: { wood: 25, stone: 10 }, bt: 70, cap: 0 }
  };

  /* ---------- helpers ---------- */
  function hash(ix, iy, s) {
    var h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function noise(x, y, sc, s) {
    var gx = x / sc, gy = y / sc, ix = Math.floor(gx), iy = Math.floor(gy);
    var fx = gx - ix, fy = gy - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function day() { return Math.floor(S.t / DAY); }
  function hour() { return (S.t % DAY) / DAY * 24; }
  function season() { return Math.floor((day() % YEAR_DAYS) / 8); }
  function year() { return Math.floor(day() / YEAR_DAYS) + 1; }
  function isNight() { var h = hour(); return h < 6 || h >= 20; }

  function temp() {
    var base = [11, 24, 10, -3][season()];
    var h = hour();
    var dayc = Math.sin((h - 9) / 24 * Math.PI * 2) * 4;
    var w = { clear: 0, rain: -3, storm: -4, snow: -4, heat: 9 }[S.w.type] || 0;
    return Math.round(base + dayc + w);
  }

  /* ---------- world ---------- */
  function genWorld(seed) {
    var terr = new Uint8Array(W * H), tree = new Uint8Array(W * H), rock = new Uint8Array(W * H), bush = new Uint8Array(W * H);
    var r = (function (a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(seed);
    var ph = r() * 6;
    var x, y, i;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = idx(x, y);
      var rc = 50 + Math.sin(y / 6 + ph) * 3 + (noise(x, y, 4, seed) - .5) * 3;
      var wd = 1.6 + noise(x, y, 7, seed + 3) * 1.4;
      if (Math.abs(x - rc) < wd) terr[i] = 1;
      var px = x - 12, py = y - 34;
      if (px * px / 16 + py * py / 9 + (noise(x, y, 3, seed + 5) - .5) * 2 < 1) terr[i] = 1;
    }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = idx(x, y);
      if (terr[i]) continue;
      var d = Math.hypot(x - CX, y - CY);
      if (d < 6) continue;
      var f = noise(x, y, 6, seed + 11);
      if ((f > .6 && r() < .8) || r() < .02) tree[i] = 3;
      else if (x < 26 && y < 18 && noise(x, y, 5, seed + 17) > .66 && r() < .85) rock[i] = 3;
      else if (r() < .035) bush[i] = 3;
    }
    return { terr: terr, tree: tree, rock: rock, bush: bush };
  }

  function uniqueName(g) {
    var used = {}; S.people.forEach(function (p) { used[p.name] = 1; });
    var pool = g === 'm' ? MALE : FEMALE, n = '', k = 0;
    do { n = pick(pool); k++; } while (used[n] && k < 40);
    if (used[n]) n += ri(2, 9);
    return n;
  }
  function mkPerson(o) {
    o = o || {};
    var g = o.g || (R() < .5 ? 'm' : 'f');
    var ori = o.ori || (function () { var q = R(); return q < .84 ? 'str' : q < .93 ? 'gay' : 'bi'; })();
    var traits = o.traits || [];
    while (traits.length < 2) { var t = pick(TRAITS); if (traits.indexOf(t) < 0) traits.push(t); }
    var p = {
      id: S.nid++, name: o.name || uniqueName(g), g: g, ori: ori, age: o.age == null ? ri(18, 42) : o.age, traits: traits,
      sk: { farm: .4 + R() * .8, wood: .4 + R() * .8, stone: .4 + R() * .8, build: .4 + R() * .8, heal: .4 + R() * .8, craft: .4 + R() * .8, fish: .4 + R() * .8 },
      hunger: 70 + R() * 25, energy: 70 + R() * 25, warmth: 90, social: 50 + R() * 40, fun: 50 + R() * 40,
      mood: 70, health: 100, sick: false, job: 'idle', x: o.x == null ? CX + .5 : o.x, y: o.y == null ? CY + 2.5 : o.y,
      path: null, act: null, home: null, partner: null, spouse: false, parents: o.parents || [], kids: [],
      preg: null, inside: null, sleeping: false, bubble: null, recent: [], cd: { speak: 6 + R() * 12, chat: R() * 10 },
      mods: [], hair: pick(HAIR), skin: pick(SKIN), confessCd: 0, awk: 0, partnerSince: 0, dead: false, born: S.t, step: 0, lastTalk: {}
    };
    if (traits.indexOf('lazy') >= 0) { p.sk.farm *= .8; p.sk.wood *= .8; }
    S.people.push(p);
    return p;
  }

  function newGame(seed) {
    seed = seed || (Math.floor(Math.random() * 1e9) + 1);
    var w = genWorld(seed);
    S = {
      v: 1, seed: seed, t: DAY * (6.5 / 24), nid: 1, terr: w.terr, tree: w.tree, rock: w.rock, bush: w.bush, bushMax: new Uint8Array(w.bush),
      bushT: new Float32Array(W * H), worn: new Uint8Array(W * H), grid: new Int16Array(W * H),
      people: [], bld: [], bid: 1, rel: {}, graves: [], fires: [], stock: { food: 55, wood: 30, stone: 8, tools: 0, herbs: 2 },
      w: { type: 'clear', until: DAY * 1.2 }, snow: 0, feed: [], later: [], timers: { plan: 2, jobs: 1, day: 0, home: 3, ill: 5, light: 8 },
      set: { fast: true, bubbles: true, chatter: 1 }, want: null, used: {}, stats: { births: 0, deaths: 0, lines: 0, couples: 0, weddings: 0, rejects: 0, friendzone: 0 },
      lastDay: 0, lastSeason: 0, nextW: 0, crate: null, flash: []
    };
    // clear start area
    var x, y;
    for (y = CY - 5; y <= CY + 6; y++) for (x = CX - 7; x <= CX + 7; x++) if (inb(x, y)) { S.tree[idx(x, y)] = 0; S.rock[idx(x, y)] = 0; S.terr[idx(x, y)] = 0; }
    addBuilding('campfire', CX, CY, true);
    addBuilding('tent', CX - 5, CY - 3, true);
    addBuilding('tent', CX + 4, CY - 3, true);
    addBuilding('farm', CX - 3, CY + 4, true).prog = 1;
    var names = [['m', 'str'], ['f', 'str'], ['m', 'str'], ['f', 'str'], ['m', 'gay'], ['f', 'bi'], ['m', 'bi'], ['f', 'gay']];
    names.forEach(function (n, k) {
      var p = mkPerson({ g: n[0], ori: n[1], age: ri(19, 40), x: CX + .5 + (k % 4) - 1.5, y: CY + 2.5 + Math.floor(k / 4) });
      p.sk.wood += .2;
    });
    assignHomes();
    assignJobs();
    log('A small group settles by a campfire. It is early spring.', 'event');
    return S;
  }

  /* ---------- buildings ---------- */
  function addBuilding(type, x, y, built) {
    var d = BT[type];
    var b = { id: S.bid++, type: type, x: x, y: y, w: d.w, h: d.h, prog: built ? 1 : 0, hp: 100, crop: 0, lit: true, bt: d.bt, tended: 0 };
    S.bld.push(b);
    for (var j = 0; j < d.h; j++) for (var i = 0; i < d.w; i++) S.grid[idx(x + i, y + j)] = b.id;
    return b;
  }
  function bById(id) { for (var i = 0; i < S.bld.length; i++) if (S.bld[i].id === id) return S.bld[i]; return null; }
  function door(b) { return [b.x + Math.floor(b.w / 2), b.y + b.h]; }
  function removeBuilding(b) {
    for (var j = 0; j < b.h; j++) for (var i = 0; i < b.w; i++) S.grid[idx(b.x + i, b.y + j)] = 0;
    S.bld.splice(S.bld.indexOf(b), 1);
    S.people.forEach(function (p) {
      if (p.home === b.id) p.home = null;
      if (p.inside === b.id) { var d = door(b); p.inside = null; p.x = d[0] + .5; p.y = d[1] + .5; p.sleeping = false; p.act = null; }
      if (p.act && p.act.d && p.act.d.b === b.id) p.act = null;
    });
  }
  function builtOf(type) { return S.bld.filter(function (b) { return b.type === type && b.prog >= 1; }); }
  function capacity() { var c = 0; S.bld.forEach(function (b) { if (b.prog >= 1) c += BT[b.type].cap; }); return c; }
  function alive() { return S.people.filter(function (p) { return !p.dead; }); }
  function storeCap() { return { food: 60 + builtOf('storehouse').length * 100, wood: 80 + builtOf('storehouse').length * 120, stone: 60 + builtOf('storehouse').length * 100, tools: 30, herbs: 30 }; }

  function walkable(x, y) {
    if (!inb(x, y)) return false;
    var i = idx(x, y);
    return !S.terr[i] && !S.tree[i] && !S.rock[i] && !S.grid[i];
  }
  function freeSpot(x, y, w, h) {
    var i, j;
    for (j = -1; j <= h; j++) for (i = -1; i <= w; i++) {
      var tx = x + i, ty = y + j;
      if (!inb(tx, ty)) return false;
      var k = idx(tx, ty), inside = i >= 0 && j >= 0 && i < w && j < h;
      if (inside) { if (S.terr[k] || S.tree[k] || S.rock[k] || S.grid[k] || S.bush[k]) return false; }
      else if (S.grid[k] && j !== h) return false;
    }
    var dx = x + Math.floor(w / 2), dy = y + h;
    return walkable(dx, dy) && !S.bush[idx(dx, dy)];
  }
  function findSite(type) {
    var d = BT[type], best = null, bs = 1e9, x, y;
    var minR = type === 'farm' ? 6 : 3;
    for (y = 2; y < H - d.h - 2; y++) for (x = 2; x < W - d.w - 2; x++) {
      var dist = Math.hypot(x + d.w / 2 - CX, y + d.h / 2 - CY);
      if (dist < minR || dist > 20) continue;
      var sc = dist + R() * 3 + (type === 'farm' ? -Math.abs(dist - 9) * .0 : 0);
      if (type === 'shrine' || type === 'hall') sc += 0;
      if (sc >= bs) continue;
      if (!freeSpot(x, y, d.w, d.h)) continue;
      bs = sc; best = [x, y];
    }
    return best;
  }

  /* ---------- feed / speech ---------- */
  function log(text, kind, who) {
    S.feed.push({ t: S.t, d: day(), h: hour(), text: text, kind: kind || 'event', who: who || null });
    if (S.feed.length > 260) S.feed.splice(0, S.feed.length - 260);
  }
  function say(p, cat, o, dur, quiet) {
    var arr = LINES[cat];
    if (!arr || p.dead) return null;
    var i, k = 0;
    do { i = Math.floor(R() * arr.length); k++; } while (p.recent.indexOf(cat + i) >= 0 && k < 10);
    p.recent.push(cat + i); if (p.recent.length > 60) p.recent.shift();
    var txt = arr[i].replace(/\{o\}/g, o ? o.name : 'friend');
    p.bubble = { t: dur || 4.2, text: txt };
    S.stats.lines++; S.used[cat + i] = 1;
    if (!quiet) log(txt, 'say', p.name);
    return txt;
  }
  function later(d, fn) { S.later.push({ t: S.t + d, fn: fn }); }
  function mod(p, txt, v, secs) { p.mods.push({ txt: txt, v: v, t: secs }); if (p.mods.length > 12) p.mods.shift(); }

  /* ---------- relationships ---------- */
  function fe(a, b) {
    var k = a.id + '>' + b.id, r = S.rel[k];
    if (!r) r = S.rel[k] = { aff: 0, rom: 0, met: false };
    return r;
  }
  function attracted(a, b) {
    if (a.age < 16 || b.age < 16) return false;
    if (a.ori === 'bi') return true;
    if (a.ori === 'str') return a.g !== b.g;
    return a.g === b.g;
  }
  function related(a, b) {
    if (a.parents.indexOf(b.id) >= 0 || b.parents.indexOf(a.id) >= 0) return true;
    for (var i = 0; i < a.parents.length; i++) if (b.parents.indexOf(a.parents[i]) >= 0) return true;
    return false;
  }
  function label(a, b) {
    var r = fe(a, b), r2 = fe(b, a);
    if (a.partner === b.id) return a.spouse ? 'spouse' : 'partner';
    if (related(a, b)) {
      if (a.parents.indexOf(b.id) >= 0) return 'parent';
      if (b.parents.indexOf(a.id) >= 0) return 'child';
      return 'sibling';
    }
    if (!r.met) return 'stranger';
    if (r.aff <= -60) return 'enemy';
    if (r.aff <= -30) return 'rival';
    if (r.rom >= 40 && attracted(a, b) && r2.rom < 35) return 'crush';
    if (r.rom >= 40 && attracted(a, b)) return 'flame';
    if (r.aff >= 80) return 'best friend';
    if (r.aff >= 55) return 'close friend';
    if (r.aff >= 28) return 'friend';
    return 'acquaintance';
  }
  function compat(a, b) {
    var c = 0;
    if (a.traits.indexOf('kind') >= 0) c += 1;
    if (b.traits.indexOf('kind') >= 0) c += 1;
    if (a.traits.indexOf('grumpy') >= 0) c -= 1;
    if (b.traits.indexOf('grumpy') >= 0) c -= 1;
    if (a.traits.indexOf('funny') >= 0 || b.traits.indexOf('funny') >= 0) c += 1;
    if (a.traits.indexOf('greedy') >= 0 && b.traits.indexOf('greedy') >= 0) c -= 2;
    a.traits.forEach(function (t) { if (b.traits.indexOf(t) >= 0 && t !== 'grumpy' && t !== 'greedy') c += 1; });
    return c;
  }
  function kinOK(a, b) { return !related(a, b); }

  function interact(p, q) {
    var r = fe(p, q), r2 = fe(q, p), first = !r.met;
    r.met = r2.met = true;
    var cp = compat(p, q);
    p.lastTalk[q.id] = S.t; q.lastTalk[p.id] = S.t;
    p.social = clamp(p.social + 28, 0, 100); q.social = clamp(q.social + 28, 0, 100);
    p.fun = clamp(p.fun + 8, 0, 100); q.fun = clamp(q.fun + 8, 0, 100);
    var cat, replyCat;
    var hostile = r.aff < -25 || r2.aff < -25;
    var angryP = p.traits.indexOf('grumpy') >= 0 && R() < .15;
    if (first) { cat = 'greetNew'; replyCat = 'greetNew'; r.aff += 4; r2.aff += 4; }
    else if (hostile && R() < .6 || angryP && R() < .5) {
      cat = R() < .25 ? 'insult' : 'argue'; replyCat = R() < .6 ? 'argue' : 'insult';
      var dd = ri(3, 8); r.aff -= dd; r2.aff -= dd; mod(p, 'argued', -6, 90); mod(q, 'argued', -6, 90);
      p.social = clamp(p.social - 12, 0, 100);
      if (R() < .35) later(5, function () { if (!p.dead && !q.dead) { say(p, 'sorry', q); r.aff += 6; r2.aff += 3; later(2, function () { if (!q.dead && R() < .7) { say(q, 'forgive', p); r2.aff += 5; } }); } });
    } else if (p.partner === q.id) {
      var q0 = R();
      cat = q0 < .4 ? 'kiss' : q0 < .7 ? 'flirt' : q0 < .85 ? 'family' : 'chat'; replyCat = R() < .5 ? 'kiss' : 'flirt';
      if (cat === 'family' && (p.kids.length === 0)) cat = 'chat';
      r.rom = clamp(r.rom + 2, 0, 100); r2.rom = clamp(r2.rom + 2, 0, 100); r.aff += 1; r2.aff += 1; mod(p, 'time with love', 5, 90); mod(q, 'time with love', 5, 90);
    } else {
      var gain = ri(1, 4) + cp;
      var u = R();
      if (r.aff >= 28 && u < .38) cat = 'friend';
      else if (u < .52) cat = 'gossip';
      else if (u < .62 && r.aff > 20) cat = 'joke';
      else if (u < .70 && S.stock.food > 25) cat = 'share';
      else cat = 'chat';
      replyCat = cat === 'friend' ? 'friend' : cat === 'gossip' ? 'gossip' : cat === 'joke' ? 'thanks' : cat === 'share' ? 'thanks' : R() < .35 ? 'greet' : 'chat';
      if (cat === 'gossip' || cat === 'chat' || cat === 'joke') { if (R() < .3) cat = pick(p.traits); }
      r.aff = clamp(r.aff + gain, -100, 100); r2.aff = clamp(r2.aff + gain - (R() < .3 ? 1 : 0), -100, 100);
      if (p.mood > 70) { r.aff += 1; r2.aff += 1; }
      // romance
      if (attracted(p, q) && kinOK(p, q) && r.aff > 18) {
        var romGain = ri(2, 5) + (p.traits.indexOf('romantic') >= 0 ? 1 : 0) + (q.mood > 70 ? 1 : 0);
        r.rom = clamp(r.rom + romGain, 0, 100);
        if (R() < .15 && r.rom > 20) { cat = 'flirt'; }
      }
      if (attracted(q, p) && kinOK(p, q) && r2.aff > 18) {
        r2.rom = clamp(r2.rom + ri(0, 3) + (q.traits.indexOf('romantic') >= 0 ? 1 : 0), 0, 100);
      }
      // confession
      if (!p.partner && !p.dead && r.rom >= 52 && r.aff >= 28 && p.confessCd <= 0 && attracted(p, q) && kinOK(p, q) && p.age >= 16 && S.t - (p.cfq || 0) > 0) {
        confess(p, q); return;
      }
    }
    if (cat === 'greetNew' || cat === 'greet') {
      say(p, cat, q);
    } else { say(p, cat, q); }
    later(1.6, function () { if (!q.dead && q.act && q.act.k === 'talk') say(q, replyCat, p); });
    r.aff = clamp(r.aff, -100, 100); r2.aff = clamp(r2.aff, -100, 100);
  }

  function confess(p, q) {
    var r = fe(p, q), r2 = fe(q, p);
    p.confessCd = 260;
    var t1 = say(p, 'love', q, 5);
    var res = 'no';
    if (q.partner && q.partner !== p.id) res = 'taken';
    else if (attracted(q, p) && r2.rom >= 38 && kinOK(p, q)) res = 'yes';
    else if (r2.aff >= 32) res = 'fz';
    else if (r2.aff < -15) res = 'hard';
    else res = 'soft';
    later(2.4, function () {
      if (p.dead || q.dead) return;
      if (res === 'yes') {
        say(q, 'loveYes', p, 5);
        p.partner = q.id; q.partner = p.id; p.spouse = q.spouse = false; p.partnerSince = q.partnerSince = S.t;
        r.rom = Math.max(r.rom, 65); r2.rom = Math.max(r2.rom, 65); r.aff += 10; r2.aff += 10;
        mod(p, 'new love', 25, 200); mod(q, 'new love', 25, 200);
        S.stats.couples++;
        log(p.name + ' confessed to ' + q.name + ' and it is mutual. They are a couple now.', 'love');
      } else if (res === 'fz') {
        say(q, 'friendzone', p, 6);
        r.rom = Math.max(0, r.rom - 32); r2.aff += 2; mod(p, 'friend-zoned', -14, 160); mod(q, 'felt bad', -3, 90);
        p.awk = S.t + 140; q.awk = S.t + 140; S.stats.friendzone++;
        log(p.name + ' confessed to ' + q.name + ' and got friend-zoned.', 'love');
      } else if (res === 'taken') {
        say(q, 'taken', p, 5); r.rom = Math.max(0, r.rom - 30); mod(p, 'rejected', -12, 160); p.awk = S.t + 140; S.stats.rejects++;
        log(p.name + ' confessed to ' + q.name + ', who is already taken.', 'love');
      } else {
        say(q, res === 'hard' ? 'rejectHard' : 'rejectSoft', p, 5);
        r.rom = Math.max(0, r.rom - 45); r.aff -= res === 'hard' ? 20 : 4; mod(p, 'rejected', -16, 180); p.awk = S.t + 140; q.awk = S.t + 100; S.stats.rejects++;
        log(p.name + ' confessed to ' + q.name + ' and was turned down.', 'love');
      }
      p.social = clamp(p.social + 5, 0, 100);
    });
  }

  /* ---------- pathing ---------- */
  var vis = new Int32Array(W * H), prev = new Int16Array(W * H), vstamp = 0, qx = new Int16Array(W * H), qy = new Int16Array(W * H);
  function routeTo(p, tx, ty, mode) {
    var sx = Math.floor(p.x), sy = Math.floor(p.y);
    sx = clamp(sx, 0, W - 1); sy = clamp(sy, 0, H - 1);
    vstamp++;
    var head = 0, tail = 0, found = -1;
    qx[tail] = sx; qy[tail] = sy; tail++; vis[idx(sx, sy)] = vstamp; prev[idx(sx, sy)] = -1;
    var dx = [1, -1, 0, 0], dy = [0, 0, 1, -1];
    function goal(x, y) {
      if (mode === 'exact') return x === tx && y === ty;
      return (Math.abs(x - tx) + Math.abs(y - ty) <= 1) && !(x === tx && y === ty && !walkable(x, y) && false);
    }
    while (head < tail) {
      var cx = qx[head], cy = qy[head]; head++;
      if (goal(cx, cy)) { found = idx(cx, cy); break; }
      for (var d = 0; d < 4; d++) {
        var nx = cx + dx[d], ny = cy + dy[d];
        if (!inb(nx, ny)) continue;
        var k = idx(nx, ny);
        if (vis[k] === vstamp) continue;
        if (!walkable(nx, ny) && !(mode === 'exact' && nx === tx && ny === ty)) continue;
        vis[k] = vstamp; prev[k] = idx(cx, cy);
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
    if (found < 0) return null;
    var path = [], k2 = found;
    while (k2 >= 0 && k2 !== idx(sx, sy)) { path.push([k2 % W, Math.floor(k2 / W)]); k2 = prev[k2]; }
    path.reverse();
    return path;
  }
  function moveStep(p, dt) {
    if (!p.path || !p.path.length) return true;
    var sp = 2.1 * (p.age < 14 ? .8 : p.age > 65 ? .7 : 1) * (p.sick ? .75 : 1) * (S.snow > .5 ? .85 : 1);
    var left = sp * dt;
    while (left > 0 && p.path.length) {
      var n = p.path[0], tx = n[0] + .5, ty = n[1] + .5, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d <= left) {
        p.x = tx; p.y = ty; left -= d; p.path.shift();
        var wi = idx(n[0], n[1]); if (S.worn[wi] < 250) S.worn[wi] += 2;
      } else { p.x += dx / d * left; p.y += dy / d * left; p.face = dx < 0 ? -1 : 1; left = 0; }
    }
    p.step += dt;
    return !p.path.length;
  }

  /* ---------- people logic ---------- */
  function stage(p) { return p.age < 14 ? 'child' : p.age < 18 ? 'teen' : p.age >= 65 ? 'elder' : 'adult'; }
  function startTask(p, k, tx, ty, mode, dur, data) {
    var path = routeTo(p, tx, ty, mode);
    if (!path) return false;
    p.path = path; p.act = { k: k, tx: tx, ty: ty, mode: mode, ph: 0, t: 0, dur: dur, st: 0, d: data || {} };
    return true;
  }
  function nearest(p, arr, fn) {
    var best = null, bd = 1e9;
    for (var i = 0; i < arr.length; i++) {
      var o = arr[i], x = fn ? fn(o)[0] : o.x, y = fn ? fn(o)[1] : o.y, d = Math.abs(x - p.x) + Math.abs(y - p.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function nearestTile(p, arr, maxd) {
    var bx = -1, by = -1, bd = maxd || 1e9, px = Math.floor(p.x), py = Math.floor(p.y);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      if (!arr[idx(x, y)]) continue;
      var d = Math.abs(x - px) + Math.abs(y - py);
      if (d < bd) { bd = d; bx = x; by = y; }
    }
    return bx < 0 ? null : [bx, by];
  }
  function shelterAt(p) {
    if (p.inside) { var b = bById(p.inside); if (b && b.type !== 'farm') return true; }
    var c = nearest(p, builtOf('campfire'));
    if (c && S.stock.wood > 0 && Math.hypot(c.x + .5 - p.x, c.y + .5 - p.y) < 3) return true;
    return false;
  }
  function homeBuilding(p) { return p.home ? bById(p.home) : null; }

  function decide(p) {
    var st = stage(p), night = isNight(), t;
    if (p.health < 45 && p.sick) {
      var hh = homeBuilding(p) || builtOf('healer')[0];
      if (hh) { var dd = door(hh); if (startTask(p, 'sleep', dd[0], dd[1], 'exact', 999, { b: hh.id, rest: 1 })) return; }
    }
    if (p.hunger < 38) { if (tryEat(p)) return; }
    if (p.energy < 20 || (night && p.energy < 78) || (night && hour() > 21.5)) { if (trySleep(p)) return; }
    if (p.warmth < 40 && temp() < 8) { if (tryWarm(p)) return; }
    if (p.social < 40 && R() < .6 && p.cd.chat <= 0) { if (trySocial(p)) return; }
    if (p.fun < 20 && R() < .5) { if (tryFun(p)) return; }
    if (st === 'child') { if (R() < .5 && p.cd.chat <= 0 && trySocial(p)) return; return wander(p, 7); }
    if (st === 'teen' && R() < .3) return wander(p, 8);
    if (night) { if (R() < .5 && trySleep(p)) return; return tryWarm(p) || wander(p, 5); }
    if (p.cd.chat <= 0 && R() < .12 && trySocial(p)) return;
    if (!tryWork(p)) wander(p, 8);
  }
  function wander(p, rad) {
    for (var k = 0; k < 6; k++) {
      var x = clamp(Math.floor(CX + (R() - .5) * 2 * (rad + 4)), 1, W - 2), y = clamp(Math.floor(CY + (R() - .5) * 2 * (rad + 2)), 1, H - 2);
      if (walkable(x, y) && startTask(p, 'idle', x, y, 'exact', 1 + R() * 4)) return true;
    }
    p.act = { k: 'idle', ph: 1, t: 0, dur: 1.5, st: 0, d: {} };
    return false;
  }
  function tryEat(p) {
    if (S.stock.food >= 1) {
      var sh = builtOf('storehouse')[0], tx, ty;
      if (sh) { var d = door(sh); tx = d[0]; ty = d[1]; } else { var c = builtOf('campfire')[0]; tx = c.x; ty = c.y; }
      if (startTask(p, 'eat', tx, ty, sh ? 'exact' : 'adj', 3.5, { sh: !!sh })) return true;
    }
    var bt = nearestTile(p, S.bush, 40);
    if (bt) { var bi = idx(bt[0], bt[1]); if (S.bush[bi] > 0 && startTask(p, 'eatbush', bt[0], bt[1], 'exact', 2.5, {})) return true; }
    var f = fishSpot(p);
    if (f && startTask(p, 'fish', f[0], f[1], 'exact', 6, { wx: f[2], wy: f[3] })) return true;
    if (p.cd.speak > 4 && R() < .5) { say(p, 'hungry'); p.cd.speak = 10; }
    return false;
  }
  function fishSpot(p) {
    var best = null, bd = 1e9, px = Math.floor(p.x), py = Math.floor(p.y);
    for (var y = 1; y < H - 1; y++) for (var x = 1; x < W - 1; x++) {
      if (!S.terr[idx(x, y)]) continue;
      var d = Math.abs(x - px) + Math.abs(y - py);
      if (d >= bd) continue;
      var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var k = 0; k < 4; k++) { var sx = x + nb[k][0], sy = y + nb[k][1]; if (walkable(sx, sy)) { bd = d; best = [sx, sy, x, y]; break; } }
    }
    return best;
  }
  function trySleep(p) {
    var b = homeBuilding(p);
    if (b && b.prog >= 1) { var d = door(b); if (startTask(p, 'sleep', d[0], d[1], 'exact', 999, { b: b.id })) return true; }
    var h = builtOf('hall')[0];
    if (h && !p.home) { var dh = door(h); if (startTask(p, 'sleep', dh[0], dh[1], 'exact', 999, { b: h.id })) return true; }
    var c = builtOf('campfire')[0];
    if (c && startTask(p, 'sleep', c.x, c.y, 'adj', 999, { out: 1 })) return true;
    p.act = { k: 'sleep', ph: 1, t: 0, dur: 999, st: 0, d: { out: 1 } };
    return true;
  }
  function tryWarm(p) {
    var cands = [], c = builtOf('campfire')[0];
    var hb = homeBuilding(p);
    if (hb && hb.prog >= 1 && S.stock.wood > 0) { var d = door(hb); if (startTask(p, 'warm', d[0], d[1], 'exact', 30, { b: hb.id })) return true; }
    if (c && startTask(p, 'warm', c.x, c.y, 'adj', 25, {})) return true;
    return false;
  }
  function trySocial(p) {
    var best = null, bw = 0;
    S.people.forEach(function (q) {
      if (q === p || q.dead || q.inside || q.sleeping) return;
      var dd = Math.hypot(q.x - p.x, q.y - p.y); if (dd > 24) return;
      if (S.t - (p.lastTalk[q.id] || -999) < 18) return;
      var r = fe(p, q), w = 1;
      if (p.partner === q.id) w += 4;
      if (r.aff > 28) w += 2;
      if (r.rom > 30 && attracted(p, q)) w += 2;
      if (r.aff < -40) w *= .3;
      if (stage(p) === 'child' && stage(q) === 'child') w += 2;
      if (p.parents.indexOf(q.id) >= 0 || q.parents.indexOf(p.id) >= 0) w += 1.5;
      w = w * R() / (1 + dd / 20);
      if (w > bw) { bw = w; best = q; }
    });
    if (!best) return false;
    return startTask(p, 'chat', Math.floor(best.x), Math.floor(best.y), 'adj', 3.2, { q: best.id });
  }
  function tryFun(p) {
    var s = builtOf('shrine')[0] || builtOf('hall')[0];
    if (s && R() < .7) { var d = door(s); if (startTask(p, s.type === 'shrine' ? 'pray' : 'play', d[0], d[1], 'exact', 8, { b: s.id })) return true; }
    return startTask(p, 'play', clamp(Math.floor(p.x + ri(-4, 4)), 1, W - 2), clamp(Math.floor(p.y + ri(-4, 4)), 1, H - 2), 'exact', 6, {});
  }

  function toolMult() { return 1 + Math.min(.4, S.stock.tools * .05); }
  function tryWork(p) {
    var j = p.job, d, t;
    if (stage(p) === 'teen' && j !== 'idle' && R() < .3) return false;
    if (j === 'farmer') {
      var farms = builtOf('farm').filter(function (b) { return b.crop >= 1; });
      var f = nearest(p, farms);
      if (f) { d = door(f); if (startTask(p, 'harvest', d[0], d[1], 'exact', 5, { b: f.id })) return true; }
      var fm = builtOf('farm').filter(function (b) { return b.crop < 1 && season() < 3; });
      f = nearest(p, fm);
      if (f) { d = door(f); if (startTask(p, 'tend', d[0], d[1], 'exact', 9, { b: f.id })) return true; }
      return doForage(p);
    }
    if (j === 'forager') return doForage(p);
    if (j === 'woodcutter') {
      t = nearestTile(p, S.tree, 60);
      if (t && startTask(p, 'chop', t[0], t[1], 'adj', 4.5 / p.sk.wood / toolMult(), { x: t[0], y: t[1] })) return true;
      return false;
    }
    if (j === 'miner') {
      t = nearestTile(p, S.rock, 70);
      if (t && startTask(p, 'mine', t[0], t[1], 'adj', 5.5 / p.sk.stone / toolMult(), { x: t[0], y: t[1] })) return true;
      return false;
    }
    if (j === 'builder') {
      var sites = S.bld.filter(function (b) { return b.prog < 1; });
      var s = nearest(p, sites);
      if (s) { d = door(s); var tx = s.x + Math.floor(s.w / 2), ty = s.y + s.h; if (startTask(p, 'build', tx, ty, 'exact', 25, { b: s.id })) return true; }
      t = nearestTile(p, S.tree, 60);
      if (t && S.stock.wood < 20 && startTask(p, 'chop', t[0], t[1], 'adj', 5 / p.sk.wood, { x: t[0], y: t[1] })) return true;
      return false;
    }
    if (j === 'fisher') {
      var fs = fishSpot(p);
      if (fs && startTask(p, 'fish', fs[0], fs[1], 'exact', 7 / p.sk.fish, { wx: fs[2], wy: fs[3] })) return true;
      return false;
    }
    if (j === 'healer') {
      var sick = S.people.filter(function (q) { return !q.dead && q.sick && q !== p; });
      var sq = nearest(p, sick);
      if (sq && startTask(p, 'treat', Math.floor(sq.x), Math.floor(sq.y), 'adj', 6, { q: sq.id })) return true;
      var hut = builtOf('healer')[0];
      if (hut && R() < .6) { d = door(hut); if (startTask(p, 'idle', d[0], d[1], 'exact', 5)) return true; }
      return doForage(p, true);
    }
    if (j === 'crafter') {
      var ws = builtOf('workshop')[0];
      if (ws && S.stock.wood >= 2 && S.stock.stone >= 1) { d = door(ws); if (startTask(p, 'craft', d[0], d[1], 'exact', 9 / p.sk.craft, { b: ws.id })) return true; }
      return false;
    }
    return false;
  }
  function doForage(p, herbsOnly) {
    var t = nearestTile(p, S.bush, 50);
    if (t && S.bush[idx(t[0], t[1])] > 0 && startTask(p, 'forage', t[0], t[1], 'exact', 3.5, { x: t[0], y: t[1], herbs: herbsOnly })) return true;
    return false;
  }

  function finish(p, a) {
    var d = a.d, i, b;
    switch (a.k) {
      case 'eat':
        if (S.stock.food >= 1) {
          S.stock.food -= 1; p.hunger = Math.min(100, p.hunger + 55); mod(p, 'good meal', 4, 80);
          if (R() < .12) say(p, 'happy', null, 3, true);
        } else if (R() < .5) say(p, 'famine');
        break;
      case 'eatbush': i = idx(a.tx, a.ty); if (S.bush[i] > 0) { S.bush[i]--; S.bushT[i] = 0; p.hunger = Math.min(100, p.hunger + 30); } break;
      case 'forage':
        i = idx(d.x, d.y);
        if (S.bush[i] > 0) {
          S.bush[i]--; S.bushT[i] = 0;
          if (d.herbs || R() < .3) S.stock.herbs = Math.min(storeCap().herbs, S.stock.herbs + 1);
          if (!d.herbs) S.stock.food = Math.min(storeCap().food, S.stock.food + 3);
        }
        if (R() < .15) say(p, 'workForage', null, 3, true);
        break;
      case 'chop':
        i = idx(d.x, d.y);
        if (S.tree[i] > 0) { S.tree[i]--; S.stock.wood = Math.min(storeCap().wood, S.stock.wood + 2); S.stock.tools = Math.max(0, S.stock.tools - .02); p.sk.wood = Math.min(2, p.sk.wood + .004); }
        if (R() < .12) say(p, 'workWood', null, 3, true);
        break;
      case 'mine':
        i = idx(d.x, d.y);
        if (S.rock[i] > 0) { S.rock[i]--; S.stock.stone = Math.min(storeCap().stone, S.stock.stone + 2); S.stock.tools = Math.max(0, S.stock.tools - .03); p.sk.stone = Math.min(2, p.sk.stone + .004); }
        if (R() < .12) say(p, 'workStone', null, 3, true);
        break;
      case 'fish':
        if (R() < .7 * Math.min(1.4, p.sk.fish + .3)) { S.stock.food = Math.min(storeCap().food, S.stock.food + 3); if (a.d.eat) p.hunger += 20; }
        if (p.hunger < 38 && S.stock.food < 1) p.hunger += 15;
        if (R() < .15) say(p, 'workFish', null, 3, true);
        break;
      case 'harvest':
        b = bById(d.b);
        if (b && b.crop >= 1) {
          var y = Math.round(14 * (.7 + p.sk.farm * .4));
          S.stock.food = Math.min(storeCap().food, S.stock.food + y); b.crop = 0;
          S.lastHarvest = S.t;
          if (R() < .3) say(p, 'workFarm', null, 3, true);
          S.stats.harvests = (S.stats.harvests || 0) + 1;
          if (S.stock.food > 55 && S.t - (S.lastCelebrate || -999) > DAY * 6) { S.lastCelebrate = S.t; say(p, 'harvest'); log('A good harvest fills the storehouse.', 'event'); }
        }
        break;
      case 'tend': b = bById(d.b); if (b) b.tended = Math.min(DAY * 2, b.tended + 25); if (R() < .15) say(p, 'workFarm', null, 3, true); break;
      case 'build': break;
      case 'craft':
        if (S.stock.wood >= 2 && S.stock.stone >= 1) { S.stock.wood -= 2; S.stock.stone -= 1; S.stock.tools = Math.min(storeCap().tools, S.stock.tools + 1); if (R() < .2) say(p, 'workCraft', null, 3, true); }
        break;
      case 'treat':
        var q = S.people.filter(function (z) { return z.id === d.q; })[0];
        if (q && !q.dead && q.sick) {
          var herb = S.stock.herbs >= 1;
          if (herb) S.stock.herbs -= 1;
          var chance = (herb ? .75 : .3) * (.5 + p.sk.heal * .5) * (builtOf('healer').length ? 1.2 : 1);
          if (R() < chance) { q.sick = false; q.health = Math.min(100, q.health + 25); say(q, 'healed', p); mod(q, 'was healed', 8, 120); log(p.name + ' nursed ' + q.name + ' back to health.', 'event'); }
          else if (R() < .3) say(p, 'workHeal', null, 3, true);
          p.sk.heal = Math.min(2, p.sk.heal + .01);
        }
        break;
      case 'chat':
        var o = S.people.filter(function (z) { return z.id === d.q; })[0];
        break;
      case 'pray': p.fun = Math.min(100, p.fun + 20); mod(p, 'prayed', 5, 120); if (R() < .5) say(p, 'pray', null, 4); break;
      case 'play': p.fun = Math.min(100, p.fun + 25); if (stage(p) === 'child' && R() < .5) say(p, 'child', null, 3, true); break;
    }
    p.act = null; p.path = null;
  }

  function runAct(p, dt) {
    var a = p.act, d = a.d, b;
    if (a.k === 'talk') {
      a.t += dt; if (a.t >= a.dur) { p.act = null; p.cd.chat = 10 + R() * 18; }
      return;
    }
    if (a.k === 'sleep') {
      if (a.ph === 0) {
        if (moveStep(p, dt)) { a.ph = 1; if (d.b) { p.inside = d.b; var bb = bById(d.b); if (bb) { var dd = door(bb); p.x = dd[0] + .5; p.y = dd[1] + .5; } } }
        else { a.st += dt; if (a.st > 40) { p.act = null; p.path = null; } }
        return;
      }
      p.sleeping = true;
      var cosy = d.b && !d.rest ? 2.4 : d.b ? 2.6 : 1.3;
      p.energy = Math.min(100, p.energy + cosy * dt);
      p.health = Math.min(100, p.health + (d.b ? .12 : .03) * dt * (p.sick ? .5 : 1));
      if (!p.sick && p.energy >= 99 || (!isNight() && p.energy > 86 && !d.rest) || (p.hunger < 8 && R() < .02) || (d.rest && !p.sick && p.health > 70)) wake(p);
      else if (p.health < 40 && p.sick) { /* stay */ }
      return;
    }
    if (a.ph === 0) {
      if (moveStep(p, dt)) {
        a.ph = 1; a.t = 0;
        if (a.k === 'chat') {
          var q = S.people.filter(function (z) { return z.id === d.q; })[0];
          if (!q || q.dead || q.inside || q.sleeping) { p.act = null; return; }
          if (Math.hypot(q.x - p.x, q.y - p.y) > 2.6) { p.act = null; p.cd.chat = 4; return; }
          q.act = { k: 'talk', ph: 1, t: 0, dur: 3.4, st: 0, d: {} }; q.path = null; p.face = q.x < p.x ? -1 : 1; q.face = -p.face;
          p.act = { k: 'talk', ph: 1, t: 0, dur: 3.4, st: 0, d: {} };
          interact(p, q);
          return;
        }
        if (a.k === 'warm' || a.k === 'play' || a.k === 'pray') { if (d.b) { b = bById(d.b); if (b) p.inside = (a.k === 'warm' ? b.id : null); } }
        if (a.k === 'eat' && d.sh) { /* at the door */ }
      } else { a.st += dt; if (a.st > 45) { p.act = null; p.path = null; } }
      return;
    }
    a.t += dt;
    if (a.k === 'warm') {
      p.warmth = Math.min(100, p.warmth + 3.2 * dt);
      if (p.warmth >= 92 || a.t > a.dur) { p.inside = null; if (d.b) { var hb = bById(d.b); if (hb) { var dh = door(hb); p.x = dh[0] + .5; p.y = dh[1] + .5; } } p.act = null; }
      return;
    }
    if (a.k === 'build') {
      b = bById(d.b);
      if (!b || b.prog >= 1) { p.act = null; return; }
      b.prog = Math.min(1, b.prog + dt / b.bt * (.5 + p.sk.build * .6) * toolMult());
      p.sk.build = Math.min(2, p.sk.build + .0004 * dt);
      if (R() < .004) say(p, 'workBuild', null, 3, true);
      if (b.prog >= 1) {
        b.prog = 1;
        log('A ' + b.type + ' is finished.', 'build');
        if (R() < .5) say(p, 'builtSee', null, 3, true);
        if (b.type === 'farm') b.crop = 0;
        assignHomes();
        p.act = null;
      } else if (a.t > a.dur) p.act = null;
      return;
    }
    if (a.k === 'idle') { if (a.t >= a.dur) p.act = null; return; }
    if (a.k === 'treat') { if (a.t >= a.dur) finish(p, a); return; }
    if (a.t >= a.dur) finish(p, a);
  }
  function wake(p) {
    p.sleeping = false;
    if (p.inside) { var b = bById(p.inside); if (b) { var d = door(b); p.x = d[0] + .5; p.y = d[1] + .5; } p.inside = null; }
    p.act = null; p.path = null;
    p.cd.speak = Math.min(p.cd.speak, 3);
  }

  /* ---------- homes & jobs ---------- */
  function assignHomes() {
    var homes = S.bld.filter(function (b) { return b.prog >= 1 && BT[b.type].cap > 0; });
    var occ = {}; homes.forEach(function (b) { occ[b.id] = 0; });
    S.people.forEach(function (p) { if (p.dead) return; if (p.home && occ[p.home] == null) p.home = null; if (p.home) occ[p.home]++; });
    S.people.slice().sort(function (a, b) { return b.age - a.age; }).forEach(function (p) {
      if (p.dead || p.home) return;
      var cand = null, other = null;
      var tryB = function (bid) { var bb = bById(bid); return bb && occ[bid] != null && occ[bid] < BT[bb.type].cap; };
      if (p.partner) { var pa = S.people.filter(function (z) { return z.id === p.partner; })[0]; if (pa && pa.home && tryB(pa.home)) cand = pa.home; }
      if (!cand) for (var i = 0; i < p.parents.length; i++) { var pr = S.people.filter(function (z) { return z.id === p.parents[i]; })[0]; if (pr && !pr.dead && pr.home && tryB(pr.home)) { cand = pr.home; break; } }
      if (!cand) {
        homes.sort(function (a, b) { return (BT[b.type].cap - occ[b.id]) - (BT[a.type].cap - occ[a.id]); });
        for (var j = 0; j < homes.length; j++) if (tryB(homes[j].id)) { cand = homes[j].id; break; }
      }
      if (cand) { p.home = cand; occ[cand]++; }
    });
  }
  function assignJobs() {
    var ppl = alive().filter(function (p) { return p.age >= 14; });
    var n = ppl.length, bf = S.bld.filter(function (b) { return b.prog < 1; }).length, sick = alive().filter(function (p) { return p.sick; }).length;
    var winter = season() === 3, farmsB = builtOf('farm').length;
    var needWood = S.stock.wood < 24 || (S.want && S.want.needs && S.want.needs.wood);
    var needStone = S.stock.stone < 20 || (S.want && S.want.needs && S.want.needs.stone);
    var want = {
      farmer: winter ? 0 : Math.min(Math.ceil(n * .45), Math.ceil(farmsB * 1.2)),
      forager: S.stock.food < n * 4 ? Math.ceil(n * .22) : 1,
      woodcutter: Math.max(1, Math.ceil(n * (winter ? .3 : .2)) + (needWood ? 1 : 0)),
      builder: bf ? Math.min(Math.ceil(n * .3), 1 + bf) : 0,
      healer: (sick || builtOf('healer').length) && n > 5 ? 1 : 0,
      miner: needStone ? Math.max(1, Math.ceil(n * .15)) : 0,
      fisher: S.stock.food < n * 6 ? Math.ceil(n * .15) : 0,
      crafter: builtOf('workshop').length && S.stock.tools < 8 ? 1 : 0
    };
    var order = ['farmer', 'forager', 'builder', 'healer', 'woodcutter', 'miner', 'fisher', 'crafter'];
    var cnt = {}; order.forEach(function (j) { cnt[j] = 0; });
    var free = [];
    ppl.forEach(function (p) {
      if (cnt[p.job] != null && cnt[p.job] < want[p.job]) cnt[p.job]++; else { if (p.job !== 'idle' && p.act && p.act.k !== 'idle') { /* switch after current task */ } p.job = 'idle'; free.push(p); }
    });
    var skillOf = { farmer: 'farm', forager: 'farm', woodcutter: 'wood', miner: 'stone', builder: 'build', fisher: 'fish', healer: 'heal', crafter: 'craft' };
    order.forEach(function (j) {
      while (cnt[j] < want[j] && free.length) {
        free.sort(function (a, b) { return b.sk[skillOf[j]] - a.sk[skillOf[j]]; });
        var p = free.shift(); p.job = j; cnt[j]++;
      }
    });
    free.forEach(function (p) { p.job = n > 3 ? 'woodcutter' : 'forager'; });
    alive().forEach(function (p) { if (p.age < 14) p.job = 'idle'; });
    S.jobCount = cnt;
  }

  /* ---------- planner ---------- */
  function afford(c) { for (var k in c) if (S.stock[k] < c[k]) return false; return true; }
  function plan() {
    var sites = S.bld.filter(function (b) { return b.prog < 1; }).length;
    var pop = alive().length, cap = capacity(), farms = S.bld.filter(function (b) { return b.type === 'farm'; }).length;
    var wants = [];
    var winter = season() === 3;
    if (cap < pop + 1) wants.push(S.stock.wood >= 16 && S.stock.stone >= 3 ? 'house' : 'tent');
    if (farms < Math.ceil(pop / 3.4) && !winter) wants.push('farm');
    if (!builtOf('storehouse').length && pop >= 6) wants.push('storehouse');
    if (cap < pop + 3 && pop >= 8) wants.push('house');
    if (!builtOf('well').length && pop >= 8) wants.push('well');
    if (!builtOf('healer').length && pop >= 10) wants.push('healer');
    if (!builtOf('workshop').length && pop >= 10) wants.push('workshop');
    if (!builtOf('shrine').length && pop >= 12) wants.push('shrine');
    if (!builtOf('hall').length && pop >= 14) wants.push('hall');
    if (pop >= 16 && builtOf('storehouse').length < 2) wants.push('storehouse');
    S.want = null;
    if (!wants.length) return;
    var type = wants[0];
    var cost = BT[type].cost;
    var needs = {};
    for (var k in cost) if (S.stock[k] < cost[k]) needs[k] = 1;
    S.want = { type: type, needs: needs, wait: Object.keys(needs).length > 0 };
    if (sites >= 2 || S.want.wait) return;
    var site = findSite(type);
    if (!site) { S.want.wait = true; S.want.noRoom = true; return; }
    for (k in cost) S.stock[k] -= cost[k];
    addBuilding(type, site[0], site[1], false);
    log('The town plans a new ' + type + '.', 'build');
    assignJobs();
  }

  /* ---------- weather, plants, fires ---------- */
  function pickWeather() {
    var s = season(), r = R(), t;
    if (s === 0) t = r < .5 ? 'clear' : r < .85 ? 'rain' : 'storm';
    else if (s === 1) t = r < .6 ? 'clear' : r < .8 ? 'heat' : r < .9 ? 'storm' : 'rain';
    else if (s === 2) t = r < .45 ? 'clear' : r < .85 ? 'rain' : 'storm';
    else t = r < .45 ? 'clear' : 'snow';
    S.w = { type: t, until: S.t + DAY * (.5 + R() * 1.3) };
  }
  function addFire(x, y, life) {
    if (!inb(x, y)) return;
    for (var i = 0; i < S.fires.length; i++) if (S.fires[i].x === x && S.fires[i].y === y) return;
    S.fires.push({ x: x, y: y, life: life || 8, age: 0 });
  }
  function updateWorld(dt) {
    // weather
    if (S.t >= S.w.until) pickWeather();
    var sn = season();
    var cold = S.w.type === 'snow' || (sn === 3 && temp() < 0);
    if (cold && sn >= 2) S.snow = Math.min(1, S.snow + dt * .008);
    else S.snow = Math.max(0, S.snow - dt * (sn === 0 ? .02 : .03));
    if (sn !== 3 && sn !== 2 && S.snow > 0) S.snow = Math.max(0, S.snow - dt * .02);
    if (sn === 1) S.snow = 0;
    // storms
    if (S.w.type === 'storm' && R() < dt * .06) {
      var lx = ri(3, W - 4), ly = ri(3, H - 4);
      S.flash.push({ x: lx, y: ly, t: .5 });
      var hit = false;
      S.people.forEach(function (p) { if (!p.dead && !p.inside && Math.hypot(p.x - lx - .5, p.y - ly - .5) < 1.2) { p.health -= 55; hit = true; } });
      if (S.tree[idx(lx, ly)] || S.grid[idx(lx, ly)]) { if (R() < .6) addFire(lx, ly, 9); }
    }
    // crops
    var seasonMul = [.8, 1, .7, 0][sn], wm = { clear: 1, rain: 1.3, storm: .8, snow: 0, heat: .5 }[S.w.type];
    S.bld.forEach(function (b) {
      if (b.type === 'farm' && b.prog >= 1) {
        if (sn === 3) { b.crop = 0; }
        else {
          var tend = b.tended > 0 ? 1.4 : 1;
          if (b.tended > 0) b.tended -= dt;
          b.crop = Math.min(1, b.crop + dt / (DAY * 3) * seasonMul * wm * tend);
        }
      }
    });
    // bushes regrow
    if (sn !== 3 && S.t - (S.lastBush || 0) > 4) {
      S.lastBush = S.t;
      for (var i = 0; i < S.bush.length; i++) if (S.bushMax[i] > 0 && S.bush[i] < 3) {
        S.bushT[i] += 4; if (S.bushT[i] > 70 && S.bush[i] < 3) { S.bush[i]++; S.bushT[i] = 0; }
      }
    }
    // fires
    for (var f = S.fires.length - 1; f >= 0; f--) {
      var fr = S.fires[f]; fr.age += dt; fr.life -= dt * (S.w.type === 'rain' || S.w.type === 'storm' ? 3 : 1);
      var fi = idx(fr.x, fr.y);
      if (S.tree[fi] && fr.age > 2) S.tree[fi] = 0;
      var bid = S.grid[fi];
      if (bid) { var fb = bById(bid); if (fb) { fb.hp -= 9 * dt; if (fb.hp <= 0) { log('A ' + fb.type + ' burned down.', 'disaster'); removeBuilding(fb); } } }
      S.people.forEach(function (p) { if (!p.dead && !p.inside && Math.abs(p.x - fr.x - .5) < .9 && Math.abs(p.y - fr.y - .5) < .9) { p.health -= 22 * dt; if (R() < dt * .5) say(p, 'fireSee'); } });
      if (R() < dt * .35) {
        var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]][ri(0, 3)], nx = fr.x + nb[0], ny = fr.y + nb[1];
        if (inb(nx, ny) && (S.tree[idx(nx, ny)] || S.grid[idx(nx, ny)]) && S.w.type !== 'rain') addFire(nx, ny, 8);
      }
      if (fr.life <= 0) S.fires.splice(f, 1);
    }
    for (var q = S.flash.length - 1; q >= 0; q--) { S.flash[q].t -= dt; if (S.flash[q].t <= 0) S.flash.splice(q, 1); }
    // fuel
    if (temp() < 8) {
      var burn = (builtOf('campfire').length * .012 + S.people.filter(function (p) { return p.inside; }).length * .004) * dt;
      S.stock.wood = Math.max(0, S.stock.wood - burn);
    }
    // later events
    for (var l = S.later.length - 1; l >= 0; l--) if (S.t >= S.later[l].t) { var fn = S.later[l].fn; S.later.splice(l, 1); try { fn(); } catch (e) { } }
    // caps
    var cp = storeCap(); for (var k in cp) if (S.stock[k] > cp[k]) S.stock[k] = cp[k];
  }

  /* ---------- per person ---------- */
  function updatePerson(p, dt) {
    if (p.dead) return;
    var ageSec = S.set.fast ? 480 : 1920;
    p.age += dt / ageSec;
    var T = temp(), st = stage(p);
    var inShelter = shelterAt(p);
    // needs
    p.hunger = clamp(p.hunger - dt * (p.sleeping ? .5 : 1.05) * (st === 'child' ? 1.1 : 1), 0, 100);
    if (!p.sleeping) p.energy = clamp(p.energy - dt * (.45 + (p.act && ['chop', 'mine', 'build', 'harvest'].indexOf(p.act.k) >= 0 ? .25 : 0) + (S.w.type === 'heat' ? .15 : 0)), 0, 100);
    p.social = clamp(p.social - dt * (.4 + (p.sleeping ? -.1 : 0)), 0, 100);
    p.fun = clamp(p.fun - dt * .17, 0, 100);
    if (inShelter) p.warmth = clamp(p.warmth + dt * 2, 0, 100);
    else if (T < 8) p.warmth = clamp(p.warmth - dt * (8 - T) * .06 * (p.sleeping ? 1.3 : 1), 0, 100);
    else p.warmth = clamp(p.warmth + dt * .8, 0, 100);
    if (p.hunger <= 0) p.health -= dt * .6;
    if (p.warmth <= 0) p.health -= dt * .5;
    if (p.sick) { p.health -= dt * .06; if (R() < dt * (inShelter && p.hunger > 30 ? .0035 : .0008)) { p.sick = false; say(p, 'healed'); } }
    else if (p.health < 100 && p.hunger > 30 && p.warmth > 30) p.health = Math.min(100, p.health + dt * .06);
    // mods
    var mv = 0;
    for (var i = p.mods.length - 1; i >= 0; i--) { p.mods[i].t -= dt; if (p.mods[i].t <= 0) p.mods.splice(i, 1); else mv += p.mods[i].v; }
    var base = (p.hunger * 1.2 + p.energy + p.warmth + p.social * 1.1 + p.fun * .8) / 5.1;
    if (p.sleeping && !p.inside) base -= 8;
    if (p.sick) base -= 15;
    if (p.traits.indexOf('gloomy') >= 0) base -= 6;
    if (p.traits.indexOf('romantic') >= 0 && p.partner) base += 4;
    p.mood = clamp(base + mv, 0, 100);
    if (p.confessCd > 0) p.confessCd -= dt;
    // speech
    if (p.bubble) { p.bubble.t -= dt; if (p.bubble.t <= 0) p.bubble = null; }
    p.cd.speak -= dt; p.cd.chat -= dt;
    if (p.cd.speak <= 0) {
      p.cd.speak = (9 + R() * 16) / S.set.chatter;
      if (!p.bubble && !p.sleeping && !p.inside) ambient(p);
      else if (p.sleeping && R() < .15) say(p, 'sleep', null, 3, true);
    }
    // death & illness
    if (p.age > 60) { var h = 7.5e-7 * (480 / ageSec) * (p.age - 60) * (p.age - 60); if (R() < h * dt) { die(p, 'of old age'); return; } }
    if (p.health <= 0) { die(p, p.hunger <= 0 ? 'of hunger' : p.warmth <= 0 ? 'of cold' : p.sick ? 'of illness' : 'of injuries'); return; }
    // pregnancy
    if (p.preg && S.t - p.preg.t0 > 100) giveBirth(p);
    // partner drift
    if (p.partner) {
      var pa = S.people.filter(function (z) { return z.id === p.partner; })[0];
      if (!pa || pa.dead) p.partner = null;
      else {
        var r = fe(p, pa), r2 = fe(pa, p);
        if (!p.spouse) { r.rom -= dt * .012; }
        if (!p.spouse && r.rom < 22 && r2.rom < 40 && S.t - p.partnerSince > DAY * 2 && p.id < pa.id) {
          p.partner = null; pa.partner = null; p.spouse = pa.spouse = false;
          say(p, 'breakup', pa, 6); mod(p, 'breakup', -20, 220); mod(pa, 'breakup', -22, 220);
          log(p.name + ' and ' + pa.name + ' broke up.', 'love');
        } else if (!p.spouse && !pa.spouse && r.rom > 58 && r2.rom > 58 && r.aff > 50 && S.t - p.partnerSince > DAY * 2 && p.id < pa.id && R() < dt * .03) {
          say(p, 'propose', pa, 6);
          later(2.5, function () { if (!p.dead && !pa.dead) { say(pa, 'wed', p, 6); p.spouse = pa.spouse = true; S.stats.weddings++; log(p.name + ' and ' + pa.name + ' got married.', 'love'); mod(p, 'wedding', 30, 300); mod(pa, 'wedding', 30, 300); } });
        }
      }
    }
    if (p.act) runAct(p, dt); else if (!p.sleeping) { p.decideT = (p.decideT || 0) - dt; if (p.decideT <= 0) { p.decideT = .3 + R() * .4; decide(p); } }
    if (p.act == null && p.sleeping) p.sleeping = false;
  }
  function ambient(p) {
    var T = temp(), st = stage(p), r = R(), s = season(), cats = [];
    if (p.hunger < 40) cats.push('hungry', 'hungry');
    if (p.energy < 30) cats.push('tired', 'tired');
    if (p.warmth < 45 && T < 8) cats.push('cold', 'cold');
    if (T > 28) cats.push('hot');
    if (p.sick) cats.push('sick', 'sick');
    if (S.w.type === 'rain') cats.push('rain'); if (S.w.type === 'storm') cats.push('storm'); if (S.w.type === 'snow') cats.push('snow'); if (S.w.type === 'heat') cats.push('heat');
    if (p.mood > 75) cats.push('happy'); if (p.mood < 30) cats.push('sad'); if (p.mood < 20) cats.push('angry');
    cats.push(['spring', 'summer', 'autumn', 'winter'][s]);
    p.traits.forEach(function (t) { cats.push(t); });
    if (st === 'child') cats.push('child', 'child', 'school');
    if (st === 'elder') cats.push('elder', 'elder', 'nostalgia');
    if (isNight()) cats.push('night', 'star');
    if (p.act) { var m = { chop: 'workWood', mine: 'workStone', build: 'workBuild', harvest: 'workFarm', tend: 'workFarm', fish: 'workFish', forage: 'workForage', treat: 'workHeal', craft: 'workCraft', pray: 'pray' }[p.act.k]; if (m) cats.push(m, m); }
    if (p.awk > S.t) cats.push('awkward', 'awkward');
    if (p.partner) cats.push('romantic');
    if (S.stock.food < 6 && alive().length > 4) cats.push('famine');
    cats.push('chat', 'nostalgia');
    var cat = cats[Math.floor(R() * cats.length)];
    say(p, cat, null, 4, S.set.bubbles === false ? false : false);
  }
  function die(p, why) {
    if (p.dead) return;
    p.dead = true; p.sleeping = false; p.inside = null; S.stats.deaths++;
    var g = [Math.floor(p.x), Math.floor(p.y)];
    var spots = [];
    for (var y = 3; y < 14; y++) for (var x = 2; x < 12; x++) if (walkable(x, y) && !S.graves.some(function (gr) { return gr.x === x && gr.y === y; })) spots.push([x, y]);
    if (spots.length) g = spots[Math.floor(Math.min(spots.length - 1, S.graves.length * 1.0))] || spots[0];
    S.graves.push({ x: g[0], y: g[1], name: p.name, age: Math.floor(p.age), why: why, d: day() });
    log(p.name + ' died ' + why + ' at ' + Math.floor(p.age) + '.', 'death');
    if (p.partner) { var pa = S.people.filter(function (z) { return z.id === p.partner; })[0]; if (pa) { pa.partner = null; pa.spouse = false; } }
    S.people.forEach(function (q) {
      if (q.dead || q === p) return;
      var r = fe(q, p), kin = related(q, p) || q.partner === p.id;
      if (r.aff > 35 || kin) {
        mod(q, 'grieving ' + p.name, -(kin ? 30 : 16), 260);
        if (Math.hypot(q.x - p.x, q.y - p.y) < 14 && R() < .7) later(ri(1, 4), function () { say(q, R() < .5 ? 'deathWitness' : 'grief', p, 6); });
      }
    });
    S.people = S.people.filter(function (z) { return z !== p || false; });
    S.deadList = S.deadList || []; S.deadList.push({ name: p.name, age: Math.floor(p.age), why: why });
    // remove references lazily
  }
  function giveBirth(m) {
    var f = S.people.filter(function (z) { return z.id === m.preg.by; })[0];
    var traits = [];
    [m, f].forEach(function (par) { if (par && par.traits.length) { var t = pick(par.traits); if (traits.indexOf(t) < 0 && R() < .8) traits.push(t); } });
    var g = R() < .5 ? 'm' : 'f';
    var b = mkPerson({ g: g, age: 0, traits: traits, parents: f ? [m.id, f.id] : [m.id], x: m.x, y: m.y });
    b.hunger = 80; b.energy = 80; b.home = m.home;
    m.kids.push(b.id); if (f) f.kids.push(b.id);
    m.preg = null; S.stats.births++;
    say(m, 'birth', f, 6); if (f) later(1.5, function () { say(f, 'birth', m, 6); });
    log(m.name + (f ? ' and ' + f.name : '') + ' welcomed a baby named ' + b.name + '.', 'birth');
    mod(m, 'new baby', 20, 300); if (f) mod(f, 'new baby', 20, 300);
    S.people.forEach(function (q) { if (!q.dead && q !== m && q !== b && Math.hypot(q.x - m.x, q.y - m.y) < 12 && R() < .35) later(ri(2, 5), function () { say(q, 'praise', m, 4); }); });
    assignHomes();
  }
  function dailyEvents() {
    var pop = alive().length, cap = capacity();
    S.people.forEach(function (p) {
      if (p.dead || p.g !== 'f' || !p.partner || p.preg || p.age < 18 || p.age > 42) return;
      var f = S.people.filter(function (z) { return z.id === p.partner; })[0];
      if (!f || f.dead || f.g !== 'm' || f.age < 18) return;
      if (pop >= cap + 1 || S.stock.food < pop * 2.5) return;
      if (p.hunger < 30 || p.sick) return;
      if (R() < (p.spouse ? .4 : .18)) {
        p.preg = { t0: S.t, by: f.id };
        say(p, 'pregnant', f, 5);
        log(p.name + ' is expecting a baby.', 'birth');
      }
    });
    // wandering settlers if the town is tiny
    if (cap > pop + 1 && (pop < 5 ? R() < .6 : S.stock.food > pop * 7 && R() < .22)) settler();
    // season change
    var s = season();
    if (s !== S.lastSeason) {
      S.lastSeason = s;
      log(SEAS[s] + ' begins. Year ' + year() + '.', 'season');
      if (s === 3) alive().forEach(function (p) { if (R() < .4) say(p, 'winter'); });
    }
    // illness roll
    var well = builtOf('well').length ? .6 : 1;
    alive().forEach(function (p) {
      if (p.sick) return;
      var risk = .02 * well * (1 + (p.warmth < 40 ? 1.5 : 0) + (p.hunger < 30 ? 1.5 : 0) + (p.age > 60 ? 1 : 0) + (S.w.type === 'rain' || S.w.type === 'snow' ? .4 : 0));
      if (R() < risk) { p.sick = true; log(p.name + ' fell ill.', 'illness'); say(p, 'sick'); }
    });
    // famine warning
    if (S.stock.food < pop * 2 && pop > 3) log('Food is running low in town.', 'warn');
  }
  function settler(x, y) {
    var p = mkPerson({ age: ri(18, 40), x: x != null ? x : 1.5, y: y != null ? y : CY + .5 });
    p.hunger = 50; p.energy = 55; p.social = 60;
    say(p, 'arrive');
    log(p.name + ' arrived looking for a home.', 'event');
    var q = pick(alive().filter(function (z) { return z !== p; }));
    if (q) later(3, function () { say(q, 'welcome', p); });
    assignHomes(); assignJobs();
    return p;
  }

  /* ---------- main step ---------- */
  function step(dt) {
    S.t += dt;
    updateWorld(dt);
    var i, ppl = S.people.slice();
    for (i = 0; i < ppl.length; i++) updatePerson(ppl[i], dt);
    var tm = S.timers;
    tm.plan -= dt; tm.jobs -= dt; tm.home -= dt;
    if (tm.plan <= 0) { tm.plan = 5; plan(); }
    if (tm.jobs <= 0) { tm.jobs = 7; assignJobs(); }
    if (tm.home <= 0) { tm.home = 9; assignHomes(); }
    var d = day();
    if (d !== S.lastDay) { S.lastDay = d; dailyEvents(); }
  }

  /* ---------- god powers ---------- */
  function personAt(x, y, r) {
    var best = null, bd = r || 1.6;
    S.people.forEach(function (p) { if (p.dead || p.inside) return; var d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  function witnesses(x, y, cat, rad, from) {
    S.people.forEach(function (q) {
      if (q.dead || q === from || q.inside) return;
      if (Math.hypot(q.x - x, q.y - y) < rad && R() < .5) later(ri(1, 3), function () { say(q, cat, null, 4); });
    });
  }
  function power(name, x, y, target) {
    var p = target || personAt(x, y), r;
    switch (name) {
      case 'bless':
        if (!p) return 'Tap a person.';
        p.health = 100; p.sick = false; p.hunger = Math.min(100, p.hunger + 30); p.energy = Math.min(100, p.energy + 30);
        mod(p, 'blessed', 25, 240); say(p, 'blessed'); witnesses(p.x, p.y, 'miracle', 8, p);
        log(p.name + ' was blessed.', 'god'); return null;
      case 'curse':
        if (!p) return 'Tap a person.';
        p.health = Math.max(6, p.health - 30); mod(p, 'cursed', -26, 240); if (R() < .5) p.sick = true; say(p, 'cursed');
        witnesses(p.x, p.y, 'smiteSee', 8, p); log(p.name + ' was cursed.', 'god'); return null;
      case 'heal':
        if (!p) return 'Tap a person.';
        p.health = 100; p.sick = false; mod(p, 'healed by a god', 12, 200); say(p, 'healed'); log(p.name + ' was healed.', 'god'); return null;
      case 'smite':
        S.flash.push({ x: Math.floor(x), y: Math.floor(y), t: .6 });
        addFire(Math.floor(x), Math.floor(y), 5);
        if (p) { p.health -= 75; say(p, 'cursed', null, 3); log(p.name + ' was struck by lightning.', 'god'); }
        witnesses(x, y, 'smiteSee', 9, p); return null;
      case 'rain': S.w = { type: 'rain', until: S.t + DAY }; log('Rain falls over the town.', 'god'); return null;
      case 'sun': S.w = { type: 'clear', until: S.t + DAY }; S.fires.length = 0; log('The sun breaks through.', 'god'); return null;
      case 'harvest':
        S.bld.forEach(function (b) { if (b.type === 'farm' && b.prog >= 1 && season() < 3) b.crop = 1; });
        S.stock.food = Math.min(storeCap().food, S.stock.food + 12);
        alive().forEach(function (q) { if (R() < .5) say(q, 'miracle'); });
        log('A miracle harvest ripens the fields.', 'god'); return null;
      case 'settler': settler(); return null;
      case 'food':
        S.stock.food = Math.min(storeCap().food, S.stock.food + 30); S.crate = { x: x, y: y, t: 2 };
        alive().forEach(function (q) { if (R() < .3) say(q, 'thanks'); });
        log('Food falls from the sky.', 'god'); return null;
      case 'fire': addFire(Math.floor(x), Math.floor(y), 9); witnesses(x, y, 'fireSee', 10); log('A fire started.', 'god'); return null;
      case 'meteor':
        var mx = Math.floor(x), my = Math.floor(y);
        S.flash.push({ x: mx, y: my, t: 1.2, big: 1 });
        S.people.forEach(function (q) { if (!q.dead && Math.hypot(q.x - mx - .5, q.y - my - .5) < 3) q.health -= 120; });
        S.bld.slice().forEach(function (b) { if (Math.hypot(b.x + b.w / 2 - mx, b.y + b.h / 2 - my) < 3.6) removeBuilding(b); });
        for (var j = -3; j <= 3; j++) for (var i = -3; i <= 3; i++) if (inb(mx + i, my + j) && i * i + j * j <= 9) { var k = idx(mx + i, my + j); S.tree[k] = 0; if (!S.terr[k]) S.rock[k] = (i * i + j * j > 5 && R() < .3) ? 2 : 0; if (i * i + j * j < 6 && R() < .5) addFire(mx + i, my + j, 6); }
        witnesses(x, y, 'meteorSee', 16); log('A meteor hit the ground.', 'god'); return null;
      case 'cupid':
        if (!p) return 'Tap a person.';
        if (!S.cupid || S.cupid.dead) { S.cupid = p; return 'Now tap the second person.'; }
        var a = S.cupid, b2 = p; S.cupid = null;
        if (a === b2) return 'Pick two different people.';
        var ra = fe(a, b2), rb = fe(b2, a);
        ra.met = rb.met = true; ra.aff = Math.max(ra.aff, 50); rb.aff = Math.max(rb.aff, 50);
        if (attracted(a, b2) && attracted(b2, a) && kinOK(a, b2)) { ra.rom = Math.max(ra.rom, 62); rb.rom = Math.max(rb.rom, 62); log('Cupid nudged ' + a.name + ' and ' + b2.name + ' together.', 'god'); say(a, 'flirt', b2); return null; }
        log('Cupid made ' + a.name + ' and ' + b2.name + ' close friends. Love will not take here.', 'god'); say(a, 'friend', b2); return null;
    }
    return null;
  }

  /* ---------- save / load ---------- */
  function serialize() {
    var o = {};
    for (var k in S) {
      var v = S[k];
      if (v instanceof Uint8Array || v instanceof Float32Array || v instanceof Int16Array) o[k] = { _ta: v.constructor.name, d: Array.prototype.slice.call(v) };
      else if (k === 'later' || k === 'cupid' || k === 'flash') continue;
      else o[k] = v;
    }
    o.people = S.people.map(function (p) { var c = Object.assign({}, p); c.act = null; c.path = null; c.bubble = null; return c; });
    return JSON.stringify(o);
  }
  function load(json) {
    var o = JSON.parse(json);
    var arr = { Uint8Array: Uint8Array, Float32Array: Float32Array, Int16Array: Int16Array };
    for (var k in o) if (o[k] && o[k]._ta) o[k] = new arr[o[k]._ta](o[k].d);
    o.later = []; o.flash = []; o.cupid = null; if (!o.bushMax) o.bushMax = new Uint8Array(o.bush);
    o.people.forEach(function (p) { p.lastTalk = p.lastTalk || {}; p.recent = p.recent || []; p.inside = p.inside || null; p.cd = p.cd || { speak: 5, chat: 3 }; });
    S = o;
    return S;
  }

  return {
    get S() { return S; }, W: W, H: H, DAY: DAY, CX: CX, CY: CY, BT: BT, SEAS: SEAS, JOBC: JOBC,
    newGame: newGame, step: step, power: power, serialize: serialize, load: load, label: label, fe: fe, stage: stage,
    day: day, hour: hour, season: season, year: year, temp: temp, isNight: isNight, alive: alive, capacity: capacity,
    personAt: personAt, bById: bById, door: door, builtOf: builtOf, storeCap: storeCap, attracted: attracted, say: say, confess: confess, interact: interact, mkPerson: mkPerson,
    settler: settler, dailyEvents: dailyEvents, assignJobs: assignJobs
  };
})();

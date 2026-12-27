/* Tiny Town view: pixel-art canvas, input, dock and sheets (styled like Tiny Gods). */
(function () {
  'use strict';
  var W = TT.W, H = TT.H, TS = 16, KEY = 'tinytown-save-1';
  var FONT = '"Pixelify Sans",ui-monospace,Menlo,Consolas,monospace';
  var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  var stageEl = document.getElementById('stage');
  var cam = { x: W * TS / 2, y: H * TS / 2, z: 1 }, cw = 300, ch = 300, dpr = 1;
  var speed = 1, tool = 'look', sel = null, follow = null, tab = null, feedAll = true, confirmNew = false;
  var S, lastFeedLen = 0;
  var variation = new Float32Array(W * H);
  for (var vi = 0; vi < variation.length; vi++) variation[vi] = Math.random();
  var $ = function (id) { return document.getElementById(id); };

  function start() {
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) { }
    if (saved) { try { TT.load(saved); } catch (e) { TT.newGame(); } } else TT.newGame();
    S = TT.S; lastFeedLen = S.feed.length;
    resize(); fitCam(); buildTools(); updateHud();
    toast('A small group settles by a campfire.', 'good');
    requestAnimationFrame(loop);
  }

  /* ---------- toasts ---------- */
  var KMAP = { love: 'love', death: 'bad', disaster: 'bad', warn: 'bad', illness: 'bad', build: 'good', birth: 'good', god: 'war', season: '', event: '' };
  function toast(text, cls) {
    var box = $('toasts');
    var d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.textContent = text; box.appendChild(d);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 5500);
  }

  /* ---------- sizing & camera ---------- */
  function resize() {
    var r = stageEl.getBoundingClientRect();
    cw = Math.max(200, r.width); ch = Math.max(200, r.height); dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  }
  function zmin() { return Math.max(cw / (W * TS), ch / (H * TS)); }
  function fitCam() { cam.z = Math.max(zmin(), cw / (24 * TS)); cam.x = 30 * TS; cam.y = 22 * TS; clampCam(); }
  function clampCam() {
    cam.z = Math.max(zmin(), Math.min(4, cam.z));
    var hw = cw / 2 / cam.z, hh = ch / 2 / cam.z;
    cam.x = Math.max(hw, Math.min(W * TS - hw, cam.x));
    cam.y = Math.max(hh, Math.min(H * TS - hh, cam.y));
  }
  function toWorld(sx, sy) { return [(sx - cw / 2) / cam.z + cam.x, (sy - ch / 2) / cam.z + cam.y]; }
  function toScreen(wx, wy) { return [(wx - cam.x) * cam.z + cw / 2, (wy - cam.y) * cam.z + ch / 2]; }
  window.addEventListener('resize', function () { resize(); clampCam(); });
  if (window.ResizeObserver) new ResizeObserver(function () { resize(); clampCam(); }).observe(stageEl);

  /* ---------- input ---------- */
  var ptrs = {}, dragMoved = false, startPos = null, pinch0 = null;
  cv.addEventListener('pointerdown', function (e) {
    cv.setPointerCapture(e.pointerId);
    ptrs[e.pointerId] = { x: e.offsetX, y: e.offsetY };
    startPos = { x: e.offsetX, y: e.offsetY }; dragMoved = false;
    if (Object.keys(ptrs).length === 2) pinch0 = { d: dist2(), z: cam.z };
  });
  function dist2() { var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  cv.addEventListener('pointermove', function (e) {
    var p = ptrs[e.pointerId]; if (!p) return;
    if (Object.keys(ptrs).length === 2 && pinch0) { p.x = e.offsetX; p.y = e.offsetY; cam.z = pinch0.z * dist2() / pinch0.d; clampCam(); dragMoved = true; return; }
    var dx = e.offsetX - p.x, dy = e.offsetY - p.y;
    if (!dragMoved && Math.hypot(e.offsetX - startPos.x, e.offsetY - startPos.y) < 7) return;
    dragMoved = true; follow = null;
    cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam();
    p.x = e.offsetX; p.y = e.offsetY;
  });
  cv.addEventListener('pointerup', function (e) {
    var had = ptrs[e.pointerId]; delete ptrs[e.pointerId]; pinch0 = null;
    if (had && !dragMoved && Object.keys(ptrs).length === 0) tap(e.offsetX, e.offsetY);
  });
  cv.addEventListener('pointercancel', function (e) { delete ptrs[e.pointerId]; pinch0 = null; });
  cv.addEventListener('wheel', function (e) {
    e.preventDefault(); var w0 = toWorld(e.offsetX, e.offsetY);
    cam.z *= e.deltaY < 0 ? 1.12 : .89; clampCam();
    var w1 = toWorld(e.offsetX, e.offsetY); cam.x += w0[0] - w1[0]; cam.y += w0[1] - w1[1]; clampCam();
  }, { passive: false });

  function tap(sx, sy) {
    var w = toWorld(sx, sy), tx = w[0] / TS, ty = w[1] / TS;
    var rad = Math.max(1.1, 14 / cam.z / TS);
    var p = TT.personAt(tx, ty - .3, rad);
    closeSheet();
    if (tool === 'look') { if (p) { sel = p; renderCard(); } else { sel = null; $('card').hidden = true; } return; }
    var msg = TT.power(tool, tx, ty, p);
    if (msg) toast(msg);
    if (tool === 'cupid' && p) { sel = p; renderCard(); }
    updateHud();
  }

  /* ---------- pixel icons for the dock ---------- */
  var TOOLS = [
    ['look', 'Look', 0, 'Tap a person to see how they feel.'], ['bless', 'Bless', 0, 'Tap a person to bless them.'], ['curse', 'Curse', 0, 'Tap a person to curse them.'],
    ['heal', 'Heal', 0, 'Tap a person to heal them.'], ['smite', 'Smite', 0, 'Tap anywhere to strike lightning.'], ['cupid', 'Cupid', 0, 'Tap two people to match them.'],
    ['fire', 'Fire', 0, 'Tap to start a fire.'], ['meteor', 'Meteor', 0, 'Tap to drop a meteor.'],
    ['rain', 'Rain', 1], ['sun', 'Sun', 1], ['harvest', 'Harvest', 1], ['food', 'Food', 1], ['settler', 'Settler', 1]
  ];
  function icon(id) {
    var c = document.createElement('canvas'); c.width = 40; c.height = 40; var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.scale(2, 2);
    var R = function (x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); };
    R(0, 0, 20, 20, '#2a3640');
    if (id === 'look') { R(2, 7, 16, 6, '#cfd6dc'); R(4, 6, 12, 1, '#cfd6dc'); R(4, 13, 12, 1, '#cfd6dc'); R(8, 6, 4, 8, '#2a6ab0'); R(9, 8, 2, 4, '#0d1317'); }
    else if (id === 'bless') { R(8, 3, 4, 14, '#ffe58a'); R(3, 8, 14, 4, '#ffe58a'); R(9, 4, 2, 12, '#fff6c8'); R(4, 9, 12, 2, '#fff6c8'); }
    else if (id === 'curse') { R(5, 4, 10, 9, '#cfc6e8'); R(7, 7, 2, 2, '#2a1a3a'); R(11, 7, 2, 2, '#2a1a3a'); R(8, 11, 4, 2, '#2a1a3a'); R(6, 13, 8, 3, '#cfc6e8'); R(2, 2, 3, 3, '#9a4fd0'); R(15, 3, 3, 3, '#9a4fd0'); }
    else if (id === 'heal') { R(7, 3, 6, 14, '#e8eef2'); R(3, 7, 14, 6, '#e8eef2'); R(8, 4, 4, 12, '#4fd06a'); R(4, 8, 12, 4, '#4fd06a'); }
    else if (id === 'smite') { R(10, 1, 5, 4, '#ffe34a'); R(8, 5, 5, 4, '#ffe34a'); R(6, 9, 8, 3, '#ffe34a'); R(9, 12, 4, 3, '#ffe34a'); R(8, 15, 3, 3, '#fff6b0'); }
    else if (id === 'cupid') { R(3, 4, 5, 5, '#e5486a'); R(12, 4, 5, 5, '#e5486a'); R(3, 8, 14, 3, '#e5486a'); R(5, 11, 10, 3, '#e5486a'); R(8, 14, 4, 3, '#e5486a'); R(5, 5, 2, 2, '#ff9ab0'); }
    else if (id === 'fire') { R(4, 12, 12, 5, '#e5701f'); R(6, 8, 8, 6, '#ff9a2e'); R(8, 4, 4, 6, '#ffd23a'); R(9, 11, 2, 4, '#fff2a0'); }
    else if (id === 'meteor') { R(6, 9, 9, 9, '#ff7a2a'); R(8, 7, 7, 7, '#ffd24a'); R(3, 2, 2, 2, '#ffb84a'); R(5, 4, 2, 2, '#ffb84a'); R(7, 6, 2, 2, '#ffb84a'); }
    else if (id === 'rain') { R(3, 4, 14, 6, '#9fb2c2'); R(5, 3, 10, 2, '#9fb2c2'); R(4, 12, 2, 3, '#4a90c8'); R(9, 13, 2, 4, '#4a90c8'); R(14, 12, 2, 3, '#4a90c8'); }
    else if (id === 'sun') { R(6, 6, 8, 8, '#ffd24a'); R(9, 1, 2, 3, '#ffd24a'); R(9, 16, 2, 3, '#ffd24a'); R(1, 9, 3, 2, '#ffd24a'); R(16, 9, 3, 2, '#ffd24a'); R(3, 3, 2, 2, '#ffd24a'); R(15, 3, 2, 2, '#ffd24a'); R(3, 15, 2, 2, '#ffd24a'); R(15, 15, 2, 2, '#ffd24a'); }
    else if (id === 'harvest') { R(9, 3, 2, 14, '#c9a64a'); R(6, 4, 3, 3, '#e8c85a'); R(11, 4, 3, 3, '#e8c85a'); R(6, 8, 3, 3, '#e8c85a'); R(11, 8, 3, 3, '#e8c85a'); R(9, 1, 2, 3, '#e8c85a'); }
    else if (id === 'food') { R(3, 8, 14, 9, '#b8843c'); R(3, 11, 14, 2, '#8a5d24'); R(6, 4, 3, 4, '#d6334a'); R(11, 5, 3, 3, '#d6334a'); R(7, 3, 1, 2, '#2f7a3c'); }
    else if (id === 'settler') { R(8, 3, 4, 4, '#e0ac7e'); R(8, 2, 4, 2, '#4a2c17'); R(7, 7, 6, 6, '#6aa84f'); R(7, 13, 2, 4, '#3a3f52'); R(11, 13, 2, 4, '#3a3f52'); R(14, 8, 2, 8, '#7a5230'); }
    return c;
  }
  function buildTools() {
    var box = $('tools'); box.innerHTML = '';
    TOOLS.forEach(function (t) {
      var b = document.createElement('button'); b.className = 'tool' + (t[2] ? ' inst' : '') + (t[0] === tool ? ' on' : ''); b.id = 'tool-' + t[0];
      b.appendChild(icon(t[0])); var s = document.createElement('span'); s.textContent = t[1]; b.appendChild(s);
      b.onclick = function () {
        if (t[2]) { var m = TT.power(t[0], TT.CX, TT.CY); if (m) toast(m); updateHud(); return; }
        tool = t[0]; toast(t[3]);
        TOOLS.forEach(function (u) { var el = $('tool-' + u[0]); if (el) el.classList.toggle('on', u[0] === tool); });
        if (tool !== 'look') { sel = null; $('card').hidden = true; }
      };
      box.appendChild(b);
    });
  }
  [0, 1, 2, 4].forEach(function (v) {
    $('sp' + v).onclick = function () { speed = v; [0, 1, 2, 4].forEach(function (u) { $('sp' + u).classList.toggle('on', u === speed); }); };
  });

  /* ---------- HUD ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var WXN = { clear: 'Clear', rain: 'Rain', storm: 'Storm', snow: 'Snow', heat: 'Heatwave' };
  function updateHud() {
    var h = TT.hour(), pop = TT.alive();
    $('hDate').textContent = TT.SEAS[TT.season()] + ', Day ' + (TT.day() % 32 + 1) + ', Year ' + TT.year();
    $('hPop').textContent = pop.length + ' souls  ' + pad(Math.floor(h)) + ':' + pad(Math.floor(h % 1 * 60)) + '  ' + WXN[S.w.type] + ' ' + TT.temp() + '\u00b0C';
    var st = S.stock, lowF = st.food < pop.length * 2;
    $('resbar').innerHTML = '<span class="' + (lowF ? 'low' : '') + '">Food <b class="' + (lowF ? 'low' : '') + '">' + Math.floor(st.food) + '</b></span>  Wood <b>' + Math.floor(st.wood) + '</b>  Stone <b>' + Math.floor(st.stone) + '</b>  Tools <b>' + Math.floor(st.tools) + '</b>  Herbs <b>' + Math.floor(st.herbs) + '</b>  Beds <b>' + TT.capacity() + '</b>';
  }

  /* ---------- inspect card ---------- */
  function moodWord(m) { return m > 80 ? 'joyful' : m > 60 ? 'happy' : m > 40 ? 'okay' : m > 25 ? 'down' : 'miserable'; }
  function stat(l, v) { var c = v < 25 ? 'var(--bad)' : v < 50 ? 'var(--warn)' : 'var(--good)'; return '<div class="stat"><span>' + l + '</span><div class="bar"><i style="width:' + Math.round(v) + '%;background:' + c + '"></i></div><span>' + Math.round(v) + '</span></div>'; }
  var ACT = { chop: 'chopping wood', mine: 'mining', build: 'building', harvest: 'harvesting', tend: 'tending crops', fish: 'fishing', forage: 'foraging', eat: 'eating', warm: 'warming up', chat: 'chatting', talk: 'chatting', pray: 'praying', play: 'having fun', treat: 'treating the sick', craft: 'crafting', idle: 'wandering', sleep: 'sleeping', eatbush: 'eating berries' };
  function renderCard() {
    var p = sel, card = $('card');
    if (!p || p.dead || S.people.indexOf(p) < 0) { card.hidden = true; sel = null; return; }
    card.hidden = false;
    var oriW = { str: 'straight', gay: 'gay', bi: 'bi' }[p.ori];
    var rels = [];
    S.people.forEach(function (q) { if (q === p || q.dead) return; var r = TT.fe(p, q); if (!r.met && p.parents.indexOf(q.id) < 0 && q.parents.indexOf(p.id) < 0) return; rels.push([q, r, TT.label(p, q)]); });
    rels.sort(function (a, b) { return (Math.abs(b[1].aff) + b[1].rom) - (Math.abs(a[1].aff) + a[1].rom); });
    var rl = rels.slice(0, 5).map(function (x) { return '<div class="row sm"><span class="grow">' + x[0].name + '</span><span class="dim">' + x[2] + ' ' + Math.round(x[1].aff) + (x[1].rom > 8 ? ' / love ' + Math.round(x[1].rom) : '') + '</span></div>'; }).join('') || '<div class="dim sm">Has not met anyone yet.</div>';
    var home = p.home ? (TT.bById(p.home) || {}).type : 'none';
    var kids = p.kids.map(function (id) { var k = S.people.filter(function (z) { return z.id === id; })[0]; return k ? k.name : null; }).filter(Boolean);
    var partner = p.partner ? S.people.filter(function (z) { return z.id === p.partner; })[0] : null;
    var act = p.sleeping ? 'sleeping' : p.act ? (ACT[p.act.k] || 'busy') : 'thinking';
    var role = TT.stage(p) === 'adult' ? p.job : TT.stage(p);
    card.innerHTML = '<div class="row"><b style="color:var(--accent);font-size:16px" class="grow">' + p.name + '</b><button id="followBtn" class="' + (follow === p.id ? 'on' : '') + '">Follow</button><button id="closeCard">X</button></div>' +
      '<div class="dim sm">' + Math.floor(p.age) + ' yrs, ' + (p.g === 'm' ? 'man' : 'woman') + ', ' + oriW + ', ' + act + '</div>' +
      '<div style="margin:6px 0 4px"><span class="chip acc">' + moodWord(p.mood) + ' ' + Math.round(p.mood) + '</span><span class="chip">' + role + '</span>' + (p.sick ? '<span class="chip bad">sick</span>' : '') + (p.preg ? '<span class="chip good">expecting</span>' : '') + p.traits.map(function (t) { return '<span class="chip">' + t + '</span>'; }).join('') + '</div>' +
      '<div class="dim sm" style="min-height:16px">' + (p.bubble ? '"' + p.bubble.text + '"' : '') + '</div>' +
      '<div class="two">' + stat('Hunger', p.hunger) + stat('Energy', p.energy) + stat('Warmth', p.warmth) + stat('Social', p.social) + stat('Fun', p.fun) + stat('Health', p.health) + '</div>' +
      '<div class="dim sm" style="margin:4px 0">Home: ' + home + (partner ? ', ' + (p.spouse ? 'married to ' : 'with ') + partner.name : '') + (kids.length ? ', kids: ' + kids.join(', ') : '') + '</div>' + rl;
    $('closeCard').onclick = function () { sel = null; follow = null; card.hidden = true; };
    $('followBtn').onclick = function () { follow = follow === p.id ? null : p.id; this.classList.toggle('on', follow === p.id); };
  }

  /* ---------- sheets (bottom tabs) ---------- */
  function closeSheet() { tab = null; $('sheet').hidden = true; markTabs(); }
  function markTabs() { Array.prototype.forEach.call($('tabs').children, function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tab); }); }
  Array.prototype.forEach.call($('tabs').children, function (b) {
    b.onclick = function () { var t = b.getAttribute('data-t'); if (tab === t) { closeSheet(); return; } tab = t; $('card').hidden = true; markTabs(); renderSheet(); };
  });
  $('shClose').onclick = closeSheet;
  function sw(id, on) { return '<label class="sw"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '><i></i></label>'; }
  function renderSheet() {
    if (!tab) return;
    var sh = $('sheet'), body = $('shBody'), pop = TT.alive(), h = '';
    sh.hidden = false;
    var keepScroll = body.scrollTop; if (body._tab !== tab) { body._tab = tab; keepScroll = 0; }
    if (tab === 'town') {
      $('shTitle').textContent = 'Town';
      var mood = pop.length ? pop.reduce(function (a, p) { return a + p.mood; }, 0) / pop.length : 0;
      var couples = pop.filter(function (p) { return p.partner && p.id < p.partner; }).length;
      var kids = pop.filter(function (p) { return p.age < 14; }).length, elders = pop.filter(function (p) { return p.age >= 65; }).length;
      var bc = {}; S.bld.forEach(function (b) { if (b.prog >= 1) bc[b.type] = (bc[b.type] || 0) + 1; });
      var sites = S.bld.filter(function (b) { return b.prog < 1; }).length;
      var days = pop.length ? S.stock.food / (pop.length * 1.3) : 0, lines = 0, heard = Object.keys(S.used).length;
      for (var k in LINES) lines += LINES[k].length;
      h += '<div class="stat"><span>Mood</span><div class="bar"><i style="width:' + Math.round(mood) + '%"></i></div><span>' + Math.round(mood) + '</span></div>';
      h += '<p class="help dim">' + pop.length + ' people (' + kids + ' kids, ' + elders + ' elders). ' + days.toFixed(1) + ' days of food left. ' + couples + ' couples, ' + S.stats.births + ' births, ' + S.stats.deaths + ' deaths. ' + S.stats.friendzone + ' friend-zoned, ' + S.stats.rejects + ' turned down.</p>';
      h += '<div class="lawcat">Buildings</div>' + (Object.keys(bc).map(function (k) { return '<span class="chip">' + k + ' ' + bc[k] + '</span>'; }).join('') || '<span class="dim sm">None</span>') + (sites ? '<span class="chip acc">building ' + sites + '</span>' : '');
      h += '<div class="lawcat">Planner</div><div class="sm dim">' + (S.want ? 'Wants a ' + S.want.type + (S.want.wait ? (S.want.noRoom ? ' but has no room.' : ' and is gathering materials.') : '.') : 'Nothing needed right now.') + '</div>';
      h += '<div class="lawcat">Jobs</div>' + Object.keys(S.jobCount || {}).map(function (k) { return '<span class="chip">' + k + ' ' + S.jobCount[k] + '</span>'; }).join('');
      h += '<div class="lawcat">Speech</div><div class="sm dim">' + heard + ' of ' + lines + ' preset lines heard so far.</div>';
    } else if (tab === 'people') {
      $('shTitle').textContent = 'Folk (' + pop.length + ')';
      h = pop.slice().sort(function (a, b) { return b.age - a.age; }).map(function (p) { return '<button class="kcard" data-id="' + p.id + '"><span class="grow">' + p.name + ' <span class="dim sm">' + Math.floor(p.age) + ', ' + (TT.stage(p) === 'adult' ? p.job : TT.stage(p)) + '</span></span><span class="dim sm">' + moodWord(p.mood) + '</span></button>'; }).join('');
      if (S.graves.length) h += '<div class="lawcat">Graves</div><div class="sm dim">' + S.graves.slice(-14).map(function (g) { return g.name + ' (' + g.age + ')'; }).join(', ') + '</div>';
    } else if (tab === 'feed') {
      $('shTitle').textContent = 'Town feed';
      h = '<div class="set"><span class="nm">Show what people say</span>' + sw('feedAll', feedAll) + '</div>' +
        S.feed.slice(-160).reverse().filter(function (f) { return feedAll || f.kind !== 'say'; }).slice(0, 80).map(function (f) {
          return '<div class="logl ' + f.kind + '"><time>D' + (f.d % 32 + 1) + '</time>' + (f.kind === 'say' ? '<b style="color:var(--accent);font-weight:400">' + f.who + '</b>: ' + f.text : f.text) + '</div>';
        }).join('');
    } else {
      $('shTitle').textContent = 'Settings';
      h = '<div class="set"><div class="nm">Fast aging<div class="ds">About 4 years per calendar year.</div></div>' + sw('setFast', S.set.fast) + '</div>' +
        '<div class="set"><div class="nm">Speech bubbles</div>' + sw('setBub', S.set.bubbles !== false) + '</div>' +
        '<div class="set"><div class="nm">How chatty people are</div></div><div class="btnrow"><button data-ch=".5" class="' + (S.set.chatter === .5 ? 'on' : '') + '">Quiet</button><button data-ch="1" class="' + (S.set.chatter === 1 ? 'on' : '') + '">Normal</button><button data-ch="2" class="' + (S.set.chatter === 2 ? 'on' : '') + '">Chatty</button></div>' +
        '<div class="set"><div class="nm">New town<div class="ds">Deletes this one.</div></div><button id="newTown">' + (confirmNew ? 'Tap again to confirm' : 'New town') + '</button></div>' +
        '<p class="help dim" style="margin-top:10px">The town saves itself in this browser every few seconds.</p>';
    }
    if (body._last !== tab + h) {
      body._last = tab + h; body.innerHTML = h; body.scrollTop = keepScroll; wire(body);
    }
  }
  function wire(body) {
    Array.prototype.forEach.call(body.querySelectorAll('[data-id]'), function (b) {
      b.onclick = function () { var id = +b.getAttribute('data-id'); sel = S.people.filter(function (p) { return p.id === id; })[0]; follow = id; tool = 'look'; closeSheet(); renderCard(); };
    });
    var q = $;
    if (q('feedAll')) q('feedAll').onchange = function () { feedAll = this.checked; renderSheet(); };
    if (q('setFast')) q('setFast').onchange = function () { S.set.fast = this.checked; };
    if (q('setBub')) q('setBub').onchange = function () { S.set.bubbles = this.checked; };
    Array.prototype.forEach.call(body.querySelectorAll('[data-ch]'), function (b) { b.onclick = function () { S.set.chatter = +b.getAttribute('data-ch'); renderSheet(); }; });
    if (q('newTown')) q('newTown').onclick = function () {
      if (!confirmNew) { confirmNew = true; renderSheet(); return; }
      confirmNew = false; try { localStorage.removeItem(KEY); } catch (e) { }
      TT.newGame(); S = TT.S; sel = null; follow = null; $('card').hidden = true; lastFeedLen = 0; closeSheet(); fitCam();
    };
  }

  /* ---------- drawing (blocky pixel art) ---------- */
  var GR = [[94, 166, 72], [74, 148, 62], [156, 154, 70], [160, 176, 160]];
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c, k) { k = k || 0; return 'rgb(' + Math.round(c[0] + k) + ',' + Math.round(c[1] + k) + ',' + Math.round(c[2] + k) + ')'; }
  function seasonColor() {
    var s = TT.season(), dayIn = TT.day() % 8, base = GR[s], next = GR[(s + 1) % 4];
    var t = dayIn >= 6 ? (dayIn - 6 + TT.hour() / 24) / 2 : 0;
    return mix(mix(base, next, t), [236, 242, 246], S.snow * .85);
  }
  function R(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function tri(cx, top, hw, rows, c) { for (var i = 0; i < rows; i += 2) { var half = Math.round((i + 2) / rows * hw); R(cx - half, top + i, half * 2, 2, c); } }

  function drawGround(x0, y0, x1, y1, gc, time) {
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var i = y * W + x, v = (variation[i] - .5) * 12, px = x * TS, py = y * TS;
      if (S.terr[i]) {
        var wc = mix([46, 108, 178], [190, 215, 232], S.snow * .5);
        R(px, py, TS, TS, rgb(wc, v * .5));
        if (((x * 7 + y * 3 + Math.floor(time * 1.2)) % 9) === 0) R(px + 3, py + 6, 7, 1, 'rgba(255,255,255,.38)');
        if (((x * 5 + y * 11 + Math.floor(time * 1.2)) % 13) === 0) R(px + 8, py + 11, 5, 1, 'rgba(255,255,255,.25)');
      } else {
        R(px, py, TS, TS, rgb(gc, v));
        var h1 = variation[(i * 7) % variation.length], h2 = variation[(i * 13 + 5) % variation.length];
        R(px + Math.floor(h1 * 12), py + Math.floor(h2 * 12), 2, 2, h1 > .5 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.18)');
        var wn = S.worn[i];
        if (wn > 10 && !S.grid[i]) R(px, py, TS, TS, 'rgba(146,112,70,' + Math.min(.55, wn / 220) + ')');
      }
    }
  }
  function canopy() { return [[[47, 122, 60], [61, 148, 72]], [[30, 100, 48], [44, 126, 58]], [[190, 106, 36], [222, 142, 52]], [[52, 86, 70], [74, 108, 88]]][TT.season()]; }
  function drawNature(x0, y0, x1, y1, time) {
    var cc = canopy(), snow = S.snow, y, x, i;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * W + x; var px = x * TS, py = y * TS;
      if (S.rock[i]) {
        var big = S.rock[i];
        R(px + 2, py + 7, 12, 8, '#5d6168'); R(px + 3, py + 5, 8 + big, 4, '#7a7f87'); R(px + 3, py + 5, 8 + big, 1, '#9aa0a8'); R(px + 11, py + 8, 3, 6, '#484b51');
        if (snow > .3) R(px + 3, py + 4, 8, 2, '#eef3f7');
      } else if (S.bushMax[i]) {
        R(px + 2, py + 7, 12, 7, '#2f7a3c'); R(px + 3, py + 5, 9, 3, '#3d9448'); R(px + 2, py + 12, 12, 2, 'rgba(0,0,0,.18)');
        if (S.snow > .4) R(px + 3, py + 5, 9, 2, '#eef3f7');
        for (var b = 0; b < S.bush[i]; b++) R(px + 3 + b * 4, py + 7 + (b % 2) * 3, 2, 2, '#d6334a');
      }
    }
    for (y = y0; y <= Math.min(H - 1, y1 + 1); y++) for (x = x0; x <= x1; x++) {
      i = y * W + x; var t = S.tree[i]; if (!t) continue;
      var px2 = x * TS, py2 = y * TS, sway = Math.sin(time * 1.5 + x * .7 + y * .3) > .6 ? 1 : 0, v = variation[i] > .5;
      R(px2 + 6, py2 + 9, 4, 7, '#5b3a22');
      var w = 8 + t * 2;
      R(px2 + 8 - w / 2 + sway, py2 + 2, w, 9, rgb(cc[0], v ? 0 : 8));
      R(px2 + 9 - w / 2 + sway, py2, w - 2, 3, rgb(cc[1], v ? 0 : 8));
      R(px2 + 8 - w / 2 + sway, py2 + 9, w, 2, 'rgba(0,0,0,.16)');
      if (snow > .25) R(px2 + 9 - w / 2 + sway, py2, w - 2, 2, 'rgba(244,248,250,' + Math.min(1, snow) + ')');
    }
  }
  function drawBuilding(b, time) {
    var px = b.x * TS, py = b.y * TS, w = b.w * TS, h = b.h * TS, done = b.prog >= 1, k = b.type, snow = S.snow;
    ctx.save();
    if (!done) {
      ctx.strokeStyle = 'rgba(255,230,170,.9)'; ctx.setLineDash([3, 3]); ctx.strokeRect(px + .5, py + .5, w - 1, h - 1); ctx.setLineDash([]);
      ctx.beginPath(); ctx.rect(px - 4, py - 10 + (h + 10) * (1 - b.prog), w + 8, (h + 10) * b.prog + 2); ctx.clip();
    }
    var wall = '#c9a36a', wallD = '#a47e48', roof = '#8c3b2f', roofL = '#b0503f';
    if (k === 'campfire') {
      R(px + 2, py + 12, 12, 3, '#4a3320'); R(px + 4, py + 10, 8, 3, '#6b4424');
      if (S.stock.wood > 0 || TT.temp() >= 8) {
        var f = Math.floor(time * 8 + b.x) % 2;
        R(px + 4, py + 6 - f, 8, 5, '#e5701f'); R(px + 5, py + 3 - f, 6, 4, '#ff9a2e'); R(px + 6, py + 1 - f, 3, 4, '#ffd23a'); R(px + 6, py + 7, 4, 3, '#fff2a0');
      }
    } else if (k === 'tent') {
      tri(px + w / 2, py + 3, w / 2 - 1, h - 5, '#c0634a'); tri(px + w / 2 + 6, py + 3, w / 2 - 7, h - 5, '#e08a6e');
      R(px + w / 2 - 3, py + h - 9, 6, 7, '#2a1a10'); R(px + 2, py + h - 3, w - 4, 2, 'rgba(0,0,0,.2)');
      if (snow > .2) tri(px + w / 2, py + 3, 5, 8, 'rgba(244,248,250,.95)');
    } else if (k === 'farm') {
      R(px, py, w, h, '#6b4a2c'); R(px, py, w, 2, '#8a6238');
      for (var r = 0; r < 3; r++) {
        R(px + 2, py + 5 + r * 14, w - 4, 4, '#4a331c');
        var cc = b.crop;
        if (cc > .05 && TT.season() < 3) for (var c = 0; c < 7; c++) { var hh = 2 + Math.round(cc * 7); R(px + 3 + c * 6, py + 5 + r * 14 - hh + 2, 3, hh, cc > .95 ? '#e8c85a' : '#69c95f'); }
      }
      if (S.snow > .3) R(px, py, w, h, 'rgba(240,246,250,' + S.snow * .7 + ')');
    } else if (k === 'well') {
      R(px + 2, py + 6, 12, 9, '#7d828a'); R(px + 3, py + 7, 10, 3, '#274a6b'); R(px + 1, py + 1, 2, 8, '#5b3a22'); R(px + 13, py + 1, 2, 8, '#5b3a22'); R(px, py, 16, 2, '#8c3b2f');
    } else if (k === 'shrine') {
      R(px + 3, py + 7, 6, h - 9, '#b6bcc4'); R(px + w - 9, py + 7, 6, h - 9, '#b6bcc4'); R(px + 1, py + 2, w - 2, 6, '#8d939c'); R(px + 1, py + 2, w - 2, 1, '#cfd5dc');
      R(px + w / 2 - 2, py + h - 10, 4, 4, Math.floor(time * 3) % 2 ? '#ffe27a' : '#ffd24a');
    } else {
      if (k === 'storehouse') { wall = '#a8845a'; wallD = '#876a44'; roof = '#6b4a2e'; roofL = '#8a6240'; }
      if (k === 'healer') { wall = '#e5e0d2'; wallD = '#bdb8a8'; roof = '#4e8a5c'; roofL = '#6aa878'; }
      if (k === 'workshop') { wall = '#9a8a78'; wallD = '#7a6c5c'; roof = '#555b66'; roofL = '#707784'; }
      if (k === 'hall') { wall = '#c7a06a'; wallD = '#a07c48'; roof = '#6e3a5a'; roofL = '#8f4f76'; }
      var rh = Math.round(h * .45);
      R(px, py + rh - 2, w, h - rh + 2, wall); R(px, py + h - 4, w, 4, wallD); R(px, py + rh - 2, 2, h - rh + 2, 'rgba(255,255,255,.12)');
      tri(px + w / 2, py - 4, w / 2 + 3, rh + 4, roof); tri(px + w / 2 + 4, py - 4, w / 2 - 1, rh + 4, roofL);
      R(px - 2, py + rh - 1, w + 4, 2, 'rgba(0,0,0,.25)');
      var dx = Math.floor(b.w / 2) * TS + 4;
      R(px + dx, py + h - 11, 8, 11, '#2a1a10'); R(px + dx + 5, py + h - 6, 1, 1, '#e8c85a');
      var lit = done && TT.isNight() && S.people.some(function (p) { return p.inside === b.id; });
      R(px + 3, py + rh + 3, 5, 5, lit ? '#ffd86a' : '#8fb4c9');
      if (b.w > 2) R(px + w - 8, py + rh + 3, 5, 5, lit ? '#ffd86a' : '#8fb4c9');
      if (k === 'healer') { R(px + w / 2 - 1, py + 1, 2, 7, '#fff'); R(px + w / 2 - 3, py + 3, 6, 2, '#fff'); }
      if (k === 'workshop') R(px + w - 10, py - 5, 4, 9, '#4a331c');
      if (k === 'hall') { R(px + w / 2 - 1, py - 10, 2, 8, '#4a331c'); R(px + w / 2 + 1, py - 10, 7, 4, '#f0b44c'); }
      if (k === 'storehouse') { R(px + w - 12, py + h - 8, 5, 5, '#c8a35a'); R(px + w - 18, py + h - 7, 4, 4, '#b8934a'); }
      if (snow > .2) tri(px + w / 2, py - 4, w / 2 + 3, Math.min(8, rh + 4), 'rgba(244,248,250,' + Math.min(.95, snow) + ')');
    }
    ctx.restore();
    if (b.hp < 100) R(px, py - 6, w * b.hp / 100, 2, '#e5604d');
  }
  function drawPerson(p, time) {
    if (p.inside) return;
    var px = Math.round(p.x * TS), py = Math.round(p.y * TS), kid = p.age < 14, sc = p.age < 2 ? .55 : kid ? .6 + p.age / 14 * .3 : 1;
    var moving = p.path && p.path.length > 0 && p.act && p.act.ph === 0;
    ctx.save(); ctx.translate(px, py + 4);
    R(-5 * sc, 0, 10 * sc, 2, 'rgba(0,0,0,.28)');
    if (sel === p) { ctx.strokeStyle = '#f0b44c'; ctx.lineWidth = 1; ctx.strokeRect(-7.5, -17.5, 15, 21); }
    if (p.sleeping && !p.inside) {
      R(-7, -3, 14, 5, TT.JOBC[p.job] || '#c0b090'); R(-10, -4, 5, 5, p.skin); R(-10, -5, 5, 2, p.hair); R(-9, -8, 3, 2, '#9fb2c2');
      ctx.restore(); return;
    }
    var shirt = kid ? TT.JOBC.child : (TT.JOBC[p.job] || '#c0b090');
    var st = moving ? Math.floor(p.step * 7) % 2 : 0, bob = moving && st ? 1 : 0;
    ctx.scale(sc, sc);
    R(-4, -4, 3, 4 - (st ? 1 : 0), '#3a3f52'); R(1, -4, 3, 4 - (st ? 0 : 1), '#3a3f52');
    R(-4, -11 - bob, 8, 8, shirt); R(-4, -4 - bob, 8, 1, 'rgba(0,0,0,.2)');
    if (p.g === 'f' && !kid) R(-4, -5 - bob, 8, 2, shirt);
    R(-3, -16 - bob, 6, 5, p.skin); R(-3, -17 - bob, 6, 3, p.hair); if (p.g === 'f') R(-4, -15 - bob, 2, 6, p.hair); else R(-3, -15 - bob, 1, 1, p.hair);
    R(-1.5, -14 - bob, 1, 1, '#1a1a22'); R(1, -14 - bob, 1, 1, '#1a1a22');
    if (p.sick) R(4, -17 - bob, 3, 3, '#7fbf3a');
    ctx.restore();
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawBubbles() {
    if (S.set.bubbles === false) return;
    var list = S.people.filter(function (p) { return p.bubble && !p.inside; }).sort(function (a, b) { return a.y - b.y; });
    var fs = cam.z < .9 ? 10 : 12; ctx.font = '400 ' + fs + 'px ' + FONT; ctx.textBaseline = 'top';
    var drawn = 0, boxes = [];
    list.forEach(function (p) {
      if (drawn >= 12) return;
      var s = toScreen(p.x * TS, p.y * TS), top = s[1] - 24 * cam.z, sx = s[0];
      if (sx < -60 || sx > cw + 60 || top < -50 || top > ch + 40) return;
      var maxw = 150, words = p.bubble.text.split(' '), lines = [], cur = '';
      words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxw && cur) { lines.push(cur); cur = w; } else cur = t; });
      lines.push(cur);
      var bw = Math.min(maxw, Math.max.apply(null, lines.map(function (l) { return ctx.measureText(l).width; }))) + 12, bh = lines.length * (fs + 3) + 8;
      var bx = Math.max(4, Math.min(cw - bw - 4, sx - bw / 2)), by = top - bh;
      for (var k = 0; k < boxes.length; k++) { var o = boxes[k]; if (bx < o[0] + o[2] && bx + bw > o[0] && by < o[1] + o[3] && by + bh > o[1]) by = o[1] - bh - 2; }
      boxes.push([bx, by, bw, bh]);
      ctx.fillStyle = 'rgba(21,29,36,.94)'; rr(bx, by, bw, bh, 3); ctx.fill(); ctx.strokeStyle = '#2b3a46'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(21,29,36,.94)'; ctx.fillRect(sx - 3, by + bh - 1, 6, 4);
      ctx.fillStyle = p.bubble.love ? '#ff9ec0' : '#e8eef2';
      lines.forEach(function (l, i) { ctx.fillText(l, bx + 6, by + 4 + i * (fs + 3)); });
      drawn++;
    });
  }

  function draw(time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c3e7a'; ctx.fillRect(0, 0, cv.width, cv.height);
    var k = cam.z * dpr;
    ctx.setTransform(k, 0, 0, k, (cw / 2 - cam.x * cam.z) * dpr, (ch / 2 - cam.y * cam.z) * dpr);
    ctx.imageSmoothingEnabled = false;
    var tl = toWorld(0, 0), br = toWorld(cw, ch);
    var x0 = Math.max(0, Math.floor(tl[0] / TS)), y0 = Math.max(0, Math.floor(tl[1] / TS)), x1 = Math.min(W - 1, Math.ceil(br[0] / TS)), y1 = Math.min(H - 1, Math.ceil(br[1] / TS));
    drawGround(x0, y0, x1, y1, seasonColor(), time);
    S.graves.forEach(function (g) { var px = g.x * TS, py = g.y * TS; R(px + 4, py + 6, 8, 9, '#8b8f96'); R(px + 4, py + 6, 8, 2, '#b3b7be'); R(px + 7, py + 2, 2, 11, '#a7abb2'); R(px + 5, py + 4, 6, 2, '#a7abb2'); R(px + 3, py + 14, 10, 1, 'rgba(0,0,0,.3)'); });
    drawNature(x0, y0, x1, y1, time);
    S.bld.slice().sort(function (a, b) { return a.y + a.h - b.y - b.h; }).forEach(function (b) { drawBuilding(b, time); });
    S.people.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (p) { drawPerson(p, time); });
    S.fires.forEach(function (f) {
      var px = f.x * TS, py = f.y * TS, fl = Math.floor(time * 8 + f.x) % 2;
      R(px + 2, py + 6 - fl, 12, 9, '#e5521f'); R(px + 4, py + 2 - fl, 8, 6, '#ff8a2e'); R(px + 6, py - 1 - fl, 4, 5, '#ffc233'); R(px + 5, py + 9, 6, 5, '#fff2a0');
    });
    if (S.crate) { S.crate.t -= .016; if (S.crate.t > 0) { var cx = S.crate.x * TS, cy = S.crate.y * TS; R(cx - 6, cy - 6, 12, 10, '#b8843c'); R(cx - 6, cy - 2, 12, 2, '#8a5d24'); } else S.crate = null; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var h = TT.hour(), dark = 0;
    if (h < 5) dark = 1; else if (h < 7) dark = 1 - (h - 5) / 2; else if (h < 18) dark = 0; else if (h < 20.5) dark = (h - 18) / 2.5; else dark = 1;
    var wt = S.w.type;
    if (wt === 'rain' || wt === 'storm') dark = Math.max(dark, wt === 'storm' ? .35 : .18);
    if (dark > 0) { ctx.fillStyle = 'rgba(10,16,52,' + (dark * .62) + ')'; ctx.fillRect(0, 0, cw, ch); }
    if (dark > .2) {
      ctx.globalCompositeOperation = 'lighter';
      var glow = function (wx, wy, r, a) { var s = toScreen(wx, wy), rr2 = r * cam.z, g = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], rr2); g.addColorStop(0, 'rgba(255,170,70,' + a + ')'); g.addColorStop(1, 'rgba(255,170,70,0)'); ctx.fillStyle = g; ctx.fillRect(s[0] - rr2, s[1] - rr2, rr2 * 2, rr2 * 2); };
      S.bld.forEach(function (b) { if (b.prog < 1) return; if (b.type === 'campfire' && (S.stock.wood > 0 || TT.temp() >= 8)) glow(b.x * TS + 8, b.y * TS + 8, 70, .55 * dark); else if (b.type !== 'farm' && b.type !== 'well' && S.people.some(function (p) { return p.inside === b.id; })) glow(b.x * TS + b.w * 8, b.y * TS + b.h * 10, 36, .35 * dark); });
      S.fires.forEach(function (f) { glow(f.x * TS + 8, f.y * TS + 8, 40, .5); });
      ctx.globalCompositeOperation = 'source-over';
    }
    if (wt === 'heat') { ctx.fillStyle = 'rgba(255,170,60,.07)'; ctx.fillRect(0, 0, cw, ch); }
    if (wt === 'rain' || wt === 'storm') {
      ctx.fillStyle = 'rgba(190,210,235,.6)';
      var n = wt === 'storm' ? 150 : 90;
      for (var i = 0; i < n; i++) { var rx = Math.floor((i * 97.3 + time * 220 * (1 + (i % 3) * .1)) % (cw + 40) - 20), ry = Math.floor((i * 61.7 + time * 520) % (ch + 40) - 20); ctx.fillRect(rx, ry, 1, 6); }
    }
    if (wt === 'snow' || (S.snow > .4 && TT.season() === 3 && TT.temp() < 0 && wt !== 'clear')) {
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (i = 0; i < 80; i++) { var sx2 = Math.floor((i * 83.1 + Math.sin(time + i) * 14 + time * 18) % (cw + 20)), sy2 = Math.floor((i * 47.9 + time * 55 * (1 + (i % 4) * .15)) % (ch + 10)); ctx.fillRect(sx2, sy2, 2, 2); }
    }
    S.flash.forEach(function (f) {
      var s = toScreen(f.x * TS + 8, f.y * TS + 8);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(.55, f.t) + ')'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#fff6b0'; var yy = s[1];
      for (var q = 0; q < 12; q++) { ctx.fillRect(s[0] + (q % 2 ? -3 : 3) - 2, yy - ch + q * (ch / 12), 5, ch / 12 + 1); }
      if (f.big) { ctx.fillStyle = 'rgba(255,140,40,.5)'; var r2 = Math.max(2, (1.2 - f.t) * 55 * cam.z); ctx.fillRect(s[0] - r2, s[1] - r2, r2 * 2, r2 * 2); }
    });
    drawBubbles();
  }

  /* ---------- loop ---------- */
  var last = 0, acc = 0, saveT = 0, uiT = 0;
  function loop(ts) {
    var dt = Math.min(.1, (ts - last) / 1000 || 0); last = ts;
    try {
      if (speed > 0) {
        acc += dt * speed; var n = 0;
        while (acc > 0 && n < 40) { var d = Math.min(acc, .25); TT.step(d); acc -= d; n++; }
        if (acc > 1) acc = 0;
      }
      S = TT.S;
      if (follow) { var fp = S.people.filter(function (p) { return p.id === follow; })[0]; if (fp) { cam.x += (fp.x * TS - cam.x) * .12; cam.y += (fp.y * TS - cam.y) * .12; clampCam(); } else follow = null; }
      draw(ts / 1000);
      uiT -= dt;
      if (uiT <= 0) {
        uiT = .35; updateHud(); if (sel) renderCard(); renderSheet();
        for (var i = lastFeedLen; i < S.feed.length; i++) { var f = S.feed[i]; if (f && f.kind !== 'say') toast(f.text, KMAP[f.kind] || ''); }
        lastFeedLen = S.feed.length;
      }
      saveT += dt;
      if (saveT > 15) { saveT = 0; save(); }
    } catch (e) { window.__ttErr = (window.__ttErr || []); window.__ttErr.push(String(e.stack || e)); if (window.__ttErr.length > 5) return; }
    requestAnimationFrame(loop);
  }
  function save() { try { localStorage.setItem(KEY, TT.serialize()); } catch (e) { } }
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
  window.__TT_TEST = { cam: cam, TT: TT, setSel: function (p) { sel = p; renderCard(); }, setTool: function (t) { tool = t; }, setSpeed: function (s) { speed = s; }, save: save };
  start();
})();

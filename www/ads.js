/* TGAds: ad bridge shared by every game in the hub.
   - In the Android/iOS app (Capacitor + @capacitor-community/admob) it shows real AdMob banner, interstitial and rewarded video ads.
   - In a browser it shows clearly labelled demo ads so the whole flow can be tried. */
(function () {
  'use strict';

  /* ===== EDIT THIS BLOCK ===== */
  var CFG = {
    // true  = your REAL ad units below (this build earns money). false = Google's test ads.
    // Never tap your own ads: Google can ban the account. Set false while you test by tapping around.
    LIVE: false, // <-- TEST MODE (isTesting: true). Change to true ONLY for the release build.
    appId: 'ca-app-pub-9195994664720455~REPLACE_WITH_YOUR_APP_ID', // PASTE YOUR APP ID (with the ~) HERE and in AndroidManifest.xml (see README)
    live: {
      banner: 'ca-app-pub-9195994664720455/8140182492', // <-- PASTE REAL BANNER Ad Unit ID (with the /)
      rewarded: 'ca-app-pub-9195994664720455/4090381609', // your video ad unit
      interstitial: 'ca-app-pub-9195994664720455/4145097169' // <-- PASTE REAL INTERSTITIAL Ad Unit ID (with the /) // your interstitial ad unit, used for the timed ad breaks
    },
    test: { // Google's public sample ad units
      banner: 'ca-app-pub-3940256099942544/6300978111',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
      interstitial: 'ca-app-pub-3940256099942544/1033173712'
    },
    firstAdMinutes: 10,  // first timed ad after 10 minutes of play
    minGapMinutes: 11,   // later ads come 11 to 15 minutes apart
    maxGapMinutes: 15,
    freeEras: 15,        // all ages are free now
    eraTiers: [],   // each ad tier raises the highest allowed age index (0-based)
    storageKey: 'tg_ads_v1'
  };
  /* ===== END ===== */

  var ids = CFG.LIVE ? CFG.live : CFG.test;
  var st = { unlocked: {}, shown: 0, tier: 0, all: 0 };
  try { var raw = localStorage.getItem(CFG.storageKey); if (raw) st = Object.assign(st, JSON.parse(raw)); } catch (e) { }
  function save() { try { localStorage.setItem(CFG.storageKey, JSON.stringify(st)); } catch (e) { } }

  var native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  var AdMob = native && Capacitor.Plugins ? Capacitor.Plugins.AdMob : null;
  var ready = false, hooks = { pause: function () { }, resume: function () { }, gift: function () { }, toast: function () { }, refresh: function () { } };

  /* ---------- locks ---------- */
  var LOCKED = {
    life: ['elf', 'dwarf', 'orc', 'goblin', 'halfling'],
    doom: ['meteor', 'bolt', 'fire', 'quake', 'tornado', 'flood', 'drought', 'plague', 'smite', 'volcano']
  };
  function key(cat, id) { return cat + ':' + id; }
  function isLocked(cat, id) { if (st.all) return false; return !!(LOCKED[cat] && LOCKED[cat].indexOf(id) >= 0 && !st.unlocked[key(cat, id)]); }
  function eraCap() { return st.tier === 0 ? CFG.freeEras - 1 : CFG.eraTiers[Math.min(st.tier, CFG.eraTiers.length) - 1]; }
  function nextTierCap() { return st.tier < CFG.eraTiers.length ? CFG.eraTiers[st.tier] : null; }

  /* ---------- tiny UI helpers (Tiny Gods look) ---------- */
  var css = document.createElement('style');
  css.textContent = '#tgad{position:fixed;inset:0;z-index:99999;background:rgba(5,8,10,.86);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Pixelify Sans",ui-monospace,Menlo,Consolas,monospace;color:#e8eef2;-webkit-user-select:none;user-select:none}' +
    '#tgad .box{background:#151d24;border:2px solid #2b3a46;border-radius:6px;max-width:360px;width:100%;padding:16px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.6)}' +
    '#tgad h3{margin:0 0 6px;font-size:18px;color:#f0b44c;font-weight:600}#tgad p{margin:6px 0 12px;font-size:13px;line-height:1.4;color:#93a5b1}' +
    '#tgad .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}' +
    '#tgad button{font:inherit;color:inherit;background:#1c2731;border:1px solid #2b3a46;border-radius:4px;padding:0 14px;height:38px;cursor:pointer}#tgad button.go{border-color:#f0b44c;background:#3a2f17;color:#f0b44c}#tgad button:disabled{opacity:.45}' +
    '#tgad .vid{height:120px;background:linear-gradient(135deg,#1c3e7a,#2a6a3c);border:1px solid #2b3a46;margin:8px 0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#e8eef2}' +
    '#tgad .bar{height:6px;background:#0d1317;border:1px solid #2b3a46;margin:6px 0 10px}#tgad .bar i{display:block;height:100%;background:#69c95f;width:0}' +
    '#tgbanner{position:fixed;left:0;right:0;bottom:0;height:50px;box-sizing:border-box;padding:0 12px;white-space:nowrap;overflow:hidden;text-align:center;z-index:9998;background:#10181e;border-top:1px solid #2b3a46;color:#93a5b1;font:12px "Pixelify Sans",ui-monospace,monospace;display:flex;align-items:center;justify-content:center;padding-bottom:env(safe-area-inset-bottom,0px)}' +
    '.tool.locked{opacity:.7}.tool .lk{position:absolute;top:2px;right:2px;font-size:9px;line-height:1;background:#f0b44c;color:#1a1305;padding:2px 3px;border-radius:2px}' +
    '.tool{position:relative}#app{box-sizing:border-box;padding-bottom:var(--banner-h,0px)}';
  document.head.appendChild(css);

  function modal(html) {
    var old = document.getElementById('tgad'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'tgad'; d.innerHTML = '<div class="box">' + html + '</div>';
    document.body.appendChild(d); return d;
  }
  function closeModal() { var d = document.getElementById('tgad'); if (d) d.remove(); }

  /* ---------- ad engine ---------- */
  function demoAd(kind) {
    return new Promise(function (res) {
      var secs = 5, d = modal('<h3>Demo ad</h3><div class="vid">Your video ad plays here</div><div class="bar"><i id="tgadp"></i></div><p id="tgadt">The real app shows an AdMob ' + kind + ' ad. This is a stand-in.</p><div class="row"><button id="tgadx" disabled>Wait 5</button></div>');
      var t0 = Date.now(), iv = setInterval(function () {
        var el = (Date.now() - t0) / 1000, left = Math.max(0, Math.ceil(secs - el));
        var p = document.getElementById('tgadp'); if (p) p.style.width = Math.min(100, el / secs * 100) + '%';
        var b = document.getElementById('tgadx'); if (!b) { clearInterval(iv); return; }
        if (el >= secs) { clearInterval(iv); b.disabled = false; b.textContent = 'Close ad'; b.className = 'go'; b.onclick = function () { closeModal(); res(true); }; } else b.textContent = 'Wait ' + left;
      }, 200);
    });
  }
  function nativeRewarded() {
    return new Promise(function (res) {
      var got = false, hs = [];
      function done(v) { hs.forEach(function (h) { try { h.remove(); } catch (e) { } }); res(v); }
      Promise.all([
        AdMob.addListener('onRewardedVideoAdReward', function () { got = true; }),
        AdMob.addListener('onRewardedVideoAdDismissed', function () { done(got); }),
        AdMob.addListener('onRewardedVideoAdFailedToLoad', function () { done(false); }),
        AdMob.addListener('onRewardedVideoAdFailedToShow', function () { done(false); })
      ]).then(function (h) { hs = h; return AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting: !CFG.LIVE }); })
        .then(function () { return AdMob.showRewardVideoAd(); }).catch(function () { done(false); });
    });
  }
  function nativeInterstitial() {
    return new Promise(function (res) {
      var hs = [];
      function done(v) { hs.forEach(function (h) { try { h.remove(); } catch (e) { } }); res(v); }
      Promise.all([
        AdMob.addListener('onInterstitialAdDismissed', function () { done(true); }),
        AdMob.addListener('onInterstitialAdFailedToLoad', function () { done(false); }),
        AdMob.addListener('onInterstitialAdFailedToShow', function () { done(false); })
      ]).then(function (h) { hs = h; return AdMob.prepareInterstitial({ adId: ids.interstitial || CFG.test.interstitial, isTesting: !CFG.LIVE }); })
        .then(function () { return AdMob.showInterstitial(); }).catch(function () { done(false); });
    });
  }
  function rewarded() { return AdMob ? nativeRewarded() : demoAd('rewarded video'); }
  function interstitial() {
    if (!AdMob) return demoAd('interstitial video');
    if (CFG.LIVE && !CFG.live.interstitial) return nativeRewarded(); // no interstitial unit yet, fall back to the video unit
    return nativeInterstitial();
  }

  function init() {
    if (ready) return; ready = true;
    if (AdMob) {
      AdMob.initialize({ initializeForTesting: !CFG.LIVE }) /* isTesting handled per ad below */.then(function () {
        AdMob.addListener('bannerAdSizeChanged', function (info) { document.documentElement.style.setProperty('--banner-h', (info && info.height ? info.height : 50) + 'px'); });
        document.documentElement.style.setProperty('--banner-h', '56px');
        return AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !CFG.LIVE });
      }).catch(function () { document.documentElement.style.setProperty('--banner-h', '0px'); });
    } else {
      var b = document.createElement('div'); b.id = 'tgbanner'; b.textContent = 'Banner ad slot (AdMob banner in the app)';
      document.body.appendChild(b); document.documentElement.style.setProperty('--banner-h', '50px');
    }
  }

  /* ---------- offers ---------- */
  function lockedKeys() { var r = []; Object.keys(LOCKED).forEach(function (c) { LOCKED[c].forEach(function (id) { if (!st.unlocked[key(c, id)]) r.push(key(c, id)); }); }); return r; }
  function offer(cat, id, label, done) {
    var left = lockedKeys().length;
    var d = modal('<h3>' + label + ' is locked</h3><p>Watch a short video ad to unlock it.</p><div class="row"><button id="tgyes" class="go">Watch 1 ad</button><button id="tgall" class="go">Watch all (' + left + ' ads)</button></div><div class="row" style="margin-top:8px"><button id="tgno">Not now</button></div>');
    document.getElementById('tgno').onclick = closeModal;
    function finish() { hooks.resume(); hooks.refresh(); if (done) done(); }
    document.getElementById('tgyes').onclick = function () {
      closeModal(); hooks.pause();
      rewarded().then(function (ok) {
        if (ok) { st.unlocked[key(cat, id)] = 1; save(); hooks.toast(label + ' unlocked.'); finish(); }
        else { hooks.resume(); hooks.toast('No ad available right now. Try again in a moment.'); }
      });
    };
    document.getElementById('tgall').onclick = function () {
      closeModal(); hooks.pause();
      var todo = lockedKeys(), n = todo.length, i = 0;
      function next() {
        if (!todo.length) { hooks.toast('Everything unlocked.'); finish(); return; }
        hooks.toast('Ad ' + (++i) + ' of ' + n);
        rewarded().then(function (ok) {
          if (!ok) { hooks.toast(i > 1 ? 'Stopped. ' + (i - 1) + ' unlocked, ' + todo.length + ' still locked.' : 'No ad available right now. Try again in a moment.'); finish(); return; }
          st.unlocked[todo.shift()] = 1; save(); hooks.refresh(); next();
        });
      }
      next();
    };
  }
  function openAges() {
    var cap = nextTierCap();
    if (cap == null) { hooks.toast('All ages are unlocked.'); return; }
    var names = hooks.eraNames || [];
    var from = eraCap() + 1;
    var d = modal('<h3>Unlock higher ages</h3><p>Realms stop advancing after ' + (names[eraCap()] || 'age ' + (eraCap() + 1)) + '. Watch an ad to let them reach ' + (names[cap] || 'age ' + (cap + 1)) + '.</p><div class="row"><button id="tgno">Not now</button><button id="tgyes" class="go">Watch ad</button></div>');
    document.getElementById('tgno').onclick = closeModal;
    document.getElementById('tgyes').onclick = function () {
      closeModal(); hooks.pause();
      rewarded().then(function (ok) {
        hooks.resume();
        if (ok) { st.tier++; save(); hooks.toast('Ages unlocked up to ' + (names[cap] || cap + 1) + '.'); hooks.refresh(); }
        else hooks.toast('No ad available right now. Try again in a moment.');
      });
    };
  }

  /* ---------- timed ad breaks ---------- */
  var played = 0, busy = false, gap = CFG.firstAdMinutes * 60;
  function nextGap() { return (CFG.minGapMinutes + Math.random() * (CFG.maxGapMinutes - CFG.minGapMinutes)) * 60; }
  function tick(dt, paused) {
    if (!ready || busy || paused || document.hidden || document.getElementById('tgad')) return;
    played += dt;
    if (played >= gap) {
      busy = true; played = 0; gap = nextGap(); hooks.pause();
      interstitial().then(function () { st.shown++; save(); hooks.resume(); busy = false; });
    }
  }

  window.TGAds = {
    cfg: CFG, hooks: hooks, init: init, isLocked: isLocked, offer: offer, eraCap: eraCap, openAges: openAges, tick: tick,
    state: st, nextTierCap: nextTierCap, key: key, _reset: function () { st.unlocked = {}; st.shown = 0; st.tier = 0; st.all = 0; save(); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

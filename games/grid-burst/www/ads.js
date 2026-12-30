/* ================= AD CONFIG: the only place to edit IDs ================= */
const AD_CONFIG = {
  LIVE: true, // false = Google test ads (isTesting: true). Set true only after pasting BOTH real IDs.

  TEST_APP_ID: 'ca-app-pub-3940256099942544~3347511713',
  TEST_REWARDED_ID: 'ca-app-pub-3940256099942544/5224354917',

  REAL_APP_ID: 'ca-app-pub-9195994664720455~2088945311',      // Tiny Gods App ID (reused). Replace with a Grid Burst App ID when you have one
  REAL_REWARDED_ID: 'ca-app-pub-9195994664720455/4279084252', // Tiny Gods rewarded unit (reused). Replace with a Grid Burst rewarded unit
};
/* ========================================================================= */

const Ads = (() => {
  const cap = window.Capacitor;
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const plugin = () => (native && cap.Plugins ? cap.Plugins.AdMob : null);
  const testing = !AD_CONFIG.LIVE;
  const unitId = () => (AD_CONFIG.LIVE ? AD_CONFIG.REAL_REWARDED_ID : AD_CONFIG.TEST_REWARDED_ID);
  const simulateNoAd = !native && new URLSearchParams(location.search).has('noad');

  let initPromise = null, ready = false, loading = null, session = null;
  const api = { onPause: null, onResume: null };

  function on(name, fn) { plugin().addListener(name, fn); }

  function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (!native) { ready = !simulateNoAd; return; }
      if (!plugin()) return;
      on('onRewardedVideoAdShowed', () => { if (session) clearTimeout(session.timer); });
      on('onRewardedVideoAdReward', () => { if (session) session.rewarded = true; });
      // the short delay covers a reward event that lands just after dismiss
      on('onRewardedVideoAdDismissed', () => {
        const s = session;
        if (s) setTimeout(() => finish(s, s.rewarded ? 'rewarded' : 'skipped'), 300);
      });
      on('onRewardedVideoAdFailedToShow', () => finish(session, 'unavailable'));
      await plugin().initialize({ initializeForTesting: testing });
      preload();
    })().catch(e => console.warn('Ads init failed', e));
    return initPromise;
  }

  function preload() {
    if (!native) { ready = !simulateNoAd; return; }
    if (!plugin() || ready || loading) return;
    loading = plugin().prepareRewardVideoAd({ adId: unitId(), isTesting: testing })
      .then(() => { ready = true; })
      .catch(e => { ready = false; console.warn('Ad load failed', e); })
      .finally(() => { loading = null; });
  }

  function finish(s, result) {
    if (!s || s !== session || s.done) return; // each show resolves exactly once
    s.done = true;
    clearTimeout(s.timer);
    session = null;
    if (api.onResume) api.onResume();
    preload();
    s.callback(result === 'rewarded', result);
  }

  /* callback(rewarded, result) where result is 'rewarded' | 'skipped' | 'unavailable'.
     Call ONLY from the player's "Watch ad" tap. */
  function showRevive(callback) {
    if (session) return;
    if (!native) { callback(true, 'rewarded'); return; } // website: free revive
    if (!ready || (native && !plugin())) { preload(); callback(false, 'unavailable'); return; }
    ready = false;
    const s = session = { callback, rewarded: false, done: false, timer: null };
    if (api.onPause) api.onPause();
    s.timer = setTimeout(() => finish(s, 'unavailable'), 6000); // ad never appeared
    plugin().showRewardVideoAd().catch(() => finish(s, 'unavailable'));
  }

  return Object.assign(api, { init, preload, showRevive, config: AD_CONFIG, isNative: native });
})();
window.Ads = Ads;

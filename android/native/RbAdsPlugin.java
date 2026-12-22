package com.royalbilliard8.app;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.appopen.AppOpenAd;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

// Google AdMob for the game's page (our own small Capacitor plugin):
// init({rewardedId, interstitialId, appOpenId, bannerId}), ready(), showRewarded(), showInterstitial(), showAppOpen(), banner({show, x, y, w, h, dpr, destroy}).
// init() first asks Google's consent library (UMP: the consent screen is shown only where the law needs it, its text is set in the AdMob console), then starts the SDK only when ads may be requested.
// It resolves {inited}; inited=false means "no consent / SDK not ready": the page shows no ads and asks again later.
// showRewarded() resolves {shown, rewarded, reason?}: rewarded is true only when the player watched the video to its end (onUserEarnedReward); showInterstitial() and showAppOpen() resolve {shown, reason?}.
// The App open ad is the format Google made for an ad when the app is opened or brought back (the page decides when: see appOpenOk / appOpenTry in index.html).
// banner() is the home screen's small ad (Dec 20): Google's standard 320x50 banner, laid over the page, centred in the box (x, y, w, h: CSS px of the page, dpr = its devicePixelRatio) the page names;
// show=false hides it (and pauses it: a hidden banner never refreshes), destroy=true also frees it (the Ad-Free owner). It resolves {shown, loaded, reason?}: reason "space" = the box is smaller than the banner.
// THREADS (Dec 21, the owner: "the game closes by itself"): Capacitor calls a @PluginMethod on its own "CapacitorPlugins" thread, Google's library throws there ("#008 Must be called on the main UI thread"),
// and an exception on that thread closes the whole app. ready() used to load the missing ads right on that thread: whenever an ad had not come (no fill, VPN) the next ready() closed the game. So everything here runs
// through ui() = the main thread, inside try / catch; nothing of Google's library is touched anywhere else. The ads are loaded ONE at a time (three ad pages at once next to the game's own page can use up a small phone's memory).
// UNITY ADS (Dec 22): nothing here calls it. It bids inside Google's own auction through Google's adapter (the workflow adds both libraries); a mediation group in the AdMob console switches it on or off, and an ad of
// Unity comes through the same callbacks as one of Google's. It has no App open format.
// The ad unit ids come from the game server (/api/auth/config -> admob); the AdMob APP id sits in the manifest (the workflow writes it from android/admob_app_id.txt).
@CapacitorPlugin(name = "RbAds")
public class RbAdsPlugin extends Plugin {
    private static final String TAG = "RbAds";
    private static final int RW = 0, IN = 1, AO = 2;   // the three kinds: rewarded video, interstitial (between games), app open (when the app is opened)
    private static final long MAX_AGE = 50L * 60L * 1000L;   // a rewarded / interstitial ad expires after an hour: older ones are thrown away and loaded again
    private static final long MAX_AGE_AO = 3L * 60L * 60L * 1000L;   // an App open ad expires after 4 hours (Google's rule): kept 3 at most
    private static final long INIT_MAX = 8000L;   // Google waits for every ad network (Unity Ads, Dec 22) before it says "ready", up to half a minute on a slow line: after 8 s the ads are asked for anyway, a late network joins the next one
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean inited = false, started = false, earned = false;
    private boolean paused = false;
    private int loadingK = -1;   // the ad being loaded (-1 = none) and since when
    private long loadingAt = 0;
    private final long[] wait = new long[3];   // not before this moment (SystemClock.elapsedRealtime) the ad is asked for again
    private final long[] at = new long[3];
    private final int[] tries = new int[3];
    private final PluginCall[] calls = new PluginCall[3];
    private String rid = "", iid = "", aid = "", bid = "";
    private AdView banner;   // the home screen's banner (null until the page first wants it)
    private boolean bWant = false, bLoaded = false, bLoading = false;
    private int bTries = 0;
    private RewardedAd rewarded;
    private InterstitialAd inter;
    private AppOpenAd appOpen;

    private boolean has(int k) { return k == RW ? rewarded != null : k == IN ? inter != null : appOpen != null; }
    private boolean isReady(int k) { return has(k) && System.currentTimeMillis() - at[k] < (k == AO ? MAX_AGE_AO : MAX_AGE); }
    private String id(int k) { return k == RW ? rid : k == IN ? iid : aid; }

    private JSObject state() {
        JSObject o = new JSObject();
        o.put("inited", inited);
        o.put("rewarded", isReady(RW));
        o.put("interstitial", isReady(IN));
        o.put("appOpen", isReady(AO));
        o.put("privacy", privacyWanted());
        return o;
    }

    // Google asks for a button in the app where the player can change their choice about ads (Europe, the US states with such a law): true where it does
    private boolean privacyWanted() {
        try { return UserMessagingPlatform.getConsentInformation(getContext()).getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED; }
        catch (Throwable t) { return false; }
    }

    @PluginMethod
    public void privacy(final PluginCall call) {   // that button: Google's own form
        ui(call, new Runnable() { @Override public void run() {
            Activity a = act();
            if (a == null) { call.resolve(state()); return; }
            UserMessagingPlatform.showPrivacyOptionsForm(a, new com.google.android.ump.ConsentForm.OnConsentFormDismissedListener() {
                @Override public void onConsentFormDismissed(com.google.android.ump.FormError e) {
                    usChoice();
                    JSObject o = state();
                    if (e != null) { Log.w(TAG, "privacy form: " + e.getMessage()); o.put("error", e.getMessage()); }
                    call.resolve(o);
                }
            });
        } });
    }

    // A US player's "do not sell or share my data" (Google's form): Google's library obeys it by itself, Unity's does not read it, so it is told here
    private void usChoice() {
        try {
            android.content.SharedPreferences p = getContext().getSharedPreferences(getContext().getPackageName() + "_preferences", android.content.Context.MODE_PRIVATE);   // (where the form writes)
            com.unity3d.ads.UnityAds.setUserOptOut(usOptOut(p.getString("IABGPP_HDR_GppString", ""), p.getString("IABUSPrivacy_String", "")));
        } catch (Throwable t) { Log.w(TAG, "us choice", t); }
    }

    // <US_OPT_OUT> (tools/test_us_optout.sh takes this part out and runs it)
    // The two standard texts of the form: IAB's GPP string (a header with the numbers of the laws in it, then one part per law, all in base64url bits) and the older 4-letter US Privacy string.
    // TRUE = opted out; FALSE = a US law applies and the player did not opt out; null = no US law (nothing is said). A US part that cannot be read (a newer format) counts as opted out: the careful side.
    static Boolean usOptOut(String gpp, String usp) {
        Boolean r = null;
        if (usp != null && usp.length() == 4 && usp.charAt(2) != '-') r = Character.toUpperCase(usp.charAt(2)) != 'N';
        if (gpp == null || gpp.isEmpty()) return r;
        try {
            String[] part = gpp.split("~");
            java.util.List<Integer> ids = gppIds(gppBits(part[0]));
            for (int i = 0; i < ids.size(); i++) {
                int id = ids.get(i);
                if (id < 6) continue;   // (2, 5 = Europe, Canada: read by Unity itself)
                Boolean one = id == 6 ? usOptOut("", part[i + 1]) : Boolean.valueOf(gppOut(id, gppBits(part[i + 1].split("\\.")[0])));
                if (one != null && (r == null || one)) r = one;
            }
            return r;
        } catch (RuntimeException e) { return Boolean.TRUE; }
    }

    private static String gppBits(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) {
            int v = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".indexOf(c);
            if (v < 0) throw new IllegalArgumentException("gpp");
            for (int k = 5; k >= 0; k--) b.append((v >> k) & 1);
        }
        return b.toString();
    }

    // the header: type 3, version 1, how many entries, then each entry: 0 + one number, or 1 + a range; a number is in Fibonacci code and counts from the one before it
    private static java.util.List<Integer> gppIds(String b) {
        if (Integer.parseInt(b.substring(0, 12), 2) != (3 << 6 | 1)) throw new IllegalArgumentException("gpp header");
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        int n = Integer.parseInt(b.substring(12, 24), 2), at = 24, last = 0;
        for (int i = 0; i < n; i++) {
            int many = b.charAt(at++) == '1' ? 2 : 1, first = 0;
            for (int k = 0; k < many; k++) {
                int end = b.indexOf("11", at), x = 1, y = 2;
                if (end < 0) throw new IllegalArgumentException("gpp header");
                for (int p = at; p <= end; p++) { if (b.charAt(p) == '1') last += x; int z = x + y; x = y; y = z; }
                at = end + 2;
                if (k == 0) first = last;
            }
            for (int id = first; id <= last; id++) ids.add(id);
        }
        return ids;
    }

    // one US law's part: the 2-bit answers "sale", "sharing / targeted ads" (the all-states part 7 has three) stand at its own place; 1 = opted out
    private static boolean gppOut(int id, String b) {
        int v = Integer.parseInt(b.substring(0, 6), 2);
        if (id > 27 || v < 1 || v > (id == 7 ? 2 : 1)) return true;
        int at = id == 7 ? 18 : id == 11 || id == 18 ? 14 : id >= 24 ? 16 : 12;
        for (int k = 0; k < (id == 7 ? 3 : 2); k++) if (b.startsWith("01", at + 2 * k)) return true;
        return b.length() < at + 4;
    }
    // </US_OPT_OUT>

    // everything runs here: on the main thread, and an error of Google's library never leaves this plugin
    private void ui(final PluginCall call, final Runnable r) {
        main.post(new Runnable() {
            @Override public void run() {
                try { r.run(); } catch (Throwable t) {
                    Log.w(TAG, "error", t);
                    if (call != null) { try { no(call, "error"); } catch (Throwable ignore) { /* answered already */ } }
                }
            }
        });
    }

    private Activity act() {   // the activity, or null when it cannot show anything any more (a window opened over a closed activity closes the app)
        Activity a = getActivity();
        return a == null || a.isFinishing() || a.isDestroyed() ? null : a;
    }

    @PluginMethod
    public void init(final PluginCall call) {
        rid = call.getString("rewardedId", "");
        iid = call.getString("interstitialId", "");
        aid = call.getString("appOpenId", "");
        bid = call.getString("bannerId", "");
        if (rid.isEmpty()) { call.reject("ids missing"); return; }
        main.post(new Runnable() {
            @Override public void run() {
                final Activity a = act();
                if (a == null) { call.reject("no activity"); return; }
                if (inited) { call.resolve(state()); return; }
                if (started) { call.resolve(state()); return; }   // a start is already running: the page asks again later
                started = true;
                try {
                    final ConsentInformation ci = UserMessagingPlatform.getConsentInformation(a);
                    ci.requestConsentInfoUpdate(a, new ConsentRequestParameters.Builder().build(),
                        new ConsentInformation.OnConsentInfoUpdateSuccessListener() {
                            @Override public void onConsentInfoUpdateSuccess() {
                                try {
                                    Activity b = act();
                                    if (b == null) { started = false; call.resolve(state()); return; }   // the game was closed meanwhile: no consent window, the next start asks again
                                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(b, new ConsentDone(ci, call));
                                } catch (Throwable t) { Log.w(TAG, "consent", t); go(ci, call); }
                            }
                        },
                        new ConsentInformation.OnConsentInfoUpdateFailureListener() {
                            @Override public void onConsentInfoUpdateFailure(@NonNull com.google.android.ump.FormError e) { go(ci, call); }
                        });
                } catch (Throwable t) {
                    started = false;
                    call.reject("init failed: " + t.getMessage());
                }
            }
        });
    }

    private class ConsentDone implements com.google.android.ump.ConsentForm.OnConsentFormDismissedListener {
        private final ConsentInformation ci; private final PluginCall call;
        ConsentDone(ConsentInformation ci, PluginCall call) { this.ci = ci; this.call = call; }
        @Override public void onConsentFormDismissed(com.google.android.ump.FormError e) { go(ci, call); }
    }

    private void go(ConsentInformation ci, final PluginCall call) {   // the consent step is over: ads may be requested only when Google's library says so
        try {
            if (inited) { call.resolve(state()); return; }
            if (!ci.canRequestAds()) { started = false; call.resolve(state()); return; }
            final Runnable ok = new Runnable() { @Override public void run() {   // (once: the first of the two calls below)
                if (inited) return;
                inited = true;
                call.resolve(state());
                pump(-1);
            } };
            usChoice();
            Activity a = act();   // (Unity's adapter wants the activity, not the application)
            MobileAds.initialize(a != null ? a : getContext(), new com.google.android.gms.ads.initialization.OnInitializationCompleteListener() {
                @Override public void onInitializationComplete(@NonNull com.google.android.gms.ads.initialization.InitializationStatus s) {
                    for (java.util.Map.Entry<String, com.google.android.gms.ads.initialization.AdapterStatus> e : s.getAdapterStatusMap().entrySet())   // (adb logcat -s RbAds: which networks take part)
                        Log.i(TAG, e.getKey() + " " + e.getValue().getInitializationState() + " " + e.getValue().getLatency() + " ms " + e.getValue().getDescription());
                    ui(call, ok);   // (Google calls this on any thread it likes)
                }
            });
            main.postDelayed(new Runnable() { @Override public void run() { ui(call, ok); } }, INIT_MAX);
        } catch (Throwable t) {
            started = false;
            call.reject("init failed: " + t.getMessage());
        }
    }

    @PluginMethod
    public void ready(final PluginCall call) {   // which ads are loaded; what is missing (expired or lost) is asked for again
        ui(call, new Runnable() { @Override public void run() { call.resolve(state()); pump(-1); } });
    }

    private void loaded(int k, Object ad) {
        if (loadingK == k) loadingK = -1;
        tries[k] = 0; wait[k] = 0; at[k] = System.currentTimeMillis();
        if (k == RW) rewarded = (RewardedAd) ad; else if (k == IN) inter = (InterstitialAd) ad; else appOpen = (AppOpenAd) ad;
        later(1500);   // then the next one
    }

    private void failed(int k) {   // no ad to show right now: asked again after 4, 8, 16 ... 128 seconds
        if (loadingK == k) loadingK = -1;
        if (k == RW) rewarded = null; else if (k == IN) inter = null; else appOpen = null;
        int n = ++tries[k];
        wait[k] = SystemClock.elapsedRealtime() + (1L << Math.min(7, n + 1)) * 1000L;
        later(1500);
    }

    private final Runnable pumpNow = new Runnable() {
        @Override public void run() { try { pump(-1); } catch (Throwable t) { Log.w(TAG, "pump", t); } }
    };

    private void later(long ms) { main.removeCallbacks(pumpNow); main.postDelayed(pumpNow, Math.max(250L, ms)); }

    // (main thread) asks Google for the ads that are missing, one after the other: App open first (wanted soonest, when the game has just opened), then the rewarded video, then the one between games.
    // `first` = the one the player wants right now (its waiting time is skipped)
    private void pump(int first) {
        if (!inited || paused || act() == null) return;
        long now = SystemClock.elapsedRealtime();
        if (loadingK >= 0) { if (now - loadingAt < 60000L) return; loadingK = -1; }   // (an answer that never came must not block the others)
        long soon = Long.MAX_VALUE;
        for (int k : new int[]{first, AO, RW, IN}) {
            if (k < 0 || id(k).isEmpty() || isReady(k) || calls[k] != null) continue;
            if (k == first || now >= wait[k]) { load(k); return; }
            soon = Math.min(soon, wait[k]);
        }
        if (soon < Long.MAX_VALUE) later(soon - now);
    }

    private void load(final int k) {   // (main thread, from pump only)
        final Activity a = act();
        if (a == null) return;
        loadingK = k; loadingAt = SystemClock.elapsedRealtime();
        try {
            AdRequest req = new AdRequest.Builder().build();
            if (k == RW) {
                RewardedAd.load(a, rid, req, new RewardedAdLoadCallback() {
                    @Override public void onAdLoaded(@NonNull RewardedAd ad) { loaded(RW, ad); }
                    @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { failed(RW); }
                });
            } else if (k == IN) {
                InterstitialAd.load(a, iid, req, new InterstitialAdLoadCallback() {
                    @Override public void onAdLoaded(@NonNull InterstitialAd ad) { loaded(IN, ad); }
                    @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { failed(IN); }
                });
            } else {
                AppOpenAd.load(a, aid, req, new AppOpenAd.AppOpenAdLoadCallback() {
                    @Override public void onAdLoaded(@NonNull AppOpenAd ad) { loaded(AO, ad); }
                    @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { failed(AO); }
                });
            }
        } catch (Throwable t) { Log.w(TAG, "load", t); failed(k); }
    }

    private void finish(int k, boolean shown) {
        PluginCall c = calls[k];
        calls[k] = null;
        if (k == RW) rewarded = null; else if (k == IN) inter = null; else appOpen = null;   // an AdMob ad is shown once
        boolean got = k == RW && shown && earned;
        if (k == RW) earned = false;
        if (c != null) {
            JSObject o = new JSObject();
            o.put("shown", shown);
            o.put("rewarded", got);
            if (!shown) o.put("reason", "display");
            c.resolve(o);
        }
        later(2500);   // the next one (when the ad's own page is closed)
    }

    private void no(PluginCall call, String why) {
        JSObject o = new JSObject();
        o.put("shown", false);
        o.put("rewarded", false);
        o.put("reason", why);
        call.resolve(o);
    }

    private boolean anyShowing() { return calls[RW] != null || calls[IN] != null || calls[AO] != null; }

    private void show(final PluginCall call, final int k) {
        main.post(new Runnable() {
            @Override public void run() {
                try {
                    Activity a = act();
                    if (!inited || a == null) { no(call, "not_ready"); return; }
                    if (anyShowing()) { no(call, "busy"); return; }   // one ad at a time
                    if (!isReady(k)) {   // not loaded yet (or expired): say so (the page tells the player) and make sure it is loading
                        no(call, "not_ready");
                        pump(k);
                        return;
                    }
                    FullScreenContentCallback cb = new FullScreenContentCallback() {
                        @Override public void onAdDismissedFullScreenContent() { finish(k, true); }
                        @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) { finish(k, false); }
                    };
                    calls[k] = call;
                    if (k == RW) {
                        earned = false;
                        rewarded.setFullScreenContentCallback(cb);
                        rewarded.show(a, new com.google.android.gms.ads.OnUserEarnedRewardListener() {
                            @Override public void onUserEarnedReward(@NonNull com.google.android.gms.ads.rewarded.RewardItem item) { earned = true; }
                        });
                    } else if (k == IN) {
                        inter.setFullScreenContentCallback(cb);
                        inter.show(a);
                    } else {
                        appOpen.setFullScreenContentCallback(cb);
                        appOpen.show(a);
                    }
                    main.postDelayed(new Runnable() {   // a show that never ends (the app went away ...) must not block the next ones
                        @Override public void run() { if (calls[k] == call) finish(k, false); }
                    }, 180000);
                } catch (Throwable t) {
                    Log.w(TAG, "show", t);
                    if (calls[k] == call) finish(k, false); else no(call, "display");
                }
            }
        });
    }

    // ---- the home screen's banner
    @PluginMethod
    public void banner(final PluginCall call) {
        final boolean want = Boolean.TRUE.equals(call.getBoolean("show", false)), kill = Boolean.TRUE.equals(call.getBoolean("destroy", false));
        final double x = call.getDouble("x", 0.0), y = call.getDouble("y", 0.0), w = call.getDouble("w", 0.0), h = call.getDouble("h", 0.0);
        final double dpr = Math.max(0.5, call.getDouble("dpr", 1.0));
        ui(call, new Runnable() {
            @Override public void run() {
                JSObject o = new JSObject();
                if (!want) { bannerHide(kill); o.put("shown", false); o.put("loaded", bLoaded); call.resolve(o); return; }
                if (!inited || bid.isEmpty() || act() == null || getBridge() == null || getBridge().getWebView() == null) { bannerHide(false); o.put("shown", false); o.put("reason", "not_ready"); call.resolve(o); return; }
                int bw = AdSize.BANNER.getWidthInPixels(getContext()), bh = AdSize.BANNER.getHeightInPixels(getContext());
                double zx = x * dpr, zy = y * dpr, zw = w * dpr, zh = h * dpr;
                if (bw > zw + 2 || bh > zh + 2) { bannerHide(false); o.put("shown", false); o.put("reason", "space"); call.resolve(o); return; }
                ViewGroup root = getActivity().findViewById(android.R.id.content);
                if (root == null) { o.put("shown", false); o.put("reason", "not_ready"); call.resolve(o); return; }
                if (banner == null) {
                    banner = new AdView(getActivity());
                    banner.setAdSize(AdSize.BANNER);
                    banner.setAdUnitId(bid);
                    banner.setAdListener(new AdListener() {
                        @Override public void onAdLoaded() { bLoading = false; bLoaded = true; bTries = 0; if (banner != null) banner.setVisibility(bWant ? View.VISIBLE : View.GONE); }
                        @Override public void onAdFailedToLoad(@NonNull LoadAdError e) {
                            bLoading = false;
                            long delay = Math.min(240000L, 30000L << Math.min(3, bTries++));   // no ad: asked again after 30, 60, 120, 240 s (only while the page still wants it)
                            main.postDelayed(new Runnable() { @Override public void run() { try { if (bWant && !bLoaded) bannerLoad(); } catch (Throwable t) { Log.w(TAG, "banner", t); } } }, delay);
                        }
                    });
                    banner.setVisibility(View.GONE);
                    root.addView(banner, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.START));
                }
                int[] wl = new int[2], rl = new int[2];
                getBridge().getWebView().getLocationInWindow(wl); root.getLocationInWindow(rl);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(bw, bh, Gravity.TOP | Gravity.START);
                lp.leftMargin = wl[0] - rl[0] + (int) Math.round(zx + (zw - bw) / 2.0);
                lp.topMargin = wl[1] - rl[1] + (int) Math.round(zy + (zh - bh) / 2.0);
                banner.setLayoutParams(lp);
                banner.bringToFront();
                bWant = true;
                if (bLoaded) { banner.setVisibility(View.VISIBLE); banner.resume(); }
                else bannerLoad();
                o.put("shown", bLoaded); o.put("loaded", bLoaded);
                call.resolve(o);
            }
        });
    }

    private void bannerLoad() {   // (on the main thread) the first ad is asked for only when the banner is wanted on the screen; then Google refreshes it by itself while it is shown
        if (banner == null || bLoading || bLoaded || !inited) return;
        bLoading = true;
        banner.setVisibility(View.VISIBLE);
        banner.loadAd(new AdRequest.Builder().build());
    }

    private void bannerHide(boolean kill) {   // (on the main thread)
        bWant = false;
        if (banner == null) return;
        banner.setVisibility(View.GONE);
        banner.pause();
        if (kill) {
            ViewGroup p = (ViewGroup) banner.getParent();
            if (p != null) p.removeView(banner);
            banner.destroy();
            banner = null; bLoaded = false; bLoading = false; bTries = 0;
        }
    }

    @Override
    protected void handleOnPause() { super.handleOnPause(); paused = true; try { if (banner != null) banner.pause(); } catch (Throwable t) { Log.w(TAG, "pause", t); } }

    @Override
    protected void handleOnResume() { super.handleOnResume(); paused = false; try { if (banner != null && bWant) banner.resume(); } catch (Throwable t) { Log.w(TAG, "resume", t); } later(1500); }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacksAndMessages(null);
        try { if (banner != null) { banner.destroy(); banner = null; } } catch (Throwable t) { Log.w(TAG, "destroy", t); }
        rewarded = null; inter = null; appOpen = null;
        super.handleOnDestroy();
    }

    @PluginMethod
    public void showRewarded(PluginCall call) { show(call, RW); }

    @PluginMethod
    public void showInterstitial(PluginCall call) { show(call, IN); }

    @PluginMethod
    public void showAppOpen(PluginCall call) { show(call, AO); }
}

package com.royalbilliard8.app;

import android.os.Handler;
import android.os.Looper;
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
// The ad unit ids come from the game server (/api/auth/config -> admob); the AdMob APP id sits in the manifest (the workflow writes it from android/admob_app_id.txt).
@CapacitorPlugin(name = "RbAds")
public class RbAdsPlugin extends Plugin {
    private static final int RW = 0, IN = 1, AO = 2;   // the three kinds: rewarded video, interstitial (between games), app open (when the app is opened)
    private static final long MAX_AGE = 50L * 60L * 1000L;   // a rewarded / interstitial ad expires after an hour: older ones are thrown away and loaded again
    private static final long MAX_AGE_AO = 3L * 60L * 60L * 1000L;   // an App open ad expires after 4 hours (Google's rule): kept 3 at most
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean inited = false, started = false, earned = false;
    private final boolean[] loading = new boolean[3];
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
        return o;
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
                if (getActivity() == null) { call.reject("no activity"); return; }
                if (inited) { call.resolve(state()); return; }
                if (started) { call.resolve(state()); return; }   // a start is already running: the page asks again later
                started = true;
                try {
                    final ConsentInformation ci = UserMessagingPlatform.getConsentInformation(getActivity());
                    ci.requestConsentInfoUpdate(getActivity(), new ConsentRequestParameters.Builder().build(),
                        new ConsentInformation.OnConsentInfoUpdateSuccessListener() {
                            @Override public void onConsentInfoUpdateSuccess() {
                                UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), new ConsentDone(ci, call));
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
        if (!ci.canRequestAds()) { started = false; call.resolve(state()); return; }
        try {
            MobileAds.initialize(getContext(), new com.google.android.gms.ads.initialization.OnInitializationCompleteListener() {
                @Override public void onInitializationComplete(@NonNull com.google.android.gms.ads.initialization.InitializationStatus s) {
                    inited = true;
                    load(AO);   // the App open ad first: it is the one wanted soonest (when the game has just opened)
                    load(RW);
                    load(IN);
                    call.resolve(state());
                }
            });
        } catch (Throwable t) {
            started = false;
            call.reject("init failed: " + t.getMessage());
        }
    }

    @PluginMethod
    public void ready(PluginCall call) {
        if (inited) { for (int k = 0; k < 3; k++) if (!isReady(k)) load(k); }   // expired or lost: load again
        call.resolve(state());
    }

    private void loaded(int k, Object ad) {
        loading[k] = false; tries[k] = 0; at[k] = System.currentTimeMillis();
        if (k == RW) rewarded = (RewardedAd) ad; else if (k == IN) inter = (InterstitialAd) ad; else appOpen = (AppOpenAd) ad;
    }

    private void failed(int k) {
        loading[k] = false;
        if (k == RW) rewarded = null; else if (k == IN) inter = null; else appOpen = null;
        retry(k);
    }

    private void load(final int k) {
        if (!inited || id(k).isEmpty() || loading[k] || isReady(k) || getActivity() == null) return;
        loading[k] = true;
        AdRequest req = new AdRequest.Builder().build();
        if (k == RW) {
            RewardedAd.load(getActivity(), rid, req, new RewardedAdLoadCallback() {
                @Override public void onAdLoaded(@NonNull RewardedAd ad) { loaded(RW, ad); }
                @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { failed(RW); }
            });
        } else if (k == IN) {
            InterstitialAd.load(getActivity(), iid, req, new InterstitialAdLoadCallback() {
                @Override public void onAdLoaded(@NonNull InterstitialAd ad) { loaded(IN, ad); }
                @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { failed(IN); }
            });
        } else {
            AppOpenAd.load(getActivity(), aid, req, new AppOpenAd.AppOpenAdLoadCallback() {
                @Override public void onAdLoaded(@NonNull AppOpenAd ad) { loaded(AO, ad); }
                @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { failed(AO); }
            });
        }
    }

    private void retry(final int k) {   // no ad to show right now: ask again after 2, 4, 8 ... 64 seconds
        int n = ++tries[k];
        long delay = (long) Math.pow(2, Math.min(6, n)) * 1000L;
        main.postDelayed(new Runnable() { @Override public void run() { load(k); } }, delay);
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
        load(k);   // the next one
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
                if (!inited || getActivity() == null) { no(call, "not_ready"); return; }
                if (anyShowing()) { no(call, "busy"); return; }   // one ad at a time
                if (!isReady(k)) {   // not loaded yet (or expired): say so (the page tells the player) and make sure it is loading
                    load(k);
                    no(call, "not_ready");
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
                    rewarded.show(getActivity(), new com.google.android.gms.ads.OnUserEarnedRewardListener() {
                        @Override public void onUserEarnedReward(@NonNull com.google.android.gms.ads.rewarded.RewardItem item) { earned = true; }
                    });
                } else if (k == IN) {
                    inter.setFullScreenContentCallback(cb);
                    inter.show(getActivity());
                } else {
                    appOpen.setFullScreenContentCallback(cb);
                    appOpen.show(getActivity());
                }
                main.postDelayed(new Runnable() {   // a show that never ends (the app went away ...) must not block the next ones
                    @Override public void run() { if (calls[k] == call) finish(k, false); }
                }, 180000);
            }
        });
    }

    // ---- the home screen's banner
    @PluginMethod
    public void banner(final PluginCall call) {
        final boolean want = Boolean.TRUE.equals(call.getBoolean("show", false)), kill = Boolean.TRUE.equals(call.getBoolean("destroy", false));
        final double x = call.getDouble("x", 0.0), y = call.getDouble("y", 0.0), w = call.getDouble("w", 0.0), h = call.getDouble("h", 0.0);
        final double dpr = Math.max(0.5, call.getDouble("dpr", 1.0));
        main.post(new Runnable() {
            @Override public void run() {
                JSObject o = new JSObject();
                if (!want) { bannerHide(kill); o.put("shown", false); o.put("loaded", bLoaded); call.resolve(o); return; }
                if (!inited || bid.isEmpty() || getActivity() == null || getBridge() == null || getBridge().getWebView() == null) { bannerHide(false); o.put("shown", false); o.put("reason", "not_ready"); call.resolve(o); return; }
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
                            main.postDelayed(new Runnable() { @Override public void run() { if (bWant && !bLoaded) bannerLoad(); } }, delay);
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
    protected void handleOnPause() { super.handleOnPause(); if (banner != null) banner.pause(); }

    @Override
    protected void handleOnResume() { super.handleOnResume(); if (banner != null && bWant) banner.resume(); }

    @Override
    protected void handleOnDestroy() { if (banner != null) { banner.destroy(); banner = null; } super.handleOnDestroy(); }

    @PluginMethod
    public void showRewarded(PluginCall call) { show(call, RW); }

    @PluginMethod
    public void showInterstitial(PluginCall call) { show(call, IN); }

    @PluginMethod
    public void showAppOpen(PluginCall call) { show(call, AO); }
}

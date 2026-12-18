package com.royalbilliard8.app;

import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

// Google AdMob for the game's page (our own small Capacitor plugin, the page talks to it exactly as it talked to the AppLovin one):
// init({rewardedId, interstitialId}), ready(), showRewarded(), showInterstitial().
// init() first asks Google's consent library (UMP: the consent screen is shown only where the law needs it, its text is set in the AdMob console), then starts the SDK only when ads may be requested.
// It resolves {inited}; inited=false means "no consent / SDK not ready": the page shows no ads and asks again later.
// showRewarded() resolves {shown, rewarded, reason?}: rewarded is true only when the player watched the video to its end (onUserEarnedReward); showInterstitial() resolves {shown}.
// The ad unit ids come from the game server (ADMOB_* env vars on Render); the AdMob APP id sits in the manifest (the workflow writes it from android/admob_app_id.txt).
@CapacitorPlugin(name = "RbAds")
public class RbAdsPlugin extends Plugin {
    private static final long MAX_AGE = 50L * 60L * 1000L;   // an AdMob ad expires after an hour: older ones are thrown away and loaded again
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean inited = false, started = false, earned = false, rLoading = false, iLoading = false;
    private String rid = "", iid = "";
    private RewardedAd rewarded;
    private InterstitialAd inter;
    private long rAt = 0, iAt = 0;
    private int rTry = 0, iTry = 0;
    private PluginCall rCall, iCall;

    private boolean rReady() { return rewarded != null && System.currentTimeMillis() - rAt < MAX_AGE; }
    private boolean iReady() { return inter != null && System.currentTimeMillis() - iAt < MAX_AGE; }

    private JSObject state() {
        JSObject o = new JSObject();
        o.put("inited", inited);
        o.put("rewarded", rReady());
        o.put("interstitial", iReady());
        return o;
    }

    @PluginMethod
    public void init(final PluginCall call) {
        rid = call.getString("rewardedId", "");
        iid = call.getString("interstitialId", "");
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
                    loadR();
                    loadI();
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
        if (inited) { if (!rReady()) loadR(); if (!iReady()) loadI(); }   // expired or lost: load again
        call.resolve(state());
    }

    private void loadR() {
        if (!inited || rLoading || rReady() || getActivity() == null) return;
        rLoading = true;
        RewardedAd.load(getActivity(), rid, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull RewardedAd ad) { rLoading = false; rewarded = ad; rAt = System.currentTimeMillis(); rTry = 0; }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { rLoading = false; rewarded = null; retry(true); }
        });
    }

    private void loadI() {
        if (!inited || iid.isEmpty() || iLoading || iReady() || getActivity() == null) return;
        iLoading = true;
        InterstitialAd.load(getActivity(), iid, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull InterstitialAd ad) { iLoading = false; inter = ad; iAt = System.currentTimeMillis(); iTry = 0; }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { iLoading = false; inter = null; retry(false); }
        });
    }

    private void retry(final boolean rw) {   // no ad to show right now: ask again after 2, 4, 8 ... 64 seconds
        int n = rw ? ++rTry : ++iTry;
        long delay = (long) Math.pow(2, Math.min(6, n)) * 1000L;
        main.postDelayed(new Runnable() { @Override public void run() { if (rw) loadR(); else loadI(); } }, delay);
    }

    private void finish(boolean rw, boolean shown) {
        PluginCall c = rw ? rCall : iCall;
        if (rw) { rCall = null; rewarded = null; } else { iCall = null; inter = null; }   // an AdMob ad is shown once
        boolean got = rw && shown && earned;
        if (rw) earned = false;
        if (c != null) {
            JSObject o = new JSObject();
            o.put("shown", shown);
            o.put("rewarded", got);
            if (!shown) o.put("reason", "display");
            c.resolve(o);
        }
        if (rw) loadR(); else loadI();   // the next one
    }

    private void no(PluginCall call, String why) {
        JSObject o = new JSObject();
        o.put("shown", false);
        o.put("rewarded", false);
        o.put("reason", why);
        call.resolve(o);
    }

    private void show(final PluginCall call, final boolean rw) {
        main.post(new Runnable() {
            @Override public void run() {
                if (!inited || getActivity() == null) { no(call, "not_ready"); return; }
                if ((rw ? rCall : iCall) != null) { no(call, "busy"); return; }
                if (!(rw ? rReady() : iReady())) {   // not loaded yet (or expired): say so (the page tells the player) and make sure it is loading
                    if (rw) loadR(); else loadI();
                    no(call, "not_ready");
                    return;
                }
                FullScreenContentCallback cb = new FullScreenContentCallback() {
                    @Override public void onAdDismissedFullScreenContent() { finish(rw, true); }
                    @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) { finish(rw, false); }
                };
                if (rw) {
                    rCall = call; earned = false;
                    rewarded.setFullScreenContentCallback(cb);
                    rewarded.show(getActivity(), new com.google.android.gms.ads.OnUserEarnedRewardListener() {
                        @Override public void onUserEarnedReward(@NonNull com.google.android.gms.ads.rewarded.RewardItem item) { earned = true; }
                    });
                } else {
                    iCall = call;
                    inter.setFullScreenContentCallback(cb);
                    inter.show(getActivity());
                }
                main.postDelayed(new Runnable() {   // a show that never ends (the app went away ...) must not block the next ones
                    @Override public void run() { if ((rw ? rCall : iCall) == call) finish(rw, false); }
                }, 180000);
            }
        });
    }

    @PluginMethod
    public void showRewarded(PluginCall call) { show(call, true); }

    @PluginMethod
    public void showInterstitial(PluginCall call) { show(call, false); }
}

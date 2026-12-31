package com.pakhet.app;

import android.app.Activity;
import android.util.Log;

import androidx.annotation.NonNull;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Pakhet Gerçek Google AdMob (Interstitial + Rewarded, G-derecelendirme) &
 * Google Play Billing v7 (Aylık/Yıllık Tam Sürüm + Esnaf Pro) Yöneticisi.
 */
public class MonetizeManager implements PurchasesUpdatedListener {
    private static final String TAG = "PakhetMonetize";
    private static final List<String> SUB_SKUS = Arrays.asList(
            "pakhet_premium_monthly",
            "pakhet_premium_yearly",
            "pakhet_merchant_monthly",
            "pakhet_merchant_yearly"
    );

    public interface BoolCallback { void onResult(boolean ok); }
    public interface BillingCallback { void onResult(boolean ok, String sku, String message); }
    public interface RestoreCallback { void onResult(String skusJson); }

    private final Activity activity;
    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;
    private boolean loadingInterstitial = false;
    private boolean loadingRewarded = false;

    private BillingClient billingClient;
    private boolean billingReady = false;
    private final Map<String, ProductDetails> productMap = new HashMap<>();
    private final Map<String, String> priceMap = new HashMap<>();
    private BillingCallback pendingPurchaseCb = null;
    private String pendingPurchaseSku = "";

    public MonetizeManager(Activity activity) {
        this.activity = activity;
        initAds();
        initBilling();
    }

    private void initAds() {
        try {
            RequestConfiguration rc = MobileAds.getRequestConfiguration()
                    .toBuilder()
                    .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
                    .build();
            MobileAds.setRequestConfiguration(rc);
            MobileAds.initialize(activity, status -> activity.runOnUiThread(() -> {
                preloadInterstitial();
                preloadRewarded();
            }));
        } catch (Throwable t) {
            Log.w(TAG, "AdMob init skipped: " + t.getMessage());
        }
    }

    public void preloadInterstitial() {
        if (loadingInterstitial || interstitialAd != null) return;
        String unitId = BuildConfig.ADMOB_INTERSTITIAL_ID;
        if (unitId == null || unitId.trim().isEmpty()) return;
        loadingInterstitial = true;
        AdRequest req = new AdRequest.Builder().build();
        InterstitialAd.load(activity, unitId, req, new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull InterstitialAd ad) {
                loadingInterstitial = false;
                interstitialAd = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError err) {
                loadingInterstitial = false;
                interstitialAd = null;
                Log.w(TAG, "Interstitial load failed: " + err.getMessage());
            }
        });
    }

    public void preloadRewarded() {
        if (loadingRewarded || rewardedAd != null) return;
        String unitId = BuildConfig.ADMOB_REWARDED_ID;
        if (unitId == null || unitId.trim().isEmpty()) return;
        loadingRewarded = true;
        AdRequest req = new AdRequest.Builder().build();
        RewardedAd.load(activity, unitId, req, new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd ad) {
                loadingRewarded = false;
                rewardedAd = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError err) {
                loadingRewarded = false;
                rewardedAd = null;
            }
        });
    }

    public void showInterstitial(String placement, BoolCallback cb) {
        activity.runOnUiThread(() -> {
            if (interstitialAd == null) {
                preloadInterstitial();
                cb.onResult(false);
                return;
            }
            InterstitialAd ad = interstitialAd;
            interstitialAd = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadInterstitial();
                    cb.onResult(true);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadInterstitial();
                    cb.onResult(false);
                }
            });
            try {
                ad.show(activity);
            } catch (Throwable t) {
                preloadInterstitial();
                cb.onResult(false);
            }
        });
    }

    public void showRewarded(String placement, BoolCallback cb) {
        activity.runOnUiThread(() -> {
            if (rewardedAd == null) {
                preloadRewarded();
                cb.onResult(false);
                return;
            }
            RewardedAd ad = rewardedAd;
            rewardedAd = null;
            final boolean[] earned = {false};
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadRewarded();
                    cb.onResult(earned[0]);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadRewarded();
                    cb.onResult(false);
                }
            });
            try {
                ad.show(activity, rewardItem -> earned[0] = true);
            } catch (Throwable t) {
                preloadRewarded();
                cb.onResult(false);
            }
        });
    }

    // ---- Google Play Billing v8 ----
    private void initBilling() {
        try {
            PendingPurchasesParams pendingParams = PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    .enablePrepaidPlans()
                    .build();
            billingClient = BillingClient.newBuilder(activity.getApplicationContext())
                    .setListener(this)
                    .enablePendingPurchases(pendingParams)
                    .build();
            connectBilling(null);
        } catch (Throwable t) {
            Log.w(TAG, "Billing init failed: " + t.getMessage());
        }
    }

    private void connectBilling(Runnable onReady) {
        if (billingClient == null) return;
        if (billingReady && billingClient.isReady()) {
            if (onReady != null) onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult res) {
                billingReady = res.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (billingReady) {
                    queryProducts();
                    if (onReady != null) onReady.run();
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                billingReady = false;
            }
        });
    }

    private void queryProducts() {
        if (!billingReady || billingClient == null) return;
        List<QueryProductDetailsParams.Product> prods = new ArrayList<>();
        for (String sku : SUB_SKUS) {
            prods.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(sku)
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build());
        }
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder().setProductList(prods).build();
        billingClient.queryProductDetailsAsync(params, (res, result) -> {
            List<ProductDetails> list = result != null ? result.getProductDetailsList() : null;
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK || list == null) return;
            synchronized (productMap) {
                for (ProductDetails pd : list) {
                    productMap.put(pd.getProductId(), pd);
                    List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
                    if (offers != null && !offers.isEmpty()) {
                        List<ProductDetails.PricingPhase> phases = offers.get(0).getPricingPhases().getPricingPhaseList();
                        if (!phases.isEmpty()) {
                            priceMap.put(pd.getProductId(), phases.get(phases.size() - 1).getFormattedPrice());
                        }
                    }
                }
            }
        });
    }

    public String getPricesJson() {
        synchronized (productMap) {
            return new JSONObject(priceMap).toString();
        }
    }

    public void purchaseSubscription(String sku, BillingCallback cb) {
        if (billingClient == null) {
            cb.onResult(false, sku, "Google Play Faturalandırma hazır değil.");
            return;
        }
        connectBilling(() -> activity.runOnUiThread(() -> {
            ProductDetails pd;
            synchronized (productMap) {
                pd = productMap.get(sku);
            }
            if (pd == null) {
                queryProducts();
                cb.onResult(false, sku, "Bu abonelik paketi Google Play Console’da henüz aktif edilmemiş.");
                return;
            }
            List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
            if (offers == null || offers.isEmpty()) {
                cb.onResult(false, sku, "Abonelik teklifi bulunamadı.");
                return;
            }
            String offerToken = offers.get(0).getOfferToken();
            BillingFlowParams.ProductDetailsParams pdParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(pd)
                    .setOfferToken(offerToken)
                    .build();
            BillingFlowParams flow = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Arrays.asList(pdParams))
                    .build();
            pendingPurchaseCb = cb;
            pendingPurchaseSku = sku;
            BillingResult r = billingClient.launchBillingFlow(activity, flow);
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                pendingPurchaseCb = null;
                cb.onResult(false, sku, "Ödeme ekranı açılamadı (" + r.getResponseCode() + ").");
            }
        }));
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult res, List<Purchase> purchases) {
        BillingCallback cb = pendingPurchaseCb;
        String sku = pendingPurchaseSku;
        pendingPurchaseCb = null;
        if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    acknowledgeIfNeeded(p);
                    String boughtSku = p.getProducts().isEmpty() ? sku : p.getProducts().get(0);
                    if (cb != null) cb.onResult(true, boughtSku, "");
                    return;
                }
            }
        }
        if (cb != null) {
            String msg = res.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED
                    ? "Satın alma iptal edildi."
                    : "Satın alma tamamlanamadı.";
            cb.onResult(false, sku, msg);
        }
    }

    private void acknowledgeIfNeeded(Purchase p) {
        if (p.isAcknowledged() || billingClient == null) return;
        AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(p.getPurchaseToken())
                .build();
        billingClient.acknowledgePurchase(params, r -> { });
    }

    public void restorePurchases(RestoreCallback cb) {
        if (billingClient == null) {
            cb.onResult("[]");
            return;
        }
        connectBilling(() -> {
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build();
            billingClient.queryPurchasesAsync(params, (res, purchases) -> {
                JSONArray arr = new JSONArray();
                if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            acknowledgeIfNeeded(p);
                            for (String s : p.getProducts()) arr.put(s);
                        }
                    }
                }
                cb.onResult(arr.toString());
            });
        });
    }

    public void destroy() {
        try {
            if (billingClient != null) billingClient.endConnection();
        } catch (Throwable ignored) { }
    }
}

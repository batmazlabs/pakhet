package com.pakhet.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {
    public static final String EXTRA_ARRIVE_PLACE_ID = "arrivePlaceId";
    public static final String EXTRA_OPEN_HELP_ID = "openHelpId";
    public static final String EXTRA_REVIEW_PLACE_ID = "reviewPlaceId";

    private static final String APP_HOST = "appassets.pakhet.local";
    private static final String START_URL = "https://" + APP_HOST + "/index.html";
    private static final int REQ_LOCATION = 1001;
    private static final int REQ_CAMERA = 1002;
    private static final int REQ_FILE_CHOOSER = 1003;
    private static final int REQ_RUNTIME = 1004;

    private WebView webView;
    private PermissionRequest pendingWebPermission;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingArrivePlaceId = null;
    private String pendingOpenHelpId = null;
    private String pendingReviewPlaceId = null;
    private boolean pageLoaded = false;
    private static final String VIBILIA_PKG = "com.vibilia.app";
    /** Uygulama ekrandayken varış bildirimi gösterilmez; varış ekranı zaten açılır. */
    static volatile boolean inForeground = false;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingSpeech = null;
    private MonetizeManager monetize;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFFCF7F8);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        // APK güncellemelerinde eski sürüm (ör. v3.4.1) önbelleğinin açılmaması için disk cache kapalı
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.clearCache(true);

        PakhetBridge bridge = new PakhetBridge();
        webView.addJavascriptInterface(bridge, "PakhetNative");
        monetize = new MonetizeManager(this);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equals(uri.getHost())) {
                    return serveAsset(uri.getPath());
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                if (APP_HOST.equals(uri.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                } catch (Exception ignored) {
                    return false;
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                dispatchPendingDeepLinks();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                        || hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                    callback.invoke(origin, true, true);
                } else {
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    requestPermissions(
                            new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION},
                            REQ_LOCATION
                    );
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean needsCamera = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            needsCamera = true;
                        }
                    }
                    if (needsCamera && !hasPermission(Manifest.permission.CAMERA)) {
                        pendingWebPermission = request;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                    } else {
                        request.grant(request.getResources());
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        captureDeepLink(getIntent());

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureDeepLink(intent);
        dispatchPendingDeepLinks();
    }

    private void captureDeepLink(Intent intent) {
        if (intent == null) return;
        String arrivePid = intent.getStringExtra(EXTRA_ARRIVE_PLACE_ID);
        String helpId = intent.getStringExtra(EXTRA_OPEN_HELP_ID);
        String reviewPid = intent.getStringExtra(EXTRA_REVIEW_PLACE_ID);
        if (arrivePid != null && !arrivePid.isEmpty()) pendingArrivePlaceId = arrivePid;
        if (helpId != null && !helpId.isEmpty()) pendingOpenHelpId = helpId;
        if (reviewPid != null && !reviewPid.isEmpty()) pendingReviewPlaceId = reviewPid;
    }

    private void dispatchPendingDeepLinks() {
        if (!pageLoaded || webView == null) return;
        if (pendingArrivePlaceId != null) {
            final String pid = pendingArrivePlaceId.replace("'", "");
            pendingArrivePlaceId = null;
            runOnUiThread(() -> webView.evaluateJavascript("window.__pakhetOnArrive && window.__pakhetOnArrive('" + pid + "')", null));
        }
        if (pendingOpenHelpId != null) {
            final String hid = pendingOpenHelpId.replace("'", "");
            pendingOpenHelpId = null;
            runOnUiThread(() -> webView.evaluateJavascript("window.__pakhetOnOpenHelp && window.__pakhetOnOpenHelp('" + hid + "')", null));
        }
        if (pendingReviewPlaceId != null) {
            final String rpid = pendingReviewPlaceId.replace("'", "");
            pendingReviewPlaceId = null;
            runOnUiThread(() -> webView.evaluateJavascript("window.__pakhetOnVisitReview && window.__pakhetOnVisitReview('" + rpid + "')", null));
        }
    }

    private class PakhetBridge {
        /** Ekran kapanınca da varış bildirimi gelsin diye konum servisini başlatır. Başka uygulama açmaz. */
        @JavascriptInterface
        public void startBackgroundNav(double lat, double lon, String label, String placeId) {
            if (!hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) && !hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) return;
            Intent svc = new Intent(MainActivity.this, LocationMonitorService.class);
            svc.setAction(LocationMonitorService.ACTION_START_NAV);
            svc.putExtra(LocationMonitorService.EXTRA_LAT, lat);
            svc.putExtra(LocationMonitorService.EXTRA_LON, lon);
            svc.putExtra(LocationMonitorService.EXTRA_PLACE_ID, placeId != null ? placeId : "");
            svc.putExtra(LocationMonitorService.EXTRA_PLACE_NAME, label != null ? label : "Hedef");
            startServiceCompat(svc);
        }

        /** Türkçe sesli yönlendirme (WebView'de tarayıcı okuyucusu yoktur). */
        @JavascriptInterface
        public void speak(String text) {
            if (text == null || text.isEmpty()) return;
            runOnUiThread(() -> speakNow(text));
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(() -> { pendingSpeech = null; if (tts != null) tts.stop(); });
        }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** Hedefi Vibilia'nın paylaşım ekranına gönderir; kurulu değilse mağaza sayfasını açar. */
        @JavascriptInterface
        public void openVibilia(double lat, double lon, String label) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.setPackage(VIBILIA_PKG);
                String name = label != null ? label.replaceAll("https?://\\S+", "").trim() : "";
                i.putExtra(Intent.EXTRA_TEXT, name + "\n" + String.format(Locale.US, "https://www.google.com/maps?q=%.6f,%.6f", lat, lon));
                try {
                    startActivity(i);
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + VIBILIA_PKG)));
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void stopBackgroundNav() {
            Intent svc = new Intent(MainActivity.this, LocationMonitorService.class);
            svc.setAction(LocationMonitorService.ACTION_STOP_NAV);
            try { startService(svc); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void syncNearbyCalls(String callsJson, boolean enabled) {
            if (!hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) && !hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                return;
            }
            Intent svc = new Intent(MainActivity.this, LocationMonitorService.class);
            svc.setAction(LocationMonitorService.ACTION_SYNC_CALLS);
            svc.putExtra(LocationMonitorService.EXTRA_CALLS_JSON, callsJson != null ? callsJson : "[]");
            svc.putExtra(LocationMonitorService.EXTRA_NEARBY_ENABLED, enabled);
            if (enabled) startServiceCompat(svc);
            else try { startService(svc); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void syncNearbyShops(String shopsJson, boolean enabled) {
            if (!hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) && !hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                return;
            }
            Intent svc = new Intent(MainActivity.this, LocationMonitorService.class);
            svc.setAction(LocationMonitorService.ACTION_SYNC_SHOPS);
            svc.putExtra(LocationMonitorService.EXTRA_SHOPS_JSON, shopsJson != null ? shopsJson : "[]");
            svc.putExtra(LocationMonitorService.EXTRA_DWELL_ENABLED, enabled);
            if (enabled) startServiceCompat(svc);
            else try { startService(svc); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void syncCloudWatch(String sbUrl, String sbKey, String deviceId, String myCallsJson, boolean enabled) {
            if (!hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) && !hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                return;
            }
            Intent svc = new Intent(MainActivity.this, LocationMonitorService.class);
            svc.setAction(LocationMonitorService.ACTION_SYNC_CLOUD);
            svc.putExtra(LocationMonitorService.EXTRA_SB_URL, sbUrl != null ? sbUrl : "");
            svc.putExtra(LocationMonitorService.EXTRA_SB_KEY, sbKey != null ? sbKey : "");
            svc.putExtra(LocationMonitorService.EXTRA_DEVICE_ID, deviceId != null ? deviceId : "");
            svc.putExtra(LocationMonitorService.EXTRA_MY_CALLS_JSON, myCallsJson != null ? myCallsJson : "[]");
            svc.putExtra(LocationMonitorService.EXTRA_CLOUD_ENABLED, enabled);
            if (enabled) startServiceCompat(svc);
            else try { startService(svc); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public boolean hasNativeAdSdk() {
            return false;
        }

        @JavascriptInterface
        public String getPermissionsStatus() {
            JSONObject obj = new JSONObject();
            try {
                boolean loc = hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                        || hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION);
                boolean bgLoc = Build.VERSION.SDK_INT < 29 || hasPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION);
                boolean cam = hasPermission(Manifest.permission.CAMERA);
                boolean notif = Build.VERSION.SDK_INT < 33 || hasPermission("android.permission.POST_NOTIFICATIONS");
                boolean battery = isIgnoringBatteryOptimizations();
                obj.put("location", loc);
                obj.put("backgroundLocation", bgLoc);
                obj.put("camera", cam);
                obj.put("notifications", notif);
                obj.put("batteryUnrestricted", battery);
                obj.put("native", true);
            } catch (Exception ignored) { }
            return obj.toString();
        }

        @JavascriptInterface
        public void requestPermission(String kind) {
            runOnUiThread(() -> {
                List<String> req = new ArrayList<>();
                if ("location".equals(kind) || "all".equals(kind)) {
                    if (!hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)) {
                        req.add(Manifest.permission.ACCESS_FINE_LOCATION);
                        req.add(Manifest.permission.ACCESS_COARSE_LOCATION);
                    }
                }
                if ("camera".equals(kind) || "all".equals(kind)) {
                    if (!hasPermission(Manifest.permission.CAMERA)) {
                        req.add(Manifest.permission.CAMERA);
                    }
                }
                if ("notifications".equals(kind) || "all".equals(kind)) {
                    if (Build.VERSION.SDK_INT >= 33 && !hasPermission("android.permission.POST_NOTIFICATIONS")) {
                        req.add("android.permission.POST_NOTIFICATIONS");
                    }
                }
                if ("backgroundLocation".equals(kind)) {
                    if (Build.VERSION.SDK_INT >= 29 && hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                            && !hasPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) {
                        req.add(Manifest.permission.ACCESS_BACKGROUND_LOCATION);
                    } else if (!hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)) {
                        req.add(Manifest.permission.ACCESS_FINE_LOCATION);
                    }
                }
                if (!req.isEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    requestPermissions(req.toArray(new String[0]), REQ_RUNTIME);
                } else {
                    notifyPermsChanged();
                }
            });
        }

        @JavascriptInterface
        public boolean isIgnoringBatteryOptimizations() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
            try {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void requestIgnoreBatteryOptimizations() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
                try {
                    Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void openStoreReview() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + getPackageName())));
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW,
                                Uri.parse("https://play.google.com/store/apps/details?id=" + getPackageName())));
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null));
                    startActivity(i);
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public void showInterstitialAd(String placement) {
            if (monetize == null) {
                evalJs("window.__pakhetAdClosed && window.__pakhetAdClosed(false)");
                return;
            }
            monetize.showInterstitial(placement, shown ->
                    evalJs("window.__pakhetAdClosed && window.__pakhetAdClosed(" + shown + ")"));
        }

        @JavascriptInterface
        public void showRewardedAd(String placement) {
            if (monetize == null) {
                evalJs("window.__pakhetRewardResult && window.__pakhetRewardResult(false)");
                return;
            }
            monetize.showRewarded(placement, rewarded ->
                    evalJs("window.__pakhetRewardResult && window.__pakhetRewardResult(" + rewarded + ")"));
        }

        @JavascriptInterface
        public void purchaseSubscription(String sku) {
            if (monetize == null) {
                evalJs("window.__pakhetBillingResult && window.__pakhetBillingResult(false, '', 'Faturalandırma hazır değil')");
                return;
            }
            monetize.purchaseSubscription(sku, (ok, boughtSku, msg) -> {
                String safeSku = JSONObject.quote(boughtSku != null ? boughtSku : "");
                String safeMsg = JSONObject.quote(msg != null ? msg : "");
                evalJs("window.__pakhetBillingResult && window.__pakhetBillingResult(" + ok + "," + safeSku + "," + safeMsg + ")");
            });
        }

        @JavascriptInterface
        public void restorePurchases() {
            if (monetize == null) {
                evalJs("window.__pakhetRestoreResult && window.__pakhetRestoreResult('[]')");
                return;
            }
            monetize.restorePurchases(json -> {
                String safeJson = JSONObject.quote(json != null ? json : "[]");
                evalJs("window.__pakhetRestoreResult && window.__pakhetRestoreResult(" + safeJson + ")");
            });
        }

        @JavascriptInterface
        public String getSubscriptionPrices() {
            return monetize != null ? monetize.getPricesJson() : "{}";
        }
    }

    private void evalJs(String js) {
        if (webView != null) {
            runOnUiThread(() -> {
                try { webView.evaluateJavascript(js, null); } catch (Exception ignored) { }
            });
        }
    }

    private void speakNow(String text) {
        if (tts == null) {
            pendingSpeech = text;
            tts = new TextToSpeech(getApplicationContext(), status -> runOnUiThread(() -> {
                if (status != TextToSpeech.SUCCESS || tts == null) return;
                int r = tts.setLanguage(new Locale("tr", "TR"));
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                if (ttsReady && pendingSpeech != null) tts.speak(pendingSpeech, TextToSpeech.QUEUE_FLUSH, null, "pakhet");
                pendingSpeech = null;
            }));
            return;
        }
        if (ttsReady) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "pakhet");
        else pendingSpeech = text;
    }

    @Override
    protected void onResume() {
        super.onResume();
        inForeground = true;
    }

    @Override
    protected void onPause() {
        inForeground = false;
        super.onPause();
    }

    private void startServiceCompat(Intent svc) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc);
            } else {
                startService(svc);
            }
        } catch (Exception ignored) { }
    }

    private void notifyPermsChanged() {
        if (webView != null) {
            runOnUiThread(() -> webView.evaluateJavascript("window.__pakhetPermsChanged && window.__pakhetPermsChanged()", null));
        }
    }

    private boolean hasPermission(String perm) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    private WebResourceResponse serveAsset(String path) {
        if (path == null || path.isEmpty() || "/".equals(path)) {
            path = "/index.html";
        }
        String rel = path.startsWith("/") ? path.substring(1) : path;
        if (rel.contains("..")) return null;
        AssetManager am = getAssets();
        try {
            InputStream in = am.open("www/" + rel);
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mimeType(rel), "UTF-8", 200, "OK", headers, in);
        } catch (IOException e) {
            return null;
        }
    }

    private String mimeType(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (requestCode == REQ_LOCATION && pendingGeoCallback != null) {
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, true);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        } else if (requestCode == REQ_CAMERA && pendingWebPermission != null) {
            if (granted) pendingWebPermission.grant(pendingWebPermission.getResources());
            else pendingWebPermission.deny();
            pendingWebPermission = null;
        }
        notifyPermsChanged();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (monetize != null) {
            monetize.destroy();
            monetize = null;
        }
        if (tts != null) {
            tts.shutdown();
            tts = null;
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}

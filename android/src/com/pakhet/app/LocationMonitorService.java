package com.pakhet.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Pakhet arka plan konum izleme servisi:
 * 1) Harici harita uygulamasıyla gidilen hedefe yaklaşıldığında (<= 65 m) bildirim gönderir ve AR için Pakhet'e döndürür.
 * 2) Kullanıcı gezinirken yakındaki açık çağrılar (<= 450 m) için puan kaçırma bildirimi gönderir.
 * 3) Kategoriye göre dükkan içi bekleme süresini (fırın/eczane 1 dk, market 3 dk, restoran 20 dk) algılayıp
 *    "Yakınlarda alışveriş yaptın mı? Ürünü yorumla puan kazan!" hatırlatması gönderir.
 */
public class LocationMonitorService extends Service implements LocationListener {
    public static final String ACTION_START_NAV = "com.pakhet.app.START_NAV";
    public static final String ACTION_STOP_NAV = "com.pakhet.app.STOP_NAV";
    public static final String ACTION_SYNC_CALLS = "com.pakhet.app.SYNC_CALLS";
    public static final String ACTION_SYNC_SHOPS = "com.pakhet.app.SYNC_SHOPS";
    public static final String ACTION_STOP_ALL = "com.pakhet.app.STOP_ALL";

    public static final String EXTRA_LAT = "lat";
    public static final String EXTRA_LON = "lon";
    public static final String EXTRA_PLACE_ID = "placeId";
    public static final String EXTRA_PLACE_NAME = "placeName";
    public static final String EXTRA_CALLS_JSON = "callsJson";
    public static final String EXTRA_SHOPS_JSON = "shopsJson";
    public static final String EXTRA_NEARBY_ENABLED = "nearbyEnabled";
    public static final String EXTRA_DWELL_ENABLED = "dwellEnabled";

    private static final String CH_BG = "pakhet_bg";
    private static final String CH_ALERTS = "pakhet_alerts";
    private static final int BRAND_MADDER = 0xFFA31621;
    private static final int NOTIF_FG_ID = 4101;
    private static final int NOTIF_ARRIVE_ID = 4102;
    private static final int NOTIF_NEARBY_BASE = 4200;
    private static final int NOTIF_VISIT_BASE = 4300;

    private static final float ARRIVAL_RADIUS_M = 65f;
    private static final float NEARBY_CALL_RADIUS_M = 450f;
    private static final float DWELL_RADIUS_M = 48f;
    private static final float DWELL_MAX_ACC_M = 55f;
    private static final long CALL_COOLDOWN_MS = 30L * 60L * 1000L;
    private static final long GLOBAL_NEARBY_COOLDOWN_MS = 8L * 60L * 1000L;
    private static final long VISIT_SHOP_COOLDOWN_MS = 6L * 3600L * 1000L;
    private static final long VISIT_GLOBAL_COOLDOWN_MS = 45L * 60L * 1000L;

    private static class OpenCall {
        String id;
        String text;
        double lat;
        double lon;
        int xp;
    }

    private static class ShopAnchor {
        String id;
        String name;
        String cat;
        double lat;
        double lon;
        int minSec;
    }

    private LocationManager locMgr;
    private boolean listening = false;
    private boolean navActive = false;
    private double navLat = 0;
    private double navLon = 0;
    private String navPlaceId = null;
    private String navPlaceName = "";

    private boolean nearbyEnabled = true;
    private boolean dwellEnabled = true;
    private final List<OpenCall> openCalls = new ArrayList<>();
    private final List<ShopAnchor> shopAnchors = new ArrayList<>();
    private final Map<String, Long> notifiedCalls = new HashMap<>();
    private final Map<String, Long> notifiedShops = new HashMap<>();
    private long lastNearbyNotifAt = 0;
    private long lastVisitNotifAt = 0;

    private String dwellShopId = null;
    private long dwellStartMs = 0;
    private long dwellLastMs = 0;

    @Override
    public void onCreate() {
        super.onCreate();
        locMgr = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        createChannels();
    }

    private boolean hasAnyWork() {
        return navActive
                || (nearbyEnabled && !openCalls.isEmpty())
                || (dwellEnabled && !shopAnchors.isEmpty());
    }

    private String foregroundSubtitle() {
        if (navActive) return "Yolculuk takibi: " + navPlaceName;
        if (dwellEnabled && !shopAnchors.isEmpty()) return "Çevrendeki avlar ve alışveriş noktaları izleniyor";
        return "Yakındaki açık avlar izleniyor";
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_STICKY;
        String act = intent.getAction();
        // Android, startForegroundService ile başlatılan servisin birkaç saniye içinde ön plana geçmesini şart koşar;
        // yapılacak iş kalmayıp hemen dursak bile önce ön plana geçilir, yoksa uygulama çöker.
        startForegroundTracked(foregroundSubtitle());
        if (ACTION_STOP_ALL.equals(act)) {
            stopTracking();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_START_NAV.equals(act)) {
            navLat = intent.getDoubleExtra(EXTRA_LAT, 0);
            navLon = intent.getDoubleExtra(EXTRA_LON, 0);
            navPlaceId = intent.getStringExtra(EXTRA_PLACE_ID);
            navPlaceName = intent.getStringExtra(EXTRA_PLACE_NAME);
            if (navPlaceName == null) navPlaceName = "Hedef dükkan";
            navActive = navPlaceId != null && !navPlaceId.isEmpty();
            startForegroundTracked(foregroundSubtitle());
            ensureLocationUpdates();
        } else if (ACTION_STOP_NAV.equals(act)) {
            navActive = false;
            navPlaceId = null;
            if (!hasAnyWork()) {
                stopTracking();
                stopSelf();
                return START_NOT_STICKY;
            }
            startForegroundTracked(foregroundSubtitle());
        } else if (ACTION_SYNC_CALLS.equals(act)) {
            nearbyEnabled = intent.getBooleanExtra(EXTRA_NEARBY_ENABLED, true);
            parseCalls(intent.getStringExtra(EXTRA_CALLS_JSON));
            if (!hasAnyWork()) {
                stopTracking();
                stopSelf();
                return START_NOT_STICKY;
            }
            startForegroundTracked(foregroundSubtitle());
            ensureLocationUpdates();
        } else if (ACTION_SYNC_SHOPS.equals(act)) {
            dwellEnabled = intent.getBooleanExtra(EXTRA_DWELL_ENABLED, true);
            parseShops(intent.getStringExtra(EXTRA_SHOPS_JSON));
            if (!hasAnyWork()) {
                stopTracking();
                stopSelf();
                return START_NOT_STICKY;
            }
            startForegroundTracked(foregroundSubtitle());
            ensureLocationUpdates();
        }
        return START_STICKY;
    }

    private void parseCalls(String json) {
        openCalls.clear();
        if (json == null || json.isEmpty()) return;
        try {
            JSONArray arr = new JSONArray(json);
            for (int i = 0; i < arr.length() && i < 60; i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                OpenCall c = new OpenCall();
                c.id = o.optString("id", "");
                c.text = o.optString("text", "");
                c.lat = o.optDouble("lat", 0);
                c.lon = o.optDouble("lon", 0);
                c.xp = o.optInt("xp", 50);
                if (!c.id.isEmpty() && !c.text.isEmpty()) openCalls.add(c);
            }
        } catch (Exception ignored) { }
    }

    private void parseShops(String json) {
        shopAnchors.clear();
        if (json == null || json.isEmpty()) return;
        try {
            JSONArray arr = new JSONArray(json);
            for (int i = 0; i < arr.length() && i < 140; i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                ShopAnchor s = new ShopAnchor();
                s.id = o.optString("id", "");
                s.name = o.optString("name", "");
                s.cat = o.optString("cat", "");
                s.lat = o.optDouble("lat", 0);
                s.lon = o.optDouble("lon", 0);
                s.minSec = Math.max(60, o.optInt("minSec", 180));
                if (!s.id.isEmpty() && !s.name.isEmpty()) shopAnchors.add(s);
            }
        } catch (Exception ignored) { }
    }

    private void startForegroundTracked(String contentText) {
        if (!hasLocationPerm()) return;
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 10, openIntent, piFlags);

        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CH_BG)
                : new Notification.Builder(this);
        nb.setContentTitle("Pakhet iz sürüyor")
                .setContentText(contentText)
                .setSmallIcon(R.drawable.ic_stat_pakhet)
                .setContentIntent(pi)
                .setOngoing(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            nb.setColor(BRAND_MADDER);
        }
        Notification notif = nb.build();

        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIF_FG_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NOTIF_FG_ID, notif);
            }
        } catch (Exception ignored) { }
    }

    private boolean hasLocationPerm() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void ensureLocationUpdates() {
        if (listening || locMgr == null || !hasLocationPerm()) return;
        try {
            if (locMgr.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locMgr.requestLocationUpdates(LocationManager.GPS_PROVIDER, 8000L, 10f, this);
                listening = true;
            }
        } catch (Exception ignored) { }
        try {
            if (locMgr.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locMgr.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 15000L, 20f, this);
                listening = true;
            }
        } catch (Exception ignored) { }
    }

    private void stopTracking() {
        if (listening && locMgr != null) {
            try { locMgr.removeUpdates(this); } catch (Exception ignored) { }
            listening = false;
        }
        try { stopForeground(true); } catch (Exception ignored) { }
    }

    @Override
    public void onLocationChanged(Location loc) {
        if (loc == null) return;
        float[] res = new float[1];
        long now = System.currentTimeMillis();

        // 1) Yolculuk varış kontrolü
        if (navActive && navPlaceId != null) {
            Location.distanceBetween(loc.getLatitude(), loc.getLongitude(), navLat, navLon, res);
            if (!MainActivity.inForeground && res[0] <= ARRIVAL_RADIUS_M && (!loc.hasAccuracy() || loc.getAccuracy() <= 120f)) {
                String pid = navPlaceId;
                String pname = navPlaceName;
                navActive = false;
                navPlaceId = null;
                sendArrivalNotification(pid, pname);
                if (!hasAnyWork()) {
                    stopTracking();
                    stopSelf();
                    return;
                } else {
                    startForegroundTracked(foregroundSubtitle());
                }
            }
        }

        // 2) Kategoriye göre dükkan bekleme (dwell-time) alışveriş tespiti
        if (dwellEnabled && !shopAnchors.isEmpty() && (!loc.hasAccuracy() || loc.getAccuracy() <= DWELL_MAX_ACC_M)) {
            ShopAnchor nearest = null;
            float bestD = DWELL_RADIUS_M;
            for (ShopAnchor s : shopAnchors) {
                Location.distanceBetween(loc.getLatitude(), loc.getLongitude(), s.lat, s.lon, res);
                if (res[0] <= bestD) {
                    bestD = res[0];
                    nearest = s;
                }
            }
            if (nearest == null) {
                if (dwellShopId != null && now - dwellLastMs > 90000L) {
                    dwellShopId = null;
                }
            } else {
                if (!nearest.id.equals(dwellShopId)) {
                    dwellShopId = nearest.id;
                    dwellStartMs = now;
                    dwellLastMs = now;
                } else {
                    dwellLastMs = now;
                    long dwellSec = (now - dwellStartMs) / 1000L;
                    if (dwellSec >= nearest.minSec && now - lastVisitNotifAt >= VISIT_GLOBAL_COOLDOWN_MS) {
                        Long prevShop = notifiedShops.get(nearest.id);
                        if (prevShop == null || now - prevShop >= VISIT_SHOP_COOLDOWN_MS) {
                            notifiedShops.put(nearest.id, now);
                            lastVisitNotifAt = now;
                            sendVisitReviewNotification(nearest);
                        }
                    }
                }
            }
        }

        // 3) Yakındaki açık çağrı kontrolü
        if (nearbyEnabled && !openCalls.isEmpty() && (!loc.hasAccuracy() || loc.getAccuracy() <= 80f)) {
            if (now - lastNearbyNotifAt < GLOBAL_NEARBY_COOLDOWN_MS) return;
            OpenCall best = null;
            float bestDist = NEARBY_CALL_RADIUS_M;
            for (OpenCall c : openCalls) {
                Long last = notifiedCalls.get(c.id);
                if (last != null && now - last < CALL_COOLDOWN_MS) continue;
                Location.distanceBetween(loc.getLatitude(), loc.getLongitude(), c.lat, c.lon, res);
                if (res[0] <= bestDist) {
                    bestDist = res[0];
                    best = c;
                }
            }
            if (best != null) {
                notifiedCalls.put(best.id, now);
                lastNearbyNotifAt = now;
                sendNearbyCallNotification(best, Math.round(bestDist));
            }
        }
    }

    private void sendArrivalNotification(String placeId, String placeName) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(MainActivity.EXTRA_ARRIVE_PLACE_ID, placeId);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 20, intent, piFlags);

        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CH_ALERTS)
                : new Notification.Builder(this);
        nb.setContentTitle("Gideceğin yere yakınsın!")
                .setContentText(placeName + " hemen yakınında. AR ile bulmak için Pakhet'e gir.")
                .setSmallIcon(R.drawable.ic_stat_pakhet)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(Notification.PRIORITY_HIGH);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) nb.setColor(BRAND_MADDER);
        nm.notify(NOTIF_ARRIVE_ID, nb.build());
    }

    private void sendVisitReviewNotification(ShopAnchor s) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(MainActivity.EXTRA_REVIEW_PLACE_ID, s.id);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 200 + (Math.abs(s.id.hashCode()) % 100), intent, piFlags);

        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CH_ALERTS)
                : new Notification.Builder(this);
        nb.setContentTitle("Yakınlarda alışveriş yaptın mı?")
                .setContentText(s.name + " yakınındaydın — aldığın ürünü yorumla, puan kazan!")
                .setSmallIcon(R.drawable.ic_stat_pakhet)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(Notification.PRIORITY_HIGH);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) nb.setColor(BRAND_MADDER);
        nm.notify(NOTIF_VISIT_BASE + (Math.abs(s.id.hashCode()) % 50), nb.build());
    }

    private void sendNearbyCallNotification(OpenCall c, int distM) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(MainActivity.EXTRA_OPEN_HELP_ID, c.id);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 30 + (Math.abs(c.id.hashCode()) % 100), intent, piFlags);

        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CH_ALERTS)
                : new Notification.Builder(this);
        nb.setContentTitle("Yakında açık av var, puan kaçırma!")
                .setContentText(c.text + " (" + distM + " m · +" + c.xp + " XP)")
                .setSmallIcon(R.drawable.ic_stat_pakhet)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(Notification.PRIORITY_HIGH);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) nb.setColor(BRAND_MADDER);
        nm.notify(NOTIF_NEARBY_BASE + (Math.abs(c.id.hashCode()) % 50), nb.build());
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel bg = new NotificationChannel(CH_BG, "Arka Plan Konum Takibi", NotificationManager.IMPORTANCE_LOW);
        bg.setDescription("Varış, alışveriş hatırlatması ve yakındaki avlar için kullanılır.");
        nm.createNotificationChannel(bg);

        NotificationChannel alerts = new NotificationChannel(CH_ALERTS, "Varış, Alışveriş & Yakın Av Uyarıları", NotificationManager.IMPORTANCE_HIGH);
        alerts.setDescription("Hedefe varınca AR bildirimi, alışveriş sonrası yorum hatırlatması ve yakındaki açık avlar.");
        alerts.enableVibration(true);
        nm.createNotificationChannel(alerts);
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) { }
    @Override
    public void onProviderEnabled(String provider) { }
    @Override
    public void onProviderDisabled(String provider) { }

    @Override
    public void onDestroy() {
        stopTracking();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

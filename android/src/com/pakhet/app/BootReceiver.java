package com.pakhet.app;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

/**
 * Cihaz yeniden başlatıldığında, kullanıcı arka plan bildirimlerini ve konum iznini
 * önceden açtıysa LocationMonitorService'i güvenli biçimde geri başlatır.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        SharedPreferences sp = context.getSharedPreferences(LocationMonitorService.PREFS_NAME, Context.MODE_PRIVATE);
        boolean enabled = sp.getBoolean(LocationMonitorService.PREF_CLOUD_ENABLED, false);
        if (!enabled) return;

        boolean hasLoc = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasBg = Build.VERSION.SDK_INT < 29
                || context.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!hasLoc || !hasBg) return;

        Intent svc = new Intent(context, LocationMonitorService.class);
        svc.setAction(LocationMonitorService.ACTION_RESUME_BOOT);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc);
            } else {
                context.startService(svc);
            }
        } catch (Exception ignored) { }
    }
}

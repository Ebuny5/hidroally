package guru.sweatsmart.twa;

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;
import java.util.Map;

/**
 * Custom FCM handler extending Capacitor's MessagingService.
 * For new app builds (data-only pushes flagged with native_actions="1"),
 * displays rich expandable notifications WITH context-matched dropdown
 * action buttons (e.g. "See weather", "Log episode", "Quick check-in")
 * and the matching spoken climate alert channel sound even when closed.
 *
 * Also saves closed-app climate alerts to SharedPreferences so Climate History
 * shows them as Missed (or Seen once tapped).
 */
public class HidroAllyMessagingService extends MessagingService {

    static final String PREFS_HISTORY = "hidroally_native_push_history";
    static final String KEY_HISTORY = "alerts_json";
    static final String EXTRA_TARGET_URL = "hidroally_url";
    static final String EXTRA_HISTORY_ID = "hidroally_history_id";
    private static final int MAX_HISTORY = 120;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        boolean isRichDataPush = data != null && "1".equals(data.get("native_actions"));

        if (!isRichDataPush || remoteMessage.getNotification() != null) {
            super.onMessageReceived(remoteMessage);
            return;
        }

        // Foreground: let Capacitor forward to NativePushService JS listener
        // so only the in-app toast & voice play (no duplicate OS banner).
        if (isAppInForeground()) {
            super.onMessageReceived(remoteMessage);
            return;
        }

        // Drop stale/expired alerts (>45 min late).
        String expiresAtRaw = data.get("expiresAt");
        if (expiresAtRaw != null && !expiresAtRaw.isEmpty()) {
            try {
                long expiresAt = Long.parseLong(expiresAtRaw);
                if (System.currentTimeMillis() > expiresAt) {
                    return;
                }
            } catch (NumberFormatException ignored) {
                // Keep showing if timestamp cannot be parsed.
            }
        }

        showRichNotification(data);
    }

    private boolean isAppInForeground() {
        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return false;
            List<ActivityManager.RunningAppProcessInfo> procs = am.getRunningAppProcesses();
            if (procs == null) return false;
            String pkg = getPackageName();
            for (ActivityManager.RunningAppProcessInfo proc : procs) {
                if (proc.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
                        && pkg.equals(proc.processName)) {
                    return true;
                }
            }
        } catch (Exception ignored) {
            // Fall through to showing the notification so we never miss an alert.
        }
        return false;
    }

    private void showRichNotification(Map<String, String> data) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String title = safe(data.get("title"), "HidroAlly Alert");
        String body = safe(data.get("body"), "");
        String url = safe(data.get("url"), "/");
        String kind = safe(data.get("kind"), "");
        String tag = safe(data.get("tag"), "");
        String channelId = safe(data.get("channel_id"), "climate");
        String soundName = safe(data.get("sound"), "default");
        boolean isClimate = "climate".equals(data.get("channel"))
                || channelId.startsWith("climate")
                || kind.matches("(?i).*(climate|low|moderate|high|extreme).*")
                || tag.toLowerCase().contains("climate");

        ensureChannel(nm, channelId, soundName, isClimate);

        long now = System.currentTimeMillis();
        String historyId = "push:native:" + now;
        int notifId = (int) (now & 0x7fffffff);

        if (isClimate) {
            saveClimateHistoryEntry(this, historyId, now, title, body, kind, url);
        }

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent bodyIntent = buildLaunchIntent(url, isClimate ? historyId : null);
        PendingIntent bodyPi = PendingIntent.getActivity(this, notifId * 10, bodyIntent, pendingFlags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body).setBigContentTitle(title))
                .setColor(0xFF3A7BD5)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setVibrate(new long[]{200, 100, 200})
                .setContentIntent(bodyPi);

        // Apply raw voice sound on pre-Oreo devices too.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O && soundName.startsWith("climate_")) {
            int rawId = getResources().getIdentifier(soundName, "raw", getPackageName());
            if (rawId != 0) {
                builder.setSound(Uri.parse("android.resource://" + getPackageName() + "/" + rawId));
            }
        }

        // Attach context-matched dropdown action buttons (up to 2).
        JSONArray actions = resolveActions(data, isClimate, url);
        for (int i = 0; i < Math.min(2, actions.length()); i++) {
            JSONObject act = actions.optJSONObject(i);
            if (act == null) continue;
            String label = act.optString("title", "").trim();
            String actUrl = act.optString("url", "").trim();
            if (label.isEmpty()) continue;
            if (actUrl.isEmpty()) actUrl = url;

            Intent actIntent = buildLaunchIntent(actUrl, isClimate ? historyId : null);
            PendingIntent actPi = PendingIntent.getActivity(this, notifId * 10 + i + 1, actIntent, pendingFlags);
            builder.addAction(0, label, actPi);
        }

        try {
            nm.notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS denied on Android 13+; history entry is still recorded.
        }
    }

    private Intent buildLaunchIntent(String targetUrl, String historyId) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.putExtra(EXTRA_TARGET_URL, targetUrl);
        if (historyId != null && !historyId.isEmpty()) {
            intent.putExtra(EXTRA_HISTORY_ID, historyId);
        }
        // Make each intent distinct so Android never merges extras across action buttons.
        intent.setData(Uri.parse("hidroally://notif?url=" + Uri.encode(targetUrl) + "&ts=" + System.nanoTime()));
        return intent;
    }

    private JSONArray resolveActions(Map<String, String> data, boolean isClimate, String fallbackUrl) {
        String rawJson = data.get("actions_json");
        if (rawJson != null && !rawJson.isEmpty()) {
            try {
                JSONArray parsed = new JSONArray(rawJson);
                if (parsed.length() > 0) return parsed;
            } catch (Exception ignored) {
                // Fall through to defaults below.
            }
        }

        JSONArray defaults = new JSONArray();
        try {
            if (isClimate) {
                defaults.put(new JSONObject().put("action", "climate").put("title", "See weather").put("url", "/climate"));
                defaults.put(new JSONObject().put("action", "log").put("title", "Log episode").put("url", "/log-episode"));
            } else if ("predictive-checkin".equals(data.get("tag"))) {
                defaults.put(new JSONObject().put("action", "log").put("title", "Quick check-in").put("url", "/log-episode"));
                defaults.put(new JSONObject().put("action", "climate").put("title", "See weather").put("url", "/climate"));
            } else {
                defaults.put(new JSONObject().put("action", "open").put("title", "Open HidroAlly").put("url", fallbackUrl));
            }
        } catch (Exception ignored) {
            // Return empty array if JSON fails.
        }
        return defaults;
    }

    private void ensureChannel(NotificationManager nm, String channelId, String soundName, boolean isClimate) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        String name = isClimate ? "Climate Alerts" : "Check-in Reminders";
        String desc = isClimate ? "Spoken HidroAlly climate alert with quick actions" : "Daily sweat tracking reminders";
        if (channelId.startsWith("climate_voice_")) {
            String lvl = channelId.replace("climate_voice_", "");
            if (!lvl.isEmpty()) {
                name = "Climate Alerts: " + Character.toUpperCase(lvl.charAt(0)) + lvl.substring(1);
            }
        }
        NotificationChannel existing = nm.getNotificationChannel(channelId);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(channelId, name, NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(desc);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[]{200, 100, 200});
        channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        if (soundName.startsWith("climate_")) {
            int rawId = getResources().getIdentifier(soundName, "raw", getPackageName());
            if (rawId != 0) {
                Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + rawId);
                AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                channel.setSound(soundUri, attrs);
            }
        }
        nm.createNotificationChannel(channel);
    }

    static void saveClimateHistoryEntry(
            Context context,
            String id,
            long timestamp,
            String title,
            String body,
            String riskLevel,
            String url
    ) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_HISTORY, Context.MODE_PRIVATE);
            JSONArray list = new JSONArray(prefs.getString(KEY_HISTORY, "[]"));
            JSONObject entry = new JSONObject();
            entry.put("id", id);
            entry.put("timestamp", timestamp);
            entry.put("title", title);
            entry.put("body", body);
            entry.put("riskLevel", normalizeRisk(riskLevel, title));
            entry.put("source", "push");
            entry.put("platform", "native");
            entry.put("seen", false);
            entry.put("url", url != null && !url.isEmpty() ? url : "/climate");

            JSONArray next = new JSONArray();
            next.put(entry);
            for (int i = 0; i < list.length() && next.length() < MAX_HISTORY; i++) {
                JSONObject item = list.optJSONObject(i);
                if (item != null) next.put(item);
            }
            prefs.edit().putString(KEY_HISTORY, next.toString()).apply();
        } catch (Exception ignored) {
            // Never block showing the notification.
        }
    }

    static void markClimateHistorySeen(Context context, String id) {
        if (id == null || id.isEmpty()) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_HISTORY, Context.MODE_PRIVATE);
            JSONArray list = new JSONArray(prefs.getString(KEY_HISTORY, "[]"));
            boolean changed = false;
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.optJSONObject(i);
                if (item != null && id.equals(item.optString("id"))) {
                    item.put("seen", true);
                    changed = true;
                    break;
                }
            }
            if (changed) {
                prefs.edit().putString(KEY_HISTORY, list.toString()).apply();
            }
        } catch (Exception ignored) {
            // Ignore storage errors.
        }
    }

    private static String normalizeRisk(String kind, String title) {
        String k = kind == null ? "" : kind.toLowerCase();
        if (k.equals("low") || k.equals("moderate") || k.equals("high") || k.equals("extreme")) {
            return k;
        }
        String t = title == null ? "" : title.toLowerCase();
        if (t.contains("extreme") || t.contains("intense")) return "extreme";
        if (t.contains("high") || t.contains("scorching") || t.contains("strong sun")) return "high";
        if (t.contains("moderate") || t.contains("warm")) return "moderate";
        return "low";
    }

    private static String safe(String value, String fallback) {
        return value != null && !value.trim().isEmpty() ? value : fallback;
    }
}

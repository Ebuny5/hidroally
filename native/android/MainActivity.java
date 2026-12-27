package guru.sweatsmart.twa;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AlertDialog;
import androidx.core.app.NotificationCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Copied into the generated Capacitor android/ project by
 * .github/workflows/build-android.yml. Adds:
 *  - Google Play In-App Updates (immediate flow) on launch/resume
 *  - A friendly fallback dialog instead of raw WebView error pages
 *  - Native PDF downloads into Downloads/HidroAlly with tap-to-open notifications
 */
public class MainActivity extends BridgeActivity {

    private static final int UPDATE_REQUEST_CODE = 1731;
    private static final String DOWNLOAD_CHANNEL_ID = "hidroally_downloads";
    private AppUpdateManager appUpdateManager;
    private String pendingNotificationUrl;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleNotificationIntent(getIntent(), false);
        if (getBridge() != null) {
            getBridge().setWebViewClient(new SafeWebViewClient(getBridge()));
            if (getBridge().getWebView() != null) {
                getBridge().getWebView().addJavascriptInterface(new HidroAllyFilesBridge(), "HidroAllyFiles");
            }
        }
        ensureDownloadChannel();
        appUpdateManager = AppUpdateManagerFactory.create(this);
        checkForUpdate();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent, true);
    }

    private void handleNotificationIntent(Intent intent, boolean dispatchNow) {
        if (intent == null) return;
        String historyId = intent.getStringExtra(HidroAllyMessagingService.EXTRA_HISTORY_ID);
        if (historyId != null && !historyId.isEmpty()) {
            HidroAllyMessagingService.markClimateHistorySeen(this, historyId);
            intent.removeExtra(HidroAllyMessagingService.EXTRA_HISTORY_ID);
        }
        String targetUrl = intent.getStringExtra(HidroAllyMessagingService.EXTRA_TARGET_URL);
        if (targetUrl == null || targetUrl.trim().isEmpty()) return;
        intent.removeExtra(HidroAllyMessagingService.EXTRA_TARGET_URL);
        pendingNotificationUrl = targetUrl;

        if (dispatchNow && getBridge() != null && getBridge().getWebView() != null) {
            final String safeJsonUrl = JSONObject.quote(targetUrl);
            runOnUiThread(() -> {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('hidroally-navigate',{detail:" + safeJsonUrl + "}));",
                            null
                    );
                }
            });
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (appUpdateManager == null) appUpdateManager = AppUpdateManagerFactory.create(this);
        checkForUpdate();
    }

    private void ensureDownloadChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                    DOWNLOAD_CHANNEL_ID,
                    "Downloaded Reports",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Notifications when your clinical PDF report is saved to Downloads.");
            nm.createNotificationChannel(channel);
        }
    }

    private void postDownloadNotification(String fileName, Uri uri) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            ensureDownloadChannel();

            Intent viewIntent = new Intent(Intent.ACTION_VIEW);
            viewIntent.setDataAndType(uri, "application/pdf");
            viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(
                    this,
                    (int) (System.currentTimeMillis() & 0x7fffffff),
                    viewIntent,
                    pendingFlags
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, DOWNLOAD_CHANNEL_ID)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle("Report downloaded")
                    .setContentText("Tap to open " + fileName)
                    .setStyle(new NotificationCompat.BigTextStyle()
                            .bigText("Saved to Downloads/HidroAlly. Tap to open " + fileName + "."))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true)
                    .setContentIntent(pi);

            nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
        } catch (SecurityException ignored) {
            // Notifications permission denied on Android 13+; file is still saved.
        } catch (Exception ignored) {
            // Keep download success intact even if notification fails.
        }
    }

    private String sanitizeFileName(String raw) {
        String name = raw == null ? "HidroAlly_Clinical_Report.pdf" : raw.trim();
        name = name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (name.isEmpty()) name = "HidroAlly_Clinical_Report.pdf";
        if (!name.toLowerCase().endsWith(".pdf")) name += ".pdf";
        return name;
    }

    private void openUriAsPdf(Uri uri) {
        runOnUiThread(() -> {
            try {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                viewIntent.setDataAndType(uri, "application/pdf");
                viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(viewIntent);
            } catch (ActivityNotFoundException e) {
                try {
                    Intent chooser = new Intent(Intent.ACTION_VIEW);
                    chooser.setDataAndType(uri, "application/pdf");
                    chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(Intent.createChooser(chooser, "Open PDF report"));
                } catch (Exception ignored) {
                    Toast.makeText(this, "Saved to Downloads/HidroAlly. Install a PDF viewer to open it.", Toast.LENGTH_LONG).show();
                }
            } catch (Exception e) {
                Toast.makeText(this, "Saved to Downloads/HidroAlly.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private class HidroAllyFilesBridge {
        @JavascriptInterface
        public String saveAndNotifyPdf(String base64Data, String rawFileName) {
            JSONObject result = new JSONObject();
            String fileName = sanitizeFileName(rawFileName);
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                Uri savedUri = null;
                String displayPath = "Downloads/HidroAlly/" + fileName;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/HidroAlly");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    savedUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (savedUri == null) {
                        throw new IllegalStateException("Could not create file in Downloads.");
                    }
                    try (OutputStream os = resolver.openOutputStream(savedUri)) {
                        if (os == null) {
                            throw new IllegalStateException("Could not open Downloads output stream.");
                        }
                        os.write(bytes);
                        os.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(savedUri, values, null, null);
                } else {
                    File baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    File targetDir = new File(baseDir, "HidroAlly");
                    if (!targetDir.exists() && !targetDir.mkdirs()) {
                        File fallback = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (fallback != null) {
                            targetDir = new File(fallback, "HidroAlly");
                            if (!targetDir.exists()) targetDir.mkdirs();
                            displayPath = "Android/data/" + getPackageName() + "/files/Download/HidroAlly/" + fileName;
                        }
                    }
                    File outFile = new File(targetDir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    MediaScannerConnection.scanFile(
                            MainActivity.this,
                            new String[]{outFile.getAbsolutePath()},
                            new String[]{"application/pdf"},
                            null
                    );
                    savedUri = Uri.fromFile(outFile);
                }

                postDownloadNotification(fileName, savedUri);
                result.put("ok", true);
                result.put("uri", savedUri.toString());
                result.put("fileName", fileName);
                result.put("path", displayPath);
            } catch (Exception e) {
                try {
                    result.put("ok", false);
                    result.put("error", e.getMessage() != null ? e.getMessage() : "Could not save PDF report.");
                } catch (Exception ignored) {
                    return "{\"ok\":false,\"error\":\"Could not save PDF report.\"}";
                }
            }
            return result.toString();
        }

        @JavascriptInterface
        public void openSavedPdf(String uriString) {
            if (uriString == null || uriString.trim().isEmpty()) return;
            openUriAsPdf(Uri.parse(uriString));
        }

        @JavascriptInterface
        public boolean supportsRichPushActions() {
            return true;
        }

        @JavascriptInterface
        public String consumePendingNotificationUrl() {
            String url = pendingNotificationUrl;
            pendingNotificationUrl = null;
            return url != null ? url : "";
        }

        @JavascriptInterface
        public String drainNativePushHistory() {
            try {
                SharedPreferences prefs = getSharedPreferences(
                        HidroAllyMessagingService.PREFS_HISTORY, MODE_PRIVATE);
                String raw = prefs.getString(HidroAllyMessagingService.KEY_HISTORY, "[]");
                prefs.edit().remove(HidroAllyMessagingService.KEY_HISTORY).apply();
                return raw != null ? raw : "[]";
            } catch (Exception e) {
                return "[]";
            }
        }
    }

    private void checkForUpdate() {
        appUpdateManager.getAppUpdateInfo()
            .addOnSuccessListener(info -> {
                boolean available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                        || info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
                if (available && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                    try {
                        appUpdateManager.startUpdateFlowForResult(
                                info, AppUpdateType.IMMEDIATE, this, UPDATE_REQUEST_CODE);
                    } catch (Exception ignored) {
                        // Play not available on this device/build; carry on.
                    }
                }
            })
            .addOnFailureListener(e -> {
                // Offline, or installed outside Play: nothing to do.
            });
    }

    private void showUpdateFallback() {
        if (isFinishing()) return;
        new AlertDialog.Builder(this)
            .setTitle("Could not load HidroAlly")
            .setMessage("Your connection failed or this version is no longer supported. "
                    + "A newer version may be available on Google Play.")
            .setPositiveButton("Open Google Play", (d, w) -> openStoreListing())
            .setNegativeButton("Retry", (d, w) -> {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().reload();
                }
            })
            .setCancelable(false)
            .show();
    }

    private void openStoreListing() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=" + getPackageName())));
        } catch (ActivityNotFoundException e) {
            startActivity(new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + getPackageName())));
        }
    }

    private class SafeWebViewClient extends BridgeWebViewClient {
        SafeWebViewClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onReceivedError(WebView view, @NonNull WebResourceRequest request,
                                    @NonNull WebResourceError error) {
            if (request.isForMainFrame()) {
                showUpdateFallback();
                return;
            }
            super.onReceivedError(view, request, error);
        }
    }
}

package com.metis.studio;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep dark status/navigation bars aligned with Metis dark background
        // and apply system bar / notch / keyboard insets cleanly on Android 15/16 (SDK 35/36)
        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(Color.parseColor("#0B0D10"));
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setAllowFileAccess(true);

            webView.addJavascriptInterface(new MetisAndroidBridge(this, webView), "MetisAndroidBridge");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv != null && wv.canGoBack()) {
                    wv.goBack();
                    return;
                }
                if (wv != null) {
                    wv.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('metis-android-back'));",
                        null
                    );
                }
                moveTaskToBack(true);
            }
        });
    }

    public static class MetisAndroidBridge {
        private final MainActivity activity;
        private final WebView webView;

        public MetisAndroidBridge(MainActivity activity, WebView webView) {
            this.activity = activity;
            this.webView = webView;
        }

        @JavascriptInterface
        public String getAppVersion() {
            return "2.1";
        }

        @JavascriptInterface
        public String saveAndShareBase64(
            String base64Payload,
            String rawFileName,
            String mimeType,
            boolean openShareSheet
        ) {
            JSONObject result = new JSONObject();
            try {
                if (base64Payload == null || base64Payload.isEmpty()) {
                    result.put("ok", false);
                    result.put("error", "Empty file payload.");
                    return result.toString();
                }

                String safeName = sanitizeFileName(rawFileName);
                String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                    ? "application/octet-stream"
                    : mimeType.trim();

                byte[] fileBytes = Base64.decode(base64Payload, Base64.DEFAULT);
                String savedLocation = writeToPublicDownloads(fileBytes, safeName, safeMime);
                File shareFile = writeToCacheForSharing(fileBytes, safeName);

                activity.runOnUiThread(() -> {
                    Toast.makeText(
                        activity,
                        "Saved to Downloads/Metis/" + safeName,
                        Toast.LENGTH_SHORT
                    ).show();

                    if (openShareSheet && shareFile != null) {
                        try {
                            Uri contentUri = FileProvider.getUriForFile(
                                activity,
                                activity.getPackageName() + ".fileprovider",
                                shareFile
                            );
                            Intent shareIntent = new Intent(Intent.ACTION_SEND);
                            shareIntent.setType(safeMime);
                            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                            shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            Intent chooser = Intent.createChooser(shareIntent, "Open or share " + safeName);
                            activity.startActivity(chooser);
                        } catch (Exception ignored) {
                            // File is already safely stored in Downloads/Metis
                        }
                    }
                });

                result.put("ok", true);
                result.put("path", savedLocation);
                return result.toString();
            } catch (Exception ex) {
                try {
                    result.put("ok", false);
                    result.put("error", ex.getMessage() != null ? ex.getMessage() : "Save failed.");
                } catch (Exception ignored) {
                    // ignore
                }
                return result.toString();
            }
        }

        @JavascriptInterface
        public void printCurrentPage(String jobName) {
            final String safeTitle = (jobName == null || jobName.trim().isEmpty())
                ? "Metis Document"
                : jobName.trim();
            activity.runOnUiThread(() -> {
                try {
                    PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                    if (printManager != null && webView != null) {
                        PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(safeTitle);
                        printManager.print(
                            safeTitle,
                            adapter,
                            new PrintAttributes.Builder().build()
                        );
                    }
                } catch (Exception ex) {
                    Toast.makeText(activity, "Printing is unavailable on this device.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void openExternalUrl(String rawUrl) {
            if (rawUrl == null) return;
            final String trimmed = rawUrl.trim();
            if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
                return;
            }
            activity.runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(trimmed));
                    activity.startActivity(intent);
                } catch (Exception ignored) {
                    // ignore if no browser available
                }
            });
        }

        private String sanitizeFileName(String raw) {
            String name = (raw == null || raw.trim().isEmpty()) ? "metis-export" : raw.trim();
            // Strip path separators and traversal segments
            name = name.replace("\\", "_").replace("/", "_").replace("..", "_");
            name = name.replaceAll("[^a-zA-Z0-9._\\- ]", "_").trim();
            if (name.isEmpty() || name.startsWith(".")) {
                name = "metis-" + System.currentTimeMillis();
            }
            return name;
        }

        private String writeToPublicDownloads(byte[] data, String fileName, String mimeType) throws Exception {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = activity.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Metis");
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    throw new IllegalStateException("Unable to create Downloads entry.");
                }
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new IllegalStateException("Unable to open Downloads stream.");
                    out.write(data);
                    out.flush();
                }
                return "Downloads/Metis/" + fileName;
            }

            File downloadsDir = new File(
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                "Metis"
            );
            if (!downloadsDir.exists()) {
                downloadsDir.mkdirs();
            }
            File target = new File(downloadsDir, fileName);
            try (FileOutputStream fos = new FileOutputStream(target)) {
                fos.write(data);
                fos.flush();
            }
            return target.getAbsolutePath();
        }

        private File writeToCacheForSharing(byte[] data, String fileName) {
            try {
                File exportDir = new File(activity.getCacheDir(), "exports");
                if (!exportDir.exists()) {
                    exportDir.mkdirs();
                }
                File outFile = new File(exportDir, fileName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(data);
                    fos.flush();
                }
                return outFile;
            } catch (Exception ex) {
                return null;
            }
        }
    }
}

package com.fung2222.pdfzoom;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pure-Java port of MainActivity.kt for the manual (no-Gradle) APK build.
 * Differences vs the Kotlin original: no AdMob/UMP, no androidx
 * WebViewAssetLoader (replaced by a manual shouldInterceptRequest), plain
 * Activity with startActivityForResult instead of the activity-result API.
 */
public class MainActivity extends Activity {

    private static final String TAG = "PdfZoom";
    private static final String HOST = "appassets.androidplatform.net";
    private static final String WEB = "https://" + HOST + "/assets/web/index.html";
    private static final int REQ_PICK_FILE = 41;

    private WebView webView;
    private PdfBridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private boolean destroyed = false;

    // File copies never touch the UI thread: a 100MB drawing would ANR.
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        bridge = new PdfBridge(this);

        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(bridge, "NativePdf");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_PICK_FILE);
                    return true;
                } catch (Exception err) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!HOST.equals(url.getHost())) return null;
                String path = url.getPath();
                if (path == null) return null;

                // A PDF handed over by WhatsApp is streamed to the page directly.
                if (path.startsWith("/incoming/")) {
                    File file = bridge != null ? bridge.incomingFile() : null;
                    if (file == null) return null;
                    try {
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Content-Length", String.valueOf(file.length()));
                        headers.put("Cache-Control", "no-store");
                        return new WebResourceResponse(
                                "application/pdf", null, 200, "OK", headers,
                                new BufferedInputStream(new FileInputStream(file), 64 * 1024));
                    } catch (Exception err) {
                        return null;
                    }
                }

                if (!path.startsWith("/assets/")) return null;
                return loadAsset(path.substring("/assets/".length()));
            }

            // Never navigate away from the bundled app: the PDF bridge is
            // exposed to every page this WebView loads.
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                boolean ours = "https".equals(url.getScheme()) && HOST.equals(url.getHost());
                return !ours;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                deliverIncoming(0);
            }
        });

        webView.loadUrl(WEB);
        captureIncoming(getIntent());
    }

    private WebResourceResponse loadAsset(String path) {
        try {
            String decoded = Uri.decode(path);
            if (decoded.contains("..")) return null;
            java.io.InputStream in = getAssets().open(decoded);
            return new WebResourceResponse(mimeFor(decoded), null,
                    new BufferedInputStream(in, 64 * 1024));
        } catch (Exception err) {
            return null;
        }
    }

    private static String mimeFor(String path) {
        int dot = path.lastIndexOf('.');
        String ext = dot >= 0 ? path.substring(dot + 1).toLowerCase() : "";
        switch (ext) {
            case "html": return "text/html";
            case "js":
            case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json":
            case "webmanifest": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "wasm": return "application/wasm";
            case "pdf": return "application/pdf";
            default: return "application/octet-stream";
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_FILE) {
            ValueCallback<Uri[]> cb = fileCallback;
            fileCallback = null;
            if (cb != null) {
                cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            }
        }
    }

    // ---------- files opened from another app ----------

    private void captureIncoming(Intent intent) {
        final Uri uri = shareUri(intent);
        if (uri == null) return;
        io.execute(() -> {
            final boolean ok;
            try {
                ok = bridge.stageIncoming(uri, getContentResolver());
            } catch (Throwable err) {
                Log.w(TAG, "stage failed", err);
                return;
            }
            if (ok) runOnUiThread(() -> deliverIncoming(0));
        });
    }

    /** SEND with a single item, SEND with several, or VIEW. */
    private static Uri shareUri(Intent intent) {
        if (intent == null) return null;
        Uri direct = intent.getData();
        if (direct != null) return direct;
        Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (stream != null) return stream;
        java.util.ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
        if (list != null && !list.isEmpty()) return list.get(0);
        android.content.ClipData clip = intent.getClipData();
        if (clip != null && clip.getItemCount() > 0) return clip.getItemAt(0).getUri();
        return null;
    }

    /** Hand a WhatsApp / Files PDF to the web layer once it is ready. */
    private void deliverIncoming(int attempt) {
        if (destroyed || bridge == null) return;
        if (bridge.pendingSize() <= 0) return;
        if (attempt > 12) return;
        // __pzOpenPending returns a Promise, so evaluateJavascript can only tell
        // us "started"; the loop stops as soon as the JS clears the staged file.
        webView.evaluateJavascript(
                "(function(){ if (!window.__pzOpenPending) return 'nojs';" +
                " if (window.__pzOpening) return 'busy';" +
                " try { window.__pzOpenPending(); return 'started'; } catch (e) { return 'error'; } })()",
                result -> {
                    if (destroyed) return;
                    boolean started = result != null && result.contains("started");
                    if (!started && attempt < 12) {
                        webView.postDelayed(() -> {
                            if (!destroyed) deliverIncoming(attempt + 1);
                        }, 400);
                    }
                });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureIncoming(intent);
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        try {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.removeJavascriptInterface("NativePdf");
            webView.setWebChromeClient(null);
            webView.setWebViewClient(new WebViewClient());
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) parent.removeView(webView);
            webView.destroy();
        } catch (Throwable err) {
            Log.w(TAG, "webview teardown", err);
        }
        final PdfBridge bridgeRef = bridge;
        io.execute(() -> {
            try {
                bridgeRef.closeDocument();
            } catch (Throwable ignored) {
            }
        });
        io.shutdown();
        super.onDestroy();
    }
}

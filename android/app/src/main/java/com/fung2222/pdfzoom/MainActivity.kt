package com.fung2222.pdfzoom

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var bridge: PdfBridge
    private lateinit var banner: AdView
    private lateinit var consentInformation: ConsentInformation

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var destroyed = false

    // File copies never touch the UI thread: a 100MB drawing would ANR.
    private val io = Executors.newSingleThreadExecutor()

    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = fileCallback
        fileCallback = null
        callback?.onReceiveValue(
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        banner = findViewById(R.id.adView)
        webView = findViewById(R.id.webview)
        bridge = PdfBridge(this)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = true
        }
        webView.addJavascriptInterface(bridge, "NativePdf")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    pickFile.launch(params.createIntent())
                    true
                } catch (err: Exception) {
                    fileCallback = null
                    false
                }
            }
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            // The PDF handed over by WhatsApp is streamed to the page directly:
            // pushing it through base64 bridge calls took seconds on a 10MB file.
            // Paths must end with "/" or the builder throws and the app dies.
            .addPathHandler("/incoming/") { _ ->
                val file = if (::bridge.isInitialized) bridge.incomingFile() else null
                if (file == null) null
                else try {
                    WebResourceResponse(
                        "application/pdf", null, 200, "OK",
                        mapOf(
                            "Content-Length" to file.length().toString(),
                            "Cache-Control" to "no-store"
                        ),
                        java.io.BufferedInputStream(java.io.FileInputStream(file), 64 * 1024)
                    )
                } catch (err: Exception) {
                    null
                }
            }
            .build()

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

            // Never navigate away from the bundled app: the PDF bridge is exposed
            // to every page this WebView loads.
            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url
                val ours = url.scheme == "https" && url.host == "appassets.androidplatform.net"
                return !ours
            }

            override fun onPageFinished(view: WebView, url: String) {
                deliverIncoming()
            }
        }

        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
        captureIncoming(intent)
        requestConsentThenStartAds()
    }

    /**
     * Google requires a consent dialog for EEA/UK users before serving ads.
     * The SDK shows it only when needed; elsewhere this is a no-op.
     */
    private fun requestConsentThenStartAds() {
        consentInformation = UserMessagingPlatform.getConsentInformation(this)
        val params = ConsentRequestParameters.Builder()
            .setTagForUnderAgeOfConsent(false)
            .build()

        consentInformation.requestConsentInfoUpdate(
            this,
            params,
            {
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(this) { formError ->
                    if (formError != null) {
                        Log.w(TAG, "consent form: ${formError.message}")
                    }
                    if (formError == null && consentInformation.canRequestAds()) startAds()
                }
            },
            { /* consent info failed: stay ad-free rather than break the reader */ }
        )
    }

    private fun startAds() {
        MobileAds.initialize(this) {
            banner.adListener = object : AdListener() {
                override fun onAdFailedToLoad(error: LoadAdError) {
                    banner.visibility = android.view.View.GONE
                }

                override fun onAdLoaded() {
                    banner.visibility = android.view.View.VISIBLE
                }
            }
            banner.loadAd(AdRequest.Builder().build())
        }
    }

    // ---------- files opened from another app ----------

    private fun captureIncoming(intent: Intent?) {
        val uri = shareUri(intent) ?: return
        val resolver = contentResolver
        io.execute {
            val ok = try {
                bridge.stageIncoming(uri, resolver)
            } catch (err: Throwable) {
                Log.w(TAG, "stage failed", err)
                false
            }
            if (ok) runOnUiThread { deliverIncoming() }
        }
    }

    /** SEND with a single item, SEND with several, or VIEW. */
    private fun shareUri(intent: Intent?): Uri? {
        if (intent == null) return null
        intent.data?.let { return it }
        val direct = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
        if (direct != null) return direct
        val list = intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
        if (!list.isNullOrEmpty()) return list.first()
        val clip = intent.clipData
        if (clip != null && clip.itemCount > 0) return clip.getItemAt(0).uri
        return null
    }

    /** Hand a WhatsApp / Files PDF to the web layer once it is ready. */
    private fun deliverIncoming() = deliverIncoming(0)

    private fun deliverIncoming(attempt: Int) {
        if (destroyed || !::bridge.isInitialized) return
        if (bridge.pendingSize() <= 0) return
        if (attempt > 12) return
        // __pzOpenPending returns a Promise, so evaluateJavascript can only tell
        // us "started"; the loop stops as soon as the JS clears the staged file.
        webView.evaluateJavascript(
            "(function(){ if (!window.__pzOpenPending) return 'nojs';" +
                " if (window.__pzOpening) return 'busy';" +
                " try { window.__pzOpenPending(); return 'started'; } catch (e) { return 'error'; } })()"
        ) { result ->
            if (destroyed) return@evaluateJavascript
            val started = result != null && result.contains("started")
            if (!started && attempt < 12) {
                webView.postDelayed({ if (!destroyed) deliverIncoming(attempt + 1) }, 400)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureIncoming(intent)
    }

    override fun onDestroy() {
        destroyed = true
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        banner.destroy()
        try {
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.removeJavascriptInterface("NativePdf")
            webView.webChromeClient = null
            webView.webViewClient = object : WebViewClientCompat() {}
            (webView.parent as? ViewGroup)?.removeView(webView)
            webView.destroy()
        } catch (err: Throwable) {
            Log.w(TAG, "webview teardown", err)
        }
        val bridgeRef = bridge
        io.execute {
            try { bridgeRef.closeDocument() } catch (_: Throwable) {}
        }
        io.shutdown()
        super.onDestroy()
    }

    private companion object {
        const val TAG = "PdfZoom"
    }
}

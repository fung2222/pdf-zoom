package com.fung2222.pdfzoom

import android.annotation.SuppressLint
import android.net.Uri
import android.content.Intent
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.MobileAds
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var bridge: PdfBridge
    private lateinit var banner: AdView
    private lateinit var consentInformation: ConsentInformation

    private var fileCallback: ValueCallback<Array<Uri>>? = null

    // The web page's <input type=file> goes through here: without it, "開啟 PDF"
    // would silently do nothing inside a WebView.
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
            // Asset-loader paths must end with "/", otherwise the builder throws
            // IllegalArgumentException and the app dies before its first frame.
            .addPathHandler("/incoming/") { _ ->
                val file = if (::bridge.isInitialized) bridge.incomingFile() else null
                if (file == null) null
                else WebResourceResponse("application/pdf", null, java.io.FileInputStream(file))
            }
            .build()

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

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
                    if (formError == null) startAds()
                }
            },
            { /* consent info failed: stay ad-free rather than break the reader */ }
        )
    }

    private fun startAds() {
        MobileAds.initialize(this) {
            banner.loadAd(AdRequest.Builder().build())
        }
    }

    private fun captureIncoming(intent: Intent?) {
        val uri = intent?.data ?: intent?.getParcelableExtra<android.net.Uri>(Intent.EXTRA_STREAM)
        if (uri != null) bridge.stageIncoming(uri, contentResolver)
    }

    /** Hand a WhatsApp / Files PDF to the web layer once it is ready. */
    private fun deliverIncoming() {
        deliverIncoming(0)
    }

    private fun deliverIncoming(attempt: Int) {
        if (!::bridge.isInitialized || bridge.pendingSize() <= 0) return
        if (attempt > 10) return
        webView.evaluateJavascript(
            "(window.__pzOpenPending ? window.__pzOpenPending() : false)"
        ) { result ->
            if (result != "true" && bridge.pendingSize() > 0) {
                webView.postDelayed({ deliverIncoming(attempt + 1) }, 400)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureIncoming(intent)
        deliverIncoming()
    }

    override fun onDestroy() {
        banner.destroy()
        webView.destroy()
        super.onDestroy()
    }
}

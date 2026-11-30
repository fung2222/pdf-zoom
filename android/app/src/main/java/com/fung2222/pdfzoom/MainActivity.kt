package com.fung2222.pdfzoom

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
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
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = true
        }
        webView.addJavascriptInterface(bridge, "NativePdf")

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)
        }

        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")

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
                    if (formError == null) {
                        startAds()
                    }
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

    override fun onDestroy() {
        banner.destroy()
        webView.destroy()
        super.onDestroy()
    }
}

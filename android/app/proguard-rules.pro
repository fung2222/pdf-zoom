# Keep the WebView bridge: methods are called from JavaScript by name.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.fung2222.pdfzoom.PdfBridge { *; }

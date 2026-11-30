package com.fung2222.pdfzoom

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.webkit.JavascriptInterface
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream

/**
 * The JavaScript side keeps every pixel off the UI thread it already has:
 * the page is streamed into a temp file, rendered by Android's own PDFium
 * (PdfRenderer), and each tile comes back as a JPEG so the existing canvas
 * tiling code in js/app.js can draw it unchanged.
 */
class PdfBridge(context: Context) {

    private val appContext = context.applicationContext

    private var sink: FileOutputStream? = null
    private var staging: File? = null
    private var descriptor: ParcelFileDescriptor? = null
    private var renderer: PdfRenderer? = null
    private var openPages = HashMap<Int, PdfRenderer.Page>()

    @JavascriptInterface
    @Synchronized
    fun beginDocument(sizeBytes: Int): Boolean {
        closeQuietly()
        return try {
            val file = File.createTempFile("pdfzoom-", ".pdf", appContext.cacheDir)
            staging = file
            sink = FileOutputStream(file)
            sizeBytes >= 0
        } catch (err: Exception) {
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun appendChunk(base64: String): Boolean {
        val out = sink ?: return false
        return try {
            out.write(Base64.decode(base64, Base64.DEFAULT))
            true
        } catch (err: Exception) {
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun endDocument(): Boolean {
        closeQuietly()
        val file = staging ?: return false
        return try {
            val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
            descriptor = pfd
            renderer = PdfRenderer(pfd)
            true
        } catch (err: Exception) {
            closeQuietly()
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun pageCount(): Int = renderer?.pageCount ?: 0

    @JavascriptInterface
    @Synchronized
    fun pageSize(index: Int): String {
        val page = page(index) ?: return "{\"width\":0,\"height\":0}"
        // PdfRenderer reports points (1/72 inch) at scale 1 in the bitmap space
        val width = page.width
        val height = page.height
        return "{\"width\":$width,\"height\":$height}"
    }

    /**
     * Rasterise one rectangle of a page. `x`/`y` are page points, `scale` is
     * pixels per point; the result is a base64 JPEG of exactly w×h pixels.
     */
    @JavascriptInterface
    @Synchronized
    fun renderTile(index: Int, x: Float, y: Float, scale: Float, w: Int, h: Int): String {
        val page = page(index) ?: return ""
        return try {
            val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            bitmap.eraseColor(Color.WHITE)
            val matrix = Matrix()
            matrix.setScale(scale, scale)
            matrix.postTranslate(-x * scale, -y * scale)
            page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            val out = ByteArrayOutputStream(w * h / 4)
            bitmap.compress(Bitmap.CompressFormat.JPEG, 88, out)
            bitmap.recycle()
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (err: Exception) {
            ""
        }
    }

    @JavascriptInterface
    @Synchronized
    fun closeDocument() {
        closeQuietly()
    }

    private fun page(index: Int): PdfRenderer.Page? {
        val renderer = renderer ?: return null
        openPages[index]?.let { return it }
        return try {
            val page = renderer.openPage(index)
            openPages[index] = page
            // keep at most four pages open, like the wasm engine does
            while (openPages.size > 4) {
                val oldest = openPages.keys.first()
                openPages.remove(oldest)?.close()
            }
            page
        } catch (err: Exception) {
            null
        }
    }

    private fun closeQuietly() {
        for (page in openPages.values) {
            try { page.close() } catch (_: Exception) {}
        }
        openPages.clear()
        try { renderer?.close() } catch (_: Exception) {}
        renderer = null
        try { descriptor?.close() } catch (_: Exception) {}
        descriptor = null
        try { sink?.close() } catch (_: Exception) {}
        sink = null
        try { staging?.delete() } catch (_: Exception) {}
        staging = null
    }
}

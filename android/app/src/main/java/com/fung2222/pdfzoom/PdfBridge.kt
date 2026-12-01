package com.fung2222.pdfzoom

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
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
 * The web layer never touches a bitmap: the PDF is streamed into a temp file,
 * rendered by Android's own PDFium (PdfRenderer), and each tile comes back as a
 * JPEG so the existing canvas tiling code in js/app.js works unchanged.
 */
class PdfBridge(context: Context) {

    private val appContext = context.applicationContext

    private var sink: FileOutputStream? = null
    private var staging: File? = null
    private var descriptor: ParcelFileDescriptor? = null
    private var renderer: PdfRenderer? = null
    private val openPages = HashMap<Int, PdfRenderer.Page>()

    @JavascriptInterface
    @Synchronized
    fun beginDocument(sizeBytes: Int): Boolean {
        closeQuietly()
        return try {
            staging = File.createTempFile("pdfzoom-", ".pdf", appContext.cacheDir)
            sink = FileOutputStream(staging)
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
        val file = staging ?: return false
        try { sink?.close() } catch (_: Exception) {}
        sink = null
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
        return "{\"width\":${page.width},\"height\":${page.height}}"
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
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            val matrix = Matrix()
            matrix.setScale(scale, scale)
            matrix.postTranslate(-x * scale, -y * scale)
            page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            // PDFium leaves untouched pixels transparent; JPEG has no alpha, so
            // flatten onto white or the whole tile turns black.
            val flat = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val flatCanvas = Canvas(flat)
            flatCanvas.drawColor(Color.WHITE)
            flatCanvas.drawBitmap(bitmap, 0f, 0f, null)
            val out = ByteArrayOutputStream(w * h / 4)
            flat.compress(Bitmap.CompressFormat.JPEG, 88, out)
            bitmap.recycle()
            flat.recycle()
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
